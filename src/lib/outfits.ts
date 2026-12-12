import fs from "node:fs";
import path from "node:path";

/**
 * Outfits are loaded from folders in /public/outfits at build time.
 *
 * To add an outfit: create a folder like public/outfits/06-my-look/,
 * drop the images in it, and add an outfit.json. That's it.
 * Folders are shown in name order, so the number prefix sets the order.
 * See README.md for the outfit.json format.
 */

export type OutfitJson = {
  name: string;
  tagline?: string;
  /** Optional filter tab, e.g. "Jackets", "Tees", "Looks". */
  category?: string;
  /** Main image shown in the lineup (a file in the same folder). */
  hero: string;
  /** Optional back view of the hero garment. */
  heroBack?: string;
  /** Optional label for the hero side, e.g. "Red" on a reversible jacket. */
  side?: string;
  /** Optional reverse side of a reversible garment. */
  reverse?: { side: string; hero: string; heroBack?: string };
  /** The pieces that make up the look. */
  pieces?: { name: string; image: string }[];
};

export type Side = { label?: string; front: string; back?: string };

export type Outfit = {
  slug: string;
  index: number;
  name: string;
  tagline: string;
  category?: string;
  sides: Side[];
  pieces: { name: string; image: string }[];
};

/**
 * @param dir Folder inside /public to read. The classic showroom uses "outfits";
 *            Showroom 3D has its own lineup in "outfits-3d".
 */
export function loadOutfits(dir = "outfits"): Outfit[] {
  const ROOT = path.join(process.cwd(), "public", dir);
  if (!fs.existsSync(ROOT)) return [];
  const folders = fs
    .readdirSync(ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("_") && !d.name.startsWith("."))
    .map((d) => d.name)
    .sort();

  const outfits: Outfit[] = [];
  for (const folder of folders) {
    const file = path.join(ROOT, folder, "outfit.json");
    if (!fs.existsSync(file)) {
      console.warn(`[${dir}] Skipping "${folder}": no outfit.json`);
      continue;
    }
    let data: OutfitJson;
    try {
      data = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (e) {
      throw new Error(`[${dir}] ${folder}/outfit.json is not valid JSON: ${(e as Error).message}`);
    }
    const url = (f: string) => `/${dir}/${folder}/${f}`;
    const check = (f: string | undefined) => {
      if (f && !fs.existsSync(path.join(ROOT, folder, f))) {
        throw new Error(`[${dir}] ${folder}/outfit.json points to "${f}", but that file is missing`);
      }
    };
    if (!data.name || !data.hero) {
      throw new Error(`[${dir}] ${folder}/outfit.json needs at least "name" and "hero"`);
    }
    check(data.hero);
    check(data.heroBack);
    check(data.reverse?.hero);
    check(data.reverse?.heroBack);
    data.pieces?.forEach((p) => check(p.image));

    const sides: Side[] = [
      { label: data.side, front: url(data.hero), back: data.heroBack ? url(data.heroBack) : undefined },
    ];
    if (data.reverse) {
      sides.push({
        label: data.reverse.side,
        front: url(data.reverse.hero),
        back: data.reverse.heroBack ? url(data.reverse.heroBack) : undefined,
      });
    }

    outfits.push({
      slug: folder.replace(/^\d+[-_]/, ""),
      index: outfits.length + 1,
      name: data.name,
      tagline: data.tagline ?? "",
      category: data.category?.trim() || undefined,
      sides,
      pieces: (data.pieces ?? []).map((p) => ({ name: p.name, image: url(p.image) })),
    });
  }
  return outfits;
}

export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";
