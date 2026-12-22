/**
 * Template Excel impor stok: baris 1 judul kolom, baris 2 petunjuk, warna membedakan kolom yang diisi.
 * SheetJS tidak bisa menulis warna, jadi isi file disusun sendiri dan hanya dikemas (zip) lewat SheetJS.
 */
export type BarisTemplate = { alasan?: string; nama: string; kode: string; stok: number | string; tambah?: number | string; harga?: number | string };

const KOLOM = [
  { key: "alasan", judul: "Alasan Gagal", lebar: 42, isi: false, petunjuk: "Perbaiki sesuai pesan di kolom ini, lalu import lagi file ini. Kolom ini tidak perlu dihapus." },
  { key: "nama", judul: "Nama Barang", lebar: 36, isi: false, petunjuk: "Jangan diubah. Hanya untuk membantu mengenali barang." },
  { key: "kode", judul: "Kode Barang", lebar: 24, isi: false, petunjuk: "Jangan diubah dan jangan dikosongkan." },
  { key: "stok", judul: "Stok Sekarang", lebar: 20, isi: false, petunjuk: "Jangan diubah. Stok saat file ini dibuat." },
  { key: "tambah", judul: "Stok Tambahan", lebar: 40, isi: true, petunjuk: "ISI DI SINI. Menambah 5 barang: tulis 5. Mengurangi 5 barang: tulis -5. Kosongkan bila stok tidak berubah." },
  { key: "harga", judul: "Harga Beli", lebar: 40, isi: true, petunjuk: "Boleh dikosongkan bila harga beli tetap. Hanya dipakai saat stok bertambah. Tulis angka saja, contoh: 120000." },
] as const;

// Nomor gaya sesuai urutan cellXfs di STYLES
const GAYA = { judul: 1, judulIsi: 2, petunjuk: 3, petunjukIsi: 4, data: 5, dataIsi: 6, alasan: 7 };
const garis = `<border><left style="thin"><color rgb="FFD1D5DB"/></left><right style="thin"><color rgb="FFD1D5DB"/></right><top style="thin"><color rgb="FFD1D5DB"/></top><bottom style="thin"><color rgb="FFD1D5DB"/></bottom><diagonal/></border>`;
const fill = (rgb: string) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
const font = (rgb: string, tebal = false) => `<font>${tebal ? "<b/>" : ""}<sz val="11"/><color rgb="FF${rgb}"/><name val="Arial"/></font>`;
const xf = (f: number, i: number, rata: string) => `<xf numFmtId="0" fontId="${f}" fillId="${i}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment ${rata}/></xf>`;
const tengah = `horizontal="center" vertical="center" wrapText="1"`;
const XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;
const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const STYLES = `${XML}<styleSheet xmlns="${NS}"><fonts count="5">${font("111827")}${font("111827", true)}${font("C00000", true)}${font("374151")}${font("B3261E")}</fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("E5E7EB")}${fill("F9D5D5")}${fill("FFF2CC")}${fill("FFFBEB")}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${garis}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(1, 2, tengah)}${xf(2, 2, tengah)}${xf(3, 3, tengah)}${xf(1, 4, tengah)}${xf(0, 0, `vertical="center"`)}${xf(0, 5, `vertical="center"`)}${xf(4, 0, `vertical="center" wrapText="1"`)}</cellXfs></styleSheet>`;

const esc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/** denganAlasan: tambahkan kolom Alasan Gagal di depan (file baris yang gagal) */
export async function buatTemplateStok(rows: BarisTemplate[], denganAlasan = false): Promise<Uint8Array<ArrayBuffer>> {
  const { CFB } = await import("xlsx");
  const kolom = KOLOM.filter((k) => denganAlasan || k.key !== "alasan");
  const huruf = (i: number) => String.fromCharCode(65 + i);
  const sel = (ref: string, gaya: number, v: number | string | undefined) => {
    if (v === undefined || v === "") return `<c r="${ref}" s="${gaya}"/>`;
    if (typeof v === "number") return `<c r="${ref}" s="${gaya}"><v>${v}</v></c>`;
    return `<c r="${ref}" s="${gaya}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  };
  const baris = (n: number, tinggi: number | null, isi: string) => `<row r="${n}"${tinggi ? ` ht="${tinggi}" customHeight="1"` : ""}>${isi}</row>`;
  const akhir = rows.length + 2;
  const kol = (key: string) => huruf(kolom.findIndex((k) => k.key === key));
  const validasi = (key: string, type: string, op: string, judul: string, pesan: string) => {
    const k = kol(key);
    return `<dataValidation type="${type}" operator="${op}" allowBlank="1" showErrorMessage="1" errorTitle="${judul}" error="${pesan}" sqref="${k}3:${k}${akhir}">${op === "between" ? "<formula1>-9999999</formula1><formula2>9999999</formula2>" : "<formula1>0</formula1>"}</dataValidation>`;
  };
  const sheet =
    `${XML}<worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="${kol("tambah")}3" sqref="${kol("tambah")}3"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/>` +
    `<cols>${kolom.map((k, i) => `<col min="${i + 1}" max="${i + 1}" width="${k.lebar}" customWidth="1"/>`).join("")}</cols><sheetData>` +
    baris(1, 24, kolom.map((k, i) => sel(`${huruf(i)}1`, k.isi ? GAYA.judulIsi : GAYA.judul, k.judul)).join("")) +
    baris(2, 66, kolom.map((k, i) => sel(`${huruf(i)}2`, k.isi ? GAYA.petunjukIsi : GAYA.petunjuk, k.petunjuk)).join("")) +
    rows.map((r, n) => baris(n + 3, null, kolom.map((k, i) => sel(`${huruf(i)}${n + 3}`, k.isi ? GAYA.dataIsi : k.key === "alasan" ? GAYA.alasan : GAYA.data, r[k.key])).join(""))).join("") +
    `</sheetData>` +
    (rows.length
      ? `<dataValidations count="2">${validasi("tambah", "whole", "between", "Stok Tambahan", "Isi angka bulat, contoh 5 atau -5.")}${validasi("harga", "decimal", "greaterThan", "Harga Beli", "Isi angka lebih dari 0, atau kosongkan.")}</dataValidations>`
      : "") +
    `</worksheet>`;

  const PKG = "http://schemas.openxmlformats.org/package/2006";
  const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const files: Record<string, string> = {
    "[Content_Types].xml": `${XML}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${MIME}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${MIME}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${MIME}.styles+xml"/></Types>`,
    "_rels/.rels": `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${XML}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets><sheet name="STOK" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": STYLES,
    "xl/worksheets/sheet1.xml": sheet,
  };
  const zip = CFB.utils.cfb_new();
  const enc = new TextEncoder();
  for (const [path, xml] of Object.entries(files)) CFB.utils.cfb_add(zip, `/${path}`, enc.encode(xml));
  return new Uint8Array(CFB.write(zip, { fileType: "zip", type: "array", compression: true }) as ArrayLike<number>);
}

export function unduhXlsx(isi: Uint8Array<ArrayBuffer>, nama: string) {
  const url = URL.createObjectURL(new Blob([isi], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nama;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
