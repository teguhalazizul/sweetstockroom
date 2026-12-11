import type { Metadata } from "next";
import { LabaKotor } from "./laba-kotor";

export const metadata: Metadata = { title: "Laba Kotor" };

export default function LabaKotorPage() {
  return <LabaKotor />;
}
