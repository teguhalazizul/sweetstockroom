import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { OrdersBoard } from "@/components/trx/orders-board";

export const metadata: Metadata = { title: "Pesanan kacamata" };

export default async function PesananKasirPage() {
  const p = await requireRole(["owner", "admin", "kasir"]);
  return (
    <main className="w-full p-3 sm:p-4">
      <h1 className="mb-3 text-lg font-semibold">Pesanan kacamata</h1>
      <OrdersBoard canCancel={p.role !== "kasir"} pelunasanHref="/kasir/pelunasan" />
    </main>
  );
}
