export type Role = "owner" | "admin" | "kasir";

export type Profile = {
  id: string;
  nama: string;
  email: string | null;
  role: Role;
  aktif: boolean;
  pin_hash?: string | null;
  access_role_id?: string | null;
};

/** Hak akses user. null = boleh semua (Owner, atau user tanpa peran khusus). */
/** Hak akses dari peran. null = tanpa batas (Owner). kasir = boleh membuka layar kasir. */
export type Access = { peran: string | null; menus: string[] | null; aksi: string[] | null; kasir: boolean };

export type StoreSettings = {
  id: number;
  nama_toko: string;
  logo_url: string | null;
  alamat: string | null;
  whatsapp: string | null;
  instagram: string | null;
  footer_struk: string | null;
  ukuran_kertas: "58" | "80";
  batas_diskon: number;
  shift_aktif: boolean;
  poin_aktif: boolean;
  /** Tiap belanja Rp X dapat 1 poin (0 = tidak dipakai) */
  poin_per_belanja: number;
  /** 1 poin bernilai Rp X saat ditukar */
  poin_nilai: number;
  /** Pembulatan total: kelipatan Rp (0 = mati); belum ada sebelum migrasi pembulatan */
  pembulatan?: number;
  pembulatan_mode?: "bawah" | "atas" | "terdekat";
  /** Masa berlaku poin dalam bulan (0 = tidak hangus) */
  poin_masa_berlaku?: number;
  /** Info Pembayaran di invoice; belum ada sebelum migrasi 20261223000001 */
  rekening_no?: string | null;
  rekening_nama?: string | null;
  rekening_bank?: string | null;
};

export type PaymentMethod = {
  id: string;
  nama: string;
  tipe: "tunai" | "qris" | "transfer" | "edc";
  info: string | null;
  gambar_url: string | null;
  urutan: number;
  aktif: boolean;
};

export type Category = { id: string; nama: string; aktif: boolean };
export type Brand = { id: string; nama: string; aktif: boolean };

export type Variant = {
  id: string;
  product_id: string;
  warna: string | null;
  ukuran: string | null;
  sku: string;
  barcode: string | null;
  kode_lama: string | null;
  sph: number | null;
  cyl: number | null;
  is_rx: boolean;
  harga_jual: number;
  stok: number;
  stok_min: number;
  aktif: boolean;
  variant_costs?: { harga_beli: number } | null;
};

export type Product = {
  id: string;
  nama: string;
  category_id: string | null;
  brand_id: string | null;
  material: string | null;
  bentuk: string | null;
  foto_url: string | null;
  tipe: "barang" | "jasa";
  lacak_stok: boolean;
  favorit: boolean;
  diskon_tipe: "persen" | "rupiah" | null;
  diskon_nilai: number;
  poin?: number;
  letak_rak: string | null;
  keterangan: string | null;
  lensa_indeks: string | null;
  lensa_jenis: string | null;
  aktif: boolean;
  categories?: { nama: string } | null;
  brands?: { nama: string } | null;
  product_variants?: Variant[];
};

export type Customer = { id: string; nama: string; whatsapp: string | null; catatan: string | null; poin?: number; alamat?: string | null };

export type Prescription = {
  id: string;
  customer_id: string;
  tanggal: string;
  sumber: "toko" | "dokter" | "kacamata_lama" | "lainnya";
  od_sph: number | null;
  od_cyl: number | null;
  od_axis: number | null;
  od_add: number | null;
  os_sph: number | null;
  os_cyl: number | null;
  os_axis: number | null;
  os_add: number | null;
  pd: number | null;
  catatan: string | null;
};

export type Voucher = {
  id: string;
  kode: string;
  nama: string;
  tipe: "persen" | "rupiah";
  nilai: number;
  kuota: number | null;
  terpakai: number;
  aktif: boolean;
};

export type Transaction = {
  id: string;
  no_nota: string;
  kasir_id: string;
  customer_id: string | null;
  subtotal: number;
  diskon_item: number;
  diskon_transaksi: number;
  diskon_voucher: number;
  total: number;
  dibayar: number;
  sisa: number;
  status_bayar: "lunas" | "belum_lunas";
  status: "selesai" | "batal";
  catatan: string | null;
  alasan_batal: string | null;
  dibatalkan_at: string | null;
  struk_token: string;
  created_at: string;
  customers?: { nama: string; whatsapp: string | null } | null;
  kasir?: { nama: string } | null;
  pembatal?: { nama: string } | null;
};

export const SUMBER_RESEP: Record<Prescription["sumber"], string> = {
  toko: "Periksa di toko",
  dokter: "Resep dokter",
  kacamata_lama: "Kacamata lama",
  lainnya: "Lainnya",
};

export const ORDER_STATUS: Record<string, string> = {
  diproses: "Diproses",
  siap: "Siap Diambil",
  selesai: "Selesai",
  batal: "Batal",
};
