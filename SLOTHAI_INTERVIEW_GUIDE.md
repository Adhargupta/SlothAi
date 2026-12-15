# SlothAi: Interview Guide

How to use this file: read **Part 0** and **Part 1** first (the pitch and the big picture). Then read the parts for the feature an interviewer is likely to ask about. **Part 7** has ready-made answers. **Part 8** is the honest list of what is not finished, so you are never caught off guard.

Legend: ⭐ = the important line, 💬 = a comment explaining a hard line.
All code below is **simplified** from the real files so a beginner can follow it. The real file name is always written above the block.

---

## Part 0: The 30-second pitch

> "SlothAi is a full-stack AI chat app. The frontend is React. The backend is split into small Node/Express services behind one API gateway: Auth, Chat and Agent. Users log in with Google through Firebase. The gateway keeps the session in Redis. When the user sends a message, a **LangGraph** workflow first decides which agent should answer: normal chat, web search, or coding. Different LLMs (Groq, DeepSeek) answer. When the coding agent builds a website, the frontend opens it in a side panel with a live preview, a Monaco code editor, and a visual editor where you can click, drag and edit elements, then save to MongoDB."

---

## Part 1: Big picture

### 1.1 Tech stack

| Layer | Tech | Why |
|---|---|---|
| Frontend | React 19, Vite, Tailwind 4 | Fast dev, component-based UI |
| Rendering AI text | react-markdown + remark-gfm + Prism | AI replies are Markdown (tables, code) |
| Code editor | Monaco (`@monaco-editor/react`) | Same editor as VS Code |
| HTTP | axios (`withCredentials`) | Sends the session cookie |
| Login | Firebase Auth (Google) | No password handling by us |
| Gateway | Express + `express-http-proxy` | One entry point, checks login |
| Auth / Chat / Agent services | Express | Small, separate services |
| Database | MongoDB (mongoose) | Users, conversations, messages |
| Cache / sessions | Redis (ioredis) | Fast session lookup + chat memory |
| AI orchestration | LangGraph + LangChain | Router + agents as a graph |
| LLMs | Groq (gpt-oss-120b), DeepSeek via OpenRouter, Gemini (configured, not used) | Fast chat + good at code |
| Web search | Tavily | Fresh information for the AI |

### 1.2 Architecture

```
                         ┌────────────────────────────┐
  React app  ──cookie──► │  GATEWAY (checks session)  │
 (Vite, :5173)           │  /auth  /me  /chat  /agent │
                         └─────┬──────────┬───────┬───┘
                               │          │       │ adds header x-user-id
                    ┌──────────▼─┐   ┌────▼────┐  ┌▼────────────────────┐
                    │ AUTH       │   │ CHAT    │  │ AGENT               │
                    │ Firebase   │   │ MongoDB │  │ LangGraph           │
                    │ verify +   │   │ convos, │  │ router → chat /     │
                    │ session    │   │ messages│  │ search / coding     │
                    └─────┬──────┘   └─────────┘  └──┬──────────┬───────┘
                          │                          │          │
                       ┌──▼────┐                 ┌───▼──┐   ┌───▼────────┐
                       │ REDIS │◄────────────────┤ Chat │   │ LLM APIs   │
                       │session│  chat memory    │ svc  │   │ Groq/DeepSk│
                       └───────┘                 └──────┘   │ Tavily     │
                                                            └────────────┘
```

**Key idea to say out loud:** the frontend only talks to the **gateway**. The gateway checks the cookie, finds the user in Redis, and forwards the request to the right service with a header `x-user-id`. The services **trust that header**, so they never deal with cookies or passwords.

### 1.3 One message, start to finish (memorise this)

1. User types a prompt and presses Enter → `sendMessage()` in `Hero.jsx`.
2. If there is no conversation yet, the frontend creates one (`POST /chat/converstion/createConversation`).
3. Frontend calls `POST /agent/agent/chat` with `{conversationId, prompt, agent}`.
4. **Gateway** `protect` reads the `session` cookie → looks it up in **Redis** → attaches the user → proxy adds `x-user-id` → forwards to the **Agent service**.
5. **Agent controller** saves the user message in the Chat service, puts it in Redis memory, and runs the **LangGraph**.
6. Graph: `router` node picks an agent → `chat` / `search→chat` / `coding` node runs → calls an LLM.
7. Controller saves the AI reply (with `images` and `artifacts`) to MongoDB through the Chat service and returns `{answer, images, artifacts}`.
8. Frontend adds the message. If `artifacts` came back, the right-hand panel **opens by itself**.

---

## Part 2: Frontend

Folder: `Frontend/src`. Almost everything lives in `page/Hero.jsx` (the chat screen). Smaller pieces are in `components/`, API helpers in `features/conversation/`.

### 2.1 App start and global state

`main.jsx` wraps the app in `ProvideContext`, a React Context that holds the logged-in user and the sidebar's conversation list.

```jsx
// context/ProvideContext.jsx
const [userData, setUserData] = useState(null);

const handleUserData = async () => {
  try {
    const res = await api.get("/me");   // ⭐ asks the gateway "who am I?" The cookie is sent automatically
    setUserData(res.data);
    return res.data;
  } catch {
    setUserData(null);                  // 401 = not logged in
    return null;
  }
};

// Load the chat history only after we know the user
useEffect(() => {
  if (userData) fetchConversations();
  else setConverstion([]);              // logout clears the sidebar
}, [userData]);
```

