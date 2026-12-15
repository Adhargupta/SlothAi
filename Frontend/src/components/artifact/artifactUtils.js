// Helpers for the artifact (preview + code) panel.

// Only these languages can be rendered in the Preview tab.
const PREVIEWABLE = ["html", "svg"];

const FENCE = /```(\w+)?[^\n]*\n([\s\S]*?)```/g;

function getTitle(language, code) {
  if (language === "html") {
    const match = code.match(/<title>([\s\S]*?)<\/title>/i);
    if (match && match[1].trim()) return match[1].trim();
  }
  return language === "svg" ? "SVG preview" : "Untitled preview";
}

/**
 * Looks for previewable code blocks (```html / ```svg) in an AI reply.
 * Returns the reply text with those blocks replaced by a short placeholder,
 * plus the list of artifacts that were found.
 */
export function extractArtifacts(rawText) {
  const artifacts = [];

  const text = rawText
    .replace(FENCE, (block, lang = "", code) => {
      const language = lang.toLowerCase();
      if (!PREVIEWABLE.includes(language)) return block;

      const title = getTitle(language, code);
      artifacts.push({
        id: `${Date.now()}-${artifacts.length}`,
        type: language === "svg" ? "Svg" : "Page",
        title,
        files: [
          {
            name: language === "svg" ? "image.svg" : "index.html",
            content: code.replace(/\n$/, ""),
          },
        ],
      });
      return `[Preview ready: ${title}]`;
    })
    .trim();

  return { text, artifacts };
}


// ---------------------------------------------------------------------------
// Backend artifacts
// The coding agent returns: { id, type: "Project", title: <user prompt>, files: [{ name, content }] }
// ---------------------------------------------------------------------------

const getExt = (name = "") => name.split(".").pop().toLowerCase();

// File name -> language label shown in the panel
export const fileLanguage = (name) =>
  ({ html: "html", css: "css", js: "js", svg: "svg", json: "json", md: "md" })[getExt(name)] || "text";

// Makes any artifact safe to render: id, title and files always exist.
export function normalizeArtifact(raw, index = 0) {
  const files = (raw?.files || [])
    .filter((file) => file && file.name)
    .map((file) => ({ name: file.name, content: file.content || "" }));

  // The user prompt is a poor title, so prefer the page's own <title>
  const html = files.find((file) => getExt(file.name) === "html");
  const pageTitle = html?.content.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim();
  // New artifacts: title = the short name made by the backend.
  // Old ones saved the whole prompt as title, so use the page <title> for those.
  const hasShortTitle = raw?.title && raw.title.length <= 40;
  const title = (hasShortTitle ? raw.title : pageTitle || raw?.title) || "Untitled project";

  return {
    id: raw?.id ?? `${Date.now()}-${index}`,
    type: raw?.type || "Project",
    title: title.length > 60 ? `${title.slice(0, 57)}...` : title,
    files,
  };
}

// Only these can be shown in the Preview tab
export const canPreviewArtifact = (artifact) =>
  artifact.files.some((file) => ["html", "svg"].includes(getExt(file.name)));

// Joins index.html + style.css + script.js into ONE html string for the preview iframe.
// <link href="style.css"> and <script src="script.js"> are replaced by the file contents,
// because the sandboxed iframe cannot load sibling files.
export function buildPreviewDoc(artifact) {
  const byName = (name) =>
    artifact.files.find((file) => file.name.split("/").pop() === name.split("/").pop());

  const svg = artifact.files.find((file) => getExt(file.name) === "svg");
  const html = artifact.files.find((file) => getExt(file.name) === "html");

  if (!html && svg) {
    return `<!DOCTYPE html><html><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#fff">${svg.content}</body></html>`;
  }
  if (!html) return "";

  return html.content
    .replace(/<link[^>]*href=["']([^"']+\.css)["'][^>]*>/gi, (tag, href) => {
      const file = byName(href);
      // data-file remembers where the code came from, so Save can split it back into its own file
      return file ? `<style data-file="${href}">\n${file.content}\n</style>` : tag;
    })
    .replace(/<script([^>]*)src=["']([^"']+\.js)["']([^>]*)>\s*<\/script>/gi, (tag, a, src, b) => {
      const file = byName(src);
      return file ? `<script data-file="${src}"${a}${b}>\n${file.content}\n</script>` : tag;
    });
}

// ---------------------------------------------------------------------------
// Edit mode (ported from the Website Builder)
// ---------------------------------------------------------------------------

// Only artifacts with an html file can be edited visually
export const canEditArtifact = (artifact) =>
  artifact.files.some((file) => getExt(file.name) === "html");

// Adds the editor style + script (iframeScript) to the preview html.
// The script does nothing until the parent switches edit mode on.
export function injectEditor(html, editorScript) {
  if (!html) return "";
  const end = html.lastIndexOf("</body>");
  return end === -1
    ? html + editorScript
    : html.slice(0, end) + editorScript + html.slice(end);
}

// Takes the edited page (ONE html string, css/js inlined) and puts it back into the artifact's files:
// the inlined <style>/<script> get their <link>/<script src> tags back and the css/js files stay untouched.
export function mergeEditedHtml(artifact, editedHtml) {
  const doc = new DOMParser().parseFromString(editedHtml, "text/html");

  doc.querySelectorAll("style[data-file]").forEach((el) => {
    const link = doc.createElement("link");
    link.rel = "stylesheet";
    link.href = el.getAttribute("data-file");
    el.replaceWith(link);
  });

  doc.querySelectorAll("script[data-file]").forEach((el) => {
    const script = doc.createElement("script");
    [...el.attributes].forEach((attr) => {
      if (attr.name === "data-file") script.src = attr.value;
      else script.setAttribute(attr.name, attr.value);
    });
    el.replaceWith(script);
  });

  // the removed editor script leaves blank lines before </body>; tidy them so repeated saves stay clean
  const html = `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`.replace(/\s+<\/body>/, "\n</body>");
  const htmlFile = artifact.files.find((file) => getExt(file.name) === "html");

  return artifact.files.map((file) =>
    file.name === htmlFile.name ? { ...file, content: html } : file,
  );
}

// Sample AI reply used by the "/demo" command until the agent service is wired in.
export const DEMO_REPLY = [
  "Here is a small counter card. Opening it in the preview panel.",
  "",
  "```html",
  "<!DOCTYPE html>",
  '<html lang="en">',
  "<head>",
  '  <meta charset="UTF-8" />',
  "  <title>Counter card</title>",
  "  <style>",
  "    body { margin: 0; min-height: 100vh; display: grid; place-items: center;",
  "           background: #090d18; color: #e2e8f0; font-family: system-ui, sans-serif; }",
  "    .card { padding: 32px 40px; border-radius: 20px; text-align: center;",
  "            border: 1px solid rgba(167,139,250,.25); background: rgba(139,92,246,.1); }",
  "    h1 { margin: 0 0 8px; font-size: 48px; }",
  "    button { margin-top: 12px; padding: 10px 20px; border: 0; border-radius: 12px;",
  "             background: linear-gradient(90deg,#7c3aed,#6366f1); color: #fff;",
  "             font-weight: 600; cursor: pointer; }",
  "  </style>",
  "</head>",
  "<body>",
  '  <div class="card">',
  '    <h1 id="count">0</h1>',
  "    <p>Clicks so far</p>",
  '    <button onclick="document.getElementById(\'count\').textContent++">Click me</button>',
  "  </div>",
  "</body>",
  "</html>",
  "```",
].join("\n");
