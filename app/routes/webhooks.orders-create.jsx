import { authenticate } from "../shopify.server";

export async function action({ request }) {
  const { topic, shop, payload, admin } = await authenticate.webhook(request);

  console.log(`Webhook received: ${topic}`);
  console.log("Shop:", shop);
  console.log("Order ID:", payload.id);

  const createdAt = payload.created_at;
  const customerName =
    payload.customer?.first_name?.trim() || "Someone";

  const metafields = [];

  for (const lineItem of payload.line_items || []) {
    if (!lineItem.product_id) continue;

    const ownerId = `gid://shopify/Product/${lineItem.product_id}`;

    metafields.push({
      ownerId,
      namespace: "custom",
      key: "recent_order_time",
      type: "date_time",
      value: createdAt,
    });

    metafields.push({
      ownerId,
      namespace: "custom",
      key: "recent_order_customer",
      type: "single_line_text_field",
      value: customerName,
    });

    console.log("Updating product metafields for:", ownerId);
  }

  if (!metafields.length) {
    return new Response("No product metafields to update", { status: 200 });
  }

  const response = await admin.graphql(
    `#graphql
      mutation SetMetafields($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
            id
            namespace
            key
          }
          userErrors {
            field
            message
            code
          }
        }
      }
    `,
    { variables: { metafields } }
  );

  const result = await response.json();

  if (result.data?.metafieldsSet?.userErrors?.length) {
    console.error(
      "metafieldsSet userErrors:",
      result.data.metafieldsSet.userErrors
    );
  } else {
    console.log("Metafields updated successfully");
  }

  return new Response();
}