`utils/axios.js`:

```js
export const api = axios.create({
  baseURL: import.meta.env.VITE_SERVER_URL,   // the gateway URL
  withCredentials: true,                      // ⭐ without this the browser does NOT send the session cookie
});
```

**On page load** (`Hero.jsx`) `restoreSession()` calls `handleUserData()`. If it returns a user, we are logged in. This is how login survives a refresh.

### 2.2 Login with Firebase (frontend part)

`utils/firebase.js` creates the Firebase app and exports `auth` and `googleAuthProvider`.

```js
const app = initializeApp(firebaseConfig);       // config comes from the Firebase console
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
```

`Hero.jsx` → `googleLogin()`:

```jsx
async function googleLogin() {
  const result = await signInWithPopup(auth, googleAuthProvider);   // 1. Google popup
  const token  = await result.user.getIdToken();                    // 2. ⭐ Firebase ID token (a signed JWT)
  await api.post("/auth/api/login", { token });                     // 3. send the token to OUR backend
  const user = await handleUserData();                              // 4. backend set the cookie, now ask /me
  setIsLoggedIn(Boolean(user));
}
```

💬 The frontend never decides "this user is real". It only proves identity to Firebase and passes the token on. The backend verifies it (see Part 3.3).

Logout: `POST /auth/api/logout` → backend deletes the Redis session and clears the cookie → frontend resets state.

### 2.3 Sending a message (the most important function)

`Hero.jsx` → `sendMessage()`. The tricky part is that the UI must feel instant.

```jsx
async function sendMessage(event) {
  event.preventDefault();
  const text = prompt.trim();
  if (!text || sendingRef.current) return;      // ⭐ sendingRef = block double-send (a ref changes instantly, state does not)
  if (!isLoggedIn) { handleSignIn(); return; }  // guests must log in first

  sendingRef.current = true;
  try {
    stopListening(true);                        // turn the mic off

    // First message of a new chat: no conversation id yet
    let chatId = activeChat;
    if (!chatId) {
      // ⭐ show the message right now under a temporary key, clear the box
      setMessages(prev => ({ ...prev, [PENDING_KEY]: [userMessage] }));
      setPrompt("");
      const created = await createConversation();        // then create it on the server
      if (!created) { /* put the text back so nothing is lost */ return; }
      chatId = created._id;
    }

    // move the message from the temporary key to the real conversation id
    setMessages(({ [PENDING_KEY]: _x, ...rest }) => ({
      ...rest, [chatId]: [...(rest[chatId] || []), userMessage],
    }));

    // first message becomes the sidebar title ("make a navbar for my site…")
    updateTitle(chatId, makeTitle(text));

    setThinkingChat(chatId);                             // shows the "AI is typing" bubble
    const reply = await agentMessage({ conversationId: chatId, prompt: text, agent: activeMode });
    if (reply) addAssistantMessage(chatId, reply.answer, reply.images, reply.artifacts);
  } finally {
    setThinkingChat(null);
    sendingRef.current = false;                          // always unlock
  }
}
```

**Say this in the interview:** "I use optimistic UI. The message appears immediately, then the server catches up. If creating the chat fails I restore the text, so the user loses nothing."

Messages are stored as an object keyed by conversation id: `{ [chatId]: [ {role, content, images, artifactIds} ] }`. So switching chats is just changing `activeChat`.

**Agent modes:** `activeMode` (`auto`, `chat`, `search`, `coding`…) is sent as `agent`. In `auto` the backend router decides.

### 2.4 Showing AI replies as Markdown

`components/Markdown.jsx` uses `react-markdown` + `remark-gfm` (tables, task lists).

```jsx
<ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
  {text}
</ReactMarkdown>
```

- ⭐ **Safe from XSS:** react-markdown builds React elements, it never uses `innerHTML`.
- **Code blocks:** a `CodeBlock` component with language label, a Copy button, and Prism colours (`prism-light`, only ~20 languages registered to keep the bundle small).
- **`fixTables()`**: AI models often write broken tables. This function repairs them before rendering.
- **`LANGUAGE_ALIASES`**: the AI writes `js`, `py`, `sh`; the highlighter needs `javascript`, `python`, `bash`.
- **External links** open in a new tab with `rel="noopener noreferrer"` and a small icon (used for the search citations like `[1](url)`).

`AssistantContent.jsx` places the images (from web search) after the first paragraph. `MessageImages.jsx` shows them with a full-screen viewer (`createPortal`, Esc to close).

### 2.5 Copy and Listen buttons (`MessageActions`)

```jsx
// Copy: modern API first, old trick as fallback
if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
else { /* hidden <textarea> + document.execCommand("copy") */ }

// Listen: browser Text-to-Speech, no library
const plain = text.replace(/```[\s\S]*?```/g, " code block. ")   // 💬 don't read code aloud
                  .replace(/[*_`#>]/g, "");                        // remove markdown symbols
const utterance = new SpeechSynthesisUtterance(plain);
window.speechSynthesis.speak(utterance);
```

### 2.6 Mic button (voice to text)

Uses the browser's **Web Speech API**. No library, no API key.

```jsx
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;  // Chrome/Edge/Safari only

