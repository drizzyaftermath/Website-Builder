import type { Metadata, Viewport } from "next";
import { Fraunces } from "next/font/google";
import GingerJuice from "@/components/ginger/GingerJuice";

const serif = Fraunces({ subsets: ["latin"], variable: "--gj-serif", weight: ["400", "600", "800"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "Amy's Ginger Juice — Fresh ginger & hibiscus, made in small batches",
  description: "Homemade ginger and hibiscus juice, made fresh in small batches. Order for pickup or local delivery.",
  icons: { icon: "/ginger-juice/favicon.svg" },
  openGraph: {
    title: "Amy's Ginger Juice",
    description: "Homemade ginger and hibiscus juice, made fresh in small batches.",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#fff6e6" };

export default function Page() {
  return (
    <div className={serif.variable}>
      <GingerJuice />
    </div>
  );
}
