import type { Metadata } from "next";
import Showroom from "@/components/Showroom";
import { loadOutfits } from "@/lib/outfits";

export const dynamicParams = false;

export function generateStaticParams() {
  return loadOutfits().map((o) => ({ slug: o.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const o = loadOutfits().find((x) => x.slug === slug);
  if (!o) return {};
  const title = `${o.name} · Choppers.LostFiles`;
  const image = { url: `/og/${o.slug}.jpg`, width: 1200, height: 630 };
  return {
    title,
    description: o.tagline || undefined,
    openGraph: { title, description: o.tagline || undefined, images: [image], type: "website" },
    twitter: { card: "summary_large_image", title, images: [image.url] },
  };
}

export default async function LookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Showroom outfits={loadOutfits()} initialSlug={slug} />;
}