function toggleMic() {
  if (isListening) { recognition.stop(); return; }

  const recognition = new SpeechRecognition();
  recognition.lang = navigator.language;
  recognition.continuous = true;        // ⭐ keep listening until the user clicks again
  recognition.interimResults = true;    // ⭐ show words while the user is still speaking

  speechBaseRef.current  = prompt;      // 💬 the text already in the box, so we never overwrite it
  speechFinalRef.current = "";          // 💬 sentences the browser is sure about

  recognition.onresult = (event) => {
    let interim = "";                                   // the sentence still being spoken
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const piece = event.results[i][0].transcript;
      if (event.results[i].isFinal) speechFinalRef.current += piece;   // confirmed
      else interim += piece;                                           // temporary
    }
    setPrompt(speechBaseRef.current + speechFinalRef.current + interim);  // ⭐ old text + confirmed + live words
  };
  recognition.start();
}
```

Also handled: permission denied toast, mic turned off when you send or leave the page, Firefox not supported (toast).

### 2.7 Attaching files

```jsx
// A hidden <input type="file" multiple>. The paperclip button calls fileInputRef.current.click()
function handleFilesPicked(event) {
  const picked = Array.from(event.target.files);
  event.target.value = "";                      // 💬 reset so the same file can be picked again

  for (const file of picked) {
    if (file.size > MAX_FILE_SIZE) { toast.error("larger than 10 MB"); continue; }   // ⭐ validation: 10 MB each
    if (slots <= 0)                { toast.error("up to 5 files");     break; }       // ⭐ max 5 files
    accepted.push({ id, name: file.name, size: file.size, file });                    // keep the real File object
  }
  setAttachments(prev => [...prev, ...accepted]);       // shown as chips with an X
}
```

⚠️ **Be honest:** files are validated and shown in the chat bubble, but they are **not uploaded to the server yet**. The saved `File` objects are ready for a `FormData` upload (see Part 8 for how you would finish it).

### 2.8 Resizable panels and the sidebar

Both the sidebar and the artifact panel can be dragged to resize. Pattern:

```jsx
// mouse down on the drag handle → ref = true
// document "pointermove" → if ref is true, set width = clamp(mouseX, MIN, MAX)
// pointerup → ref = false
const width = Math.min(MAX_ARTIFACT_WIDTH, Math.max(MIN_ARTIFACT_WIDTH, newWidth));
```

A `ref` is used for "is dragging" because it changes without re-rendering on every pixel.

### 2.9 The URL follows the chat (`/c/<id>`)

```jsx
useEffect(() => {                                   // chat changes → update URL
  const path = activeChat ? `/c/${activeChat}` : "/";
  if (window.location.pathname !== path) window.history.pushState({}, "", path);
}, [activeChat]);

window.addEventListener("popstate", () => setActiveChat(getChatIdFromUrl()));   // back/forward buttons
```

No React Router. A refresh on `/c/abc` loads that conversation via `getMessages`. If the server says 404 (not your chat), the app shows the welcome screen.

---

## Part 3: Artifacts (the feature interviewers will like most)

An **artifact** is something the AI built (a website). It opens in the right panel.

Files: `components/artifact/` → `ArtifactPanel.jsx` (the UI), `artifactUtils.js` (data helpers), `iframeScript.js` (code that runs *inside* the preview), `EditedPanel.jsx` (property editor), `ArtifactChip.jsx` (grey card in chat).

### 3.1 What the backend sends

```js
{
  id: 1797012157227,
  type: "Project",
  title: "Modern Navbar",
  files: [
    { name: "index.html", content: "<!DOCTYPE html>..." },
    { name: "style.css",  content: "..." },
    { name: "script.js",  content: "..." }
  ]
}
```

### 3.2 How the files are separated (HTML / CSS / JS tabs)

The data is just an **array of files**. The panel keeps one number, `fileIndex`:

```jsx
const [fileIndex, setFileIndex] = useState(0);
const activeFile = files[fileIndex];

{files.map((file, index) => (                       // ⭐ one tab per file, automatically
  <button onClick={() => setFileIndex(index)}>{file.name}</button>
))}
```

Because it is `.map()`, if the AI returns 5 files you get 5 tabs. Nothing is hard-coded.

### 3.3 Preview: why we merge 3 files into 1

The preview is an `<iframe srcDoc={...}>`. An iframe made this way **cannot load** `style.css` or `script.js` (there is no server). So `buildPreviewDoc` replaces the tags with the real code:

```js
// artifactUtils.js
html
  // <link rel="stylesheet" href="style.css">  →  <style>…css…</style>
  .replace(/<link[^>]*href=["']([^"']+\.css)["'][^>]*>/gi, (tag, href) => {
    const file = byName(href);
    return file ? `<style data-file="${href}">\n${file.content}\n</style>` : tag;   // ⭐ data-file remembers the origin
  })
  // <script src="script.js"></script>  →  <script>…js…</script>
  .replace(/<script([^>]*)src=["']([^"']+\.js)["']([^>]*)>\s*<\/script>/gi, ...);
