

import type { CollectionEntry } from "astro:content";
import {
  getTaxonomyForPost,
  industrySlug,
  normalizeTerm,
  uniqueTerms,
} from "@/lib/taxonomy";

export type IndustryPost = CollectionEntry<"posts">;

export type Industry = {
  name: string;
  slug: string;
  posts: IndustryPost[];
  categories: string[];
  businessTypes: string[];
  problems: string[];
  solutions: string[];
  latestPost: IndustryPost;
};

type IndustryRule = {
  name: string;
  terms: string[];
  businessTypes?: string[];
};

const INDUSTRY_RULES: IndustryRule[] = [
  {
    name: "Accounting and Bookkeeping",
    terms: [
      "accounting",
      "bookkeeping",
      "bookkeeper",
      "accountant",
      "tax preparation",
      "tax prep",
      "accounts receivable",
    ],
    businessTypes: ["Accounting firms", "Bookkeeping firms"],
  },
  {
    name: "Automotive",
    terms: [
      "auto repair",
      "automotive",
      "mobile mechanic",
      "car repair",
      "vehicle service",
      "auto detailing",
    ],
    businessTypes: ["Auto repair shops", "Mobile mechanics"],
  },
  {
    name: "Consulting and Professional Services",
    terms: [
      "consultant",
      "consulting",
      "professional services",
      "freelancer",
      "fractional cfo",
      "coaching",
      "copywriter",
    ],
    businessTypes: ["Consultants", "Professional service firms"],
  },
  {
    name: "Ecommerce and Retail",
    terms: [
      "ecommerce",
      "e-commerce",
      "online store",
      "online seller",
      "amazon fba",
      "amazon seller",
      "retail",
      "shopify",
      "direct to consumer",
      "dtc brand",
    ],
    businessTypes: ["Online stores", "Retail shops"],
  },
  {
    name: "Pet Care",
    terms: [
      "pet care",
      "pet groomer",
      "pet grooming",
      "pet sitter",
      "dog walker",
      "pet boarding",
      "veterinary",
    ],
    businessTypes: ["Pet groomers", "Pet sitters"],
  },
  {
    name: "Construction and Contracting",
    terms: [
      "construction",
      "general contractor",
      "construction contractor",
      "construction company",
      "remodeling contractor",
      "roofing contractor",
      "roofer",
      "electrician",
      "plumber",
      "plumbing",
      "hvac",
      "handyman",
      "drywall",
      "flooring installer",
      "excavation",
      "subcontractor",
    ],
    businessTypes: [
      "General contractors",
      "Plumbers",
      "Electricians",
      "Roofers",
      "HVAC contractors",
    ],
  },
  {
    name: "Landscaping and Outdoor Services",
    terms: [
      "landscaping",
      "landscape",
      "lawn care",
      "lawn service",
      "tree trimming",
      "tree service",
      "gardening",
      "gardener",
      "garden maintenance",
      "outdoor maintenance",
      "groundskeeping",
      "snow removal",
      "pressure washing",
      "window cleaning",
    ],
    businessTypes: [
      "Landscaping businesses",
      "Lawn care companies",
      "Garden maintenance businesses",
    ],
  },
  {
    name: "Trucking and Transportation",
    terms: [
      "trucking",
      "truck driver",
      "owner operator",
      "owner-operator",
      "freight",
      "freight broker",
      "hotshot trucking",
      "cargo van",
      "courier",
      "commercial truck",
      "motor carrier",
      "tractor trailer",
      "trucking company",
    ],
    businessTypes: [
      "Trucking companies",
      "Independent truckers",
      "Freight brokers",
      "Courier businesses",
    ],
  },
  {
    name: "Food and Hospitality",
    terms: [
      "restaurant",
      "restaurants",
      "food truck",
      "food trucks",
      "catering",
      "mobile catering",
      "food service",
      "coffee shop",
      "cafe",
      "bakery",
      "home bakery",
      "bar and grill",
      "taproom",
      "liquor liability",
    ],
    businessTypes: [
      "Restaurants",
      "Food trucks",
      "Catering businesses",
      "Coffee shops",
      "Bakeries",
    ],
  },
  {
    name: "Real Estate and Property Management",
    terms: [
      "real estate",
      "realtor",
      "real estate agent",
      "property management",
      "property manager",
      "landlord",
      "rental property",
      "multiple llcs",
    ],
    businessTypes: [
      "Real estate agencies",
      "Property managers",
      "Landlords",
    ],
  },
  {
    name: "Healthcare and Wellness",
    terms: [
      "healthcare",
      "health care",
      "therapist",
      "therapy practice",
      "telehealth",
      "medical practice",
      "daycare",
      "childcare",
      "personal trainer",
      "fitness studio",
      "gym",
      "crossfit",
    ],
    businessTypes: [
      "Healthcare practices",
      "Therapy practices",
      "Fitness businesses",
      "Childcare providers",
    ],
  },
  {
    name: "Technology and SaaS",
    terms: [
      "saas",
      "software company",
      "tech startup",
      "technology startup",
      "it consultant",
      "managed service provider",
      "web development agency",
      "cyber insurance",
      "endpoint protection",
    ],
    businessTypes: [
      "SaaS companies",
      "Technology startups",
      "IT service providers",
    ],
  },
  {
    name: "Marketing and Creative Services",
    terms: [
      "marketing agency",
      "digital marketing",
      "seo agency",
      "creative agency",
      "graphic designer",
      "video production",
      "photographer",
      "wedding photographer",
      "newsletter creator",
      "content creator",
    ],
    businessTypes: [
      "Marketing agencies",
      "Creative agencies",
      "Photographers",
    ],
  },
  {
    name: "Staffing and Human Resources",
    terms: [
      "staffing agency",
      "staffing firm",
      "recruiting agency",
      "recruiting firm",
      "recruitment agency",
      "recruitment firm",
      "temporary staffing",
      "workforce staffing",
    ],
    businessTypes: ["Staffing agencies", "Recruiting firms"],
  },
  {
    name: "Legal Services",
    terms: [
      "law firm",
      "lawyer",
      "attorney",
      "legal practice",
      "immigration lawyer",
      "family law",
    ],
    businessTypes: ["Law firms", "Independent attorneys"],
  },
  {
    name: "Events and Weddings",
    terms: [
      "event planner",
      "event venue",
      "wedding planner",
      "wedding business",
      "event vendor",
      "event management",
    ],
    businessTypes: [
      "Event planners",
      "Wedding planners",
      "Event venues",
    ],
  },
  {
    name: "Education and Training",
    terms: [
      "tutoring",
      "tutor",
      "training business",
      "online course",
      "education business",
      "educational services",
    ],
    businessTypes: ["Tutoring businesses", "Training providers"],
  },
  {
    name: "Nonprofits",
    terms: [
      "nonprofit",
      "non-profit",
      "501c3",
      "charity",
      "charitable organization",
    ],
    businessTypes: ["Nonprofit organizations", "Charities"],
  },
  {
    name: "Agriculture and Farming",
    terms: [
      "farm",
      "farming",
      "agriculture",
      "agricultural",
      "farmers market",
      "farmers' market",
      "livestock",
      "crop production",
    ],
    businessTypes: ["Farms", "Agricultural businesses"],
  },
];

