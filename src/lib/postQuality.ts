
import { slugify } from "@/lib/utils/textConverter";

type PostLike = {
  id: string;
  data: {
    title: string;
    meta_title?: string;
    description?: string;
  };
};

const TITLE_OVERRIDES: Record<string, string> = {
  "best-checking-accounts-with-no-monthly":
    "Best Checking Accounts With No Monthly Fees",
};

const SEO_OVERRIDES: Record<
  string,
  {
    meta_title: string;
    description: string;
  }
> = {
  "business-checking-account-fees": {
    meta_title: "Business Checking Account Fees and Costs Explained",
    description:
      "Understand business checking account fees, including monthly maintenance, transaction limits, cash deposit charges, wire transfers, overdrafts and ways to avoid unnecessary banking costs.",
  },

  "4-best-business-automation-software-for": {
    meta_title: "Best Business Automation Software for Small Businesses",
    description:
      "Compare business automation platforms for small businesses, including Zapier, Make, n8n and Microsoft Power Automate. Explore features, integrations and practical use cases.",
  },

  "best-checking-accounts-with-no-monthly": {
    meta_title: "Best Checking Accounts With No Monthly Fees",
    description:
      "Compare checking accounts with no monthly maintenance fees, including Capital One 360, Ally, SoFi and Axos. Review ATM access, overdrafts, cash deposits and account requirements.",
  },
};

const SLUG_OVERRIDES: Record<string, string> = {
  "4-best-business-automation-software-for":
    "best-business-automation-software-small-businesses-2027",
};

export function cleanPostTitle(title: string): string {
  return title.trim().replace(/[.!?]+$/, "");
}

export function getPostTitle(post: PostLike): string {
  return TITLE_OVERRIDES[post.id] || cleanPostTitle(post.data.title);
}

export function getPostSlug(post: PostLike): string {
  return SLUG_OVERRIDES[post.id] || post.id;
}

function shortenMetaTitle(value: string, maximum = 60): string {
  const cleaned = value.replace(/\s+/g, " ").trim();

  if (cleaned.length <= maximum) return cleaned;

  const shortened = cleaned.slice(0, maximum + 1);
  const lastSpace = shortened.lastIndexOf(" ");

  return shortened
    .slice(0, lastSpace > 0 ? lastSpace : maximum)
    .replace(/[\s|,:;–—-]+$/, "")
    .trim();
}

export function getPostSeo(post: PostLike) {
  const title = getPostTitle(post);
  const override = SEO_OVERRIDES[post.id];

  const requestedMetaTitle =
    override?.meta_title ||
    post.data.meta_title?.trim() ||
    title;

  return {
    title,
    meta_title: shortenMetaTitle(requestedMetaTitle),
    description:
      override?.description ||
      post.data.description?.trim() ||
      "",
  };
}
