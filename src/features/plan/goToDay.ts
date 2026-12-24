/** Shows a day at the top of the plan, and continues from there with the keyboard. After the last day come the ideas. */
export function goToDay(panel: HTMLElement, index: number) {
  const day = panel.querySelectorAll('.day')[index]
  day?.scrollIntoView?.({ block: 'start' })
  day?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
}
