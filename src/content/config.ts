import { defineCollection, z } from "astro:content";
import { file } from "astro/loaders";

export const collections = {
  blog: defineCollection({
    type: "content",
    schema: ({ image }) =>
      z.object({
        title: z.string(),
        description: z.string(),
        publishDate: z.date(),
        updatedDate: z.date().optional(),
        author: z.string().default("HighOnFashion"),
        coverImage: image(),
        coverAlt: z.string().optional(),
        tags: z.array(z.string()).default([]),
        draft: z.boolean().default(false),
      }),
  }),
  products: defineCollection({
    loader: file("src/data/products.json"),
    schema: z.object({
      id: z.string(),
      title: z.string(),
      slug: z.string(),
      price: z.number(),
      collectionId: z.string(),
      size: z.string(),
      category: z.string(),
      gender: z.string(),
      condition: z.string(),
      images: z.object({
        main: z.string(),
        additional: z.array(z.string()),
      }),
    }),
  }),
};
