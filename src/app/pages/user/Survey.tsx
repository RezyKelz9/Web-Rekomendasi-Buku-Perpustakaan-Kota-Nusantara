import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router";
import { CheckCircle, ClipboardCheck, Loader2 } from "lucide-react";
import { surveyApi } from "../../services/surveyApi";

const QUESTIONS = [
  "Saya rasa saya akan sering menggunakan aplikasi ini.",
  "Saya merasa aplikasi ini terlalu rumit.",
  "Saya rasa aplikasi ini mudah digunakan.",
  "Saya rasa saya membutuhkan bantuan teknis untuk dapat menggunakan aplikasi ini.",
  "Saya merasa fitur-fitur aplikasi ini berjalan dengan baik dan terintegrasi.",
  "Saya rasa terlalu banyak ketidakkonsistenan dalam aplikasi ini.",
  "Saya rasa orang lain akan cepat belajar menggunakan aplikasi ini.",
  "Saya merasa aplikasi ini sangat membingungkan.",
  "Saya merasa percaya diri saat menggunakan aplikasi ini.",
  "Saya perlu belajar banyak hal sebelum bisa menggunakan aplikasi ini.",
];

const SHORT_LABELS = ["STS", "TS", "N", "S", "SS"];

export function Survey() {
  const { refreshSurveyStatus } = useOutletContext<any>() ?? {};
  const [answers, setAnswers] = useState<number[]>(() => Array(10).fill(0));
  const [loading, setLoading] = useState(true);
  const [already, setAlready] = useState(false);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void surveyApi.status().then((status) => {
      if (!active) return;
      setAlready(Boolean(status?.responded));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const answered = answers.filter((value) => value > 0).length;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (answered < 10 || submitting) return;
    setSubmitting(true);
    setError("");
    const result = await surveyApi.submit(answers);
    if (result.success) {
      setDone(true);
      refreshSurveyStatus?.();
    } else {
      setError(result.message);
    }
    setSubmitting(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sky-500 text-sm">
        <Loader2 size={18} className="animate-spin mr-2" />
        Memuat survei...
      </div>
    );
  }

  if (already || done) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-sky-100 shadow-sm p-8 text-center">
        <div className="w-14 h-14 bg-emerald-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <CheckCircle size={28} className="text-emerald-600" />
        </div>
        <h1 className="text-sky-900 text-xl" style={{ fontWeight: 700 }}>
          {done ? "Terima kasih!" : "Survei sudah diisi"}
        </h1>
        <p className="text-slate-500 text-sm mt-2">
          {done
            ? "Penilaianmu sudah tersimpan dan akan dipakai untuk memperbaiki aplikasi."
            : "Kamu sudah pernah mengisi survei ini. Setiap anggota hanya mengisi satu kali."}
        </p>
        <Link
          to="/user"
          className="inline-block mt-6 bg-sky-600 text-white px-5 py-2.5 rounded-xl text-sm hover:bg-sky-700 transition-colors"
          style={{ fontWeight: 600 }}
        >
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <div className="flex items-center gap-2 text-sky-600 mb-1">
          <ClipboardCheck size={18} />
          <p className="text-xs uppercase tracking-widest" style={{ fontWeight: 700 }}>
            Survei Kemudahan Penggunaan
          </p>
        </div>
        <h1 className="text-sky-900 text-2xl" style={{ fontWeight: 700 }}>
          Penilaian Aplikasi Perpustakaan
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          10 pernyataan, sekitar 2 menit. Jawab sesuai pengalamanmu setelah mencoba aplikasi. Tidak ada jawaban benar atau salah.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-sky-100 shadow-sm p-5 sm:p-6">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
          <span>1 = Sangat tidak setuju</span>
          <span>5 = Sangat setuju</span>
        </div>

        <div className="divide-y divide-sky-50">
          {QUESTIONS.map((question, index) => (
            <div key={question} className="py-4">
              <p className="text-sky-900 text-sm mb-3">
                <span className="text-sky-500 mr-1" style={{ fontWeight: 700 }}>{index + 1}.</span>
                {question}
              </p>
              <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={question}>
                {[1, 2, 3, 4, 5].map((value) => {
                  const checked = answers[index] === value;
                  return (
                    <label
                      key={value}
                      className={`flex flex-col items-center gap-0.5 py-2 rounded-xl border text-sm cursor-pointer transition-colors ${
                        checked
                          ? "bg-sky-600 border-sky-600 text-white"
                          : "border-sky-200 text-sky-700 hover:bg-sky-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`question-${index}`}
                        value={value}
                        checked={checked}
                        onChange={() =>
                          setAnswers((current) => {
                            const next = [...current];
                            next[index] = value;
                            return next;
                          })
                        }
                        className="sr-only"
                      />
                      <span style={{ fontWeight: 700 }}>{value}</span>
                      <span className={`text-[10px] ${checked ? "text-sky-100" : "text-slate-400"}`}>
                        {SHORT_LABELS[value - 1]}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-4 bg-rose-50 border border-rose-200 text-rose-600 text-sm rounded-xl px-3 py-2">
            {error}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-slate-400 text-xs">{answered} dari 10 terjawab</p>
          <button
            type="submit"
            disabled={answered < 10 || submitting}
            className="flex items-center gap-2 bg-sky-600 text-white px-5 py-2.5 rounded-xl text-sm hover:bg-sky-700 disabled:bg-sky-300 disabled:cursor-not-allowed transition-colors"
            style={{ fontWeight: 700 }}
          >
            {submitting && <Loader2 size={16} className="animate-spin" />}
            Kirim Penilaian
          </button>
        </div>
      </form>
    </div>
  );
}
