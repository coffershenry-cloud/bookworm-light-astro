
import type { CollectionEntry } from "astro:content";
import { industryAssignments } from "@/lib/industryAssignments";

export type IndustryPost = CollectionEntry<"posts">;

export type Industry = {
  name: string;
  slug: string;
  posts: IndustryPost[];
};

export function industrySlug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function cleanIndustryName(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function getIndustries(posts: IndustryPost[]): Industry[] {
  const industries = new Map<string, Industry>();

  for (const post of posts) {
    if (post.data.draft === true) continue;

    // Use explicit CMS assignments when present.
    // Otherwise, use the central assignments for existing articles.
    const names =
      post.data.industries?.length
        ? post.data.industries
        : industryAssignments[post.id] ?? [];

    for (const rawName of names) {
      if (typeof rawName !== "string") continue;

      const name = cleanIndustryName(rawName);
      const slug = industrySlug(name);

      if (!name || !slug) continue;

      const existing = industries.get(slug);

      if (existing) {
        if (!existing.posts.some((item) => item.id === post.id)) {
          existing.posts.push(post);
        }
      } else {
        industries.set(slug, {
          name,
          slug,
          posts: [post],
        });
      }
    }
  }

  return [...industries.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}
