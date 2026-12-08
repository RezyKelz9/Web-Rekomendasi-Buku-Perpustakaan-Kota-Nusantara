import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { ArrowRight, ChevronLeft, ClipboardCheck, Compass, Loader2 } from "lucide-react";
import { loanApi } from "../services/loanApi";
import { ratingApi } from "../services/ratingApi";
import { settingsApi } from "../services/settingsApi";
import type { LibrarySettings } from "../utils/loanUtils";

interface Step {
  route: string;
  target: string;
  title: string;
  body: string;
  openCart?: boolean;
  requires?: "cart" | "loan" | "returned" | "rated";
}

const BASE_STEPS: Step[] = [
  {
    route: "/user",
    target: '[data-tour="nav"]',
    title: "Menu utama",
    body: "Semua halaman ada di menu ini: Beranda, Menu Buku, Tempat Rak, Kategori, Waktu Peminjaman, dan Akun Saya.",
  },
  {
    route: "/user",
    target: '[data-tour="search"]',
    title: "Cari buku",
    body: "Ketik judul atau penulis di sini. Hasil pencarian langsung membuka Menu Buku.",
  },
  {
    route: "/user",
    target: '[data-tour="header-actions"]',
    title: "Notifikasi & rak pinjaman",
    body: "Lonceng menampilkan jatuh tempo dan denda. Ikon keranjang menyimpan buku yang akan kamu pinjam.",
  },
  {
    route: "/user",
    target: '[data-tour="recommended"]',
    title: "Buku rekomendasi",
    body: "Rekomendasi dipilih dari rating nyata yang diberikan anggota.",
  },
  {
    route: "/user/books",
    target: '[data-tour="book-list"]',
    title: "Koleksi Buku",
    body: "Kamu bebas memilih buku apa saja di halaman ini. Klik sampul buku untuk melihat rak, stok, dan rating, lalu tekan PINJAM BUKU INI. Setelah buku masuk keranjang, tur otomatis lanjut ke cara konfirmasi pinjaman.",
    requires: "cart",
  },
  {
    route: "/user/books",
    target: '[data-tour="cart-drawer"]',
    title: "Konfirmasi pinjaman",
    body: "Periksa bukunya, lalu tekan KONFIRMASI PINJAMAN. Pinjaman pertamamu saat tur langsung disetujui, jadi bisa langsung dikembalikan. Lanjut aktif setelah pinjaman benar-benar tercatat.",
    openCart: true,
    requires: "loan",
  },
  {
    route: "/user/shelves",
    target: '[data-tour="shelves"]',
    title: "Lokasi rak",
    body: "Lihat posisi rak di setiap lantai. Klik rak untuk melihat buku yang ada di sana.",
  },
  {
    route: "/user/categories",
    target: '[data-tour="categories"]',
    title: "Kategori buku",
    body: "Klik kategori untuk melihat koleksi populer dan jumlah buku yang tersedia.",
  },
  {
    route: "/user/account?tab=loans",
    target: '[data-tour="return-book"]',
    title: "Kembalikan buku",
    body: "Buka tab Pinjaman Aktif, lalu tekan Kembalikan Buku pada pinjamanmu. Pengembalian pertamamu saat tur langsung diterima tanpa menunggu admin, jadi bisa lanjut memberi rating.",
    requires: "returned",
  },
  {
    route: "/user/account?tab=history",
    target: '[data-tour="rate-book"]',
    title: "Beri rating",
    body: "Beri rating 1–5 bintang untuk buku yang baru kamu kembalikan. Rating membantu anggota lain menemukan buku yang cocok. Lanjut aktif setelah rating tersimpan.",
    requires: "rated",
  },
  {
    route: "/user/loan-info",
    target: '[data-tour="fine-rules"]',
    title: "Penjelasan denda",
    body: "Denda dihitung per hari keterlambatan sesuai jenis anggota, ditambah denda buku favorit. Pengembalian tepat waktu tidak dikenai denda. Tur selesai! Bantu kami menilai aplikasi lewat 10 pertanyaan singkat.",
  },
];

