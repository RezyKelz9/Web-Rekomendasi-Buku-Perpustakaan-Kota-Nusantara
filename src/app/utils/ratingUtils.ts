export const NO_RATING_LABEL = "Belum ada rating";

export function hasBookRating(rating: number): boolean {
  return Number(rating) > 0;
}

export function formatBookRating(rating: number): string {
  return hasBookRating(rating) ? String(rating) : NO_RATING_LABEL;
}
