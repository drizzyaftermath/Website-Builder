import Showroom from "@/components/Showroom";
import { loadOutfits } from "@/lib/outfits";

export default function Page() {
  const outfits = loadOutfits();
  return <Showroom outfits={outfits} />;
}
