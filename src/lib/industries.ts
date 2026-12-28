
import type { CollectionEntry } from "astro:content";
import { getTaxonomyForPost, industrySlug } from "@/lib/taxonomy";

export type IndustryPost = CollectionEntry<"posts">;

export type Industry = {
  name: string;
  slug: string;
  posts: IndustryPost[];
  categories: string[];
  businessTypes: string[];
  problems: string[];
  solutions: string[];
};

export { industrySlug };

export function cleanIndustryName(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function getIndustries(posts: IndustryPost[]): Industry[] {
  const industries = new Map<string, Industry>();

  for (const post of posts) {
    if (post.data.draft === true) continue;

    const taxonomy = getTaxonomyForPost(post);

    for (const rawName of taxonomy.industries) {
      const name = cleanIndustryName(rawName);
      const slug = industrySlug(name);

      if (!name || !slug) continue;

      let industry = industries.get(slug);

      if (!industry) {
        industry = {
          name,
          slug,
          posts: [],
          categories: [],
          businessTypes: [],
          problems: [],
          solutions: [],
        };
        industries.set(slug, industry);
      }

      if (!industry.posts.some((item) => item.id === post.id)) {
        industry.posts.push(post);
      }

      for (const category of taxonomy.categories) {
        if (!industry.categories.includes(category)) {
          industry.categories.push(category);
        }
      }
      for (const type of taxonomy.businessTypes) {
        if (!industry.businessTypes.includes(type)) {
          industry.businessTypes.push(type);
        }
      }
      for (const problem of taxonomy.problems) {
        if (!industry.problems.includes(problem)) {
          industry.problems.push(problem);
        }
      }
      for (const solution of taxonomy.solutions) {
        if (!industry.solutions.includes(solution)) {
          industry.solutions.push(solution);
        }
      }
    }
  }

  return [...industries.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}
