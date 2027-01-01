/** German labels for non-negative item counts. */
export function germanCount(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}
