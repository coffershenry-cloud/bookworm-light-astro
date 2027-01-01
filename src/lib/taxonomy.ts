

import taxonomyData from "@/data/taxonomy.json";
import industriesData from "@/data/industries.json";
import { industryAssignments } from "@/lib/industryAssignments";
import {
  findRegistryEntity,
  getRegistryEntityById,
  normalizeRegistryTerm,
  taxonomyRegistry,
  type RegistryEntity,
} from "@/lib/taxonomy-registry";

export type SearchIntent =
  | "informational"
  | "commercial"
  | "transactional"
  | "navigational";

export type TaxonomyRecord = {
  name: string;
  slug: string;
  businessTypes: string[];
  problems: string[];
  solutions: string[];
};

export type KeywordRecord = {
  keyword: string;
  primary: boolean;
  intent?: SearchIntent;
  difficulty?: number;
  difficultySource?: string;
  verifiedAt?: string;
};

export const publicationCategories = taxonomyData.categories;
export const taxonomyIndustries = industriesData as TaxonomyRecord[];

export function industrySlug(value: string): string {
  return normalizeTerm(value).replace(/\s+/g, "-");
}

export function normalizeTerm(value: string): string {
  return normalizeRegistryTerm(value);
}

export function uniqueTerms(values: unknown[] = []): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    if (typeof value !== "string") continue;

    const cleaned = value.replace(/\s+/g, " ").trim();
    const key = normalizeTerm(cleaned);

    if (!key || seen.has(key)) continue;

    seen.add(key);
    result.push(cleaned);
  }

  return result;
}

export function resolveTaxonomyEntity(
  type: string,
  value: string,
): RegistryEntity | undefined {
  return findRegistryEntity(type, value);
}

export function resolveTaxonomyEntityId(id: string) {
  return getRegistryEntityById(id);
}

export function getTaxonomyRegistryVersion(): string {
  return taxonomyRegistry.registryVersion;
}

function resolveIds(
  type: string,
  suppliedIds: unknown,
  legacyNames: unknown[],
): string[] {
  const validIds = Array.isArray(suppliedIds)
    ? suppliedIds.filter((id): id is string => {
        if (typeof id !== "string") return false;
        const entity = getRegistryEntityById(id);
        return Boolean(
          entity && entity.type === type && entity.status === "active",
        );
      })
    : [];

  const resolved = (Array.isArray(legacyNames) ? legacyNames : [])
    .filter((name): name is string => typeof name === "string")
    .map((name) => findRegistryEntity(type, name)?.id)
    .filter((id): id is string => Boolean(id));

  return [...new Set([...validIds, ...resolved])];
}

export function getTaxonomyForPost(post: any) {
  const assignedIndustries = post.data.industries?.length
    ? post.data.industries
    : industryAssignments[post.id] ?? [];

  return {
    categories: uniqueTerms(post.data.categories ?? []).filter((category) =>
      publicationCategories.some(
        (allowed) => normalizeTerm(allowed) === normalizeTerm(category),
      ),
    ),
    industries: uniqueTerms(assignedIndustries),
    businessTypes: uniqueTerms(post.data.business_types ?? []),
    problems: uniqueTerms(post.data.problems ?? []),
    solutions: uniqueTerms(post.data.solutions ?? []),

    industryIds: resolveIds("industry", post.data.industry_ids, assignedIndustries),
    businessTypeIds: resolveIds("business-type", post.data.business_type_ids, post.data.business_types ?? []),
    problemIds: resolveIds("business-problem", post.data.problem_ids, post.data.problems ?? []),
    solutionIds: resolveIds("solution", post.data.solution_ids, post.data.solutions ?? []),

    keywords: uniqueTerms(post.data.target_keywords ?? []),
    primaryKeyword: post.data.primary_keyword?.trim() ?? "",
    searchIntent: post.data.search_intent ?? "",
  };
}

export function findIndustryRecord(name: string): TaxonomyRecord | undefined {
  const target = industrySlug(name);
  return taxonomyIndustries.find((industry) => industry.slug === target);
}

export function getIndustryCoverage(posts: any[]) {
  const map = new Map<string, any>();

  for (const post of posts) {
    const taxonomy = getTaxonomyForPost(post);

    for (const name of taxonomy.industries) {
      const slug = industrySlug(name);
      if (!slug) continue;

      let record = map.get(slug);

      if (!record) {
        record = {
          name,
          slug,
          posts: [],
          categories: new Set<string>(),
          businessTypes: new Set<string>(),
          problems: new Set<string>(),
          solutions: new Set<string>(),
        };
        map.set(slug, record);
      }

      if (!record.posts.some((item: any) => item.id === post.id)) {
        record.posts.push(post);
      }

      taxonomy.categories.forEach((item) => record.categories.add(item));
      taxonomy.businessTypes.forEach((item) => record.businessTypes.add(item));
      taxonomy.problems.forEach((item) => record.problems.add(item));
      taxonomy.solutions.forEach((item) => record.solutions.add(item));
    }
  }

  return [...map.values()].map((item: any) => ({
    ...item,
    categories: [...item.categories],
    businessTypes: [...item.businessTypes],
    problems: [...item.problems],
    solutions: [...item.solutions],
  })).sort((a: any, b: any) => a.name.localeCompare(b.name));
}

export function findKeywordConflicts(posts: any[]) {
  const owners = new Map<string, any[]>();

  for (const post of posts) {
    const taxonomy = getTaxonomyForPost(post);
    const terms = uniqueTerms([
      taxonomy.primaryKeyword,
      ...taxonomy.keywords,
    ]);

    for (const term of terms) {
      const key = normalizeTerm(term);
      if (!key) continue;

      const matches = owners.get(key) ?? [];
      matches.push(post);
      owners.set(key, matches);
    }
  }

  return [...owners.entries()]
    .filter(([, matches]) => matches.length > 1)
    .map(([normalizedKeyword, matches]) => ({
      normalizedKeyword,
      posts: matches.map((post) => ({
        id: post.id,
        title: post.data.title,
        draft: post.data.draft === true,
        url: `/blog/${post.id.replace(/\.mdx?$/, "")}/`,
      })),
    }));
}

export function isVerifiedKeywordMetric(record: KeywordRecord): boolean {
  return typeof record.difficulty === "number" &&
    record.difficulty >= 0 &&
    record.difficulty <= 100 &&
    Boolean(record.difficultySource?.trim()) &&
    Boolean(record.verifiedAt?.trim());
}
