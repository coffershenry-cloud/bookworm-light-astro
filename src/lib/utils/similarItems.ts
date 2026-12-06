type PostLike = {
  id?: string;
  slug?: string;
  data: {
    categories?: string[];
    tags?: string[];
    date?: Date | string;
  };
};

const similarItems = (
  currentItem: PostLike,
  allItems: PostLike[],
  currentSlug: string,
) => {
  const currentCategories = currentItem.data.categories ?? [];
  const currentTags = currentItem.data.tags ?? [];

  const recommendations = allItems
    .filter((item) => {
      const isCurrentPost =
        item.slug === currentSlug ||
        item.id === currentSlug ||
        item.slug === currentItem.slug ||
        item.id === currentItem.id;

      return !isCurrentPost;
    })
    .map((item) => {
      const itemCategories = item.data.categories ?? [];
      const itemTags = item.data.tags ?? [];

      const sharedTags = currentTags.filter((tag) =>
        itemTags.includes(tag),
      ).length;

      const sharedCategories = currentCategories.filter((category) =>
        itemCategories.includes(category),
      ).length;

      return {
        item,
        score: sharedTags * 3 + sharedCategories,
      };
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }

      const dateA = a.item.data.date
        ? new Date(a.item.data.date).getTime()
        : 0;

      const dateB = b.item.data.date
        ? new Date(b.item.data.date).getTime()
        : 0;

      return dateB - dateA;
    });

  return recommendations.map((result) => result.item);
};

export default similarItems;
