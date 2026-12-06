
// Sort articles by their original publication date, newest first.
// Missing or invalid dates are placed at the end.
export const sortByDate = (array: any[]) => {
  const getTimestamp = (value: unknown): number => {
    if (!value) return Number.NEGATIVE_INFINITY;

    const timestamp = new Date(value as string | Date).getTime();

    return Number.isFinite(timestamp)
      ? timestamp
      : Number.NEGATIVE_INFINITY;
  };

  return [...array].sort((a, b) => {
    const dateDifference =
      getTimestamp(b.data?.date) - getTimestamp(a.data?.date);

    return dateDifference;
  });
};

// Sort products by weight.
export const sortByWeight = (array: any[]) => {
  const withWeight = array.filter(
    (item: { data: { weight: any } }) => item.data.weight,
  );
  const withoutWeight = array.filter(
    (item: { data: { weight: any } }) => !item.data.weight,
  );
  const sortedWeightedArray = withWeight.sort(
    (a: { data: { weight: number } }, b: { data: { weight: number } }) =>
      a.data.weight - b.data.weight,
  );
  const sortedArray = [...new Set([...sortedWeightedArray, ...withoutWeight])];
  return sortedArray;
};
