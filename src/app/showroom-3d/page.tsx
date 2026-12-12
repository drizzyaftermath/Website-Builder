import type { Metadata, Viewport } from "next";
import Showroom3D from "@/components/showroom3d/Showroom3D";
import { loadOutfits } from "@/lib/outfits";

export const metadata: Metadata = {
  title: "Choppers.LostFiles — Showroom 3D",
  description: "Walk into the lost files. A 3D concept showroom.",
  openGraph: {
    title: "Choppers.LostFiles — Showroom 3D",
    description: "Walk into the lost files.",
    images: [{ url: "/og/home-3d.jpg", width: 1200, height: 630 }],
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#050505" };

export default function Page() {
  return <Showroom3D outfits={loadOutfits("outfits-3d")} />;
}
