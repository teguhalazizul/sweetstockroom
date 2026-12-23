import Image from "next/image";

/** Logo klien: simbol dan tulisan "sweet stockroom", 904x76, latar transparan. */
export function Logo({ height = 18, className }: { height?: number; className?: string }) {
  return (
    <Image
      src="/logo.png"
      alt="Sweet Stockroom"
      width={904}
      height={76}
      priority
      unoptimized
      className={className}
      style={{ height, width: Math.round((height * 904) / 76) }}
    />
  );
}
