import { requireThat } from "./stay.ts";

export function approvedPhotos(
  photo: unknown,
  gallery: unknown,
  origin?: string,
) {
  requireThat(
    typeof photo === "string" && Array.isArray(gallery) && gallery.length <= 3,
    422,
    "Use up to four photos",
  );
  if (!photo && !gallery.length) return [];
  const urls: unknown[] = [photo, ...gallery];
  requireThat(
    new Set(urls).size === urls.length,
    422,
    "Remove duplicate photos",
  );
  return urls.map((url) => {
    requireThat(
      typeof url === "string" &&
        url.length <= 350 &&
        origin &&
        url.startsWith(origin + "/") &&
        /^https:\/\/[a-z0-9.-]+\/[a-zA-Z0-9/_-]+\.(webp|jpg)$/.test(url) &&
        URL.canParse(url) &&
        new URL(url).origin === origin,
      422,
      "Use approved HTTPS images in JPG or WebP format",
    );
    return url;
  });
}

type Query = (
  sql: string,
  ...args: (string | number)[]
) => Promise<{ listing: string; url: string }[]>;
export async function replaceGallery(q: Query, id: string, photos: string[]) {
  await q("DELETE FROM listing_images WHERE listing=?", id);
  for (const [index, url] of photos.slice(1).entries()) {
    await q("INSERT INTO listing_images VALUES(?,?,?)", id, index + 1, url);
  }
}
