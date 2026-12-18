import { MessageSquare, PanelLeft, PanelRight } from "lucide-react";

export default function LoginHeader({
  selectedChat,
  toggleSidebar,
  hasArtifact = false,
  artifactOpen = false,
  toggleArtifact,
}) {
  return (
    <header className="flex h-[65px] shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] px-6 max-sm:px-3">
      <div className="flex min-w-0 items-center gap-3">
        {/* Phones: the sidebar is a drawer, this opens it */}
        <button
          type="button"
          title="Open sidebar"
          aria-label="Open sidebar"
          onClick={toggleSidebar}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/[0.06] hover:text-white md:hidden"
        >
          <PanelLeft size={19} />
        </button>

        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.08] text-white max-sm:hidden">
          <MessageSquare size={18} />
        </div>

        <h1 className="truncate text-sm font-semibold text-neutral-100">
          {selectedChat?.title || "New conversation"}
        </h1>
      </div>

      {/* Only shown once the AI has built something to preview */}
      {hasArtifact && (
        <button
          type="button"
          title={artifactOpen ? "Hide preview" : "Show preview"}
          aria-label={artifactOpen ? "Hide preview" : "Show preview"}
          onClick={toggleArtifact}
          className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition ${
            artifactOpen
              ? "bg-white/[0.08] text-white"
              : "text-neutral-400 hover:bg-white/[0.05] hover:text-white"
          }`}
        >
          <PanelRight size={19} />

          {!artifactOpen && (
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-white" />
          )}
        </button>
      )}
    </header>
  );
}
