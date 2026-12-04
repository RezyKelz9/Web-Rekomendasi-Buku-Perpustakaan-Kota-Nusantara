import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { ArrowRight, ChevronLeft, ClipboardCheck, Compass } from "lucide-react";
import { fetchBooks } from "../services/libraryApi";

interface Step {
  route: string;
  target: string;
  title: string;
  body: string;
  openCart?: boolean;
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
    body: "Rekomendasi dipilih dari rating dan pola peminjaman anggota lain.",
  },
  {
    route: "/user/books",
    target: '[data-tour="book-filters"]',
    title: "Jelajahi koleksi",
    body: "Saring buku berdasarkan kategori atau status Tersedia/Dipinjam.",
  },
  {
    route: "/user/books",
    target: '[data-tour="borrow"]',
    title: "Detail & pinjam",
    body: "Klik sampul buku untuk melihat rak, stok, dan rating. Tombol PINJAM BUKU INI memasukkan buku ke rak pinjaman.",
  },
  {
    route: "/user",
    target: '[data-tour="cart-drawer"]',
    title: "Rak pinjaman",
    body: "Buku yang dipilih masuk ke sini. Periksa daftarnya, lalu tekan KONFIRMASI PINJAMAN.",
    openCart: true,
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
    route: "/user/loan-info",
    target: '[data-tour="loan-rules"]',
    title: "Aturan peminjaman",
    body: "Durasi dan denda berbeda untuk setiap jenis anggota. Cek sebelum meminjam.",
  },
  {
    route: "/user/account",
    target: '[data-tour="account-tabs"]',
    title: "Akun saya",
    body: "Pantau pinjaman aktif, riwayat, dan ubah kata sandi di halaman ini. Tur selesai! Bantu kami menilai kemudahan aplikasi lewat 10 pertanyaan singkat.",
  },
];

const TOOLTIP_WIDTH = 360;

function selectorFor(target: string) {
  return target === '[data-tour="nav"]' && window.innerWidth < 1024
    ? '[data-tour="menu-button"]'
    : target;
}

export function MemberTour({
  onOpenCart,
  onDone,
}: {
  onOpenCart: (open: boolean) => void;
  onDone: (goToSurvey: boolean) => Promise<void>;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [index, setIndex] = useState(0);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [centered, setCentered] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    void fetchBooks().then((books) => {
      if (!active) return;
      setSampleId((books.find((book) => book.available) ?? books[0])?.id ?? null);
    });
    return () => {
      active = false;
    };
  }, []);

  const steps = useMemo(
    () =>
      BASE_STEPS.map((step) => {
        if (step.target !== '[data-tour="borrow"]') return step;
        return sampleId
          ? { ...step, route: `/user/books?id=${sampleId}` }
          : {
              ...step,
              target: '[data-tour="book-filters"]',
              body: "Klik salah satu buku untuk melihat detail dan lokasi raknya, lalu tekan PINJAM BUKU INI.",
            };
      }),
    [sampleId]
  );

  const step = steps[Math.min(index, steps.length - 1)];
  const isLast = index === steps.length - 1;

  // Tur mengunci halaman; tombol back browser dikembalikan ke langkah aktif.
  useEffect(() => {
    if (finishing) return;
    if (location.pathname + location.search !== step.route) {
      navigate(step.route, { replace: true });
    }
  }, [location.pathname, location.search, step.route, navigate, finishing]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    onOpenCart(Boolean(step.openCart));
    return () => onOpenCart(false);
  }, [step.openCart, onOpenCart]);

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
        element.scrollIntoView({ block: "center", behavior: "smooth" });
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
    await onDone(goToSurvey);
  };

  const docWidth = window.innerWidth;
  const mobile = docWidth < 640;
  let tooltipStyle: CSSProperties;
  if (mobile) {
    tooltipStyle = { left: 12, right: 12, bottom: 12 };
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
      className="fixed inset-0 z-[200] outline-none"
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
        <div className="fixed inset-0 z-[2] bg-[#04182c]/72" />
      )}

      <div
        style={tooltipStyle}
        className="fixed z-[3] bg-white rounded-2xl shadow-2xl border border-sky-100 p-5 max-h-[80vh] overflow-y-auto"
      >
        <div className="flex items-center gap-2 text-sky-600">
          <Compass size={16} />
          <span className="text-xs uppercase tracking-widest" style={{ fontWeight: 700 }}>
            Langkah {index + 1} dari {steps.length}
          </span>
        </div>

        <div aria-live="polite" className="mt-3">
          <h2 className="text-sky-900 text-lg" style={{ fontWeight: 700 }}>
            {step.title}
          </h2>
          <p className="text-slate-500 text-sm leading-relaxed mt-1.5">{step.body}</p>
        </div>

        <div className="mt-4 h-1.5 bg-sky-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-sky-500 transition-all"
            style={{ width: `${((index + 1) / steps.length) * 100}%` }}
          />
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <button
            onClick={() => setIndex((value) => value - 1)}
            disabled={index === 0 || finishing}
            className="flex items-center gap-1 px-3 py-2 rounded-xl text-sm text-sky-700 border border-sky-200 hover:bg-sky-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            style={{ fontWeight: 600 }}
          >
            <ChevronLeft size={16} />
            Kembali
          </button>

          {isLast ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => void finish(false)}
                disabled={finishing}
                className="px-3 py-2 rounded-xl text-sm text-sky-700 hover:bg-sky-50 disabled:opacity-40 transition-colors"
                style={{ fontWeight: 600 }}
              >
                Nanti
              </button>
              <button
                onClick={() => void finish(true)}
                disabled={finishing}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-60 transition-colors"
                style={{ fontWeight: 700 }}
              >
                <ClipboardCheck size={16} />
                Isi survei
              </button>
            </div>
          ) : (
            <button
              onClick={() => setIndex((value) => value + 1)}
              disabled={finishing}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-60 transition-colors"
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