```

⭐ The `data-file` attribute is the clever part: after the user edits visually, we use it to **split the page back into separate files** (Part 3.6).

```jsx
<iframe srcDoc={editorDoc} sandbox="allow-scripts" />   // ⭐ sandbox: the AI's code cannot touch our app
```

💬 `sandbox="allow-scripts"` (without `allow-same-origin`) means generated code can run, but cannot read our cookies, localStorage or call our app's DOM. This is a security decision worth mentioning.

### 3.4 Device switch, reload, download

```jsx
const DEVICES = [
  { name: "desktop", width: "100%"  },
  { name: "tablet",  width: "768px" },
  { name: "mobile",  width: "390px" },
];
<iframe style={{ width: deviceWidth, maxWidth: "100%" }} />      // just changes the iframe width

<iframe key={`${artifact.id}-${reloadKey}`} />                   // ⭐ changing the key = React rebuilds the iframe = reload
```

**Download button:**

```jsx
function downloadFile() {
  const asPage  = tab === "preview";                              // preview tab → whole page, code tab → open file
  const name    = asPage ? "index.html" : activeFile.name;
  const content = asPage ? previewDoc    : activeFile.content;

  const url  = URL.createObjectURL(new Blob([content], { type: "text/html" }));   // ⭐ make a temporary file URL in memory
  const link = document.createElement("a");
  link.href = url;
  link.download = name;                                           // makes the browser download instead of open
  link.click();
  URL.revokeObjectURL(url);                                       // free the memory
}
```

### 3.5 Monaco code editor (Code tab)

```jsx
<Editor
  path={`${artifact.id}/${activeFile.name}`}    // ⭐ one "model" per file → undo history is kept per file
  language="html"                               // mapped from the file extension (css → css, js → javascript)
  value={drafts[activeFile.name] ?? activeFile.content}
  onChange={(value) => setDrafts(prev => ({ ...prev, [activeFile.name]: value }))}
  theme="sloth-dark"                            // custom theme defined in beforeMount
/>
```

- Typing goes into **`drafts`**, not into the saved files. Nothing changes until **Save**.
- `codeDirty` = "any file differs from its saved version". When true, **Cancel** and **Save** appear and the Preview tab is disabled (so it never shows old code).
- Cancel = `setDrafts({})`. Save = send every file to `onSave`.

### 3.6 Visual Edit mode (click, drag, change text/colours)

This was ported from your Website Builder. The preview is in a **sandboxed iframe**, so the app and the iframe talk with `postMessage`.

```
 PARENT (React panel)                          IFRAME (generated page + iframeScript)
 ───────────────────                           ──────────────────────────────────────
 Edit button → SET_EDIT_MODE  ───────────────►  turns on click/drag handling
                                ◄─────────────  ELEMENT_SELECTED {tag, text, styles…}
 EditedPanel shows the values
 user changes colour  → UPDATE_ELEMENT ───────► element.style.color = ...
 Delete               → DELETE_ELEMENT ───────► element.remove()
 Save                 → GET_HTML ─────────────► ◄── HTML_RESULT {html}
```

Inside the iframe (`iframeScript.js`, injected before `</body>`):

```js
document.addEventListener("click", (e) => {
  if (!isEditModeActive()) return;          // ⭐ only block clicks while editing, so normal buttons still work
  e.preventDefault(); e.stopPropagation();
  select(e.target);                         // outline it + tell the parent
  window.parent.postMessage({ type: "ELEMENT_SELECTED", payload: describe(e.target) }, "*");
}, true);                                   // 💬 "true" = capture phase: we run BEFORE the page's own handlers

// Drag: only changes CSS transform, not the layout
el.style.transform = "translate(" + x + "px, " + y + "px)";
```

**Cancel vs Save:**

```jsx
// CANCEL → throw everything away: rebuild the iframe from the SAVED files
const handleCancel = () => { setIsEdit(false); setReloadKey(k => k + 1); };   // ⭐ new key = fresh iframe = original version

// SAVE
const handleSave = async () => {
  const editedHtml = await requestHtml();                        // 1. ask the iframe for its HTML (postMessage + a Promise)
  const newFiles = mergeEditedHtml(artifact, editedHtml);        // 2. split back into index.html / style.css / script.js
  const ok = await onSave(artifact.id, newFiles);                // 3. PATCH to the database
  if (ok) setIsEdit(false);                                      // 4. only leave edit mode if the save worked
};
```

`mergeEditedHtml` turns `<style data-file="style.css">…</style>` back into `<link href="style.css">`, and keeps the CSS/JS files exactly as they were.

💬 Why `requestHtml` uses a Promise: `postMessage` is one-way and async. We send `GET_HTML` with a `requestId`, then wait for a `message` event with the same id (with a 3-second timeout).

### 3.7 Saving to the database

```js
// features/conversation/updateArtifact.js
await api.patch("/chat/converstion/updateArtifact", { conversationId, artifactId, files });
```

Backend (Chat service):

```js
// ⭐ "artifacts.$.files": the $ means "the artifact that matched the filter"
await Message.findOneAndUpdate(
  { conversationId, "artifacts.id": Number(artifactId) },
  { $set: { "artifacts.$.files": cleanFiles } }
);
```

It first checks the conversation belongs to the logged-in user (security), and keeps only `name` + `content` of each file.

### 3.8 Auto-open, the grey preview card, and reload

```jsx
// Hero.jsx → addAssistantMessage
const built = backendArtifacts.map(normalizeArtifact);
setMessages(...{ role: "assistant", content, artifactIds: built.map(a => a.id) });  // message remembers its artifacts
setArtifacts(prev => ({ ...prev, [chatId]: [...(prev[chatId] || []), ...built] }));
setSelectedArtifactId(last.id);
setArtifactOpen(true);                                                              // ⭐ the panel pops up by itself
```

`ArtifactChip` is the grey card under the AI message. Clicking it calls `setSelectedArtifactId(id)` + `setArtifactOpen(true)`.

After a page refresh, `getMessages` returns each message's `artifacts` (they are saved in MongoDB), so the cards and the panel work again.

`normalizeArtifact()` makes the data safe: guarantees `id`, `title`, `files`, and shortens titles.

---

## Part 4: Backend

Folder: `Backend/` with `Gateway`, `Services/Auth`, `Services/chat`, `Services/agent`, `Sharred/redis`. Redis runs in Docker (`docker-compose.yml`: `redis` image on port 6379).

### 4.1 Why microservices (answer)

"Auth, chat storage and AI have different load and different failure modes. AI calls are slow and can fail, so they should not take down login or message history. The gateway gives one public URL and one place to check authentication."

### 4.2 Gateway

```js
// Gateway/index.js
app.use(cors({ origin: process.env.FRONTEND_URL, credentials: true }));   // ⭐ credentials:true lets the cookie through
app.use(cookieParser());

