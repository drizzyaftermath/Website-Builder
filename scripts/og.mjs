// Builds link-preview images (public/og/*.jpg) for every look before each build.
// Runs automatically via the "prebuild" script, so new outfits get one for free.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.join(process.cwd(), "public", "outfits");
const OUT = path.join(process.cwd(), "public", "og");
const W = 1200, H = 630, BG = { r: 244, g: 243, b: 240, alpha: 1 };

fs.mkdirSync(OUT, { recursive: true });
const folders = fs.readdirSync(ROOT, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !/^[_.]/.test(d.name)).map((d) => d.name).sort();

async function fit(file, w, h) {
  return sharp(file).resize(w, h, { fit: "inside" }).png().toBuffer({ resolveWithObject: true });
}

const heroes = [];
for (const folder of folders) {
  const jf = path.join(ROOT, folder, "outfit.json");
  if (!fs.existsSync(jf)) continue;
  const data = JSON.parse(fs.readFileSync(jf, "utf8"));
  const slug = folder.replace(/^\d+[-_]/, "");
  const hero = path.join(ROOT, folder, data.hero);
  heroes.push(hero);
  const { data: buf, info } = await fit(hero, 860, 540);
  await sharp({ create: { width: W, height: H, channels: 4, background: BG } })
    .composite([{ input: buf, left: Math.round((W - info.width) / 2), top: Math.round((H - info.height) / 2) }])
    .jpeg({ quality: 84 }).toFile(path.join(OUT, `${slug}.jpg`));
}

// Home card: three pieces side by side.
const pick = heroes.slice(0, 3);
const layers = [];
for (let i = 0; i < pick.length; i++) {
  const { data: buf, info } = await fit(pick[i], 360, 470);
  layers.push({ input: buf, left: Math.round(40 + i * 380 + (360 - info.width) / 2), top: Math.round((H - info.height) / 2) });
}
await sharp({ create: { width: W, height: H, channels: 4, background: BG } })
  .composite(layers).jpeg({ quality: 84 }).toFile(path.join(OUT, "home.jpg"));
console.log(`[og] wrote ${heroes.length + 1} preview images`);
