import Image from "next/image";

/**
 * Logo klien (logo.jpg 150x150: wordmark huruf kecil di tengah, latar krem).
 * Ditampilkan sebagai potongan tengah agar wordmark terbaca di header.
 */
export function Logo({ height = 28, className }: { height?: number; className?: string }) {
  return (
    <Image
      src="/logo.jpg"
      alt="Sweet Stockroom"
      width={150}
      height={150}
      priority
      unoptimized
      className={className}
      style={{ width: Math.round(height * 5.4), height, objectFit: "cover", objectPosition: "center", mixBlendMode: "multiply" }}
    />
  );
}