app.use("/auth",  proxy(process.env.AUTH_SERVICE));                      // public: login happens here
app.get("/me", protect, getCurrentUser);                                 // returns the session user
app.use("/chat",  protect, ProxyHeader(process.env.CHAT_SERVICE));       // ⭐ protect = must be logged in
app.use("/agent", protect, ProxyHeader(process.env.AGENT_SERVICE));
```

`protect` (the login check):

```js
const protect = async (req, res, next) => {
  const sessionID = req.cookies?.session;
  if (!sessionID) return res.status(401).json({ message: "Unauthorized" });

  const session = await redis.get(`session:${sessionID}`);       // ⭐ Redis lookup, not a database query
  if (!session) return res.status(401).json({ message: "Session expired" });

  req.user = JSON.parse(session);                                // { userId, name, email, credits, avatar }
  next();
};
```

`ProxyHeader` (passes identity to the services):

```js
proxyReqOptDecorator: (opts, srcReq) => {
  opts.headers["x-user-id"] = srcReq.user.userId;     // ⭐ services read this header to know the user
  return opts;
}
```

💬 Security point: the services must **not** be reachable from the internet directly, only through the gateway. Otherwise anyone could fake `x-user-id`.

### 4.3 Firebase + Auth service + session (full login flow)

```
Browser ──Google popup──► Firebase ──ID token──► Browser
Browser ──POST /auth/api/login {token}──► Gateway ──► Auth service
Auth: firebase-admin verifies token ─► find/create user in MongoDB
Auth: creates sessionID, saves in Redis (7 days), sets httpOnly cookie
```

`Auth/src/config/firebse.js` (Firebase Admin, uses a service-account key):

```js
export const app = getApps().length
  ? getApp()                                              // 💬 reuse if already created (nodemon reloads files)
  : initializeApp({ credential: cert(serviceAccount) });
```

`auth.controller.js` → `loginUser`:

```js
const { token } = req.body;
const decoded = await getAuth(app).verifyIdToken(token);   // ⭐ Firebase checks the signature + expiry. Throws if fake

let user = await User.findOne({ firebaseUID: decoded.uid });
if (!user) {                                               // first login = sign up
  user = await User.create({
    username: decoded.name || decoded.email.split("@")[0],
    avatar: decoded.picture,
    email: decoded.email,
    credits: 200,                                          // free starting credits
    firebaseUID: decoded.uid,
  });
}

const sessionID = randomUUID();                            // ⭐ random, unguessable id = our own session
await redis.set(`session:${sessionID}`, JSON.stringify({ userId: user._id, name, email, credits, avatar }),
                "EX", 7 * 24 * 60 * 60);                   // ⭐ auto-expires after 7 days

res.cookie("session", sessionID, {
  httpOnly: true,            // ⭐ JavaScript cannot read it → safe against XSS theft
  secure: false,             // 💬 must be true on HTTPS in production
  sameSite: "strict",        // 💬 not sent from other sites → protects against CSRF (use "None" if frontend/backend are on different sites)
  maxAge: 7 * 24 * 60 * 60 * 1000,
});
```

Logout: `redis.del("session:<id>")` + `res.clearCookie("session")`. Deleting from Redis means the session is dead instantly, even if someone copied the cookie.

**Why Firebase AND our own session?** "Firebase proves who the user is (Google handles the password/OAuth). I then create my own session so every request is a fast Redis lookup instead of verifying a Firebase token each time, and I can log a user out instantly."

**Why Redis for sessions?** Fast in-memory reads, built-in expiry (`EX`), shared by gateway and auth service.

User model: `username`, `avatar`, `email` (unique), `credits` (default 200), `firebaseUID` (unique). Note: username is **not** unique (two Google users can have the same name, that used to crash login).

### 4.4 Chat service (MongoDB)

Models:

```js
Conversation: { title: "New Chat", userId }
Message:      { conversationId, role: "user" | "ai", content, images: [String],
                artifacts: [{ id, type, title, files: [{ name, content }] }] }   // ⭐ artifacts live inside the message
