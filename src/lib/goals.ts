
import type { CollectionEntry } from "astro:content";
import { normalizeTerm, getTaxonomyForPost } from "@/lib/taxonomy";

type Post = CollectionEntry<"posts">;

export const MAIN_GOALS = [
  {
    name: "Get more customers",
    slug: "find-customers",
    description:
      "Practical advice and tools to attract customers, improve marketing, win sales and build lasting customer relationships.",
    terms: [
      "get more customers",
      "find customers",
      "attract customers",
      "customer acquisition",
      "acquire customers",
      "new customers",
      "customer growth",
      "get more clients",
      "find clients",
      "get more leads",
      "lead generation",
      "generate leads",
      "sales leads",
      "convert leads",
      "sales conversion",
      "increase sales",
      "grow sales",
      "increase revenue",
      "sell more",
      "marketing strategy",
      "small business marketing",
      "digital marketing",
      "social media marketing",
      "email marketing",
      "content marketing",
      "online advertising",
      "google ads",
      "facebook ads",
      "local marketing",
      "local seo",
      "search engine optimization",
      "search engine visibility",
      "website traffic",
      "get more website visitors",
      "customer retention",
      "retain customers",
      "customer loyalty",
      "customer relationship management",
      "crm software",
      "email outreach",
      "cold email",
      "sales follow up",
      "customer follow up",
    ],
  },
  {
    name: "Payments",
    slug: "accept-payments",
    description:
      "Find practical ways to accept payments, send invoices and collect money from customers.",
    terms: [
      "accept payments",
      "take payments",
      "receive payments",
      "collect payments",
      "payment processing",
      "payment processor",
      "payment gateway",
      "online payments",
      "card payments",
      "credit card processing",
      "merchant account",
      "point of sale",
      "pos system",
      "mobile payments",
      "invoicing",
      "send invoices",
      "invoice software",
      "get invoices paid",
      "overdue invoices",
      "late payments",
      "recurring payments",
      "subscription payments",
      "payment links",
      "payment solutions",
    ],
  },
  {
    name: "Manage finances",
    slug: "manage-business-finances",
    description:
      "Manage business money, understand cash flow, control expenses and make sound financial decisions.",
    terms: [
      "business finances",
      "manage business finances",
      "business finance",
      "cash flow",
      "cash flow management",
      "bookkeeping",
      "accounting",
      "accounting software",
      "business accounting",
      "expense tracking",
      "business expenses",
      "manage expenses",
      "financial management",
      "business banking",
      "business bank account",
      "business loans",
      "small business loans",
      "business funding",
      "working capital",
      "tax preparation",
      "business taxes",
      "payroll taxes",
      "financial planning",
      "profit margins",
      "business budgeting",
    ],
  },
  {
    name: "Run my business",
    slug: "manage-grow-business",
    description:
      "Make everyday business work easier with better systems, people, processes and tools.",
    terms: [
      "run a business",
      "running a business",
      "manage a business",
      "business operations",
      "business management",
      "daily operations",
      "business processes",
      "operations management",
      "business productivity",
      "project management",
      "project management software",
      "inventory management",
      "inventory software",
      "employee management",
      "manage employees",
      "hire employees",
      "human resources",
      "hr software",
      "payroll software",
      "employee scheduling",
      "scheduling software",
      "business automation",
      "automate business processes",
      "workflow automation",
      "business tools",
      "business software",
      "small business software",
      "manage business records",
      "customer service",
      "customer support",
    ],
  },
  {
    name: "Business growth",
    slug: "business-growth",
    description:
      "Build on an established business, reach new markets and increase its capacity and long-term potential.",
    terms: [
      "business growth",
      "grow my business",
      "grow a business",
      "scale a business",
      "scaling a business",
      "scale my business",
      "business expansion",
      "expand my business",
      "expand a business",
      "business expansion strategy",
      "enter new markets",
      "new markets",
      "market expansion",
      "open new locations",
      "business partnerships",
      "strategic partnerships",
      "growth strategy",
      "growth funding",
      "expansion funding",
      "franchising",
      "franchise a business",
      "increase business capacity",
      "business development",
      "expand product offerings",
    ],
  },
  {
    name: "Protect my business",
    slug: "protect-business",
    description:
      "Understand business insurance and manage the risks that could affect your business.",
    terms: [
      "protect my business",
      "protect a business",
      "business protection",
      "business insurance",
      "small business insurance",
      "general liability",
      "general liability insurance",
      "professional liability",
      "professional liability insurance",
      "workers compensation",
      "commercial auto insurance",
      "cyber insurance",
      "business risks",
      "risk management",
      "insurance coverage",
      "business liability",
      "data protection",
      "cybersecurity",
      "business security",
      "business continuity",
      "disaster recovery",
      "fraud prevention",
    ],
  },
] as const;

function containsPhrase(text: string, phrase: string): boolean {
  return text.includes(` ${phrase} `);
}

const goalCoverageCache = new WeakMap<
  Post[],
  ReturnType<typeof buildGoalCoverage>
>();

function buildGoalCoverage(posts: Post[]) {
  const publishedPosts = posts.filter(
    (post) => post.data.draft !== true,
  );

  const preparedPosts = publishedPosts.map((post) => {
    const taxonomy = getTaxonomyForPost(post);

    return {
      post,
      title: ` ${normalizeTerm(post.data.title ?? "")} `,
      description: ` ${normalizeTerm(post.data.description ?? "")} `,
      metadata: ` ${normalizeTerm(
        [
          ...taxonomy.problems,
          ...taxonomy.solutions,
          ...taxonomy.businessTypes,
          ...taxonomy.keywords,
          taxonomy.primaryKeyword,
          ...(post.data.tags ?? []),
        ].join(" "),
      )} `,
      categories: ` ${normalizeTerm(
        taxonomy.categories.join(" "),
      )} `,
      body: ` ${normalizeTerm(post.body ?? "")} `,
    };
  });

  return MAIN_GOALS.map((goal) => {
    const normalizedTerms = goal.terms
      .map(normalizeTerm)
      .filter(Boolean);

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

        return (
          (b.post.data.date?.getTime() ?? 0) -
          (a.post.data.date?.getTime() ?? 0)
        );
      })
      .map((item) => item.post);

    return {
      ...goal,
      posts: matches,
    };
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
  return getGoalCoverage(posts).find(
    (goal) => goal.slug === slug,
  );
}

export function getPostGoalSlugs(post: Post): string[] {
  return getGoalCoverage([post]).map(
    (goal) => goal.slug,
  );
}
