import { glob } from "astro/loaders";
import { defineCollection } from "astro:content";
import { z } from "astro/zod";

const factCheckReferenceSchema = z.object({
  label: z.string(),
  url: z.string().url(),
  context: z.string().optional(),
});

const factCheckItemSchema = z.object({
  title: z.string(),
  detail: z.string(),
  references: z.array(factCheckReferenceSchema).default([]),
});

const factCheckSchema = z.object({
  checks: z.array(factCheckItemSchema).default([]),
});

const aboutCollection = defineCollection({
  loader: glob({ pattern: "**/-*.{md,mdx}", base: "src/content/about" }),
  schema: z.object({
    title: z.string(),
    meta_title: z.string().optional(),
    image: z.string().optional(),
    draft: z.boolean().optional(),
    what_i_do: z.object({
      title: z.string(),
      items: z.array(z.object({
        title: z.string(),
        description: z.string(),
      })),
    }),
  }),
});

const contactCollection = defineCollection({
  loader: glob({ pattern: "**/-*.{md,mdx}", base: "src/content/contact" }),
  schema: z.object({
    title: z.string(),
    meta_title: z.string().optional(),
    description: z.string().optional(),
    image: z.string().optional(),
    draft: z.boolean().optional(),
  }),
});

const authorsCollection = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "src/content/authors" }),
  schema: z.object({
    title: z.string(),
    meta_title: z.string().optional(),
    image: z.string().optional(),
    description: z.string().optional(),
    role: z.string().optional(),
    categories: z.array(z.string()).optional(),
    forums: z.array(z.object({
      label: z.string(),
      url: z.url(),
    })).optional(),
    social: z.object({
      facebook: z.url().optional(),
      x: z.url().optional(),
      instagram: z.url().optional(),
      linkedin: z.url().optional(),
      github: z.url().optional(),
      website: z.url().optional(),
      youtube: z.url().optional(),
    }).optional(),
  }),
});

const postsCollection = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "src/content/posts" }),
  schema: z.object({
    title: z.string(),
    meta_title: z.string().optional(),
    description: z.string().optional(),
    date: z.coerce.date().optional(),
    updated_date: z.coerce.date().optional(),
    image: z.string().optional(),
    categories: z.array(z.string()).default([]),
    industries: z.array(z.string()).default([]),
    business_types: z.array(z.string()).default([]),
    problems: z.array(z.string()).default([]),
    solutions: z.array(z.string()).default([]),
    primary_keyword: z.string().optional(),
    target_keywords: z.array(z.string()).default([]),
    search_intent: z.enum([
      "informational",
      "commercial",
      "transactional",
      "navigational",
    ]).optional(),
    keyword_difficulty: z.number().min(0).max(100).optional(),
    keyword_difficulty_source: z.string().optional(),
    keyword_difficulty_verified_at: z.coerce.date().optional(),
    authors: z.array(z.string()).default(["Admin"]),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().optional(),
    fact_checker: z.string().optional(),
    fact_check: factCheckSchema.optional(),
  }),
});

const pagesCollection = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "src/content/pages" }),
  schema: z.object({
    title: z.string(),
    meta_title: z.string().optional(),
    description: z.string().optional(),
    image: z.string().optional(),
    layout: z.string().optional(),
    draft: z.boolean().optional(),
  }),
});

export const collections = {
  posts: postsCollection,
  about: aboutCollection,
  contact: contactCollection,
  authors: authorsCollection,
  pages: pagesCollection,
};
