# Choppers.LostFiles — Showroom (concept)

An interactive streetwear showroom: a lineup of angled garments, a focus view with a giant look number, a red/leopard flip for the reversible jacket, front/back views, and "the look" pieces.

**Concept only.** There is no store, cart or checkout behind it. Nav links are placeholders.

- Next.js (static export) + TypeScript + plain CSS. No 3D library, no animation library.
- Keyboard: ← / → to browse, Enter to open, Esc to go back, F to flip side, B for back view.
- Touch: swipe left/right. Click a side garment to bring it forward; click the front one to open it.
- Respects "reduced motion" settings.
- Every look has its own link (`/look/<folder-name-without-number>/`) with a Share button and a link-preview image.
  Preview images are made automatically from each hero image when the site builds.
- Tap the piece in the focus view to zoom (Z key). Sound is off by default; the toggle sits in the header.

## Showroom 3D

A second showroom lives at `/showroom-3d/`: a dark walk-in gallery built with three.js. It has its own lineup in `public/outfits-3d/`
(same folder and `outfit.json` format as `public/outfits/`, so the two showrooms can carry different pieces).
The numbers on those folders are deliberately mixed so brands and garment types alternate around the room.
Garments hang on rails under their own spotlights. Click (or tap) one to pull it off the rail, then drag it to spin it and see the back.
Pieces with a `reverse` side get a side switch, and every piece has its own link at `/showroom-3d/look/<slug>/`.
Keyboard: ← / → to browse, Esc to go back, F to flip side, B for back view, Z to zoom. The code is in `src/components/showroom3d/`.
If a piece has no `heroBack` photo, the 3D back shows a darker mirrored copy of the front.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # outputs a static site to /out
```

## Add an outfit (the easy part)

1. Make a folder in `public/outfits/`. The number at the front sets the order:
   `public/outfits/15-my-new-look/`
2. Drop in your images. **Use cut-out PNG or WebP images with a transparent background.**
   Free ways to cut out a photo: right-click an image in macOS Finder → Quick Actions → Remove Background,
   [remove.bg](https://www.remove.bg), Photoroom, or `tools/cutout.py` in this repo.
3. Add an `outfit.json` in the folder:

```json
{
  "name": "My New Look",
  "category": "Jackets",
  "tagline": "One line about it.",
  "hero": "jacket.webp"
}
```

That's the minimum. Everything else is optional:

```json
{
  "name": "96 Reversible Track Jacket",
  "tagline": "Reversible track jacket.",
  "hero": "red-front.webp",
  "heroBack": "red-back.webp",
  "side": "Red",
  "reverse": { "side": "Leopard", "hero": "leopard-front.webp", "heroBack": "leopard-back.webp" },
  "pieces": [
    { "name": "96 track jacket", "image": "jacket.webp" },
    { "name": "Pleated khaki", "image": "trousers.webp" }
  ]
}
```

| Field | What it does |
| --- | --- |
| `hero` | Main image in the lineup (required) |
| `category` | Puts it under a filter tab (Jackets, Tees, Looks…). New names make new tabs |
| `heroBack` | Adds a Front/Back toggle |
| `side` + `reverse` | Adds a side flip, like Red/Leopard |
| `pieces` | Shows "the look" thumbnails in the focus view |

To remove an outfit, delete its folder (or rename it to start with `_` to hide it).
If a file name in `outfit.json` is wrong, the build stops and tells you which one.

## Host it for free

The site builds to plain files, so any static host works:

- **Vercel** (easiest): import the GitHub repo at vercel.com/new. Hobby plan is free for non-commercial use.
- **Netlify** or **Cloudflare Pages**: build command `npm run build`, output folder `out`.

## Where things live

- `public/outfits/` — one folder per outfit
- `src/lib/outfits.ts` — reads the outfit folders at build time
- `src/components/Showroom.tsx` — lineup, focus view, flip, keyboard and swipe
- `src/app/globals.css` — all styling (colors and sizes are at the top)
