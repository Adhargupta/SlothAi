import { Code2, ChevronRight } from "lucide-react";

// Grey "preview" card shown under an AI message that created something.
// Clicking it opens that artifact in the right side panel.
export default function ArtifactChip({ artifact, active, onOpen }) {
  const fileCount = artifact.files.length;

  return (
    <button
      type="button"
      onClick={() => onOpen(artifact.id)}
      className={`mt-3 flex w-full max-w-md items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
        active
          ? "border-white/20 bg-white/[0.08]"
          : "border-white/[0.08] bg-white/[0.04] hover:border-white/15 hover:bg-white/[0.07]"
      }`}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-neutral-400">
        <Code2 size={17} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-neutral-300">
          {artifact.title}
        </span>
        <span className="block text-xs text-neutral-500">
          Click to preview · {fileCount} {fileCount === 1 ? "file" : "files"}
        </span>
      </span>

      <ChevronRight size={16} className="shrink-0 text-neutral-500" />
    </button>
  );
}
