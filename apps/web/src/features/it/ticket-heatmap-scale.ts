export const heatmapRanges = ['0', '1–2', '3–5', '6–9', '10+'];

export function heatmapLevel(count: number) {
  if (count === 0) return 0;
  if (count <= 2) return 1;
  if (count <= 5) return 2;
  return count <= 9 ? 3 : 4;
}
