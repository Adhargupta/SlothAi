import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Eye, FileText, Loader2, X } from "lucide-react";

// 52341 -> "51 KB", 1500000 -> "1.4 MB"
function formatSize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Full-screen PDF preview: dark blurred background, the PDF in the middle.
// Click the dark area, press Esc, or use the X button to close.
function PdfViewer({ doc, onClose }) {
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setVisible(true); // fade-in

    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);

    // stop the page behind from scrolling while the viewer is open
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = oldOverflow;
    };
  }, [onClose]);

  // Some browsers never fire "load" for a PDF iframe: hide the spinner after 4s anyway
  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 4000);
    return () => clearTimeout(timer);
  }, []);

  const stop = (event) => event.stopPropagation(); // clicks inside the panel keep it open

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
        className="flex h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#1b1b1d] shadow-2xl shadow-black/60"
      >
        {/* top bar: title + download + close */}
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-300">
            <FileText size={16} />
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-neutral-200">{doc.title}</span>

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

        {/* the PDF (browser's own PDF viewer inside an iframe) */}
        <div className="relative min-h-0 flex-1 bg-neutral-800">
          {loading && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-2 bg-neutral-800 text-sm text-neutral-400">
              <Loader2 size={16} className="animate-spin" />
              Loading preview…
            </div>
          )}
          <iframe
            title={doc.title}
            src={`${doc.url}#view=FitH`}
            onLoad={() => setLoading(false)}
            className="h-full w-full border-0 bg-white"
          />
        </div>

        <p className="border-t border-white/10 px-4 py-2 text-center text-[11px] text-neutral-500">
          Preview not showing? Use Download. Links work for 7 days.
        </p>
      </div>
    </div>,
    document.body,
  );
}

// Card shown under an AI message that created a PDF.
// Click the card (or "Preview") -> opens the preview. "Download" saves the file.
export default function PdfCard({ doc }) {
  const [open, setOpen] = useState(false);
  if (!doc?.url) return null;

  const details = [
    "PDF",
    doc.pages ? `${doc.pages} ${doc.pages === 1 ? "page" : "pages"}` : "",
    formatSize(doc.size),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <div
        onClick={() => setOpen(true)}
        className="mt-3 flex w-full max-w-md cursor-pointer items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3 text-left transition hover:border-white/15 hover:bg-white/[0.07]"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-300">
          <FileText size={19} />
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
          onClick={(event) => event.stopPropagation()} // do not open the preview when downloading
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/10 hover:text-white"
        >
          <Download size={16} />
        </a>
      </div>

      {open && <PdfViewer doc={doc} onClose={() => setOpen(false)} />}
    </>
  );
}