function containsTerm(text: string, term: string): boolean {
  const normalizedText = ` ${normalizeTerm(text)} `;
  const normalizedTerm = ` ${normalizeTerm(term)} `;
  return normalizedText.includes(normalizedTerm);
}

function inferIndustries(post: IndustryPost): {
  industries: string[];
  businessTypes: string[];
} {
  const taxonomy = getTaxonomyForPost(post);

  const searchableText = [
    post.id.replace(/\.(md|mdx)$/, "").replace(/-/g, " "),
    post.data.title,
    post.data.description ?? "",
    ...(post.data.tags ?? []),
    ...(post.data.business_types ?? []),
    ...(post.data.target_keywords ?? []),
    post.data.primary_keyword ?? "",
  ].join(" ");

  const industries = [...taxonomy.industries];
  const businessTypes = [...taxonomy.businessTypes];

  for (const rule of INDUSTRY_RULES) {
    const matches = rule.terms.some((term) =>
      containsTerm(searchableText, term),
    );

    if (!matches) continue;

    if (
      !industries.some(
        (name) => industrySlug(name) === industrySlug(rule.name),
      )
    ) {
      industries.push(rule.name);
    }

    for (const type of rule.businessTypes ?? []) {
      businessTypes.push(type);
    }
  }

  return {
    industries: uniqueTerms(industries),
    businessTypes: uniqueTerms(businessTypes),
  };
}

export function cleanIndustryName(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function buildIndustries(posts: IndustryPost[]): Industry[] {
  const industries = new Map<string, Industry>();

  for (const post of posts) {
    if (post.data.draft === true) continue;

    const taxonomy = getTaxonomyForPost(post);
    const inferred = inferIndustries(post);

    for (const rawName of inferred.industries) {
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
          latestPost: post,
        };

        industries.set(slug, industry);
      }

      if (!industry.posts.some((item) => item.id === post.id)) {
        industry.posts.push(post);
      }

      if (
        (post.data.date?.getTime() ?? 0) >
        (industry.latestPost.data.date?.getTime() ?? 0)
      ) {
        industry.latestPost = post;
      }

      for (const category of taxonomy.categories) {
        if (!industry.categories.includes(category)) {
          industry.categories.push(category);
        }
      }

      for (const type of inferred.businessTypes) {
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

  return [...industries.values()]
    .map((industry) => ({
      ...industry,
      posts: [...industry.posts].sort(
        (a, b) =>
          (b.data.date?.getTime() ?? 0) -
          (a.data.date?.getTime() ?? 0),
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const industryCache = new WeakMap<IndustryPost[], Industry[]>();

export function getIndustries(posts: IndustryPost[]): Industry[] {
  const cached = industryCache.get(posts);
  if (cached) return cached;

  const result = buildIndustries(posts);
  industryCache.set(posts, result);
  return result;
}

function getPostImage(post: IndustryPost): string | undefined {
  if (post.data.image) return post.data.image;

  const body = post.body ?? "";

  const htmlImage =
    body.match(/<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/i)?.[1] ??
    body.match(/<img\b[^>]*?\bdata-src\s*=\s*["']([^"']+)["']/i)?.[1] ??
    body.match(/<img\b[^>]*?\bdata-lazy-src\s*=\s*["']([^"']+)["']/i)?.[1];

  if (htmlImage) return htmlImage;

  return body.match(
    /!\[[^\]]*\]\(\s*<?([^\s)>]+)>?(?:\s+["'][^"']*["'])?\s*\)/,
  )?.[1];
}

export function getIndustryImage(industry: Industry): string | undefined {
  for (const post of industry.posts) {
    const image = getPostImage(post);
    if (image) return image;
  }

  return undefined;
}