```

Routes (all under `/converstion`): `createConversation`, `getConversations`, `saveMessage`, `getMessages/:id`, `updateTitle`, `updateArtifact`.

Every controller does the same safety check:

```js
const userId = req.headers["x-user-id"];
const conversation = await Conversation.findOne({ _id: conversationId, userId });   // ⭐ ownership check: you can only touch YOUR chats
if (!conversation) return 404;
```

### 4.5 Agent service: the AI journey

`routes/agent.route.js`: `POST /chat` (mounted under `/agent`, so the full path is `/agent/agent/chat`).

`controller/agent.controller.js`:

```js
export const agent = async (req, res) => {
  const { conversationId, prompt, agent } = req.body;
  const userId = req.headers["x-user-id"];

  // 1. Save the user's message in MongoDB (through the Chat service)
  await axios.post(`${CHAT_SERVICE}/converstion/saveMessage`, { conversationId, role: "user", content: prompt }, { headers: { "x-user-id": userId } });

  // 2. ⭐ Put it in Redis memory BEFORE the graph runs, so the AI sees the current question
  await addMessage(conversationId, "user", prompt, userId);

  // 3. ⭐ Run the LangGraph workflow
  const result = await graph.invoke({ prompt, conversationId, userId, agent });

  // 4. Update memory, save the AI reply (text + images + artifacts)
  await addMessage(conversationId, "assistant", result.aiResponse, userId);
  await axios.post(`${CHAT_SERVICE}/converstion/saveMessage`, { conversationId, role: "ai", content: result.aiResponse, images: result.images, artifacts: result.artifacts }, ...);

  // 5. Reply to the frontend
  return res.json({ answer: result.aiResponse, images: result.images, artifacts: result.artifacts });
};
```

### 4.6 LangGraph: the "brain"

LangGraph = a **state machine**. You define: a shared **state**, **nodes** (functions that read/update the state) and **edges** (which node runs next).

`graph/state.js`: the data that travels through the graph:

```js
export const agentState = Annotation.Root({
  prompt, aiResponse, agent, conversationId, userId,
  seachResults,      // from the search agent
  images,            // from the search agent
  artifacts,         // from the coding agent
});
```

`graph/graph.js`:

```js
const workflow = new StateGraph(agentState);
workflow.addNode("router", router);
workflow.addNode("chat", chat);   workflow.addNode("search", search);   workflow.addNode("coding", coding);
// image, ppt, pdf are placeholders ("not available yet")

workflow.addEdge("__start__", "router");                  // always start at the router

workflow.addConditionalEdges("router", (state) => {       // ⭐ decision point: look at state.agent
  switch (state.agent) {
    case "search": return "search";
    case "coding": return "coding";
    default:       return "chat";                         // chat + anything unknown
  }
}, { chat: "chat", search: "search", coding: "coding", ... });

workflow.addEdge("search", "chat");                       // ⭐ search finds info, THEN chat writes the answer using it
workflow.addEdge("chat", "__end__");
workflow.addEdge("coding", "__end__");

export const graph = workflow.compile();
```

```
         ┌─► chat ─────────────────────────┐
start ─► router ─► search ─► chat ────────►  END
         └─► coding ───────────────────────┘
```

`graph/router.js`: **who decides?**

```js
// 1. If the user picked a mode in the UI (not "auto"), obey it. No AI call = faster and cheaper
if (picked && picked !== "auto") return { ...state, agent: picked };

// 2. ⭐ Otherwise ask a small LLM to classify the prompt, "Return ONLY one word: chat | search | coding | ..."
const response = await llm.invoke(routerPrompt);
return { ...state, agent: response.content.trim().toLowerCase() };
```

💬 Every node must **return the state object**. If a node returns `undefined`, LangGraph throws.

### 4.7 Which model is used where (`config/llmModels.js`)

```js
const groq       = new ChatGroq({ model: "openai/gpt-oss-120b", temperature: 0 });          // fast: router + chat + search
const openrouter = new ChatOpenRouter({ model: "deepseek/deepseek-chat", maxTokens: 2500 }); // ⭐ coding
const gemini     = new ChatGoogleGenerativeAI({ model: "gemini-2.5-pro" });                  // configured, not used yet

export const generated = async (agent) => {
  switch (agent) {
    case "chat":   return groq;
    case "search": return groq;
    case "coding": return openrouter;
    default:       return groq;          // router and intent classifier fall here
  }
};
```

`temperature: 0` = most predictable answers (good for routing and structured JSON).

### 4.8 Chat agent (normal conversation)

```js
// 1. Get history from Redis memory (last 10 messages; only 4 if web results exist)
const history = (await getMemory(conversationId, userId)).slice(-10);

// 2. ⭐ System prompt = who the AI is + date + web results (if any) + formatting rules
const systemPrompt = `You are Sloth AI... Today is ${today}. ${searchText} FORMAT: ...`;

// 3. Convert to LangChain message objects
const messages = [new SystemMessage(systemPrompt), ...history.map(m =>
  m.role === "user" ? new HumanMessage(m.content) : new AIMessage(m.content))];

