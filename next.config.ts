import type { NextConfig } from "next";

// Static export: the whole site builds to plain files in /out,
// so it can be hosted for free on Vercel, Netlify, Cloudflare Pages or GitHub Pages.
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
};

export default nextConfig;
