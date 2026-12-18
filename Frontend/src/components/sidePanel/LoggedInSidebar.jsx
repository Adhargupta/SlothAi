import { useContext, useEffect, useRef, useState } from "react";
import {
  Hexagon,
  SquarePen,
  Plus,
  MessageSquare,
  ChevronsUpDown,
  LogOut,
  PanelLeft,
  Search,
  Zap,
} from "lucide-react";
import userContext from "../../context/userContext.js";

// Shows the user's photo; falls back to the first letter of the name
// when there is no URL or the image fails to load.
function UserAvatar({ avatar, name }) {
  const [failed, setFailed] = useState(false);
  const initial = (name || "").trim().charAt(0).toUpperCase() || "U";

  // Retry when the URL changes (e.g. after login with another account)
  useEffect(() => setFailed(false), [avatar]);

  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral-700 text-sm font-bold text-white">
      {avatar && !failed ? (
        <img
          src={avatar}
          alt={name || "User"}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        initial
      )}
    </div>
  );
}

// Groups chats under Today / Yesterday / Previous 7 days / Older (uses updatedAt or createdAt when present)
const GROUP_ORDER = ["Today", "Yesterday", "Previous 7 days", "Older", "Recent chats"];

function groupLabel(chat) {
  const stamp = chat.updatedAt || chat.createdAt;
  const date = stamp ? new Date(stamp) : null;
  if (!date || Number.isNaN(date.getTime())) return "Recent chats";

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const days = Math.floor((startOfToday - date) / 86400000);

  if (date >= startOfToday) return "Today";
  if (days < 1) return "Yesterday";
  if (days < 7) return "Previous 7 days";
  return "Older";
}

