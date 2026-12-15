import type { Metadata } from "next";
import { PoinReport } from "../poin-report";

export const metadata: Metadata = { title: "Penukaran Poin" };

export default function PenukaranPoinPage() {
  return <PoinReport jenis="penukaran" />;
}
