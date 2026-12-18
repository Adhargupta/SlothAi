import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ZoomIn, ZoomOut } from "lucide-react";

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;

// Full-screen viewer: dark background, image centred with space around it.
// - click the dark area / press Esc / X button -> close
// - click the image                            -> zoom in (click again -> back to normal)
// - mouse wheel or the + / - buttons           -> zoom in / out
// - drag a zoomed image                        -> move it around
function ImageViewer({ url, onClose }) {
  const [visible, setVisible] = useState(false);
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef(null);      // { startX, startY, origX, origY } while the mouse is down
  const moved = useRef(false);    // true if the last press was a drag (so it must not count as a click)

  // keeps the zoom inside MIN..MAX; back at 100% the image re-centres
  const zoomBy = (change) => setScale((s) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, s + change)));
  useEffect(() => {
    if (scale === MIN_ZOOM) setPos({ x: 0, y: 0 });
  }, [scale]);

  useEffect(() => {
    setVisible(true); // triggers the fade-in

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

  const onPointerDown = (event) => {
    if (scale === MIN_ZOOM) return; // nothing to move at normal size
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startY: event.clientY, origX: pos.x, origY: pos.y };
    moved.current = false;
    setDragging(true);
  };
  const onPointerMove = (event) => {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.startX;
    const dy = event.clientY - drag.current.startY;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved.current = true;
    setPos({ x: drag.current.origX + dx, y: drag.current.origY + dy });
  };
  const onPointerUp = () => {
    drag.current = null;
    setDragging(false);
  };

  // click on the image: zoom in / back out (ignored if it was really a drag)
  const onImageClick = (event) => {
    event.stopPropagation(); // never closes the viewer
    if (moved.current) {
      moved.current = false;
      return;
    }
    setScale((s) => (s > MIN_ZOOM ? MIN_ZOOM : 2.5));
  };

  const stop = (event) => event.stopPropagation();
  const barButton =
    "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-white transition hover:bg-white/15 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent";

  // Portal: render on top of the whole page, not inside the chat layout
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
      onClick={onClose} // click on the dark area closes
      onWheel={(event) => zoomBy(-event.deltaY * 0.002)} // scroll to zoom
      className={`fixed inset-0 z-[300] flex items-center justify-center overflow-hidden bg-black/90 p-6 backdrop-blur-md transition-opacity duration-200 sm:p-16 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      <button
        type="button"
        title="Close"
        onClick={onClose}
        className="absolute right-4 top-4 z-10 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
      >
        <X size={20} />
      </button>

      <img
        src={url}
        alt="Image preview"
        referrerPolicy="no-referrer"
        draggable={false}
        onClick={onImageClick}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{
          transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})`,
          transition: dragging ? "none" : "transform 0.2s ease",
          cursor: scale > MIN_ZOOM ? (dragging ? "grabbing" : "grab") : "zoom-in",
          touchAction: "none",
        }}
        className="max-h-full max-w-full select-none rounded-2xl object-contain shadow-2xl shadow-black/60"
      />

      {/* zoom controls */}
      <div
        onClick={stop}
        className="absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/10 bg-black/60 px-2 py-1.5 backdrop-blur"
      >
        <button type="button" title="Zoom out" disabled={scale <= MIN_ZOOM} onClick={() => zoomBy(-0.5)} className={barButton}>
          <ZoomOut size={18} />
        </button>
        <button
          type="button"
          title="Reset zoom"
          onClick={() => setScale(MIN_ZOOM)}
          className="min-w-[3.25rem] cursor-pointer text-center text-xs font-medium tabular-nums text-neutral-300 hover:text-white"
        >
          {Math.round(scale * 100)}%
        </button>
        <button type="button" title="Zoom in" disabled={scale >= MAX_ZOOM} onClick={() => zoomBy(0.5)} className={barButton}>
          <ZoomIn size={18} />
        </button>
      </div>
    </div>,
    document.body,
  );
}

// Images shown with an AI answer (from web search).
// 1 image  -> one wide image
// 2 images -> side by side
// 3 images -> first one wide, two below
// 4 images -> 2 x 2 grid
// Click an image to open it in the viewer.
// An image that fails to load is hidden instead of showing a broken icon.
export default function MessageImages({ images }) {
  const [failed, setFailed] = useState([]);
  const [selected, setSelected] = useState(null);
  const visible = (images || []).filter((url) => !failed.includes(url));

  if (visible.length === 0) return null;

  // AI-generated images are square: show them whole (no 16:9 crop) in a smaller box
  const generated = visible.every((url) => url.includes("/generated/"));

  return (
    <>
      <div className={`my-4 grid gap-2 ${generated ? "max-w-md grid-cols-1" : "max-w-xl grid-cols-2"}`}>
        {visible.map((url, index) => {
          const isWide = visible.length === 1 || (visible.length === 3 && index === 0);

          return (
            <button
              key={url}
              type="button"
              onClick={() => setSelected(url)}
              className={`block cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] shadow-lg shadow-black/20 transition hover:border-white/30 ${
                generated ? "aspect-square" : isWide ? "col-span-2 aspect-[16/9]" : "aspect-[4/3]"
              }`}
            >
              <img
                src={url}
                alt="Search result"
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setFailed((prev) => [...prev, url])}
                className="h-full w-full object-cover transition duration-300 hover:scale-[1.03] object-cover object-[50%_20%]"
              />
            </button>
          );
        })}
      </div>

      {selected && (
        <ImageViewer url={selected} onClose={() => setSelected(null)} />
      )}
    </>
  );
}
