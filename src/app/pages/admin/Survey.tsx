import { useEffect, useState } from "react";
import { ClipboardList, Download, Gauge, Users } from "lucide-react";
import { surveyApi, type SurveyResult } from "../../services/surveyApi";

function formatDate(value: string) {
  try {
    return new Date(value).toLocaleString("id-ID", {
      day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

export function AdminSurvey() {
  const [rows, setRows] = useState<SurveyResult[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    surveyApi.results().then((data) => {
      setRows(data);
      setLoading(false);
    });
  }, []);

  const average = rows.length
    ? Math.round((rows.reduce((sum, row) => sum + row.score, 0) / rows.length) * 100) / 100
    : 0;

  const downloadCsv = () => {
    const header = [
      "nama", "email", "jenis_anggota",
      "p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9", "p10",
      "skor", "waktu_isi",
    ];
    const body = rows.map((row) => [
      row.nama_lengkap, row.email, row.jenis_anggota ?? "",
      ...row.answers,
      row.score, new Date(row.created_at).toISOString(),
    ]);
    const csv = [header, ...body]
      .map((cols) => cols.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    // \uFEFF supaya Excel membaca UTF-8 dengan benar.
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "sus_responses.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-slate-400 text-sm">Hasil Evaluasi</p>
          <h1 className="text-white text-2xl font-bold">Survei SUS</h1>
          <p className="text-slate-500 text-xs mt-1">
            System Usability Scale, skor 0–100 per anggota. Rata-rata &gt; 68 berarti di atas rata-rata.
          </p>
        </div>
        <button
          onClick={downloadCsv}
          disabled={rows.length === 0}
          className="inline-flex items-center gap-2 rounded-2xl bg-blue-500/20 px-4 py-2 text-blue-400 text-sm font-medium hover:bg-blue-500/30 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Download size={16} /> Export CSV
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-3xl bg-slate-900 border border-white/10 p-5 flex items-center gap-4">
          <span className="p-3 rounded-2xl bg-blue-500/20 text-blue-400"><Users size={20} /></span>
          <div>
            <p className="text-slate-400 text-xs">Jumlah responden</p>
            <p className="text-white text-2xl font-bold">{rows.length}</p>
          </div>
        </div>
        <div className="rounded-3xl bg-slate-900 border border-white/10 p-5 flex items-center gap-4">
          <span className="p-3 rounded-2xl bg-emerald-500/20 text-emerald-400"><Gauge size={20} /></span>
          <div>
            <p className="text-slate-400 text-xs">Rata-rata skor SUS</p>
            <p className="text-white text-2xl font-bold">{rows.length ? average : "—"}</p>
          </div>
        </div>
      </div>

      <div className="rounded-3xl bg-slate-900 shadow-sm border border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800 border-b border-white/10 text-slate-400 uppercase tracking-wider text-[11px] font-bold">
              <tr>
                <th className="px-6 py-4">Waktu Isi</th>
                <th className="px-6 py-4">Nama</th>
                <th className="px-6 py-4">Email</th>
                <th className="px-6 py-4">Jenis Anggota</th>
                <th className="px-6 py-4">Jawaban P1–P10</th>
                <th className="px-6 py-4 text-right">Skor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((row) => (
                <tr key={row.id} className="hover:bg-white/5 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap text-slate-400">{formatDate(row.created_at)}</td>
                  <td className="px-6 py-4 font-semibold text-white">{row.nama_lengkap}</td>
                  <td className="px-6 py-4">{row.email}</td>
                  <td className="px-6 py-4 text-slate-400">{row.jenis_anggota || "Umum"}</td>
                  <td className="px-6 py-4">
                    <div className="flex gap-1">
                      {row.answers.map((value, index) => (
                        <span key={index} className="w-6 h-6 rounded-lg bg-blue-500/15 text-blue-400 text-xs font-bold flex items-center justify-center">
                          {value}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right font-bold text-emerald-400">{row.score}</td>
                </tr>
              ))}
              {rows.length === 0 && !loading && (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-slate-500 italic">
                    <ClipboardList size={28} className="mx-auto mb-2 text-slate-600" />
                    Belum ada anggota yang mengisi survei.
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-slate-500 italic">Memuat hasil survei…</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
