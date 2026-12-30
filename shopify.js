"use strict";

/* Minimal Shopify Admin GraphQL client.
   Purchase orders are read-only in the API (2026-10), so Scanline keeps its own
   receipt ledger and writes quantities, cost and price back to the catalogue. */

const API_VERSION = "2026-10";
const TIMEOUT_MS = 20000;

async function graphql(shop, token, query, variables) {
  const url = "https://" + shop + "/admin/api/" + API_VERSION + "/graphql.json";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": token
      },
      body: JSON.stringify({ query: query, variables: variables || {} }),
      signal: controller.signal
    });
  } catch (e) {
    clearTimeout(timer);
    if (e.name === "AbortError") throw new Error("Shopify did not respond within 20 seconds.");
    throw new Error("Could not reach " + shop + ". Check the domain and your connection.");
  }
  clearTimeout(timer);

  if (res.status === 401 || res.status === 403) {
    throw new Error("Shopify rejected the access token (HTTP " + res.status + "). Check the token and its scopes.");
  }
  if (res.status === 404) {
    throw new Error("No store found at " + shop + ". Use the myshopify.com domain, for example your-store.myshopify.com.");
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error("Shopify returned HTTP " + res.status + ". " + text.slice(0, 180));
  }

  const json = await res.json();
  if (json.errors && json.errors.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }
  return json.data;
}

async function testConnection(shop, token) {
  const data = await graphql(shop, token, "query { shop { name myshopifyDomain currencyCode } }");
  if (!data || !data.shop) throw new Error("The store did not return a shop record.");
  return data.shop;
}

async function fetchLocations(shop, token) {
  const data = await graphql(shop, token, "query { locations(first: 25) { nodes { id name isActive } } }");
  return ((data && data.locations && data.locations.nodes) || []).filter((l) => l.isActive !== false);
}

/* Read-only purchase orders, added in API 2026-10.
   The shape is parsed defensively because Shopify has been extending this type. */
const PO_QUERY = `
query PurchaseOrders($first: Int!) {
  inventoryPurchaseOrders(first: $first, sortKey: CREATED_AT, reverse: true) {
    nodes {
      id
      name
      status
      createdAt
      supplier { id name }
      destination { ... on Location { id name } }
      lineItems(first: 250) {
        nodes {
          id
          quantity
          receivedQuantity
          unitCost { amount currencyCode }
          variant {
            id
            sku
            displayName
            price
            inventoryQuantity
            product { id title publishedAt }
            inventoryItem { id unitCost { amount } }
          }
        }
      }
    }
  }
}`;

async function fetchPurchaseOrders(shop, token) {
  let data;
  try {
    data = await graphql(shop, token, PO_QUERY, { first: 25 });
  } catch (e) {
    if (/inventoryPurchaseOrders|purchase order/i.test(e.message)) {
      throw new Error("This store did not return purchase orders. Scanline needs Admin API 2026-10 or newer and the read_inventory scope.");
    }
    throw e;
  }
  const nodes = (data && data.inventoryPurchaseOrders && data.inventoryPurchaseOrders.nodes) || [];

  return nodes.map((po) => {
    const lines = ((po.lineItems && po.lineItems.nodes) || []).map((li, index) => {
      const variant = li.variant || {};
      const product = variant.product || {};
      const cost = li.unitCost ? Number(li.unitCost.amount)
        : variant.inventoryItem && variant.inventoryItem.unitCost ? Number(variant.inventoryItem.unitCost.amount)
        : 0;
      return {
        id: index + 1,
        lineId: li.id,
        sku: variant.sku || "",
        title: product.title || variant.displayName || "Unknown product",
        variant: variant.displayName || "",
        ordered: Number(li.quantity) || 0,
        received: Number(li.receivedQuantity) || 0,
        onHand: Number(variant.inventoryQuantity) || 0,
        cost: cost,
        retail: Number(variant.price) || 0,
        channels: product.publishedAt ? ["Online"] : [],
        variantId: variant.id,
        productId: product.id,
        inventoryItemId: variant.inventoryItem && variant.inventoryItem.id
      };
    });

    return {
      id: po.name ? String(po.name).replace(/[^0-9]/g, "") || po.id : po.id,
      gid: po.id,
      supplier: (po.supplier && po.supplier.name) || "No supplier",
      expected: po.createdAt ? "Created " + String(po.createdAt).slice(0, 10) : "",
      location: (po.destination && po.destination.name) || "",
      lines: lines
    };
  });
}

async function postReceipt(shop, token, payload) {
  const lines = (payload && payload.lines) || [];
  const locationId = payload && payload.locationId;
  if (!lines.length) throw new Error("Nothing to post.");
  if (!locationId) throw new Error("No Shopify location selected. Choose one in Settings.");

  const changes = lines
    .filter((l) => l.inventoryItemId && l.quantity > 0)
    .map((l) => ({
      delta: l.quantity,
      inventoryItemId: l.inventoryItemId,
      locationId: locationId
    }));

  const result = { adjusted: 0, variantsUpdated: 0, errors: [] };

  if (changes.length) {
    const data = await graphql(shop, token, `
      mutation Adjust($input: InventoryAdjustQuantitiesInput!) {
        inventoryAdjustQuantities(input: $input) {
          userErrors { field message }
        }
      }`, {
      input: { reason: "received", name: "available", changes: changes }
    });
    const errors = (data.inventoryAdjustQuantities && data.inventoryAdjustQuantities.userErrors) || [];
    if (errors.length) result.errors.push.apply(result.errors, errors.map((e) => e.message));
    else result.adjusted = changes.length;
  }

  // group variant updates by product, since the mutation is per product
  const byProduct = {};
  lines.forEach((l) => {
    if (!l.productId || !l.variantId) return;
    if (!byProduct[l.productId]) byProduct[l.productId] = [];
    const input = { id: l.variantId };
    if (l.cost != null) input.inventoryItem = { cost: String(l.cost) };
    if (l.retail != null) input.price = String(l.retail);
    byProduct[l.productId].push(input);
  });

  for (const productId of Object.keys(byProduct)) {
    const data = await graphql(shop, token, `
      mutation UpdateVariants($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
        productVariantsBulkUpdate(productId: $productId, variants: $variants) {
          userErrors { field message }
        }
      }`, { productId: productId, variants: byProduct[productId] });
    const errors = (data.productVariantsBulkUpdate && data.productVariantsBulkUpdate.userErrors) || [];
    if (errors.length) result.errors.push.apply(result.errors, errors.map((e) => e.message));
    else result.variantsUpdated += byProduct[productId].length;
  }

  return result;
}

module.exports = { API_VERSION, testConnection, fetchLocations, fetchPurchaseOrders, postReceipt };
