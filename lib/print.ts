"use client";

/** Cetak struk lewat iframe tersembunyi agar kasir tidak berpindah halaman (KSR-15) */
export function printReceipt(token: string) {
  printInFrame(`/struk/${token}?print=1`);
}

/** Struk contoh untuk mengecek printer; ukuran mengikuti printer yang dites */
export function printTest(printerId: string) {
  printInFrame(`/struk/tes?p=${encodeURIComponent(printerId)}`);
}

function printInFrame(src: string) {
  const old = document.getElementById("receipt-print-frame");
  old?.remove();
  const frame = document.createElement("iframe");
  frame.id = "receipt-print-frame";
  frame.title = "Cetak struk";
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  frame.src = src;
  document.body.appendChild(frame);
}

export function receiptUrl(token: string) {
  return `${window.location.origin}/struk/${token}`;
}

/** Link invoice A4: tujuan QR code di struk dan detail transaksi */
export function invoiceUrl(token: string) {
  return `${window.location.origin}/struk/${token}/invoice`;
}

export function waShareUrl(token: string, noNota: string, whatsapp?: string | null) {
  const text = `Terima kasih telah berbelanja di Sweet Stockroom. Struk ${noNota}: ${receiptUrl(token)}`;
  return `https://wa.me/${whatsapp ?? ""}?text=${encodeURIComponent(text)}`;
}
