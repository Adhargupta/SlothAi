import { Hexagon, LogIn } from "lucide-react";

export default function Logoutheader({ handleSignIn, loading }) {
  return (
    <header className="flex h-[65px] shrink-0 items-center justify-between border-b border-white/[0.06] px-6 max-sm:px-4">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.08] text-white">
          <Hexagon size={18} />
        </div>

        <span className="text-sm font-semibold text-neutral-100">
          Your AI assistant
        </span>

        <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[10px] text-neutral-400 max-sm:hidden">
          Preview
        </span>
      </div>

      <button
        type="button"
        onClick={handleSignIn}
        disabled={loading}
        className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-neutral-200 transition hover:border-white/30 hover:bg-white/[0.08] disabled:opacity-50"
      >
        <LogIn size={15} />
        {loading ? "Signing in..." : "Sign in"}
      </button>
    </header>
  );
}