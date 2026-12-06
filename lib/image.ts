import { supabaseBrowser } from "@/lib/supabase/client";

/** Perkecil gambar di browser sampai <= maxBytes (default 200 KB), keluaran WebP. */
export async function compressImage(file: File, maxBytes = 200 * 1024, maxSide = 900): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("File harus berupa gambar (JPG, PNG, atau WebP).");
  const bmp = await createImageBitmap(file);
  let side = maxSide;
  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Browser tidak mendukung pengolahan gambar.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    for (const q of [0.85, 0.75, 0.6, 0.45]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", q));
      if (blob && blob.size <= maxBytes) return blob;
    }
    side = Math.round(side * 0.75);
  }
  throw new Error("Gambar terlalu besar dan tidak bisa diperkecil sampai 200 KB.");
}

/** Unggah ke bucket product-photos, kembalikan URL publik. */
export async function uploadPhoto(file: File, folder: string) {
  const blob = await compressImage(file);
  const path = `${folder}/${Date.now()}.webp`;
  const sb = supabaseBrowser();
  const { error } = await sb.storage.from("product-photos").upload(path, blob, { contentType: "image/webp", upsert: true });
  if (error) throw error;
  return sb.storage.from("product-photos").getPublicUrl(path).data.publicUrl;
}
