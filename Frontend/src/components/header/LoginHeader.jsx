import { MessageSquare, PanelLeft, PanelRight } from "lucide-react";

export default function LoginHeader({
  selectedChat,
  messageCount,
  toggleSidebar,
  hasArtifact = false,
  artifactOpen = false,
  toggleArtifact,
}) {
  return (
    <header className="flex h-[65px] shrink-0 items-center justify-between border-b border-white/[0.06] px-6 max-sm:px-4">
      <div className="flex min-w-0 items-center gap-3">
        {/* <button
        type="button"
        title="Sidebar"
        onClick={toggleSidebar}
        className="rounded-lg p-2 text-neutral-500 transition hover:bg-white/[0.05] hover:text-white ml-[-12px]"
      >
        <PanelLeft size={18} />
      </button> */}
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.08] text-white">
          <MessageSquare size={18} />
        </div>

        <h1 className="truncate text-sm font-semibold text-neutral-100">
          {selectedChat?.title || "New conversation"}
        </h1>

        <span className="shrink-0 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[10px] text-neutral-400 max-sm:hidden">
          {messageCount} Messages
        </span>
      </div>

      <button
        type="button"
        title={
          hasArtifact
            ? artifactOpen
              ? "Hide preview"
              : "Show preview"
            : "Preview appears when the AI builds something"
        }
        onClick={toggleArtifact}
        disabled={!hasArtifact}
        className={`relative rounded-lg p-2 transition disabled:cursor-not-allowed disabled:opacity-40 ${
          artifactOpen
            ? "bg-white/[0.08] text-white"
            : "text-neutral-500 hover:bg-white/[0.05] hover:text-white"
        }`}
      >
        <PanelRight size={18} />

        {hasArtifact && !artifactOpen && (
          <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-white" />
        )}
      </button>
    </header>
  );
}