// 4. Ask the model
const response = await llm.invoke(messages);
return { ...state, aiResponse: cleanText(response.content) };   // cleanText removes odd invisible spaces some models write
```

💬 Tricks worth knowing: a short format reminder is appended to the **last** user message so old long answers don't pull the model into headings/bullets; fewer history messages are used when search results exist, so an old topic does not leak into the answer.

### 4.9 Memory with Redis (`config/memory.js`)

```js
export const getMemory = async (conversationId, userId) => {
  const cached = await redis.get(`messages-${conversationId}`);
  if (cached) return JSON.parse(cached);                      // ⭐ cache HIT → no DB call

  const messages = await getMessages(conversationId, userId); // cache MISS → load from the Chat service
  await redis.set(key, JSON.stringify(messages.slice(-20)), "EX", 24 * 60 * 60);   // keep 20 messages for 24h
  return messages;
};
```

Why: the AI needs the conversation history on every request. Reading from Redis is much faster than a database round trip each time. `addMessage` appends and trims to the last 20 (this also limits token cost).

### 4.10 Search agent (Tavily)

```js
const response = await tool.invoke({ query: state.prompt });        // Tavily web search (5 results, includes images)
const images = response.images.map(i => i.url).slice(0, 4);
return { ...state, seachResults: response, images };                // ⭐ stored in state → chat agent reads it next
```

The chat agent turns `seachResults` into text and tells the model: cite sources as `[1](url)`, never invent URLs. On failure it returns empty results so chat still answers.

### 4.11 Coding agent

```js
// 1. ⭐ Intent check: a small LLM labels the request (CODE_GENERATION, CODE_REVIEW, ...)
const intent = (await intentLlm.invoke(classifierPrompt)).content;

if (intent == "CODE_GENERATION") {
  // 2. Prompt tells DeepSeek: default HTML/CSS/JS, responsive, modern UI, and "Return ONLY valid JSON"
  //    Schema: { "name": "...", "files": [ { "name": "index.html", "content": "..." }, ... ] }
  const res  = await openrouter.invoke(prompt);
  const data = JSON.parse(res.content);                    // ⭐ turns the model's text into a real object

  const name = (data.name || state.prompt).slice(0, 40);
  return {
    ...state,
    aiResponse: `Your **${name}** has been created successfully.`,
    artifacts: [{ id: Date.now(), type: "Project", title: name, files: data.files }],   // ⭐ this is what opens the panel
  };
}
```

💬 `Date.now()` is the artifact id (stored as a Number in MongoDB; `updateArtifact` finds it with `artifacts.id`).

---

## Part 5: Data model summary

| Collection | Fields | Used by |
|---|---|---|
| `users` | username, avatar, email, credits, firebaseUID | Auth |
| `conversations` | title, userId, timestamps | Chat |
| `messages` | conversationId, role, content, images[], artifacts[ {id,type,title,files[ {name,content} ]} ] | Chat |
| Redis `session:<uuid>` | userId, name, email, credits, avatar (7 days) | Auth + Gateway |
| Redis `messages-<convId>` | last 20 messages (24 h) | Agent |

---

## Part 6: Security points to mention

- **httpOnly + sameSite cookie**: JS cannot steal the session; other sites cannot send it.
- **Firebase token verified on the server** (`verifyIdToken`), never trusted from the client.
- **Ownership checks**: every Chat endpoint filters by `{ _id, userId }`.
- **Sandboxed iframe** for AI-generated code (`sandbox="allow-scripts"`, no `allow-same-origin`).
- **react-markdown** (no `innerHTML`) for AI text.
- **Sessions in Redis** can be revoked instantly.
- ⚠️ `serviceAccountKey.json` is a secret: it must be in `.gitignore`, never committed, and rotated if it ever was. Say you load it from a file locally and would use an environment variable / secret manager in production.

---

## Part 7: Likely interview questions with answers

**Q1. Walk me through what happens when I send a message.**
See Part 1.3. Mention: optimistic UI → gateway checks Redis session → agent controller saves + memory → LangGraph router → agent → LLM → save → response → artifact auto-open.

**Q2. Why microservices and a gateway?**
Separation of concerns, independent failure, one place for authentication and CORS. Services only trust `x-user-id` from the gateway.

**Q3. How does authentication work?**
Firebase Google login gives an ID token → backend verifies it with firebase-admin → upsert user in MongoDB → random session id stored in Redis for 7 days → httpOnly cookie. Gateway checks the cookie on every request.

**Q4. Why not just use the Firebase token on every request?**
Verifying it each time is slower and logout is not instant. A Redis session is one fast lookup and can be deleted immediately.

**Q5. What is LangGraph and why use it instead of if/else?**
A graph of nodes sharing one state. The router node picks the path with conditional edges. It makes it easy to add agents (pdf, ppt, image) and chain them (search → chat).

**Q6. How does the router decide?**
If the user picked a mode, use it (no AI call). Otherwise a Groq model classifies the prompt into one word (chat/search/coding…). Unknown answers fall back to chat.

**Q7. How does the AI remember the conversation?**
The last 20 messages are cached in Redis for 24 h (`messages-<id>`). On a cache miss they are loaded from MongoDB via the Chat service. The chat agent sends the last 10 to the model.

**Q8. How does web search work?**
Search node calls Tavily and stores results in state; the edge `search → chat` makes the chat agent answer using those results with citations.

**Q9. Why different models?**
Groq is very fast and cheap for routing and chat; DeepSeek is strong at code; Gemini is configured for future use.

**Q10. How do you get the AI to return code as files?**
The prompt demands "ONLY valid JSON" with a fixed schema, then `JSON.parse`. The result becomes the `artifacts` array.

**Q11. What if the model returns broken JSON?**
`JSON.parse` would throw. A hardening step is to strip code fences and wrap it in try/catch, then return a friendly message. (Mention you know this weak spot.)

**Q12. How does the live preview work?**
Merge index.html + style.css + script.js into one string (replace `<link>`/`<script src>`), put it in `<iframe srcDoc>`, sandboxed.

**Q13. How does the visual editor work?**
A script injected into the iframe handles click/drag and talks to the React panel with `postMessage` (SET_EDIT_MODE, ELEMENT_SELECTED, UPDATE_ELEMENT, DELETE_ELEMENT, GET_HTML).

**Q14. How do Cancel and Save work?**
Cancel changes the iframe `key` so it is rebuilt from the saved files. Save asks the iframe for its HTML, splits it back into the separate files, and PATCHes MongoDB.

**Q15. Why postMessage instead of reading the iframe DOM directly?**
Reading it needs `allow-same-origin`, which would let AI-generated code access our app. `postMessage` keeps the sandbox.

**Q16. How did you build the mic feature?**
Browser Web Speech API with `continuous` and `interimResults`. I store the text already typed in a ref and show `old + confirmed + interim`, so nothing is overwritten.

**Q17. Why `useRef` for `sendingRef` and drag state?**
Refs update instantly and don't re-render. State updates are async, so two quick clicks could both pass an `if (!sending)` check.

**Q18. How is the chat URL handled without React Router?**
`history.pushState` when `activeChat` changes, and a `popstate` listener for back/forward.

**Q19. How would you scale it?**
Run several instances of each service (they are stateless; sessions and memory are in Redis), put a load balancer in front of the gateway, queue long AI jobs, add rate limiting per user (the `credits` field is already there).

**Q20. What would you improve next?**
Real file upload (multer + S3) and passing file text to the AI; streaming responses (SSE) instead of waiting for the whole answer; implement pdf/ppt/image agents; JSON-repair for the coding agent; rate limiting and credit deduction; tests.

---

## Part 8: Honest limitations (know these before you are asked)

| Area | Truth | How to answer |
|---|---|---|
| Attachments | Validated and shown in the chat, **not uploaded** to the server or read by the AI | "UI is done; next step is multipart upload with multer and text extraction for the AI." |
| Image / PDF / PPT agents | Placeholders that return "not available yet" | "The graph already has nodes for them; the implementations are next." |
| Gemini model | Configured but unused | "Kept as an option for a future long-context or vision agent." |
| Coding agent | Only handles `CODE_GENERATION`; assumes the model returns valid JSON; `maxTokens: 2500` can cut big projects | "Known weak spot; I would add fence stripping, try/catch and a larger token limit." |
| Streaming | Reply arrives all at once | "I would add Server-Sent Events." |
| Cookies | `secure: false`, `sameSite: strict` for local dev | "Change to `secure: true` and `sameSite: None` on HTTPS if frontend and backend are on different domains." |
| Credits | Stored (200 by default) but **not deducted** yet | "Field is ready for usage-based limits." |
| Unsaved ```html artifacts | Only artifacts created by the backend are saved; ones parsed from text exist only in the browser | Small edge case. |

