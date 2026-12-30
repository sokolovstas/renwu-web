export function dateValue(date: string): string | null {
  // Go serializes a missing time as 0001-01-01T00:00:00Z.
  return date && Date.parse(date) >= 0 ? date : null;
}
