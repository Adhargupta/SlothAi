import { useState, useEffect, useRef, useContext } from "react";
import { signInWithPopup, signOut } from "firebase/auth";
import { toast, Toaster } from "sonner";
import { auth, googleAuthProvider } from "../../utils/firebase";
import { api } from "../../utils/axios";
import { FcGoogle } from "react-icons/fc";

import {
  PanelLeft,
  MessageSquare,
  Hexagon,
  Command,
  Copy,
  Check,
  Volume2,
  Square,
  Code2,
  FileText,
  Presentation,
  Image as ImageIcon,
  Globe,
  Paperclip,
  Mic,
  ArrowUp,
  GripVertical,
  X,
  Zap,
  Loader2,
} from "lucide-react";

import Markdown from "../components/Markdown";
import LoggedOutSidebar from "../components/sidePanel/LoggedOutSidebar";
import LoggedInSidebar from "../components/sidePanel/LoggedInSidebar";
import Logoutheader from "../components/header/Logoutheader";
import LoginHeader from "../components/header/LoginHeader";
import userContext from "../context/userContext";
import ArtifactPanel from "../components/artifact/ArtifactPanel";
import { extractArtifacts, normalizeArtifact, DEMO_REPLY } from "../components/artifact/artifactUtils";
import AssistantContent from "../components/AssistantContent";
import ArtifactChip from "../components/artifact/ArtifactChip";
import PdfCard from "../components/PdfCard";
import PptCard from "../components/PptCard";
import PricingModal from "../components/PricingModal";
import { createConversation } from "../features/conversation/createConversion.js";
import { getMessages, CONVERSATION_NOT_FOUND } from "../features/conversation/getMessages.js";
import { updateTitle, makeTitle } from "../features/conversation/updateTitle.js";
import { agentMessage } from "../features/conversation/agentMessage.js";
import { updateArtifact } from "../features/conversation/updateArtifact.js";

