import { generateProductCatalogue } from "../lib/generate-product-catalogue.mjs";

export default function productCatalogue() {
  return {
    name: "product-catalogue",
    hooks: {
      "astro:config:setup": async ({ logger }) => {
        await generateProductCatalogue({ logger });
      },
    },
  };
}
