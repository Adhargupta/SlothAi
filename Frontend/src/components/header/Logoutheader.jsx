import { LogIn, Loader2, PanelLeft } from "lucide-react";

export default function Logoutheader({ handleSignIn, loading, toggleSidebar }) {
  return (
    <header className="flex h-[65px] shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] px-6 max-sm:px-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          title="Open sidebar"
          aria-label="Open sidebar"
          onClick={toggleSidebar}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/[0.06] hover:text-white md:hidden"
        >
          <PanelLeft size={19} />
        </button>

        <span className="text-sm font-semibold text-neutral-100">
          Your AI assistant
        </span>
      </div>

      <button
        type="button"
        onClick={handleSignIn}
        disabled={loading}
        className="flex h-10 items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.04] px-4 text-xs font-semibold text-neutral-100 transition hover:border-white/30 hover:bg-white/[0.08] disabled:opacity-60"
      >
        {loading ? <Loader2 size={15} className="animate-spin" /> : <LogIn size={15} />}
        {loading ? "Signing in…" : "Sign in"}
      </button>
    </header>
  );
}