// Conversation id lives in the URL as /c/<id>
const getChatIdFromUrl = () => {
  const match = window.location.pathname.match(/^\/c\/([^/]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
};

const MIN_SIDEBAR_WIDTH = 220;
const MAX_SIDEBAR_WIDTH = 420;
const DEFAULT_SIDEBAR_WIDTH = 278;
const COLLAPSED_SIDEBAR_WIDTH = 64; // icon rail shown when the sidebar is closed

const MIN_ARTIFACT_WIDTH = 340;
const MAX_ARTIFACT_WIDTH = 900;
const DEFAULT_ARTIFACT_WIDTH = 520;

// Suggestion cards on the welcome screen: clicking one fills the text box
const SUGGESTIONS = [
  {
    icon: Code2,
    title: "Explain a concept",
    text: "Explain how async/await works in JavaScript with a simple example",
  },
  {
    icon: FileText,
    title: "Write an email",
    text: "Write a professional email asking my manager for a project deadline extension",
  },
  {
    icon: Globe,
    title: "Build a landing page",
    text: "Build a responsive landing page for a coffee shop using HTML and CSS",
  },
  {
    icon: MessageSquare,
    title: "Brainstorm ideas",
    text: "Give me 10 creative side project ideas I can build over a weekend",
  },
];

// While the first message of a brand-new chat waits for its conversation to be
// created, the message is shown under this temporary key.
const PENDING_KEY = "__pending__";

// Attachments
const MAX_FILES = 5;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ACCEPTED_FILES =
  "image/*,.pdf,.txt,.md,.csv,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx";

const formatSize = (bytes) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

// Voice input (Web Speech API). Chrome, Edge and Safari expose it;
// Firefox does not.
const SpeechRecognition =
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : undefined;

const initialChats = [
  { id: 1, title: "what is js with example?", messages: 2 },
  { id: 2, title: "hello", messages: 1 },
];

const modes = [
  { name: "Auto", icon: Command, id:'auto' },
  { name: "Chat", icon: MessageSquare, id:'chat' },
  { name: "Coding", icon: Code2, id:'coding' },
  { name: "PDF", icon: FileText, id:'pdf' },
  { name: "PPT", icon: Presentation, id:'ppt' },
  { name: "Image", icon: ImageIcon, id:'image' },
  { name: "Search", icon: Globe, id: 'search'},
];


const PLACEHOLDERS = {
  auto: "Message SlothAi…",
  chat: "Message SlothAi…",
  coding: "Describe what you want to build…",
  pdf: "What should the PDF be about?",
  ppt: "What should the presentation cover?",
  image: "Describe the image you want…",
  search: "Search the web…",
};

const THINKING_TEXT = {
  auto: "Thinking…",
  chat: "Thinking…",
  coding: "Building your project…",
  pdf: "Writing your PDF…",
  ppt: "Building your presentation…",
  image: "Generating image, this can take up to a minute…",
  search: "Searching the web…",
};

// Copy (and, for AI messages, speak) buttons under a message.
// Dimmed until the message is hovered / focused, so they are always discoverable.
function MessageActions({ text, canSpeak = false, align = "start" }) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const copyTimer = useRef(null);
  const ttsSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(
    () => () => {
      clearTimeout(copyTimer.current);
      if (speaking && ttsSupported) window.speechSynthesis.cancel();
    },
    [speaking, ttsSupported],
  );

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
      }
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy the message.");
    }
  };

  const handleSpeak = () => {
    if (!ttsSupported) {
      toast.error("Text-to-speech isn't supported in this browser.");
      return;
    }
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    synth.cancel();
    // read plain words, not markdown symbols
    const plain = text
      .replace(/```[\s\S]*?```/g, " code block. ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, "")
      .replace(/\|/g, ", ")
      .replace(/[*_`#>]/g, "")
      .replace(/^\s*[-•+]\s+/gm, "")
      .replace(/\s+/g, " ")
      .trim();
    const utterance = new SpeechSynthesisUtterance(plain);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(utterance);
  };

  const btn =
    "flex h-8 w-8 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40";

  return (
    <div
      className={`mt-1 flex gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 ${
        align === "end" ? "justify-end" : "justify-start"
      }`}
    >
      <button
        type="button"
        onClick={handleCopy}
        className={btn}
        title={copied ? "Copied" : "Copy"}
        aria-label="Copy message"
      >
        {copied ? <Check size={15} /> : <Copy size={15} />}
      </button>

      {canSpeak && (
        <button
          type="button"
          onClick={handleSpeak}
          className={`${btn} ${speaking ? "text-white" : ""}`}
          title={speaking ? "Stop" : "Read aloud"}
          aria-label={speaking ? "Stop reading" : "Read message aloud"}
        >
          {speaking ? <Square size={14} /> : <Volume2 size={15} />}
        </button>
      )}
    </div>
  );
}

export default function Hero() {
  const [userId,setUserId] = useState('')
  const {
    userData,
    handleUserData,
    setUserData,
    setConverstion,
    conversation
  } = useContext(userContext);

  useEffect(()=>{
    setUserId(userData?.userId)
  },[userData])
  useEffect(()=>{
    console.log(userId)
  },[userId])

  // Restore session on page load. If the URL has no conversation id
  // (/c/<id>), start a fresh conversation. The ref stops StrictMode's
  // double effect run from creating two.
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;

    const restoreSession = async () => {
      const user = await handleUserData();

      if (user) {
        // No conversation is created here: the welcome screen shows until
        // the user sends a first message (or opens /c/<id> / a past chat).
        setIsLoggedIn(true);
      } else {
        setIsLoggedIn(false);
        setActiveChat(undefined);
      }
    };

    restoreSession();
  }, []);
  // Authentication
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const loginRef = useRef(null);
  const [showLogin, setShowLogin] = useState(false);
  const handleSignIn = () => {
    setShowLogin(true);
  };

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (loginRef.current && !loginRef.current.contains(event.target)) {
        setShowLogin(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") setShowLogin(false);
    };

    if (showLogin) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("keydown", handleEscape);
    }

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showLogin]);
  const [loading, setLoading] = useState(false);

  // Sidebar
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const [activeMode, setActiveMode] = useState("auto");
  const [showMenu, setShowMenu] = useState(false);
  const [showPricing, setShowPricing] = useState(false);
  const [sidebarVisible, setSidebarVisible] = useState(
    () => typeof window === "undefined" || window.innerWidth >= 768,
  );
  const abortRef = useRef(null); // lets the Stop button cancel the request that is in flight

  // Chat
  const [chats, setChats] = useState(initialChats);
  const [activeChat, setActiveChat] = useState(getChatIdFromUrl);
  const [prompt, setPrompt] = useState("");

  // Attachments + voice input
  const [attachments, setAttachments] = useState([]);
  const fileInputRef = useRef(null);
  const promptRef = useRef(null);

  // Composer grows with the text (up to ~6 lines), then scrolls
  useEffect(() => {
    const el = promptRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [prompt]);
  const [pendingNew, setPendingNew] = useState(false); // first message is waiting for its conversation
  const sendingRef = useRef(false); // blocks double-sends while a conversation is being created / the AI is answering
  const [thinkingChat, setThinkingChat] = useState(null); // id of the chat the AI is currently answering in
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);
  const speechBaseRef = useRef(""); // text that was in the box when the mic started
  const speechFinalRef = useRef(""); // confirmed speech since the mic started

  const [messages, setMessages] = useState({
    1: [
      { role: "user", content: "what is js with example?" },
      { role: "assistant", content: "demo" },
    ],
    2: [{ role: "user", content: "hello" }],
  });

  const resizeRef = useRef(false);

  const selectedChat = chats.find((chat) => chat.id === activeChat);
  const displayChat = activeChat || (pendingNew ? PENDING_KEY : undefined);

  // Artifact (preview + code) panel: only exists once the AI has built something
  const [artifacts, setArtifacts] = useState({});
  const [selectedArtifactId, setSelectedArtifactId] = useState(null);
  const [artifactOpen, setArtifactOpen] = useState(false);
  const [artifactWidth, setArtifactWidth] = useState(DEFAULT_ARTIFACT_WIDTH);
  const [isArtifactResizing, setIsArtifactResizing] = useState(false);
  const artifactResizeRef = useRef(false);

  const chatArtifacts = artifacts[activeChat] || [];
  const activeArtifact =
    chatArtifacts.find((artifact) => artifact.id === selectedArtifactId) ||
    chatArtifacts[chatArtifacts.length - 1] ||
    null;
  const showArtifactPanel = artifactOpen && Boolean(activeArtifact);

  // Edit -> Save in the artifact panel. Saves the new files in the db, then in state.
  // Artifacts that came from a ```html block (string id) were never stored by the backend, so they only update locally.
  async function saveArtifact(artifactId, files) {
    if (typeof artifactId === "number") {
      const ok = await updateArtifact({ conversationId: activeChat, artifactId, files });
      if (!ok) return false;
    }
    setArtifacts((prev) => ({
      ...prev,
      [activeChat]: (prev[activeChat] || []).map((artifact) =>
        artifact.id === artifactId ? { ...artifact, files } : artifact,
      ),
    }));
    return true;
  }

  // Call this with every AI reply. Artifacts come from two places:
  //  1. the backend (coding agent): [{ id, type, title, files: [{ name, content }] }]
  //  2. ```html / ```svg blocks inside the reply text
  // Either way the side panel opens by itself.
  function addAssistantMessage(chatId, rawText, images = [], backendArtifacts = [], documents = []) {
    const { text, artifacts: fromText } = extractArtifacts(rawText);
    const built = [...backendArtifacts.map(normalizeArtifact), ...fromText];

    setMessages((prev) => ({
      ...prev,
      [chatId]: [
        ...(prev[chatId] || []),
        // artifactIds -> the grey preview cards shown under this message
        { role: "assistant", content: text, images, documents, artifactIds: built.map((artifact) => artifact.id) },
      ],
    }));

    if (built.length) {
      setArtifacts((prev) => ({
        ...prev,
        [chatId]: [...(prev[chatId] || []), ...built],
      }));
      setSelectedArtifactId(built[built.length - 1].id);
      setArtifactOpen(true);
    }
  }

  // ---------------- LOGIN ----------------

  async function googleLogin() {
    if (loading) return;

    setLoading(true);

    try {
      const result = await signInWithPopup(auth, googleAuthProvider);

      const token = await result.user.getIdToken();
      // console.log(token);
      

      const response = await api.post(
        "/auth/api/login",
        { token },
        { withCredentials: true },
      );
      const user = await handleUserData();

      setIsLoggedIn(Boolean(user));
      setShowLogin(false);
      // console.log("login details", response.data);

      // Stay on the welcome screen; the conversation is created on the first message

      toast.success("Welcome to SlothAi!");
    } catch (error) {
      console.error(
        "Google login error:",
        error.response?.data || error.message,
      );

      toast.error(
        error.response?.data?.message || "Unable to sign in. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  // ---------------- LOGOUT ----------------

  // async function handleLogout() {
  //   try {
  //     await api.post("/auth/api/logout", {}, { withCredentials: true });

  //     await signOut(auth);

  //     setIsLoggedIn(false);
  //     setShowMenu(false);

  //     toast.success("Logged out successfully!");
  //   } catch (error) {
  //     console.error("Logout error:", error);
  //     toast.error("Something went wrong");
  //   }
  // }
  const handleLogout = async () => {
    try {
      const response = await api.post("/auth/api/logout", {
        method: "POST",
        credentials: "include",
      });
      const data = await response.data;

      // console.log(data);
      if (response.data.message === "Logout successful") {
        // console.log("done");
        setIsLoggedIn(false);
        setShowMenu(false);
        setUserData(null);
        setActiveChat(undefined);
        toast.success("logout successfully");
      }

      // if (response.ok) {
      //   console.log(data.message);
      //   toast.success('logout successfully')
      //   // Redirect to login page or update your auth state here
      // } else {
      //   console.error(data.message);
      //   toast.error('Something went wrong')
      // }
    } catch (error) {
      console.error("Logout error:", error);
      toast.error("Something went wrong");
    }
  };

  // ---------------- NEW CHAT ----------------

  // "New Chat" only opens the welcome screen. The conversation itself is
  // created by sendMessage() when the first message is sent.
  function startNewChat() {
    stopListening(true);
    setActiveChat(undefined); // URL goes back to "/"
    setPrompt("");
    setAttachments([]);
    setTimeout(() => promptRef.current?.focus(), 0);
  }

  // ---------------- ATTACHMENTS ----------------

  function handleFilesPicked(event) {
    const picked = Array.from(event.target.files || []);
    event.target.value = ""; // lets the user pick the same file again later
    if (!picked.length) return;

    const accepted = [];
    let slots = MAX_FILES - attachments.length;

    for (const file of picked) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} is larger than 10 MB`);
        continue;
      }
      if (slots <= 0) {
        toast.error(`You can attach up to ${MAX_FILES} files`);
        break;
      }
      accepted.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        name: file.name,
        size: file.size,
        type: file.type,
        file, // the real File object, ready for FormData when the backend supports it
      });
      slots -= 1;
    }

    if (accepted.length) setAttachments((prev) => [...prev, ...accepted]);
  }

  function removeAttachment(id) {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  }

  // ---------------- VOICE INPUT ----------------

  // discard = true drops anything the recognizer has not delivered yet
  // (used when the message is sent while the mic is still on).
  function stopListening(discard = false) {
    const recognition = recognitionRef.current;
    if (!recognition) return;

    if (discard) recognition.onresult = null;
    recognition.stop();
  }

  function toggleMic() {
    if (isListening) {
      stopListening();
      return;
    }

    if (!SpeechRecognition) {
      toast.error("Voice input is not supported in this browser. Try Chrome, Edge or Safari.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = true; // keep listening until the user clicks the mic again
    recognition.interimResults = true; // show words while they are being spoken

    speechBaseRef.current = prompt ? `${prompt.replace(/\s+$/, "")} ` : "";
    speechFinalRef.current = "";

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event) => {
      let interim = "";

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0].transcript;

        if (event.results[i].isFinal) {
          const spacer =
            speechFinalRef.current && !/^\s/.test(piece) ? " " : "";
          speechFinalRef.current += spacer + piece;
        } else {
          interim += piece;
        }
      }

      const spacer =
        interim && speechFinalRef.current && !/^\s/.test(interim) ? " " : "";
      setPrompt(speechBaseRef.current + speechFinalRef.current + spacer + interim);
    };

    recognition.onerror = (event) => {
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        toast.error("Microphone access was blocked. Allow it in your browser settings.");
      } else if (event.error === "audio-capture") {
        toast.error("No microphone was found.");
      } else if (event.error === "network") {
        toast.error("Voice input needs an internet connection.");
      }
      // "no-speech" and "aborted" are normal, so they stay silent
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (error) {
      console.error("Voice input error:", error);
      recognitionRef.current = null;
    }
  }

  // Turn the mic off if the page is closed while it is listening
  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
    };
  }, []);

  // ---------------- SEND MESSAGE ----------------

  async function sendMessage(event) {
    event.preventDefault();

    const text = prompt.trim();
    if (!text || sendingRef.current) return;

    // Guests have to sign in before a conversation can be started
    if (!isLoggedIn) {
      handleSignIn();
      return;
    }

    // No credits left: send them to the plans instead of failing later
    if (typeof userData?.credits === "number" && userData.credits <= 0) {
      setShowPricing(true);
      return;
    }

    sendingRef.current = true;

    try {
      stopListening(true);
      const sentFiles = attachments.map(({ id, name, size }) => ({ id, name, size }));

      const userMessage = { role: "user", content: text, attachments: sentFiles };

      // No conversation selected -> create it now, on the first message.
      // The message is shown (and the box cleared) straight away, without
      // waiting for the server.
      let chatId = activeChat;
      let createdChat = null;

      if (!chatId) {
        const savedAttachments = attachments;

        setMessages((prev) => ({ ...prev, [PENDING_KEY]: [userMessage] }));
        setPendingNew(true);
        setPrompt("");
        setAttachments([]);

        createdChat = await createConversation();

        if (!createdChat) {
          // Put everything back so nothing the user typed is lost
          setMessages(({ [PENDING_KEY]: _pending, ...rest }) => rest);
          setPendingNew(false);
          setPrompt(text);
          setAttachments(savedAttachments);
          toast.error("Unable to start a new chat");
          return;
        }

        chatId = createdChat._id;
      }

      // Move the message into its conversation
      setMessages(({ [PENDING_KEY]: _pending, ...rest }) => ({
        ...rest,
        [chatId]: [...(rest[chatId] || []), userMessage],
      }));

      // First message of a conversation -> use it as the sidebar title
      const existing = conversation.find((chat) => chat._id === chatId);
      const isFirstMessage = createdChat ? true : !messages[chatId]?.length;

      if (createdChat || (existing?.title === "New Chat" && isFirstMessage)) {
        const title = makeTitle(text);

        setConverstion((prev) =>
          createdChat
            ? [{ ...createdChat, title }, ...prev.filter((chat) => chat._id !== chatId)]
            : prev.map((chat) => (chat._id === chatId ? { ...chat, title } : chat)),
        );
        updateTitle(chatId, title);
      }

      // Open the new conversation (the URL follows activeChat -> /c/<id>)
      if (createdChat) {
        setActiveChat(chatId);
        setPendingNew(false);
      } else {
        setPrompt("");
        setAttachments([]);
      }

      // Temporary: type "/demo" to simulate an AI reply that builds a preview
      // (no agent call). Remove when you no longer need it.
      if (text.startsWith("/demo")) {
        try {
          await api.post("/chat/converstion/saveMessage", {
            conversationId: chatId,
            role: "user",
            content: text,
          });
        } catch (error) {
          console.log(error);
        }

        setTimeout(() => addAssistantMessage(chatId, DEMO_REPLY), 600);
        return;
      }

      // Ask the agent. The agent service saves the user message and the AI
      // reply itself, so nothing is saved from here.
      setThinkingChat(chatId);

      const controller = new AbortController();
      abortRef.current = controller;

      const reply = await agentMessage({userId: userId, conversationId: chatId, prompt: text, agent:activeMode, signal: controller.signal });

      if (reply?.cancelled) {
        toast("Stopped. If the reply was already being written, it may appear when you reload.");
      } else if (reply?.noCredits) {
        setUserData((prev) => (prev ? { ...prev, credits: 0 } : prev));
        setShowPricing(true);
      } else if (reply?.failed) {
        // The AI errored: nothing was charged and nothing was saved
        toast.error("The AI hit an error and wasn't charged. Please try again.");
      } else if (reply) {
        addAssistantMessage(chatId, reply.answer, reply.images, reply.artifacts, reply.documents);
        // Keep the credits bar in the sidebar in sync with the server
        if (typeof reply.credits === "number") {
          setUserData((prev) => (prev ? { ...prev, credits: reply.credits } : prev));
        }
      } else {
        toast.error("The AI didn't respond. Please try again.");
      }
    } finally {
      abortRef.current = null;
      setThinkingChat(null);
      sendingRef.current = false;
    }
  }

  function stopGenerating() {
    abortRef.current?.abort();
  }

  const outOfCredits = typeof userData?.credits === "number" && userData.credits <= 0;
  const closeSidebarOnMobile = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) setSidebarVisible(false);
  };

  // ---------------- SIDEBAR RESIZING ----------------

  useEffect(() => {
    function handlePointerMove(event) {
      if (!resizeRef.current) return;

      const maxWidth = Math.min(MAX_SIDEBAR_WIDTH, window.innerWidth - 300);

      const newWidth = Math.max(
        MIN_SIDEBAR_WIDTH,
        Math.min(maxWidth, event.clientX),
      );

      setSidebarWidth(newWidth);
    }

    function handlePointerUp() {
      resizeRef.current = false;
      setIsResizing(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, []);

  function startResizing(event) {
    event.preventDefault();

    resizeRef.current = true;
    setIsResizing(true);

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }

  // ---------------- ARTIFACT PANEL RESIZING ----------------

  useEffect(() => {
    function handlePointerMove(event) {
      if (!artifactResizeRef.current) return;

      // Keep at least ~360px for the conversation
      const maxWidth = Math.max(
        MIN_ARTIFACT_WIDTH,
        Math.min(MAX_ARTIFACT_WIDTH, window.innerWidth - 360),
      );

      setArtifactWidth(
        Math.max(
          MIN_ARTIFACT_WIDTH,
          Math.min(maxWidth, window.innerWidth - event.clientX),
        ),
      );
    }

    function handlePointerUp() {
      if (!artifactResizeRef.current) return;

      artifactResizeRef.current = false;
      setIsArtifactResizing(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  function startArtifactResizing(event) {
    event.preventDefault();

    artifactResizeRef.current = true;
    setIsArtifactResizing(true);

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }

  // ---------------- LOAD SAVED MESSAGES ----------------

  // Fetch the saved messages whenever a conversation is opened
  useEffect(() => {
    if (!isLoggedIn || !activeChat) return;

    let cancelled = false;

    (async () => {
      const loaded = await getMessages(activeChat);
      if (cancelled) return;

      // The conversation in the URL does not exist for this user -> welcome screen
      if (loaded === CONVERSATION_NOT_FOUND) {
        setActiveChat(undefined);
        return;
      }

      if (!loaded) return;

      // Saved artifacts of this chat -> side panel (stays closed until the user opens it)
      const saved = loaded.flatMap((message) =>
        (message.artifacts || []).map(normalizeArtifact),
      );
      if (saved.length) {
        setArtifacts((prev) => (prev[activeChat]?.length ? prev : { ...prev, [activeChat]: saved }));
      }

      // Remember which artifacts belong to which message (for the preview cards)
      const withArtifactIds = loaded.map((message) => ({
        ...message,
        artifactIds: (message.artifacts || []).map((artifact) => artifact.id),
      }));

      // Keep what is already in state if the user sent something meanwhile
      setMessages((prev) =>
        prev[activeChat]?.length ? prev : { ...prev, [activeChat]: withArtifactIds },
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [activeChat, isLoggedIn]);

  // Scroll to the newest message
  const bottomRef = useRef(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, activeChat, thinkingChat]);

  // ---------------- CONVERSATION ID IN URL ----------------

  // activeChat -> URL (/c/<id>). Covers sidebar clicks and new chats.
  useEffect(() => {
    const path = activeChat ? `/c/${encodeURIComponent(activeChat)}` : "/";
    if (window.location.pathname !== path) {
      window.history.pushState({}, "", path);
    }
  }, [activeChat]);

  // URL -> activeChat for browser back/forward
  useEffect(() => {
    const handlePopState = () => setActiveChat(getChatIdFromUrl());
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // ---------------- RENDER ----------------

  return (
    <div className="h-screen overflow-hidden bg-canvas text-neutral-100">
      <Toaster position="top-right" theme="dark" richColors />

      <PricingModal open={showPricing} onClose={() => setShowPricing(false)} />

      {/* Ambient background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-white/[0.03] blur-[150px]" />
        <div className="absolute -right-40 top-20 h-[500px] w-[500px] rounded-full bg-white/[0.03] blur-[160px]" />
      </div>

      <div className="relative flex h-full w-full">
        {/* SIDEBAR */}
        {/* Dark backdrop behind the sidebar drawer on phones */}
        {sidebarVisible && (
          <div
            aria-hidden="true"
            onClick={() => setSidebarVisible(false)}
            className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[2px] md:hidden"
          />
        )}

        <div
          className={`shrink-0 overflow-hidden ${
            isResizing ? "" : "transition-[width] duration-300 ease-out"
          } ${
            sidebarVisible
              ? "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:shadow-2xl max-md:shadow-black/60"
              : "max-md:hidden"
          }`}
          style={{
            width: sidebarVisible
              ? `min(${sidebarWidth}px, 85vw)`
              : COLLAPSED_SIDEBAR_WIDTH,
          }}
        >
            {isLoggedIn ? (
              <LoggedInSidebar
                sidebarWidth={sidebarWidth}
                collapsed={!sidebarVisible}
                toggleSidebar={() => setSidebarVisible((prev) => !prev)}
                chats={chats}
                activeChat={activeChat}
                setActiveChat={(id) => {
                  setActiveChat(id);
                  closeSidebarOnMobile();
                }}
                createChat={() => {
                  startNewChat();
                  closeSidebarOnMobile();
                }}
                showMenu={showMenu}
                setShowMenu={setShowMenu}
                handleLogout={handleLogout}
                onUpgrade={() => setShowPricing(true)}
              />
            ) : (
              <LoggedOutSidebar
                sidebarWidth={sidebarWidth}
                setSidebarWidth={setSidebarWidth}
                collapsed={!sidebarVisible}
                toggleSidebar={() => setSidebarVisible((prev) => !prev)}
                activeMode={activeMode}
                setActiveMode={setActiveMode}
                handleSignIn={handleSignIn}
                loading={loading}
              />
            )}
        </div>

        {sidebarVisible && (
          <>
            {/* RESIZE HANDLE */}
            <div
              role="separator"
              aria-label="Resize sidebar"
              aria-orientation="vertical"
              aria-valuenow={sidebarWidth}
              aria-valuemin={MIN_SIDEBAR_WIDTH}
              aria-valuemax={MAX_SIDEBAR_WIDTH}
              tabIndex={0}
              onPointerDown={startResizing}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") {
                  setSidebarWidth((width) =>
                    Math.max(MIN_SIDEBAR_WIDTH, width - 10),
                  );
                }

                if (event.key === "ArrowRight") {
                  setSidebarWidth((width) =>
                    Math.min(MAX_SIDEBAR_WIDTH, width + 10),
                  );
                }
              }}
              className={`group relative z-20 flex w-1 shrink-0 cursor-col-resize items-center justify-center max-md:hidden ${
                isResizing ? "bg-white/20" : ""
              }`}
            >
              <div
                className={`absolute flex h-12 w-4 items-center justify-center rounded-full border border-white/10 bg-card text-neutral-400 shadow-lg transition ${
                  isResizing
                    ? "opacity-100"
                    : "opacity-0 group-hover:opacity-100"
                }`}
              >
                <GripVertical size={13} />
              </div>
            </div>
          </>
        )}

        {/* MAIN AREA */}
        <main className="flex h-full min-w-0 flex-1 flex-col">
          {/* HEADER */}
          {isLoggedIn ? (
            <LoginHeader
              selectedChat={selectedChat}
              messageCount={messages[activeChat]?.length || 0}
              toggleSidebar={() => setSidebarVisible((prev) => !prev)}
              hasArtifact={Boolean(activeArtifact)}
              artifactOpen={showArtifactPanel}
              toggleArtifact={() => setArtifactOpen((prev) => !prev)}
            />
          ) : (
            <Logoutheader
              handleSignIn={handleSignIn}
              loading={loading}
              toggleSidebar={() => setSidebarVisible((prev) => !prev)}
            />
          )}

          {/* SHARED MAIN CONTENT */}
          <section className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-6 py-8 max-sm:px-4">
              {messages[displayChat]?.length ? (
                <div className="space-y-6">
                  {messages[displayChat].map((message, index) =>
                    message.role === "user" ? (
                      // USER: right side
                      <div
                        key={`${displayChat}-${index}`}
                        className="group flex justify-end"
                      >
                        <div className="flex max-w-[80%] flex-col items-end">
                        <div className="whitespace-pre-wrap break-words rounded-2xl bg-raised px-4 py-3 text-[15px] leading-7 text-neutral-50">
                          {message.attachments?.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-1.5 whitespace-normal">
                              {message.attachments.map((file) => (
                                <span
                                  key={file.id}
                                  className="flex max-w-[220px] items-center gap-1.5 rounded-lg bg-black/30 px-2 py-1 text-xs text-neutral-300"
                                >
                                  <FileText size={13} className="shrink-0" />
                                  <span className="truncate">{file.name}</span>
                                </span>
                              ))}
                            </div>
                          )}
                          {message.content}
                        </div>
                        {message.content && (
                          <MessageActions text={message.content} align="end" />
                        )}
                        </div>
                      </div>
                    ) : (
                      // AI: left side
                      <div
                        key={`${displayChat}-${index}`}
                        className="group flex justify-start gap-3 sm:gap-4"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] text-white">
                          <Hexagon size={18} />
                        </div>

                        <div className="min-w-0 max-w-[80%] flex-1">
                          <AssistantContent
                            content={message.content}
                            images={message.images}
                          />
                          {/* Generated files: PDF -> page preview, PPT -> slide preview, both have a download button */}
                          {(message.documents || []).map((doc) =>
                            doc.type === "ppt" ? (
                              <PptCard key={doc.id || doc.url} doc={doc} />
                            ) : (
                              <PdfCard key={doc.id || doc.url} doc={doc} />
                            ),
                          )}
                          {/* Grey preview cards: click -> opens it in the side panel */}
                          {(message.artifactIds || []).map((id) => {
                            const artifact = (artifacts[displayChat] || []).find((item) => item.id === id);
                            return artifact ? (
                              <ArtifactChip
                                key={id}
                                artifact={artifact}
                                active={artifactOpen && activeArtifact?.id === id}
                                onOpen={(artifactId) => {
                                  setSelectedArtifactId(artifactId);
                                  setArtifactOpen(true);
                                }}
                              />
                            ) : null;
                          })}
                          {message.content && (
                            <MessageActions text={message.content} canSpeak />
                          )}
                        </div>
                      </div>
                    ),
                  )}

                  {/* AI is answering */}
                  {thinkingChat && thinkingChat === displayChat && (
                    <div className="flex justify-start gap-3 sm:gap-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] text-white">
                        <Hexagon size={18} />
                      </div>

                      <div
                        className="flex items-center gap-1.5 pt-1"
                        role="status"
                        aria-label="SlothAi is thinking"
                      >
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-neutral-400" />
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-neutral-400 [animation-delay:200ms]" />
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-neutral-400 [animation-delay:400ms]" />
                        <span className="ml-2 text-xs text-neutral-400">
                          {THINKING_TEXT[activeMode] || "Thinking…"}
                        </span>
                      </div>
                    </div>
                  )}
                  <div ref={bottomRef} />
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center text-center">
                  <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.08] text-white">
                    <Hexagon size={26} />
                  </div>

                  <h2 className="text-3xl font-semibold tracking-tight text-white max-sm:text-2xl">
                    {userData?.name
                      ? `Hi ${userData.name.trim().split(" ")[0]}, what can I help you with?`
                      : "What can I help you with?"}
                  </h2>

                  <p className="mt-2 max-w-md text-sm leading-6 text-neutral-400">
                    Ask a question, write some code, or pick a suggestion to
                    get started.
                  </p>

                  <div className="mt-6 grid w-full grid-cols-2 gap-2.5 text-left lg:grid-cols-4">
                    {SUGGESTIONS.map(({ icon: Icon, title, text }) => (
                      <button
                        key={title}
                        type="button"
                        onClick={() => {
                          setPrompt(text);
                          promptRef.current?.focus();
                        }}
                        className="group flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-raised px-3.5 py-3 transition hover:border-white/20 hover:bg-[#323135] active:scale-[0.99]"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-neutral-200">
                          <Icon size={13} />
                        </span>

                        <span className="min-w-0">
                          <span className="block text-[13px] font-semibold text-neutral-50">
                            {title}
                          </span>
                          <span className="mt-0.5 line-clamp-3 block text-xs leading-5 text-neutral-400">
                            {text}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* COMPOSER */}
          <footer className="shrink-0 px-4 pb-3 pt-3 sm:px-8">
            <div className="mx-auto max-w-4xl">
              {isLoggedIn && outOfCredits && (
                <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-card px-4 py-2.5 text-sm text-neutral-300">
                  <span>You're out of credits.</span>
                  <button
                    type="button"
                    onClick={() => setShowPricing(true)}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black transition hover:bg-neutral-200"
                  >
                    <Zap size={13} />
                    Upgrade plan
                  </button>
                </div>
              )}

              <form
                onSubmit={sendMessage}
                className="rounded-[22px] border border-white/[0.06] bg-raised p-3 shadow-2xl shadow-black/20 transition focus-within:border-white/20 sm:p-4"
              >
                {/* Mode buttons */}
                <div className="flex gap-1.5 overflow-x-auto pb-2 [scrollbar-width:none]">
                  {modes.map(({ name, icon: Icon, id }) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setActiveMode(id)}
                      aria-pressed={activeMode === id}
                      className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition ${
                        activeMode === id
                          ? "border-white/30 bg-white/[0.14] text-white"
                          : "border-white/[0.04] bg-white/[0.025] text-neutral-400 hover:border-white/30 hover:bg-white/[0.06] hover:text-neutral-200"
                      }`}
                    >
                      <Icon size={13} />
                      {name}
                    </button>
                  ))}
                </div>

                {/* Attached files */}
                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 pb-1 pt-1">
                    {attachments.map((file) => (
                      <div
                        key={file.id}
                        className="flex max-w-[240px] items-center gap-2 rounded-lg bg-black/30 py-1.5 pl-2.5 pr-1.5 text-xs text-neutral-300"
                      >
                        <FileText size={14} className="shrink-0 text-neutral-400" />
                        <span className="truncate">{file.name}</span>
                        <span className="shrink-0 font-mono text-xs text-neutral-400">
                          {formatSize(file.size)}
                        </span>
                        <button
                          type="button"
                          title="Remove file"
                          onClick={() => removeAttachment(file.id)}
                          className="shrink-0 rounded-md p-0.5 text-neutral-400 transition hover:bg-white/10 hover:text-white"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Prompt */}
                <textarea
                  ref={promptRef}
                  value={prompt}
                  onChange={(event) => {
                    // Typing while the mic is on: continue speech after the edited text
                    if (isListening) {
                      speechBaseRef.current = event.target.value
                        ? `${event.target.value.replace(/\s+$/, "")} `
                        : "";
                      speechFinalRef.current = "";
                    }
                    setPrompt(event.target.value);
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      sendMessage(event);
                    }
                  }}
                  rows={1}
                  aria-label="Message"
                  placeholder={
                    isListening
                      ? "Listening... click the mic again when you are done"
                      : PLACEHOLDERS[activeMode] || "Message SlothAi…"
                  }
                  className="mt-2 max-h-40 min-h-[28px] w-full resize-none overflow-y-auto bg-transparent px-1 py-1.5 text-[15px] leading-6 text-neutral-100 outline-none placeholder:text-neutral-400"
                />

                {/* Composer footer */}
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept={ACCEPTED_FILES}
                      onChange={handleFilesPicked}
                      className="hidden"
                    />

                    <button
                      type="button"
                      title="Attach file"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/[0.06] hover:text-neutral-100"
                    >
                      <Paperclip size={18} />
                    </button>

                    <button
                      type="button"
                      title={isListening ? "Stop voice input" : "Voice input"}
                      aria-pressed={isListening}
                      onClick={toggleMic}
                      className={`flex h-10 w-10 items-center justify-center rounded-lg transition ${
                        isListening
                          ? "bg-red-500/20 text-red-400"
                          : "text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-200"
                      }`}
                    >
                      <Mic size={18} className={isListening ? "animate-pulse" : ""} />
                    </button>

                    {/* <span className="ml-2 hidden text-xs text-neutral-400 md:inline">
                      Enter to send · Shift+Enter for a new line
                    </span> */}
                  </div>

                  {thinkingChat ? (
                    <button
                      type="button"
                      onClick={stopGenerating}
                      title="Stop generating"
                      aria-label="Stop generating"
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/[0.08] text-white transition hover:bg-white/[0.16]"
                    >
                      <Square size={15} fill="currentColor" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!prompt.trim()}
                      title={prompt.trim() ? "Send message" : "Type a message to send"}
                      aria-label="Send message"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow-lg shadow-black/30 transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowUp size={19} />
                    </button>
                  )}
                </div>
              </form>

              <p className="mt-3 text-center text-xs text-neutral-400">
                SlothAi can make mistakes. Verify important information.
              </p>
            </div>
          </footer>
        </main>

        {/* ARTIFACT PANEL (preview + code) */}
        <aside
          aria-hidden={!showArtifactPanel}
          className={`relative h-full shrink-0 overflow-hidden max-md:fixed max-md:right-0 max-md:top-0 max-md:z-40 ${
            isArtifactResizing
              ? ""
              : "transition-[width] duration-300 ease-out"
          } ${showArtifactPanel ? "border-l border-white/[0.07]" : ""}`}
          style={{
            width: showArtifactPanel ? `min(${artifactWidth}px, 92vw)` : 0,
          }}
        >
          {/* RESIZE HANDLE */}
          {showArtifactPanel && (
            <div
              role="separator"
              aria-label="Resize preview panel"
              aria-orientation="vertical"
              aria-valuenow={artifactWidth}
              aria-valuemin={MIN_ARTIFACT_WIDTH}
              aria-valuemax={MAX_ARTIFACT_WIDTH}
              tabIndex={0}
              onPointerDown={startArtifactResizing}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") {
                  setArtifactWidth((width) =>
                    Math.min(MAX_ARTIFACT_WIDTH, width + 10),
                  );
                }

                if (event.key === "ArrowRight") {
                  setArtifactWidth((width) =>
                    Math.max(MIN_ARTIFACT_WIDTH, width - 10),
                  );
                }
              }}
              className={`group absolute left-0 top-0 z-30 flex h-full w-2.5 cursor-col-resize items-center max-md:hidden ${
                isArtifactResizing ? "bg-white/20" : "hover:bg-white/20"
              }`}
            >
              <div
                className={`flex h-12 w-3 items-center justify-center rounded-r-full border border-l-0 border-white/10 bg-card text-neutral-400 shadow-lg transition ${
                  isArtifactResizing
                    ? "opacity-100"
                    : "opacity-50 group-hover:opacity-100"
                }`}
              >
                <GripVertical size={11} />
              </div>
            </div>
          )}

          <div
            className={`h-full ${isArtifactResizing ? "pointer-events-none" : ""}`}
            style={{ width: `min(${artifactWidth}px, 92vw)` }}
          >
            <ArtifactPanel
              artifacts={chatArtifacts}
              activeArtifact={activeArtifact}
              onSelect={setSelectedArtifactId}
              onClose={() => setArtifactOpen(false)}
              onSave={saveArtifact}
            />
          </div>
        </aside>

        {/* LOGIN MODAL */}
        {showLogin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
            <div
              ref={loginRef}
              role="dialog"
              aria-modal="true"
              aria-label="Sign in to SlothAi"
              className="relative w-full max-w-[360px] rounded-2xl border border-white/10 bg-card p-8 shadow-2xl"
            >
              <button
                type="button"
                title="Close"
                aria-label="Close"
                onClick={() => setShowLogin(false)}
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/[0.07] hover:text-white"
              >
                <X size={17} />
              </button>

              <h2 className="text-xl font-semibold tracking-tight text-white">
                Sign in to SlothAi
              </h2>

              <p className="mt-2 text-sm leading-6 text-neutral-400">
                Save your chats and pick up where you left off on any device.
              </p>

              <button
                onClick={googleLogin}
                disabled={loading}
                className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl bg-white px-5 py-3.5 text-sm font-semibold text-black shadow-md transition hover:bg-neutral-200 active:scale-[0.99] disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <FcGoogle size={20} className="shrink-0" />
                )}
                <span>{loading ? "Signing in…" : "Continue with Google"}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
