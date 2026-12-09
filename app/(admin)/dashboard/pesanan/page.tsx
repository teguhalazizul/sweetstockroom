import type { Metadata } from "next";
import { OrdersBoard } from "@/components/trx/orders-board";
import { Shell, PageHead } from "@/components/dash/page-head";

export const metadata: Metadata = { title: "Pesanan" };

export default function PesananPage() {
  return (
    <Shell>
      <PageHead title="Pesanan Kacamata" desc="Pesanan dari transaksi kasir. Geser status sesuai progres lab." />
      <OrdersBoard canCancel pelunasanHref="/kasir/pelunasan" />
    </Shell>
  );
}
