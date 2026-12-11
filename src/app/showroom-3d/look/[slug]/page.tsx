import type { Metadata, Viewport } from "next";
import Showroom3D from "@/components/showroom3d/Showroom3D";
import { loadOutfits } from "@/lib/outfits";

export const dynamicParams = false;
export const viewport: Viewport = { themeColor: "#050505" };

export function generateStaticParams() {
  return loadOutfits().map((o) => ({ slug: o.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const o = loadOutfits().find((x) => x.slug === slug);
  if (!o) return {};
  const title = `${o.name} · Choppers.LostFiles 3D`;
  const image = { url: `/og/${o.slug}.jpg`, width: 1200, height: 630 };
  return {
    title,
    description: o.tagline || undefined,
    openGraph: { title, description: o.tagline || undefined, images: [image], type: "website" },
    twitter: { card: "summary_large_image", title, images: [image.url] },
  };
}

export default async function LookPage3D({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Showroom3D outfits={loadOutfits()} initialSlug={slug} />;
}
