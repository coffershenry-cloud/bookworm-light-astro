
type PostLike = {
  id: string;
  body?: string;
  data: {
    title?: string;
    description?: string;
    categories?: string[];
    industries?: string[];
    tags?: string[];
    business_types?: string[];
    problems?: string[];
    solutions?: string[];
    target_keywords?: string[];
    primary_keyword?: string;
    date?: Date | string;
    draft?: boolean;
  };
};

const ignoredWords = new Set([
  "the", "and", "for", "with", "from", "that", "this", "your",
  "what", "when", "where", "does", "best", "small", "business",
  "businesses", "guide", "how", "much", "are", "can", "you",
  "its", "into", "their", "about", "cost", "costs", "using",
  "which", "will", "should", "more", "than", "most", "also",
  "through", "their", "they", "them", "these", "those", "have",
  "has", "been", "being", "some", "many", "each", "other",
  "different", "make", "made", "use", "used", "work", "works",
  "way", "ways", "guide", "complete", "everything",
]);

const normalize = (value: string): string =>
  ` ${value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")} `;

const getWords = (value: string): Set<string> =>
  new Set(
    normalize(value)
      .trim()
      .split(/\s+/)
      .filter(
        (word) => word.length > 2 && !ignoredWords.has(word),
      ),
  );

const phraseExists = (text: string, phrase: string): boolean =>
  text.includes(normalize(phrase));

const getDateValue = (date?: Date | string): number => {
  if (!date) return 0;

  const value = new Date(date).getTime();
  return Number.isNaN(value) ? 0 : value;
};

/**
 * Related concepts connect articles that solve different parts
 * of the same business problem, even when their wording differs.
 *
 * Matching is deliberately cross-category.
 */
const RELATED_CONCEPTS: {
  weight: number;
  phrases: string[];
}[] = [
  {
    weight: 12,
    phrases: [
      "trucking",
      "truckers",
      "truck driver",
      "owner operator",
      "owner operators",
      "hotshot trucking",
      "hotshot truck",
      "freight",
      "freight broker",
      "freight brokers",
      "motor carrier",
      "commercial truck",
      "trucking business",
      "trucking company",
    ],
  },
  {
    weight: 9,
    phrases: [
      "fleet tracking",
      "gps tracking",
      "gps fleet tracking",
      "vehicle tracking",
      "vehicle monitoring",
      "telematics",
      "fleet management",
      "dispatch software",
      "truck dispatch",
      "dispatch management",
      "electronic logging",
      "electronic logging device",
      "eld",
      "route optimization",
      "fleet operations",
    ],
  },
  {
    weight: 8,
    phrases: [
      "trucking accounting",
      "trucking bookkeeping",
      "truck accounting",
      "fuel card",
      "fleet fuel card",
      "fuel expenses",
      "fuel costs",
      "truck expenses",
      "load settlement",
      "driver settlement",
      "invoice factoring",
      "freight factoring",
      "accounts receivable",
      "cash flow",
      "operating costs",
      "operating expenses",
    ],
  },
  {
    weight: 8,
    phrases: [
      "commercial truck insurance",
      "truck insurance",
      "commercial auto insurance",
      "motor carrier insurance",
      "cargo insurance",
      "trucking insurance",
      "new trucking authority",
      "owner operator insurance",
      "commercial vehicle insurance",
      "fleet insurance",
    ],
  },
  {
    weight: 8,
    phrases: [
      "accounting software",
      "bookkeeping software",
      "business accounting",
      "expense tracking",
      "expense management",
      "invoice management",
      "invoicing software",
      "payroll software",
      "business taxes",
      "tax preparation",
    ],
  },
  {
    weight: 7,
    phrases: [
      "business insurance",
      "general liability",
      "workers compensation",
      "professional liability",
      "commercial property insurance",
      "insurance premiums",
      "insurance coverage",
      "insurance claims",
      "insurance quotes",
    ],
  },
  {
    weight: 7,
    phrases: [
      "customer relationship management",
      "crm software",
      "lead management",
      "sales pipeline",
      "customer acquisition",
      "marketing automation",
      "email marketing",
      "customer retention",
    ],
  },
  {
    weight: 7,
    phrases: [
      "point of sale",
      "pos system",
      "payment processing",
      "merchant account",
      "credit card processing",
      "payment processor",
      "transaction fees",
      "accounts payable",
    ],
  },
  {
    weight: 7,
    phrases: [
      "construction business",
      "construction contractor",
      "general contractor",
      "subcontractor",
      "construction project management",
      "contractor insurance",
      "job costing",
      "estimating software",
    ],
  },
  {
    weight: 7,
    phrases: [
      "ecommerce",
      "e commerce",
      "online store",
      "amazon seller",
      "amazon fba",
      "inventory management",
      "inventory software",
      "product liability",
      "order fulfillment",
    ],
  },
  {
    weight: 7,
    phrases: [
      "restaurant business",
      "food truck",
      "mobile catering",
      "restaurant pos",
      "restaurant payroll",
      "food service",
      "restaurant insurance",
    ],
  },
  {
    weight: 7,
    phrases: [
      "real estate agent",
      "real estate broker",
      "property manager",
      "property management",
      "rental property",
      "landlord",
      "tenant management",
    ],
  },
];

