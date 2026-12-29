
import type { CollectionEntry } from "astro:content";
import { normalizeTerm, getTaxonomyForPost } from "@/lib/taxonomy";

type Post = CollectionEntry<"posts">;

export const MAIN_GOALS = [
  {
    name: "Find customers",
    slug: "find-customers",
    description: "Practical ways to reach potential customers and win new business.",
    terms: ["find customers", "get customers", "new customers", "first customers", "customer acquisition", "attract customers", "reach customers", "customer growth", "client acquisition", "get clients", "find clients"],
  },
  {
    name: "Increase my sales",
    slug: "increase-sales",
    description: "Improve sales, conversions, pricing and revenue.",
    terms: ["increase sales", "get more sales", "boost sales", "grow sales", "sales growth", "close more deals", "sales conversion", "increase revenue", "sell more", "improve sales"],
  },
  {
    name: "Accept payments",
    slug: "accept-payments",
    description: "Choose ways to collect payments online, in person and from clients.",
    terms: ["accept payments", "take payments", "receive payments", "online payments", "payment processing", "payment processor", "payment gateway", "merchant account", "card payments", "credit card processing", "invoicing payments", "collect payments"],
  },
  {
    name: "Choose the right software",
    slug: "choose-business-software",
    description: "Compare software and tools that help run a small business.",
    terms: ["business software", "choose software", "software for small business", "best software", "business tools", "crm software", "accounting software", "scheduling software", "project management software", "invoicing software", "payroll software"],
  },
  {
    name: "Generate more leads",
    slug: "generate-leads",
    description: "Bring in enquiries and turn potential buyers into qualified leads.",
    terms: ["generate leads", "get more leads", "lead generation", "business leads", "qualified leads", "capture leads", "lead capture", "lead management", "sales leads"],
  },
  {
    name: "Improve my marketing",
    slug: "improve-marketing",
    description: "Improve advertising, online visibility, content and marketing performance.",
    terms: ["business marketing", "small business marketing", "digital marketing", "marketing strategy", "online advertising", "business advertising", "run ads", "google ads", "social media marketing", "seo", "marketing campaigns"],
  },
  {
    name: "Build a business website",
    slug: "build-business-website",
    description: "Create, improve and manage a website for your business.",
    terms: ["business website", "build a website", "create a website", "website builder", "small business website", "ecommerce website", "online store", "website design", "business web design"],
  },
  {
    name: "Manage my business finances",
    slug: "manage-business-finances",
    description: "Handle business banking, bookkeeping, expenses, cash flow and taxes.",
    terms: ["business finances", "manage finances", "business banking", "business bank account", "cash flow", "bookkeeping", "accounting", "expense tracking", "business expenses", "tax preparation", "financial management", "business loans"],
  },
  {
    name: "Protect my business",
    slug: "protect-business",
    description: "Understand business insurance, liability and ways to manage risk.",
    terms: ["business insurance", "protect my business", "business protection", "general liability", "professional liability", "workers compensation", "commercial auto insurance", "cyber insurance", "business risks", "insurance coverage"],
  },
  {
    name: "Manage and grow my business",
    slug: "manage-grow-business",
    description: "Improve daily operations, hire and manage people, and build a stronger business.",
    terms: ["manage a business", "run a business", "grow my business", "business operations", "business management", "hire employees", "manage employees", "business growth", "business planning", "scale a business", "small business operations"],
  },
] as const;

function containsPhrase(text: string, phrase: string): boolean {
  return text.includes(` ${phrase} `);
}

function scorePost(post: Post, terms: readonly string[]): number {
  const taxonomy = getTaxonomyForPost(post);

  const title = ` ${normalizeTerm(post.data.title ?? "")} `;
  const description = ` ${normalizeTerm(post.data.description ?? "")} `;
  const metadata = ` ${normalizeTerm([
    ...taxonomy.problems,
    ...taxonomy.solutions,
    ...taxonomy.businessTypes,
    ...taxonomy.keywords,
    taxonomy.primaryKeyword,
    ...(post.data.tags ?? []),
  ].join(" "))} `;
  const categories = ` ${normalizeTerm(taxonomy.categories.join(" "))} `;
  const body = ` ${normalizeTerm(post.body ?? "")} `;

  let score = 0;

  for (const rawTerm of terms) {
    const term = normalizeTerm(rawTerm);
    if (!term) continue;

    if (containsPhrase(title, term)) score += 7;
    if (containsPhrase(description, term)) score += 4;
    if (containsPhrase(metadata, term)) score += 5;
    if (containsPhrase(categories, term)) score += 1;
    if (containsPhrase(body, term)) score += 1;
  }

  return score;
}

const goalCoverageCache = new WeakMap<Post[], ReturnType<typeof buildGoalCoverage>>();

function buildGoalCoverage(posts: Post[]) {
  const publishedPosts = posts.filter((post) => post.data.draft !== true);

  // Normalize each article once, then score it against the goal list.
  const preparedPosts = publishedPosts.map((post) => {
    const taxonomy = getTaxonomyForPost(post);

    const searchable = {
      post,
      title: ` ${normalizeTerm(post.data.title ?? "")} `,
      description: ` ${normalizeTerm(post.data.description ?? "")} `,
      metadata: ` ${normalizeTerm([
        ...taxonomy.problems,
        ...taxonomy.solutions,
        ...taxonomy.businessTypes,
        ...taxonomy.keywords,
        taxonomy.primaryKeyword,
        ...(post.data.tags ?? []),
      ].join(" "))} `,
      categories: ` ${normalizeTerm(taxonomy.categories.join(" "))} `,
      body: ` ${normalizeTerm(post.body ?? "")} `,
    };

    return searchable;
  });

  return MAIN_GOALS.map((goal) => {
    const normalizedTerms = goal.terms.map(normalizeTerm).filter(Boolean);

    const matches = preparedPosts
      .map((item) => {
        let score = 0;

        for (const term of normalizedTerms) {
          if (containsPhrase(item.title, term)) score += 7;
          if (containsPhrase(item.description, term)) score += 4;
          if (containsPhrase(item.metadata, term)) score += 5;
          if (containsPhrase(item.categories, term)) score += 1;
          if (containsPhrase(item.body, term)) score += 1;
        }

        return { post: item.post, score };
      })
      .filter((item) => item.score >= 4)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (b.post.data.date?.getTime() ?? 0) -
          (a.post.data.date?.getTime() ?? 0);
      })
      .map((item) => item.post);

    return { ...goal, posts: matches };
  }).filter((goal) => goal.posts.length > 0);
}

export function getGoalCoverage(posts: Post[]) {
  const cached = goalCoverageCache.get(posts);
  if (cached) return cached;

  const result = buildGoalCoverage(posts);
  goalCoverageCache.set(posts, result);
  return result;
}

export function getGoalBySlug(posts: Post[], slug: string) {
  return getGoalCoverage(posts).find((goal) => goal.slug === slug);
}

export function getPostGoalSlugs(post: Post): string[] {
  return getGoalCoverage([post]).map((goal) => goal.slug);
}