---

## Part 9: File cheat sheet

**Frontend**

| File | What it does |
|---|---|
| `src/main.jsx` | Starts React, wraps in context |
| `src/context/ProvideContext.jsx` | Logged-in user + conversation list |
| `utils/axios.js` | axios instance with cookies |
| `utils/firebase.js` | Firebase client setup |
| `src/page/Hero.jsx` | The whole chat screen: login, send, mic, attachments, panels |
| `src/components/Markdown.jsx` | AI text → formatted UI |
| `src/components/AssistantContent.jsx`, `MessageImages.jsx` | Reply layout + image viewer |
| `src/components/artifact/ArtifactPanel.jsx` | Side panel: tabs, preview, Monaco, edit, save |
| `src/components/artifact/artifactUtils.js` | normalize, merge files, split back |
| `src/components/artifact/iframeScript.js` | Code that runs inside the preview |
| `src/components/artifact/EditedPanel.jsx` | Edit text / colours / spacing |
| `src/components/artifact/ArtifactChip.jsx` | Grey "click to preview" card |
| `src/features/conversation/*.js` | API calls |

**Backend**

| File | What it does |
|---|---|
| `Gateway/index.js`, `middleware/auth.middleware.js`, `utils/ProxyHeders.js` | Routing, login check, `x-user-id` |
| `Services/Auth/.../auth.controller.js`, `config/firebse.js` | Firebase verify, user, session |
| `Services/chat/.../conversation.controller.js`, `model/*.js` | Conversations + messages in MongoDB |
| `Services/agent/controller/agent.controller.js` | Entry point of an AI request |
| `Services/agent/graph/{state,router,graph}.js` | LangGraph workflow |
| `Services/agent/agents/{chat,search,coding}.agent.js` | The agents |
| `Services/agent/config/{llmModels,memory,tawily}.js` | Models, Redis memory, search tool |
| `Sharred/redis/redis.js` | Shared Redis connection |
