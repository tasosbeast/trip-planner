/** Ordered so neighbouring days contrast. All are readable behind white text. */
export const DAY_COLORS = [
  '#D03A2B', '#1667B7', '#1B7F4B', '#7B45B5', '#A35D00', '#BE2675', '#007C85', '#5B6B1F',
] as const

export function dayColor(index: number): string {
  return DAY_COLORS[index % DAY_COLORS.length] ?? DAY_COLORS[0]
}
