
import {
  Hexagon,
  Command,
  MessageSquare,
  Code2,
  FileText,
  Presentation,
  Image as ImageIcon,
  Globe,
  LogIn,
  Plus,
  ShieldCheck,
  PanelLeft,
} from "lucide-react";

const modes = [
  { name: "Auto", icon: Command },
  { name: "Chat", icon: MessageSquare },
  { name: "Coding", icon: Code2 },
  { name: "PDF", icon: FileText },
  { name: "PPT", icon: Presentation },
  { name: "Image", icon: ImageIcon },
  { name: "Search", icon: Globe },
];

export default function LoggedOutSidebar({
  handleSignIn,
  loading,
  sidebarWidth,
  collapsed = false,
  toggleSidebar,
  setSidebarWidth,
  activeMode,
  setActiveMode,
}) {
  const handleResize = (e) => {
    e.preventDefault();

    const startX = e.clientX;
    const startWidth = sidebarWidth;

    const handleMouseMove = (moveEvent) => {
      const newWidth = startWidth + (moveEvent.clientX - startX);

      setSidebarWidth(Math.min(420, Math.max(220, newWidth)));
    };

    const handleMouseUp = () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  };

  // Collapsed: slim icon rail (toggle, sign in, tool icons, guest)
  if (collapsed) {
    return (
      <aside className="relative flex h-full w-full flex-col items-center bg-[#0f0f10]/95 py-4">
        <button
          type="button"
          title="Open sidebar"
          onClick={toggleSidebar}
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/[0.07] hover:text-white"
        >
          <PanelLeft size={18} />
        </button>

        <button
          type="button"
          title="Sign in"
          onClick={handleSignIn}
          disabled={loading}
          className="mt-4 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white text-black shadow-lg shadow-black/30 transition hover:bg-neutral-200 disabled:opacity-50"
        >
          <LogIn size={17} />
        </button>

        <div className="mt-5 h-px w-6 shrink-0 bg-white/[0.07]" />

        <div className="mt-4 flex flex-1 flex-col items-center gap-1 overflow-y-auto">
          {modes.map(({ name, icon: Icon }) => (
            <button
              key={name}
              type="button"
              title={name}
              onClick={() => setActiveMode(name)}
              className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg transition ${
                activeMode === name
                  ? "bg-white text-black shadow-md shadow-black/30"
                  : "text-neutral-500 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <Icon size={17} />
            </button>
          ))}
        </div>

        <div className="mt-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.04] text-neutral-400">
          <ShieldCheck size={17} />
        </div>
      </aside>
    );
  }

  return (
    <aside
      className="relative flex h-full shrink-0 flex-col bg-[#0f0f10]/95 px-3 py-4"
      style={{
        width: `${sidebarWidth}px`,
        minWidth: "220px",
        maxWidth: "420px",
      }}
    >
      {/* Brand */}
      <div className="flex h-10 shrink-0 items-center justify-between px-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border">
            <Hexagon size={19} />
          </div>

          <span className="whitespace-nowrap text-[17px] font-bold tracking-tight">
            Sloth<span className="text-red-400">Ai</span>
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title="New chat"
            onClick={handleSignIn}
            disabled={loading}
            className="rounded-lg p-2 text-neutral-400 transition hover:bg-white/[0.07] hover:text-white"
          >
            <Plus size={18} />
          </button>

          <button
            type="button"
            title="Close sidebar"
            onClick={toggleSidebar}
            className="cursor-pointer rounded-lg p-2 text-neutral-400 transition hover:bg-white/[0.07] hover:text-white"
          >
            <PanelLeft size={17} />
          </button>
        </div>
      </div>

      {/* Sign-in card */}
      <div className="mt-8 rounded-xl border border-white/[0.06] bg-[#28272a] p-4">
        {/* <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.08] text-white">
          <Hexagon size={19} />
        </div> */}

        <h2 className="text-sm font-semibold text-white text-center">
          Your AI workspace
        </h2>

        <p className="mt-2 text-xs leading-5 text-neutral-400 text-center">
          Sign in to save conversations, explore tools, and continue where you
          left off.
        </p>

        <button
          type="button"
          onClick={handleSignIn}
          disabled={loading}
          className="cursor-pointer mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-white px-3 py-2.5 text-xs font-semibold text-black transition hover:bg-neutral-200 disabled:opacity-50"
        >
          <LogIn size={15} />
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </div>

      {/* Explore tools */}
      <div className="mt-8 px-2 text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-500">
        Explore tools
      </div>

      <div className="mt-3 space-y-1">
        {modes.map(({ name, icon: Icon }) => (
          <button
            key={name}
            type="button"
            onClick={() => setActiveMode(name)}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-xs transition ${
              activeMode === name
                ? "bg-white font-semibold text-black shadow-md shadow-black/30"
                : "text-neutral-400 hover:bg-white/[0.05] hover:text-white"
            }`}
          >
            <Icon size={17} />
            <span>{name}</span>
          </button>
        ))}
      </div>

      {/* Guest status */}
      <div className="mt-auto border-t border-white/[0.07] pt-4">
        <div className="flex items-center gap-3 rounded-xl p-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.04] text-neutral-400">
            <ShieldCheck size={17} />
          </div>

          <div className="min-w-0">
            <p className="text-xs font-medium text-neutral-300">
              Guest mode
            </p>
            <p className="mt-1 text-[10px] text-neutral-500">
              Sign in to get started
            </p>
          </div>
        </div>
      </div>

      {/* Resize handle */}
      <div
        onMouseDown={handleResize}
        className="absolute right-0 top-0 z-50 h-full w-1 cursor-col-resize hover:bg-white/20 active:bg-white/20"
      />
    </aside>
  );
}
