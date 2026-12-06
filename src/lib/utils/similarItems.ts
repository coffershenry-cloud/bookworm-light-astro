type PostLike = {
  id?: string;
  slug?: string;
  data: {
    categories?: string[];
    tags?: string[];
    date?: Date | string;
  };
};

const similarItems = <T extends PostLike>(
  currentItem: T,
  allItems: T[],
  currentSlug: string,
): T[] => {
  const currentCategories = currentItem.data.categories ?? [];
  const currentTags = currentItem.data.tags ?? [];

  return allItems
    .filter((item) => {
      return (
        item.slug !== currentSlug &&
        item.id !== currentSlug &&
        item.slug !== currentItem.slug &&
        item.id !== currentItem.id
      );
    })
    .map((item) => {
      const sharedTags = currentTags.filter((tag) =>
        (item.data.tags ?? []).includes(tag),
      ).length;

      const sharedCategories = currentCategories.filter((category) =>
        (item.data.categories ?? []).includes(category),
      ).length;

      return {
        item,
        score: sharedTags * 3 + sharedCategories,
      };
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;

      const dateA = a.item.data.date
        ? new Date(a.item.data.date).getTime()
        : 0;

      const dateB = b.item.data.date
        ? new Date(b.item.data.date).getTime()
        : 0;

      return dateB - dateA;
    })
    .map((result) => result.item);
};

export default similarItems;