export default function LoggedInSidebar({
  sidebarWidth,
  collapsed = false,
  toggleSidebar,
  chats,
  activeChat,
  setActiveChat,
  createChat,
  showMenu,
  setShowMenu,
  handleLogout,
  onUpgrade,
}) {
  // const [chat,setChat] = useState()
  const { conversation,userData } = useContext(userContext)
  const menuRef = useRef(null);
  const [query, setQuery] = useState("");

  const visibleChats = conversation.filter((chat) =>
    (chat.title || "").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const groups = GROUP_ORDER.map((label) => ({
    label,
    chats: visibleChats.filter((chat) => groupLabel(chat) === label),
  })).filter((group) => group.chats.length > 0);
  const planId = userData?.plan || "free";
  const planLabel = planId.charAt(0).toUpperCase() + planId.slice(1);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowMenu(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") setShowMenu(false);
    }

    if (showMenu) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("keydown", handleEscape);
    }

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
}, [showMenu, setShowMenu]);

  const accountMenu = showMenu && (
          <div
            ref={menuRef}
            role="menu"
            className="fixed z-[100] w-56 rounded-2xl border border-white/[0.09] bg-card p-2 shadow-2xl shadow-black/50"
            style={{
              left: `${Math.max(
                8,
                Math.min(
                  collapsed ? 56 : sidebarWidth - 8,
                  (typeof window !== "undefined" ? window.innerWidth : 1200) - 232,
                ),
              )}px`,
              bottom: "24px",
            }}
          >
            <div className="flex gap-3 border-b border-white/[0.07] px-3 py-3">
              <UserAvatar avatar={userData?.avatar} name={userData?.name} />

              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-neutral-200">
                  {userData?.name || "User"}
                </p>
                <p className="mt-1 text-xs text-neutral-400">
                  {planLabel} plan
                  {typeof userData?.credits === "number" && ` · ${userData.credits} credits`}
                </p>
              </div>
            </div>

            <div className="mt-2 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  onUpgrade?.();
                }}
                role="menuitem"
                className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm text-neutral-300 transition hover:bg-white/[0.08] hover:text-white"
              >
                <Zap size={17} className="text-white" />
                <span>{planId === "free" ? "Upgrade plan" : "Plans & credits"}</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                role="menuitem"
                className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm text-neutral-300 transition hover:bg-white/[0.08] hover:text-white"
              >
                <LogOut size={17} />
                <span>Logout</span>
              </button>
            </div>
          </div>
  );

  // Collapsed: slim icon rail (toggle, new chat, chat icons, account)
  if (collapsed) {
    return (
      <aside className="relative flex h-full w-full flex-col items-center border-r border-white/[0.07] bg-panel/95 pb-4">
        <div className="flex h-[65px] w-full shrink-0 items-center justify-center border-b border-white/[0.06]">
          <button
            type="button"
            title="Open sidebar"
            onClick={toggleSidebar}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/[0.07] hover:text-white"
          >
            <PanelLeft size={18} />
          </button>
        </div>

        <button
          type="button"
          title="New chat"
          onClick={createChat}
          className="mt-4 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white text-black shadow-lg shadow-black/30 transition hover:bg-neutral-200 active:scale-[0.96]"
        >
          <Plus size={18} />
        </button>

        <div className="mt-5 h-px w-6 shrink-0 bg-white/[0.07]" />

        <div className="mt-4 flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto px-3">
          {conversation.map((chat) => (
            <button
              key={chat._id}
              type="button"
              title={chat.title}
              onClick={() => setActiveChat(chat._id)}
              className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg transition ${
                activeChat === chat._id
                  ? "bg-white/[0.12] text-white"
                  : "text-neutral-400 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              <MessageSquare size={17} />
            </button>
          ))}
        </div>

        <button
          type="button"
          title="Upgrade plan"
          onClick={onUpgrade}
          className="mb-3 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/[0.07] hover:text-white"
        >
          <Zap size={18} />
        </button>

        <div className="relative mt-auto w-full shrink-0 border-t border-white/[0.07] pt-3">
          <button
            type="button"
            title={userData?.name || "Account"}
            onClick={() => setShowMenu((prev) => !prev)}
            className="mx-auto flex cursor-pointer items-center justify-center rounded-full transition hover:opacity-80"
          >
            <UserAvatar avatar={userData?.avatar} name={userData?.name} />
          </button>
          {accountMenu}
        </div>
      </aside>
    );
  }

  return (
    <aside
      className="relative flex h-full shrink-0 flex-col border-r border-white/[0.07] bg-panel/95 px-3 pb-4"
      style={{
        width: `min(${sidebarWidth}px, 85vw)`,
        minWidth: "220px",
        maxWidth: "420px",
      }}
    >
      {/* Brand */}
      <div className="@container -mx-3 flex h-[65px] shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
            <Hexagon size={19} />
          </div>

          <span className="whitespace-nowrap text-[17px] font-bold tracking-tight">
            Sloth<span className="text-red-400">Ai</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span className="mt-0.5 rounded-full @max-[300px]:hidden border border-white/10 bg-white/[0.08] px-2 py-0.5 text-xs font-semibold uppercase text-white">
            {planId}
          </span>

          <button
            type="button"
            title="New chat"
            onClick={createChat}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/[0.07] hover:text-white @max-[300px]:hidden"
          >
            <SquarePen size={17} />
          </button>

          <button
            type="button"
            title="Close sidebar"
            onClick={toggleSidebar}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/[0.07] hover:text-white"
          >
            <PanelLeft size={17} />
          </button>
        </div>
      </div>

      {/* New chat */}
      <button
        type="button"
        onClick={createChat}
        className="mt-4 flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-white text-sm font-semibold text-black shadow-lg shadow-black/30 transition hover:bg-neutral-200 active:scale-[0.98]"
      >
        <Plus size={18} />
        New Chat
      </button>

      {/* Search (only when the list is long enough to need it) */}
      {conversation.length > 6 && (
        <label className="mt-5 flex h-10 shrink-0 items-center gap-2.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-neutral-400 focus-within:border-white/25">
          <Search size={15} className="shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search chats"
            aria-label="Search chats"
            className="min-w-0 flex-1 bg-transparent text-sm text-neutral-100 outline-none placeholder:text-neutral-400"
          />
        </label>
      )}

      {/* Chats, grouped by date */}
      <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
        {groups.length === 0 && (
          <p className="px-3 py-4 text-sm text-neutral-400">
            {query ? "No chats match your search." : "No chats yet. Start a new one above."}
          </p>
        )}

        {groups.map((group) => (
          <div key={group.label} className="mb-4">
            <div className="px-3 pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-neutral-400">
              {group.label}
            </div>

            <div className="space-y-1">
              {group.chats.map((chat) => (
                <button
                  key={chat._id}
                  type="button"
                  onClick={() => setActiveChat(chat._id)}
                  title={chat.title}
                  className={`group flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition ${
                    activeChat === chat._id
                      ? "border-white/10 bg-white/[0.1] text-white"
                      : "border-transparent text-neutral-400 hover:border-white/[0.06] hover:bg-white/[0.04] hover:text-white"
                  }`}
                >
                  <MessageSquare size={16} className="shrink-0" />

                  <span
                    className={`min-w-0 flex-1 truncate text-[13px] ${
                      activeChat === chat._id ? "font-semibold" : "font-medium"
                    }`}
                  >
                    {chat.title}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Account footer */}
      <div className="relative mt-auto shrink-0 pt-3">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2">
          {/* Account row */}
          <div className="flex items-center gap-3 rounded-lg px-1.5 py-1.5">
            <UserAvatar avatar={userData?.avatar} name={userData?.name} />

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold leading-4 text-neutral-200">
                {userData?.name || "User"}
              </p>
              <p className="mt-0.5 text-xs leading-4 text-neutral-400">
                {planLabel} plan
              </p>
            </div>

            <button
              type="button"
              title="Account menu"
              aria-haspopup="menu"
              aria-expanded={showMenu}
              onClick={() => setShowMenu((prev) => !prev)}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/[0.07] hover:text-white"
            >
              <ChevronsUpDown size={17} />
            </button>
          </div>

          {/* Credits */}
          {typeof userData?.credits === "number" && (
            <div className="px-1.5 pb-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-[0.12em] text-neutral-400">
                  Credits
                </span>
                <span className="text-neutral-300">
                  {userData.credits}
                  <span className="text-neutral-400">
                    {" "}/ {Math.max(userData.totalCredits || 0, userData.credits)}
                  </span>
                </span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-white transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      (userData.credits /
                        Math.max(userData.totalCredits || 0, userData.credits, 1)) *
                        100,
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Upgrade */}
          <button
            type="button"
            onClick={onUpgrade}
            className="flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.07] text-[13px] font-semibold text-white transition hover:bg-white/[0.12] active:scale-[0.98]"
          >
            <Zap size={15} />
            {planId === "free" ? "Upgrade plan" : "Plans & credits"}
          </button>
        </div>

        {accountMenu}
      </div>
    </aside>
  );
}
