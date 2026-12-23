/** Ordered so neighbouring days contrast. All are bright enough for the dark panel. */
export const DAY_COLORS = [
  '#FF7A85', '#4CC3FF', '#3DE0A8', '#B79BFF', '#FFBE5C', '#FF86D3', '#C9E265', '#5FE3EA',
] as const

export function dayColor(index: number): string {
  return DAY_COLORS[index % DAY_COLORS.length] ?? DAY_COLORS[0]
}
