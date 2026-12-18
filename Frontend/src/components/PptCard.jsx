import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, Eye, Presentation, X } from "lucide-react";

// 52341 -> "51 KB", 1500000 -> "1.4 MB"
function formatSize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Used for decks saved before themes existed
const FALLBACK = {
  bg: "0F172A", panel: "1E293B", ink: "F8FAFC", muted: "94A3B8",
  accent: "38BDF8", accent2: "818CF8", onAccent: "111111",
  head: "Georgia", body: "Calibri", cover: "band", dark: true,
};

const SLIDE_W = 960;
const SLIDE_H = 540;

// ---------------------------------------------------------------------------
// One slide drawn at a fixed 960x540 size with the deck's own colours and fonts.
// It is an approximate preview of the .pptx (the real file has more layouts).
// ---------------------------------------------------------------------------
function SlideCanvas({ theme, deck, slide, index, total }) {
  const t = { ...FALLBACK, ...theme };
  const c = (hex) => `#${hex}`;
  const head = `${t.head}, Georgia, serif`;
  const body = `${t.body}, Calibri, Arial, sans-serif`;
  const root = { position: "relative", width: SLIDE_W, height: SLIDE_H, overflow: "hidden", background: c(t.bg), color: c(t.ink), fontFamily: body };

  // ---------- cover ----------
  if (slide.kind === "cover") {
    const title = deck.title || "Presentation";
    const size = title.length > 60 ? 40 : title.length > 35 ? 52 : 64;
    const titleStyle = { fontFamily: head, fontWeight: 700, fontSize: size, lineHeight: 1.08 };
    const subStyle = { fontSize: 24, lineHeight: 1.3 };

    if (t.cover === "split")
      return (
        <div style={root}>
          <div style={{ position: "absolute", left: 0, top: 0, width: 470, height: SLIDE_H, background: c(t.accent) }} />
          <div style={{ position: "absolute", left: -100, bottom: -200, width: 320, height: 320, borderRadius: "50%", background: c(t.onAccent), opacity: 0.15 }} />
          <div style={{ position: "absolute", left: 56, top: 90, width: 370, color: c(t.onAccent), ...titleStyle, fontSize: Math.min(size, 48) }}>{title}</div>
          <div style={{ position: "absolute", left: 530, top: 230, width: 6 + 80, height: 6, background: c(t.accent) }} />
          <div style={{ position: "absolute", left: 530, top: 256, width: 380, ...subStyle }}>{deck.subtitle}</div>
        </div>
      );

    if (t.cover === "frame")
      return (
        <div style={{ ...root, textAlign: "center" }}>
          <div style={{ position: "absolute", inset: 36, border: `3px solid ${c(t.accent)}` }} />
          <div style={{ position: "absolute", inset: 52, border: `1px solid ${c(t.muted)}`, opacity: 0.6 }} />
          <div style={{ position: "absolute", left: 120, right: 120, top: 130, ...titleStyle }}>{title}</div>
          <div style={{ position: "absolute", left: 440, top: 340, width: 80, height: 5, background: c(t.accent) }} />
          <div style={{ position: "absolute", left: 160, right: 160, top: 370, color: c(t.muted), ...subStyle }}>{deck.subtitle}</div>
        </div>
      );

    if (t.cover === "circles")
      return (
        <div style={root}>
          <div style={{ position: "absolute", left: 570, top: -90, width: 520, height: 520, borderRadius: "50%", background: c(t.accent) }} />
          <div style={{ position: "absolute", left: 690, top: 240, width: 360, height: 360, borderRadius: "50%", background: c(t.accent2), opacity: 0.75 }} />
          <div style={{ position: "absolute", left: 66, top: 100, width: 470, ...titleStyle, fontSize: Math.min(size, 52) }}>{title}</div>
          <div style={{ position: "absolute", left: 66, top: 345, width: 80, height: 5, background: c(t.accent) }} />
          <div style={{ position: "absolute", left: 66, top: 370, width: 440, color: c(t.muted), ...subStyle }}>{deck.subtitle}</div>
        </div>
      );

    if (t.cover === "stripe")
      return (
        <div style={root}>
          <div style={{ position: "absolute", left: 0, top: 0, width: 29, height: SLIDE_H, background: c(t.accent) }} />
          <div style={{ position: "absolute", left: 40, top: 0, width: 10, height: SLIDE_H, background: c(t.accent2) }} />
          <div style={{ position: "absolute", left: 122, right: 60, top: 120, textTransform: "uppercase", letterSpacing: 2, ...titleStyle, fontSize: Math.min(size, 52) }}>{title}</div>
          <div style={{ position: "absolute", left: 122, right: 60, top: 355, height: 1, background: c(t.muted), opacity: 0.5 }} />
          <div style={{ position: "absolute", left: 122, right: 60, top: 375, color: c(t.accent), ...subStyle }}>{deck.subtitle}</div>
        </div>
      );

    if (t.cover === "corner")
      return (
        <div style={root}>
          <div style={{ position: "absolute", right: 0, bottom: 0, width: 520, height: 520, background: c(t.accent2), opacity: 0.55, clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }} />
          <div style={{ position: "absolute", right: 0, bottom: 0, width: 360, height: 360, background: c(t.accent), clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }} />
          <div style={{ position: "absolute", left: 66, top: 90, width: 590, ...titleStyle, fontSize: Math.min(size, 54) }}>{title}</div>
          <div style={{ position: "absolute", left: 66, top: 330, width: 80, height: 5, background: c(t.accent) }} />
          <div style={{ position: "absolute", left: 66, top: 355, width: 440, color: c(t.muted), ...subStyle }}>{deck.subtitle}</div>
        </div>
      );

    // band (default)
    return (
      <div style={root}>
        <div style={{ position: "absolute", left: 0, top: 0, width: SLIDE_W, height: 328, background: c(t.accent) }} />
        <div style={{ position: "absolute", left: 600, top: -120, width: 450, height: 450, borderRadius: "50%", background: c(t.onAccent), opacity: 0.12 }} />
        <div style={{ position: "absolute", left: 66, top: 70, width: 760, height: 220, display: "flex", alignItems: "flex-end", color: c(t.onAccent), ...titleStyle }}>{title}</div>
        <div style={{ position: "absolute", left: 66, top: 356, width: 94, height: 6, background: c(t.accent2) }} />
        <div style={{ position: "absolute", left: 66, top: 380, width: 780, ...subStyle }}>{deck.subtitle}</div>
      </div>
    );
  }

  // ---------- closing ----------
  if (slide.kind === "end")
    return (
      <div style={{ ...root, background: c(t.accent), color: c(t.onAccent), textAlign: "center" }}>
        <div style={{ position: "absolute", left: -140, top: -170, width: 430, height: 430, borderRadius: "50%", background: c(t.onAccent), opacity: 0.12 }} />
        <div style={{ position: "absolute", right: -120, bottom: -200, width: 430, height: 430, borderRadius: "50%", background: c(t.onAccent), opacity: 0.1 }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 190, fontFamily: head, fontWeight: 700, fontSize: 64 }}>Thank You</div>
        <div style={{ position: "absolute", left: 440, top: 290, width: 80, height: 5, background: c(t.onAccent) }} />
        <div style={{ position: "absolute", left: 80, right: 80, top: 320, fontSize: 20 }}>{deck.title}</div>
      </div>
    );

  // ---------- content ----------
  const points = (slide.points || []).slice(0, 6);
  const size = points.length > 5 ? 21 : points.length > 3 ? 24 : 27;
  return (
    <div style={root}>
      <div style={{ position: "absolute", right: -80, top: -90, width: 250, height: 250, borderRadius: "50%", background: c(t.accent), opacity: t.dark ? 0.12 : 0.1 }} />
      <div style={{ position: "absolute", left: 56, top: 44, width: 7, height: 58, background: c(t.accent) }} />
      <div style={{ position: "absolute", left: 82, top: 40, width: 760, height: 68, display: "flex", alignItems: "center", fontFamily: head, fontWeight: 700, fontSize: slide.title?.length > 40 ? 28 : 36, lineHeight: 1.1 }}>
        {slide.title}
      </div>
      <div style={{ position: "absolute", left: 58, top: 140, right: 70, bottom: 70, display: "flex", flexDirection: "column", justifyContent: "space-around" }}>
        {points.map((p, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 18, fontSize: size, lineHeight: 1.25 }}>
            <span style={{ flex: "none", width: 13, height: 13, background: c(i % 2 ? t.accent2 : t.accent), borderRadius: 3 }} />
            <span>{p}</span>
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", right: 48, bottom: 26, fontSize: 14, color: c(t.muted) }}>
        {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
      </div>
    </div>
  );
}

// Scales a 960x540 slide to a given pixel width, or to the width of its parent
function Scaled({ width, children }) {
  const ref = useRef(null);
  const [w, setW] = useState(width || 0);

  useLayoutEffect(() => {
    if (width || !ref.current) return undefined;
    const el = ref.current;
    const update = () => setW(el.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [width]);

  const scale = (width || w) / SLIDE_W;
  return (
    <div ref={ref} style={{ width: width || "100%", height: width ? (width * SLIDE_H) / SLIDE_W : undefined, aspectRatio: width ? undefined : "16 / 9", position: "relative", overflow: "hidden" }}>
      <div style={{ width: SLIDE_W, height: SLIDE_H, transform: `scale(${scale})`, transformOrigin: "top left" }}>{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Full-screen preview: big slide in the middle, thumbnails below.
// Left/Right arrows change slide, click the dark area / Esc / X to close.
// ---------------------------------------------------------------------------
function PptViewer({ doc, onClose }) {
  const [visible, setVisible] = useState(false);
  const [current, setCurrent] = useState(0);

  const deck = { title: doc.title, subtitle: doc.subtitle };
  const slides = useMemo(
    () => [{ kind: "cover" }, ...(doc.slides || []).map((s) => ({ kind: "content", ...s })), { kind: "end" }],
    [doc.slides],
  );
  const last = slides.length - 1;

  useEffect(() => {
    setVisible(true);
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") setCurrent((n) => Math.min(n + 1, last));
      if (event.key === "ArrowLeft") setCurrent((n) => Math.max(n - 1, 0));
    };
    document.addEventListener("keydown", onKey);
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = oldOverflow;
    };
  }, [onClose, last]);

  const stop = (event) => event.stopPropagation();

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of ${doc.title}`}
      onClick={onClose}
      className={`fixed inset-0 z-[300] flex items-center justify-center bg-black/85 p-3 backdrop-blur-md transition-opacity duration-200 sm:p-8 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      <div
        onClick={stop}
        className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#1b1b1d] shadow-2xl shadow-black/60"
      >
        {/* top bar */}
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500/15 text-orange-300">
            <Presentation size={16} />
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-neutral-200">{doc.title}</span>
          <span className="shrink-0 text-xs text-neutral-500">
            {current + 1} / {slides.length}
          </span>
          <a
            href={doc.downloadUrl || doc.url}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition hover:bg-neutral-200"
          >
            <Download size={14} />
            Download
          </a>
          <button
            type="button"
            title="Close"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
          >
            <X size={16} />
          </button>
        </div>

        {/* big slide + arrows */}
        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-neutral-900 p-4 sm:p-6">
          <button
            type="button"
            title="Previous"
            disabled={current === 0}
            onClick={() => setCurrent((n) => Math.max(n - 1, 0))}
            className="absolute left-2 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80 disabled:cursor-default disabled:opacity-25"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="w-full max-w-3xl overflow-hidden rounded-lg shadow-xl shadow-black/50">
            <Scaled>
              <SlideCanvas theme={doc.theme} deck={deck} slide={slides[current]} index={current} total={slides.length} />
            </Scaled>
          </div>
          <button
            type="button"
            title="Next"
            disabled={current === last}
            onClick={() => setCurrent((n) => Math.min(n + 1, last))}
            className="absolute right-2 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80 disabled:cursor-default disabled:opacity-25"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        {/* thumbnails */}
        <div className="flex gap-2 overflow-x-auto border-t border-white/10 px-4 py-3">
          {slides.map((slide, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setCurrent(i)}
              className={`shrink-0 cursor-pointer overflow-hidden rounded-md border-2 transition ${
                i === current ? "border-white" : "border-transparent opacity-60 hover:opacity-100"
              }`}
            >
              <Scaled width={112}>
                <SlideCanvas theme={doc.theme} deck={deck} slide={slide} index={i} total={slides.length} />
              </Scaled>
            </button>
          ))}
        </div>

        <p className="border-t border-white/10 px-4 py-2 text-center text-[11px] text-neutral-500">
          Approximate preview. Download the file for the full design. Links work for 7 days.
        </p>
      </div>
    </div>,
    document.body,
  );
}

// Card under an AI message that created a presentation.
// Click the card (or the eye) -> slide preview. The arrow downloads the .pptx.
export default function PptCard({ doc }) {
  const [open, setOpen] = useState(false);
  if (!doc?.downloadUrl && !doc?.url) return null;

  const details = [
    "PowerPoint",
    doc.pages ? `${doc.pages} ${doc.pages === 1 ? "slide" : "slides"}` : "",
    formatSize(doc.size),
  ]
    .filter(Boolean)
    .join(" · ");

  const deck = { title: doc.title, subtitle: doc.subtitle };

  return (
    <>
      <div
        onClick={() => setOpen(true)}
        className="mt-3 flex w-full max-w-md cursor-pointer items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.04] p-2.5 pr-3 text-left transition hover:border-white/15 hover:bg-white/[0.07]"
      >
        {/* mini cover, drawn with the deck's own colours */}
        <span className="shrink-0 overflow-hidden rounded-md border border-white/10">
          <Scaled width={96}>
            <SlideCanvas theme={doc.theme} deck={deck} slide={{ kind: "cover" }} index={0} total={1} />
          </Scaled>
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-neutral-200">{doc.title}</span>
          <span className="block text-xs text-neutral-500">{details}</span>
        </span>

        <button
          type="button"
          title="Preview"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(true);
          }}
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/10 hover:text-white"
        >
          <Eye size={16} />
        </button>
        <a
          href={doc.downloadUrl || doc.url}
          title="Download"
          onClick={(event) => event.stopPropagation()}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/10 hover:text-white"
        >
          <Download size={16} />
        </a>
      </div>

      {open && <PptViewer doc={doc} onClose={() => setOpen(false)} />}
    </>
  );
}
