import QRCode from "qrcode";

/**
 * QR code sebagai SVG. Pola modul dihitung langsung oleh library qrcode tanpa DOM,
 * jadi aman dipakai di Server Component (struk, invoice) maupun di client.
 */
export function QrCode({ value, caption, className }: { value: string; caption?: string; className?: string }) {
  let size = 0;
  let data: ArrayLike<number> = [];
  try {
    const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
    size = qr.modules.size;
    data = qr.modules.data;
  } catch {
    return null;
  }
  // Gabungkan modul hitam berurutan dalam satu baris menjadi satu persegi panjang
  const rects: { x: number; y: number; w: number }[] = [];
  for (let y = 0; y < size; y++) {
    let x = 0;
    while (x < size) {
      if (!data[y * size + x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < size && data[y * size + x]) x++;
      rects.push({ x: start, y, w: x - start });
    }
  }
  const pad = 2;
  const box = size + pad * 2;
  return (
    <figure className={className}>
      <svg viewBox={`0 0 ${box} ${box}`} role="img" aria-label={caption ? `QR ${caption}` : "QR code"} className="block aspect-square w-full" shapeRendering="crispEdges">
        <rect width={box} height={box} fill="#fff" />
        {rects.map((r) => (
          <rect key={`${r.x}-${r.y}`} x={r.x + pad} y={r.y + pad} width={r.w} height={1} fill="#000" />
        ))}
      </svg>
      {caption ? <figcaption className="num mt-0.5 text-center text-[11px] tracking-wider">{caption}</figcaption> : null}
    </figure>
  );
}
