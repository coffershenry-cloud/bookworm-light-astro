
type PostLike = {
  id: string;
  data: {
    title?: string;
    categories?: string[];
    tags?: string[];
    date?: Date | string;
    draft?: boolean;
  };
};

const ignoredWords = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "your",
  "what",
  "when",
  "where",
  "does",
  "best",
  "small",
  "business",
  "businesses",
  "guide",
  "how",
  "much",
  "are",
  "can",
  "you",
  "its",
  "into",
  "their",
  "about",
  "cost",
  "costs",
]);

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !ignoredWords.has(word));

const similarItems = <T extends PostLike>(
  currentItem: T,
  allItems: T[],
): T[] => {
  const currentCategories = currentItem.data.categories ?? [];
  const currentTags = currentItem.data.tags ?? [];
  const currentTitleWords = new Set(
    normalize(currentItem.data.title ?? ""),
  );

  return allItems
    .filter(
      (item) =>
        item.id !== currentItem.id &&
        item.data.draft !== true,
    )
    .map((item) => {
      const itemTags = item.data.tags ?? [];
      const itemCategories = item.data.categories ?? [];

      const sharedTags = currentTags.filter(
        (tag) =>
          !currentCategories.includes(tag) &&
          itemTags.includes(tag) &&
          !itemCategories.includes(tag),
      ).length;

      const sharedCategories = currentCategories.filter(
        (category) => itemCategories.includes(category),
      ).length;

      const itemTitleWords = normalize(item.data.title ?? "");

      const sharedTitleWords = itemTitleWords.filter(
        (word) => currentTitleWords.has(word),
      ).length;

      const score =
        sharedTags * 4 +
        sharedCategories * 2 +
        sharedTitleWords;

      const date = item.data.date
        ? new Date(item.data.date).getTime()
        : 0;

      return {
        item,
        score,
        date: Number.isNaN(date) ? 0 : date,
      };
    })
    .filter((result) => result.score > 0)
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
