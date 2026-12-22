
import { slugify } from "@/lib/utils/textConverter";

type PostLike = {
  id: string;
  data: {
    title: string;
    meta_title?: string;
    description?: string;
  };
};

const SEO_OVERRIDES: Record<
  string,
  {
    meta_title: string;
    description: string;
  }
> = {
  "business-checking-account-fees": {
    meta_title:
      "Business Checking Account Fees Explained: Monthly Fees, Transaction Charges and Hidden Costs",
    description:
      "Understand business checking account fees, including monthly maintenance, transaction limits, cash deposit charges, wire transfers, overdrafts and ways to avoid unnecessary banking costs.",
  },

  "4-best-business-automation-software-for": {
    meta_title:
      "4 Best Business Automation Software for Small Businesses in 2027",
    description:
      "Compare four business automation platforms for small businesses in 2027: Zapier, Make, n8n and Microsoft Power Automate. Explore features, pricing, integrations and practical use cases.",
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
  return cleanPostTitle(post.data.title);
}

export function getPostSlug(post: PostLike): string {
  return SLUG_OVERRIDES[post.id] || post.id;
}

export function getPostSeo(post: PostLike) {
  const title = getPostTitle(post);
  const override = SEO_OVERRIDES[post.id];

  return {
    title,
    meta_title:
      override?.meta_title ||
      post.data.meta_title?.trim() ||
      title,
    description:
      override?.description ||
      post.data.description?.trim() ||
      "",
  };
}