const getPostText = (post: PostLike): string => {
  const data = post.data;

  const fields = [
    data.title,
    data.description,
    data.primary_keyword,
    ...(data.categories ?? []),
    ...(data.industries ?? []),
    ...(data.tags ?? []),
    ...(data.business_types ?? []),
    ...(data.problems ?? []),
    ...(data.solutions ?? []),
    ...(data.target_keywords ?? []),
    post.body ?? "",
  ];

  return fields.filter(Boolean).join(" ");
};

const getPostTitle = (post: PostLike): string =>
  post.data.title ?? post.id;

const getConceptScore = (
  currentText: string,
  candidateText: string,
): number => {
  let score = 0;

  for (const concept of RELATED_CONCEPTS) {
    const currentMatches = concept.phrases.some((phrase) =>
      phraseExists(currentText, phrase),
    );

    if (!currentMatches) continue;

    const candidateMatches = concept.phrases.some((phrase) =>
      phraseExists(candidateText, phrase),
    );

    if (candidateMatches) {
      score += concept.weight;
    }
  }

  return score;
};

const getSharedWordScore = (
  current: PostLike,
  candidate: PostLike,
): number => {
  const currentTitle = getWords(current.data.title ?? "");
  const candidateTitle = getWords(candidate.data.title ?? "");

  const currentDescription = getWords(
    current.data.description ?? "",
  );
  const candidateDescription = getWords(
    candidate.data.description ?? "",
  );

  const currentBody = getWords(current.body ?? "");
  const candidateBody = getWords(candidate.body ?? "");

  let titleMatches = 0;
  let descriptionMatches = 0;
  let bodyMatches = 0;

  for (const word of currentTitle) {
    if (candidateTitle.has(word)) titleMatches += 1;
  }

  for (const word of currentDescription) {
    if (candidateDescription.has(word)) descriptionMatches += 1;
  }

  for (const word of currentBody) {
    if (candidateBody.has(word)) bodyMatches += 1;
  }

  return (
    titleMatches * 2.5 +
    descriptionMatches * 1.5 +
    Math.min(bodyMatches, 12) * 0.35
  );
};

const getSharedIndustryScore = (
  current: PostLike,
  candidate: PostLike,
): number => {
  const currentIndustries = new Set(
    (current.data.industries ?? []).map((item) =>
      normalize(item).trim(),
    ),
  );

  const candidateIndustries = (
    candidate.data.industries ?? []
  ).map((item) => normalize(item).trim());

  return candidateIndustries.some((industry) =>
    currentIndustries.has(industry),
  )
    ? 4
    : 0;
};

const similarItems = <T extends PostLike>(
  currentItem: T,
  allItems: T[],
): T[] => {
  const currentText = normalize(getPostText(currentItem));

  return allItems
    .filter(
      (item) =>
        item.id !== currentItem.id &&
        item.data.draft !== true,
    )
    .map((item) => {
      const candidateText = normalize(getPostText(item));

      const conceptScore = getConceptScore(
        currentText,
        candidateText,
      );

      const sharedWordScore = getSharedWordScore(
        currentItem,
        item,
      );

      const industryScore = getSharedIndustryScore(
        currentItem,
        item,
      );

      const score =
        conceptScore +
        sharedWordScore +
        industryScore;

      return {
        item,
        score,
        date: getDateValue(item.data.date),
      };
    })
    // Do not fill recommendation spaces with unrelated articles.
    .filter((result) => result.score >= 7)
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }

      return b.date - a.date;
    })
    .slice(0, 3)
    .map((result) => result.item);
};

export default similarItems;