const TOOLTIP_WIDTH = 360;

function selectorFor(target: string) {
  return target === '[data-tour="nav"]' && window.innerWidth < 1024
    ? '[data-tour="menu-button"]'
    : target;
}

export function MemberTour({
  cartCount,
  onOpenCart,
  onDone,
}: {
  cartCount: number;
  onOpenCart: (open: boolean) => void;
  onDone: (goToSurvey: boolean) => Promise<void>;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [index, setIndex] = useState(0);
  const [rates, setRates] = useState<LibrarySettings | null>(null);
  const [taskDone, setTaskDone] = useState(true);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [centered, setCentered] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [returnedStatus, setReturnedStatus] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const autoAdvanced = useRef(false);

  useEffect(() => {
    let active = true;
    void settingsApi.fetch().then((value) => {
      if (active) setRates(value);
    });
    return () => {
      active = false;
    };
  }, []);

  const fineBody = rates
    ? `Denda per hari keterlambatan: Umum Rp${rates.dendaUmum.toLocaleString("id-ID")}, Pelajar Rp${rates.dendaPelajar.toLocaleString("id-ID")}, ${
        rates.dendaDosen === 0 ? "Dosen tanpa denda" : `Dosen Rp${rates.dendaDosen.toLocaleString("id-ID")}`
      }. Buku favorit ditambah Rp${rates.dendaBukuFavorit.toLocaleString("id-ID")}/hari. Kembali tepat waktu = Rp0. Tur selesai! Bantu kami menilai aplikasi lewat 10 pertanyaan singkat.`
    : "Denda dihitung per hari keterlambatan sesuai jenis anggota, ditambah denda buku favorit. Pengembalian tepat waktu tidak dikenai denda. Tur selesai! Bantu kami menilai aplikasi lewat 10 pertanyaan singkat.";

  const steps = useMemo(
    () =>
      BASE_STEPS.map((step) =>
        step.target === '[data-tour="fine-rules"]' ? { ...step, body: fineBody } : step
      ),
    [fineBody]
  );

  const step = steps[Math.min(index, steps.length - 1)];
  const isLast = index === steps.length - 1;
  // Pengembalian berbayar tetap di tab Pinjaman Aktif; yang lunas pindah ke Riwayat.
  const stepRoute =
    step.target === '[data-tour="rate-book"]' && returnedStatus !== "Selesai"
      ? "/user/account?tab=loans"
      : step.route;

  // Tur mengunci halaman; langkah yang butuh tab tertentu juga mengunci query-nya.
  useEffect(() => {
    if (finishing) return;
    const [path, query] = stepRoute.split("?");
    const targetSearch = query ? `?${query}` : "";
    if (
      location.pathname !== path ||
      (targetSearch && location.search !== targetSearch)
    ) {
      navigate(stepRoute, { replace: true });
    }
  }, [location.pathname, location.search, stepRoute, navigate, finishing]);

  useEffect(() => {
    onOpenCart(Boolean(step.openCart));
    return () => onOpenCart(false);
  }, [step.openCart, onOpenCart]);

  // Langkah aksi hanya boleh lanjut setelah buku masuk keranjang / pinjaman & pengembalian tercatat di server.
  useEffect(() => {
    if (!step.requires) {
      setTaskDone(true);
      return;
    }
    if (step.requires === "cart") {
      setTaskDone(cartCount > 0);
      return;
    }
    let active = true;
    setTaskDone(false);
    const check = async () => {
      const loans = await loanApi.list();
      if (!active) return;
      let done = false;
      if (step.requires === "rated") {
        const returned =
          loans.find((loan) => loan.status === "Dikembalikan") ??
          loans.find((loan) => loan.status === "Selesai");
        if (returned) {
          const ratings = await ratingApi.list();
          if (!active) return;
          done = ratings.some((rating) => `LOAN-${rating.loan_id}` === returned.id);
        }
      } else if (step.requires === "returned") {
        const returned = loans.find(
          (loan) => loan.status === "Dikembalikan" || loan.status === "Selesai"
        );
        done = Boolean(returned);
        if (returned) setReturnedStatus(returned.status);
      } else {
        done = loans.length > 0;
      }
      if (done) setTaskDone(true);
    };
    void check();
    const timer = window.setInterval(() => void check(), 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [index, step.requires, cartCount]);

  // Setelah buku dipilih, tur langsung lanjut ke langkah cara konfirmasi pinjaman.
  useEffect(() => {
    if (step.requires !== "cart" || cartCount === 0 || autoAdvanced.current) return;
    autoAdvanced.current = true;
    setIndex((value) => value + 1);
  }, [step.requires, cartCount]);

  useEffect(() => {
    let cancelled = false;
    let poll: number | undefined;
    let settle: number | undefined;
    setRect(null);
    setCentered(false);

    const selector = selectorFor(step.target);
    const startedAt = Date.now();

    const tick = () => {
      if (cancelled) return;
      const element = document.querySelector(selector);
      if (element) {
        // Daftar buku lebih tinggi dari layar: jangan digulir ke tengah, biar kategori di atas tetap terjangkau.
        const block: ScrollLogicalPosition = step.target === '[data-tour="book-list"]' ? "nearest" : "center";
        element.scrollIntoView({ block, behavior: "smooth" });
        settle = window.setTimeout(() => {
          if (!cancelled) setRect(element.getBoundingClientRect());
        }, 350);
        return;
      }
      if (Date.now() - startedAt > 3000) {
        setCentered(true);
        return;
      }
      poll = window.setTimeout(tick, 150);
    };

    tick();
    return () => {
      cancelled = true;
      window.clearTimeout(poll);
      window.clearTimeout(settle);
    };
  }, [index, step.target]);

  useEffect(() => {
    if (!rect) return;
    const update = () => {
      const element = document.querySelector(selectorFor(step.target));
      if (element) setRect(element.getBoundingClientRect());
    };
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [rect, step.target]);

  useEffect(() => {
    dialogRef.current?.focus();
  }, [index]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const nodes = dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled])");
    if (!nodes || nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const finish = async (goToSurvey: boolean) => {
    if (finishing) return;
    setFinishing(true);
    try {
      await onDone(goToSurvey);
    } finally {
      setFinishing(false);
    }
  };

  const docWidth = window.innerWidth;
  const mobile = docWidth < 640;
  let tooltipStyle: CSSProperties;
  if (mobile) {
    if (step.openCart) {
      // Di atas footer keranjang, agar KONFIRMASI PINJAMAN tetap bisa ditekan.
      const confirm = [...document.querySelectorAll<HTMLButtonElement>('[data-tour="cart-drawer"] button')]
        .find((button) => button.textContent?.includes("KONFIRMASI PINJAMAN"));
      const bottom = confirm
        ? Math.max(12, window.innerHeight - confirm.getBoundingClientRect().top + 12)
        : 140;
      tooltipStyle = { left: 12, right: 12, bottom };
    } else {
      // Taruh kartu di sisi yang tidak menutupi target/aksi; langkah aksi butuh tombol di bawah.
      const targetBelowHalf = rect
        ? rect.top + rect.height / 2 > window.innerHeight / 2
        : false;
      tooltipStyle = step.requires || targetBelowHalf
        ? { left: 12, right: 12, top: 12 }
        : { left: 12, right: 12, bottom: 12 };
    }
  } else if (step.target === '[data-tour="book-list"]') {
    // Tempel di kanan bawah agar tidak menutupi modal detail buku maupun baris kategori.
    tooltipStyle = { width: TOOLTIP_WIDTH, right: 16, bottom: 16 };
  } else if (!rect || centered) {
    tooltipStyle = {
      width: TOOLTIP_WIDTH,
      left: "50%",
      top: "50%",
      transform: "translate(-50%, -50%)",
    };
  } else if (rect.height > window.innerHeight * 0.45) {
    const left =
      rect.right > docWidth - TOOLTIP_WIDTH - 24
        ? Math.max(12, rect.left - TOOLTIP_WIDTH - 16)
        : Math.min(rect.right + 16, docWidth - TOOLTIP_WIDTH - 12);
    tooltipStyle = { width: TOOLTIP_WIDTH, left, top: 24 };
  } else {
    const left = Math.min(
      Math.max(12, rect.left + rect.width / 2 - TOOLTIP_WIDTH / 2),
      docWidth - TOOLTIP_WIDTH - 12
    );
    const below = rect.bottom + 260 < window.innerHeight;
    tooltipStyle = below
      ? { width: TOOLTIP_WIDTH, left, top: rect.bottom + 16 }
      : { width: TOOLTIP_WIDTH, left, bottom: Math.max(16, window.innerHeight - rect.top + 16) };
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Tur pengguna, langkah ${index + 1} dari ${steps.length}`}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="pointer-events-none fixed inset-0 z-[200] outline-none"
    >
      {rect ? (
        <div
          className="pointer-events-none fixed z-[2] rounded-2xl ring-2 ring-sky-300 transition-all"
          style={{
            top: rect.top - 8,
            left: rect.left - 8,
            width: rect.width + 16,
            height: rect.height + 16,
            boxShadow: "0 0 0 9999px rgba(4, 24, 44, 0.72)",
          }}
        />
      ) : (
        <div className="pointer-events-none fixed inset-0 z-[2] bg-[#04182c]/72" />
      )}

      <div
        style={tooltipStyle}
        className="pointer-events-auto fixed z-[3] bg-white rounded-xl sm:rounded-2xl shadow-2xl border border-sky-100 p-3 sm:p-5 max-h-[55vh] sm:max-h-[80vh] overflow-y-auto"
      >
        <div className="flex items-center gap-2 text-sky-600">
          <Compass size={16} />
          <span className="text-[10px] sm:text-xs uppercase tracking-widest" style={{ fontWeight: 700 }}>
            Langkah {index + 1} dari {steps.length}
          </span>
        </div>

        <div aria-live="polite" className="mt-2 sm:mt-3">
          <h2 className="text-sky-900 text-base sm:text-lg" style={{ fontWeight: 700 }}>
            {step.title}
          </h2>
          <p className="text-slate-500 text-xs sm:text-sm leading-snug sm:leading-relaxed mt-1 sm:mt-1.5">{step.body}</p>
        </div>

        <div className="mt-2.5 sm:mt-4 h-1 sm:h-1.5 bg-sky-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-sky-500 transition-all"
            style={{ width: `${((index + 1) / steps.length) * 100}%` }}
          />
        </div>

        {!taskDone && (
          <div className="mt-2 sm:mt-3 flex items-center gap-2 text-[11px] sm:text-xs text-amber-700 bg-amber-50 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2">
            <Loader2 size={14} className="animate-spin flex-shrink-0" />
            {step.requires === "rated"
              ? "Menunggu rating diberikan..."
              : step.requires === "returned"
                ? "Menunggu pengembalian tercatat..."
                : step.requires === "cart"
                  ? "Menunggu buku dipilih..."
                  : "Menunggu pinjaman tercatat..."}
          </div>
        )}

        <div className="mt-3 sm:mt-5 flex items-center justify-between gap-2">
          <button
            onClick={() => setIndex((value) => value - 1)}
            disabled={index === 0 || finishing}
            className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm text-sky-700 border border-sky-200 hover:bg-sky-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            style={{ fontWeight: 600 }}
          >
            <ChevronLeft size={16} />
            Kembali
          </button>

          {isLast ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => void finish(false)}
                disabled={finishing || !taskDone}
                className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm text-sky-700 hover:bg-sky-50 disabled:opacity-40 transition-colors"
                style={{ fontWeight: 600 }}
              >
                Nanti
              </button>
              <button
                onClick={() => void finish(true)}
                disabled={finishing || !taskDone}
                className="flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-60 transition-colors"
                style={{ fontWeight: 700 }}
              >
                <ClipboardCheck size={16} />
                Isi survei
              </button>
            </div>
          ) : (
            <button
              onClick={() => setIndex((value) => value + 1)}
              disabled={finishing || !taskDone}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-60 transition-colors"
              style={{ fontWeight: 700 }}
            >
              Lanjut
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
