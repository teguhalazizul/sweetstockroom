import JsBarcode from "jsbarcode";

/**
 * Barcode Code128 sebagai SVG. JsBarcode diberi objek kosong, jadi hanya menghitung pola
 * garis tanpa DOM; aman dipakai di Server Component (struk, invoice) maupun di client.
 */
export function Barcode({ value, height = 40, className }: { value: string; height?: number; className?: string }) {
  const out: { encodings?: { data: string }[] } = {};
  try {
    JsBarcode(out, value, { format: "CODE128", displayValue: false });
  } catch {
    return null;
  }
  const bits = (out.encodings ?? []).map((e) => e.data).join("");
  if (!bits) return null;
  // Gabungkan garis hitam berurutan menjadi satu persegi panjang
  const bars: { x: number; w: number }[] = [];
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] !== "1") continue;
    const last = bars[bars.length - 1];
    if (last && last.x + last.w === i) last.w++;
    else bars.push({ x: i, w: 1 });
  }
  return (
    <figure className={className}>
      <svg viewBox={`0 0 ${bits.length} ${height}`} preserveAspectRatio="none" role="img" aria-label={`Barcode ${value}`} className="block h-10 w-full">
        {bars.map((b) => (
          <rect key={b.x} x={b.x} y={0} width={b.w} height={height} fill="#000" />
        ))}
      </svg>
      <figcaption className="num mt-0.5 text-center text-[11px] tracking-wider">{value}</figcaption>
    </figure>
  );
}
