import type { CategoryOption } from './types';

export function categoryPath(
  categories: CategoryOption[],
  id: string | null,
): CategoryOption[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const path: CategoryOption[] = [];
  const seen = new Set<string>();
  let current = id;
  while (current && byId.has(current) && !seen.has(current)) {
    seen.add(current);
    const category = byId.get(current)!;
    path.unshift(category);
    current = category.parentId;
  }
  return path;
}
