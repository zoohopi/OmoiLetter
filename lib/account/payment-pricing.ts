export const COVER_PRICES = { hardcover: 49000, softcover: 29000 } as const;
export type Binding = keyof typeof COVER_PRICES;

export function priceBook(binding: Binding, pages: { photoId: string }[]) {
  return pricePhotoPages(binding, pages.filter(page => Boolean(page.photoId)).length);
}

export function pricePhotoPages(binding: Binding, photoPages: number) {
  const coverPrice = COVER_PRICES[binding];
  const extraPrice = Math.ceil(Math.max(0, photoPages - 30) / 10) * 5000;
  const shipping = 3000;
  return { photoPages, coverPrice, extraPrice, shipping, total: coverPrice + extraPrice + shipping };
}
