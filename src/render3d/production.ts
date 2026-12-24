/** Whether the last unit was finished: hardly any time was left, and now there is none or that of the next one. */
export function ended(before: number, now: number, almost: number): boolean {
  return before > 0 && before <= almost && (now === 0 || now > before);
}
