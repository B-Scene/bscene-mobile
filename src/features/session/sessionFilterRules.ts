export const getFilterParam = (value: string) => {
  if (value === "전체") return undefined;
  if (value.toLowerCase() === "etc.") return "etc";

  return value;
};

export function matchesFilterOption(value: string, filter: string) {
  return filter === "전체" || getFilterParam(value) === getFilterParam(filter);
}
