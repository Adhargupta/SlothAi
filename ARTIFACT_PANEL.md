# How the Artifact Panel Works

TL;DR: the backend sends `files: [{name, content}]`. The frontend turns that into (1) a **Preview** (all files merged into one HTML string for an iframe) and (2) a **Code** tab (one tab per file, coloured with Prism).

## Data flow

| Step | File | What happens |
|---|---|---|
| 1 | `coding.agent.js` | DeepSeek returns JSON; backend wraps it as `{ id, type: "Project", title, files }` |
| 2 | `agent.controller.js` | Sends `artifacts` in the response and saves them in Mongo |
| 3 | `agentMessage.js` | Returns `{ answer, images, artifacts }` |
| 4 | `Hero.jsx` → `addAssistantMessage` | Normalizes artifacts, stores them per chat, sets `artifactOpen = true` (panel pops up) |
| 5 | `ArtifactPanel.jsx` | Renders Preview / Code tabs |
| 6 | `getMessages.js` | On reload, saved artifacts come back with the messages |

## 1. Shape of the backend data

```js
{
  id: 1797012157227,
  type: "Project",
  title: "make a navbar",              // = user prompt (long, ugly)
  files: [
    { name: "index.html", content: "<!DOCTYPE html>..." },
    { name: "style.css",  content: ":root { ... }" },
    { name: "script.js",  content: "document.addEventListener(...)" }
  ]
}
```

## 2. Normalizing (`artifactUtils.js`)

`title` from the backend is the raw prompt, so the page's own `<title>` is used instead.

```js
export function normalizeArtifact(raw, index = 0) {
  const files = (raw?.files || [])
    .filter((file) => file && file.name)
    .map((file) => ({ name: file.name, content: file.content || "" }));

  const html = files.find((file) => getExt(file.name) === "html");
  const pageTitle = html?.content.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim();
  const title = pageTitle || raw?.title || "Untitled project";

  return { id: raw?.id ?? `${Date.now()}-${index}`, type: raw?.type || "Project", title, files };
}
```

## 3. Preview: merging 3 files into 1

An iframe with `srcDoc` cannot load `style.css` or `script.js` (there is no server to fetch them from).
So `buildPreviewDoc` replaces the `<link>` and `<script src>` tags with the real file contents:

```js
return html.content
  // <link rel="stylesheet" href="style.css">  ->  <style>...css...</style>
  .replace(/<link[^>]*href=["']([^"']+\.css)["'][^>]*>/gi, (tag, href) => {
    const file = byName(href);
    return file ? `<style>\n${file.content}\n</style>` : tag;
  })
  // <script src="script.js"></script>  ->  <script>...js...</script>
  .replace(/<script([^>]*)src=["']([^"']+\.js)["']([^>]*)>\s*<\/script>/gi, (tag, a, src, b) => {
    const file = byName(src);
    return file ? `<script${a}${b}>\n${file.content}\n</script>` : tag;
  });
```

Then it is shown in a sandboxed iframe:

```jsx
<iframe srcDoc={previewDoc} sandbox="allow-scripts" />
```

`useMemo` makes sure the merge only runs when the artifact changes, not on every render.

## 4. The files section (the HTML / CSS / JS tabs)

One state variable decides which file is open:

```jsx
const [fileIndex, setFileIndex] = useState(0);
const activeFile = files[fileIndex] || files[0];

// New artifact -> back to the first file
useEffect(() => { setFileIndex(0); }, [activeArtifact?.id]);
```

The tab row is just `files.map(...)`, so any file the AI returns gets a tab automatically:

```jsx
{files.map((file, index) => (
  <button key={file.name} onClick={() => setFileIndex(index)}
    className={index === fileIndex ? "bg-white/[0.08] text-white" : "text-neutral-500"}>
    {file.name}
  </button>
))}
```

## 5. Code tab: Monaco editor

The Code tab uses `@monaco-editor/react` (the editor VS Code uses): syntax colours, line numbers, search, undo/redo.

```jsx
import Editor from "@monaco-editor/react";

// file extension -> Monaco language id
const MONACO_LANG = { html: "html", svg: "xml", css: "css", js: "javascript", json: "json", md: "markdown" };

<Editor
  height="100%"
  path={`${activeArtifact.id}/${activeFile.name}`}   // one model per file: undo history + scroll kept per file
  language={MONACO_LANG[fileLanguage(activeFile.name)] || "plaintext"}
  value={drafts[activeFile.name] ?? activeFile.content}
  onChange={(value) => setDrafts((prev) => ({ ...prev, [activeFile.name]: value ?? "" }))}
  theme="sloth-dark"
  beforeMount={defineTheme}
  options={{ fontSize: 12, minimap: { enabled: false }, wordWrap: "on", automaticLayout: true }}
/>
```

Typing never changes the saved files. It goes into `drafts` (file name -> text):

```jsx
const fileText = (file) => drafts[file.name] ?? file.content;
const codeDirty = files.some((file) => fileText(file) !== file.content);
```

When `codeDirty` is true the toolbar shows **Cancel** (`setDrafts({})`, back to the saved code) and **Save** (sends every file to `onSave`, which stores them in the db). Preview is disabled until you save or cancel, so it never shows stale code.

## 6. Auto-open and reload

```jsx
// Hero.jsx: when a reply arrives
const built = [...backendArtifacts.map(normalizeArtifact), ...fromText];
setArtifacts((prev) => ({ ...prev, [chatId]: [...(prev[chatId] || []), ...built] }));
setSelectedArtifactId(built[built.length - 1].id);
setArtifactOpen(true);   // <- this makes the right sidebar pop up
```

On page reload, `getMessages` returns each message's `artifacts`, and `Hero.jsx` loads them into the panel (kept closed; the header button reopens it).

## 7. Download

- **Code tab:** downloads the open file (e.g. `style.css`).
- **Preview tab:** downloads the merged single `index.html`.
