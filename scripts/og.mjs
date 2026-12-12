// Builds link-preview images (public/og/*.jpg) for every look before each build.
// Runs automatically via the "prebuild" script, so new outfits get one for free.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const OUT = path.join(process.cwd(), "public", "og");
const W = 1200, H = 630, BG = { r: 244, g: 243, b: 240, alpha: 1 };

async function fit(file, w, h) {
  return sharp(file).resize(w, h, { fit: "inside" }).png().toBuffer({ resolveWithObject: true });
}

// The classic showroom reads public/outfits; Showroom 3D has its own lineup in public/outfits-3d.
async function build(dir, outDir, homeName, bg) {
  const ROOT = path.join(process.cwd(), "public", dir);
  if (!fs.existsSync(ROOT)) return 0;
  fs.mkdirSync(outDir, { recursive: true });
  const folders = fs.readdirSync(ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !/^[_.]/.test(d.name)).map((d) => d.name).sort();
  const heroes = [];
  for (const folder of folders) {
    const jf = path.join(ROOT, folder, "outfit.json");
    if (!fs.existsSync(jf)) continue;
    const data = JSON.parse(fs.readFileSync(jf, "utf8"));
    const slug = folder.replace(/^\d+[-_]/, "");
    const hero = path.join(ROOT, folder, data.hero);
    heroes.push(hero);
    const { data: buf, info } = await fit(hero, 860, 540);
    await sharp({ create: { width: W, height: H, channels: 4, background: bg } })
      .composite([{ input: buf, left: Math.round((W - info.width) / 2), top: Math.round((H - info.height) / 2) }])
      .jpeg({ quality: 84 }).toFile(path.join(outDir, `${slug}.jpg`));
  }
  // Home card: three pieces side by side.
  const layers = [];
  const pick = heroes.slice(0, 3);
  for (let i = 0; i < pick.length; i++) {
    const { data: buf, info } = await fit(pick[i], 360, 470);
    layers.push({ input: buf, left: Math.round(40 + i * 380 + (360 - info.width) / 2), top: Math.round((H - info.height) / 2) });
  }
  await sharp({ create: { width: W, height: H, channels: 4, background: bg } })
    .composite(layers).jpeg({ quality: 84 }).toFile(path.join(OUT, homeName));
  return heroes.length + 1;
}

const n = (await build("outfits", OUT, "home.jpg", BG))
  + (await build("outfits-3d", path.join(OUT, "3d"), "home-3d.jpg", { r: 10, g: 10, b: 12, alpha: 1 }));
console.log(`[og] wrote ${n} preview images`);
