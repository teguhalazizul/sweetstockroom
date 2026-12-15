import { power } from "@/lib/format";
import type { Prescription } from "@/lib/types";

/** Tabel resep kacamata OD/OS (SPH, CYL, AXIS, ADD) + PD */
export function RxTable({ r }: { r: Prescription }) {
  const v = (n: number | null, isPower = true) => (n === null ? "-" : isPower ? power(n) : String(n));
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-muted">
          <th className="text-left font-semibold">Mata</th>
          <th className="text-right font-semibold">SPH</th>
          <th className="text-right font-semibold">CYL</th>
          <th className="text-right font-semibold">AXIS</th>
          <th className="text-right font-semibold">ADD</th>
        </tr>
      </thead>
      <tbody className="num">
        <tr>
          <th scope="row" className="text-left font-medium">OD</th>
          <td className="text-right">{v(r.od_sph)}</td>
          <td className="text-right">{v(r.od_cyl)}</td>
          <td className="text-right">{v(r.od_axis, false)}</td>
          <td className="text-right">{v(r.od_add)}</td>
        </tr>
        <tr>
          <th scope="row" className="text-left font-medium">OS</th>
          <td className="text-right">{v(r.os_sph)}</td>
          <td className="text-right">{v(r.os_cyl)}</td>
          <td className="text-right">{v(r.os_axis, false)}</td>
          <td className="text-right">{v(r.os_add)}</td>
        </tr>
      </tbody>
      {r.pd ? (
        <tfoot>
          <tr>
            <td colSpan={5} className="pt-1 text-xs text-muted">
              PD {r.pd} mm
            </td>
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}
