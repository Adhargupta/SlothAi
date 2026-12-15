import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import Editor from "@monaco-editor/react"; // the same editor VS Code uses
import {
  buildPreviewDoc,
  canEditArtifact,
  canPreviewArtifact,
  fileLanguage,
  injectEditor,
  mergeEditedHtml,
} from "./artifactUtils";
import { iframeScript } from "./iframeScript"; // click / drag / delete logic that runs inside the preview
import EditedPanel from "./EditedPanel";
import {
  Eye,
  Code2,
  Download,
  X,
  RotateCw,
  Monitor,
  Tablet,
  Smartphone,
  Pencil,
  Save,
  Loader2,
  Copy,
} from "lucide-react";

// File extension (from fileLanguage) -> Monaco language id
const MONACO_LANG = { html: "html", svg: "xml", css: "css", js: "javascript", json: "json", md: "markdown" };

// Same near-black background as the rest of the panel
function defineTheme(monaco) {
  monaco.editor.defineTheme("sloth-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: { "editor.background": "#070707" },
  });
}

const DEVICES = [
  { name: "desktop", icon: Monitor, width: "100%" },
  { name: "tablet", icon: Tablet, width: "768px" },
  { name: "mobile", icon: Smartphone, width: "390px" },
];

export default function ArtifactPanel({
  artifacts,
  activeArtifact,
  onSelect,
  onClose,
  onSave, // async (artifactId, files) => boolean  (saves in the db)
}) {
  const [tab, setTab] = useState("preview");
  const [device, setDevice] = useState("desktop");
  const [reloadKey, setReloadKey] = useState(0);
  const [fileIndex, setFileIndex] = useState(0);

  // Edit mode (same flow as the Website Builder)
  const [isEdit, setIsEdit] = useState(false);
  const [selectedElement, setSelectedElement] = useState(null); // element clicked inside the preview
  const [isSaving, setIsSaving] = useState(false);
  const iframeRef = useRef(null);

  // Code tab (Monaco): edited text per file name. Nothing is saved until the user presses Save.
  const [drafts, setDrafts] = useState({});

  // New artifact -> show the preview first, from its first file. Leave edit mode.
  useEffect(() => {
    setTab("preview");
    setFileIndex(0);
    setIsEdit(false);
    setSelectedElement(null);
    setDrafts({});
  }, [activeArtifact?.id]);

  // Tell the preview when edit mode turns on / off
  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage({ type: "SET_EDIT_MODE", payload: isEdit }, "*");
  }, [isEdit]);

  // Messages coming from the preview: which element was clicked
  useEffect(() => {
    const onMessage = (e) => {
      if (e.source !== iframeRef.current?.contentWindow) return; // ignore other iframes
      if (e.data?.type === "ELEMENT_SELECTED") setSelectedElement(e.data.payload);
      else if (e.data?.type === "CLEAR_SELECTION") setSelectedElement(null);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Click anywhere outside the preview / edit panel / toolbar -> unselect
  useEffect(() => {
    if (!isEdit) return;
    const onMouseDown = (e) => {
      const target = e.target;
      if (
        document.getElementById("edited-panel")?.contains(target) ||
        iframeRef.current?.contains(target) ||
        target.closest?.("[data-edit-toolbar]")
      )
        return;
      setSelectedElement(null);
      iframeRef.current?.contentWindow?.postMessage({ type: "CLEAR_SELECTION_REQUEST" }, "*");
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [isEdit]);

  // Heavy string work only when the artifact changes
  const previewDoc = useMemo(
    () => (activeArtifact ? buildPreviewDoc(activeArtifact) : ""),
    [activeArtifact],
  );

  // Preview html + the editor script (hooks must stay above the early return below)
  const editorDoc = useMemo(() => injectEditor(previewDoc, iframeScript), [previewDoc]);

  if (!activeArtifact) return null;

  const files = activeArtifact.files;
  const activeFile = files[fileIndex] || files[0];
  const canPreview = canPreviewArtifact(activeArtifact);
  const canEdit = canEditArtifact(activeArtifact);

  // Text shown in Monaco: the draft if the user typed something, otherwise the saved file
  const fileText = (file) => drafts[file.name] ?? file.content;
  const codeDirty = files.some((file) => fileText(file) !== file.content);
  const editing = isEdit || codeDirty; // Cancel / Save buttons are visible
  const deviceWidth = DEVICES.find((item) => item.name === device).width;

  const MIME = {
    html: "text/html",
    css: "text/css",
    js: "text/javascript",
    svg: "image/svg+xml",
    json: "application/json",
  };

  // Code tab -> downloads the open file. Preview tab -> downloads the whole page as ONE html file.
  function downloadFile() {
    const asPage = tab === "preview" && canPreview;
    const name = asPage ? "index.html" : activeFile.name;
    const content = asPage ? previewDoc : activeFile.content;
    const mime = asPage ? "text/html" : MIME[fileLanguage(name)] || "text/plain";

    const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name.split("/").pop();
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // ---------------- EDIT: panel -> preview ----------------
  const sendToPreview = (message) =>
    iframeRef.current?.contentWindow?.postMessage(message, "*");

  // Edit panel changed something (text, class, padding, colour ...)
  const handleUpdate = (updates) => sendToPreview({ type: "UPDATE_ELEMENT", payload: updates });

  const handleDelete = () => {
    sendToPreview({ type: "DELETE_ELEMENT" });
    setSelectedElement(null);
  };

  const closeEditPanel = () => {
    setSelectedElement(null);
    sendToPreview({ type: "CLEAR_SELECTION_REQUEST" });
  };

  // CANCEL: throw every change away. The preview is rebuilt from the saved files (the original version).
  const handleCancel = () => {
    setIsEdit(false);
    setSelectedElement(null);
    setReloadKey((key) => key + 1);
  };

  // Asks the preview for its current html (it is sandboxed, so we cannot read its DOM directly)
  const requestHtml = () =>
    new Promise((resolve, reject) => {
      const requestId = `${Date.now()}-${Math.random()}`;
      const timer = setTimeout(() => {
        window.removeEventListener("message", onMessage);
        reject(new Error("Preview did not answer"));
      }, 3000);
      function onMessage(e) {
        if (e.source !== iframeRef.current?.contentWindow) return;
        if (e.data?.type !== "HTML_RESULT" || e.data.requestId !== requestId) return;
        clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        resolve(e.data.html);
      }
      window.addEventListener("message", onMessage);
      sendToPreview({ type: "GET_HTML", requestId });
    });

  // SAVE: edited page -> back into the artifact files -> saved in the db
  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const editedHtml = await requestHtml();
      const newFiles = mergeEditedHtml(activeArtifact, editedHtml);
      const ok = await onSave?.(activeArtifact.id, newFiles);
      if (!ok) {
        toast.error("Failed to save. Your edits are still here, try again.");
        return;
      }
      setIsEdit(false);
      setSelectedElement(null);
      toast.success("Saved Successfully");
    } catch (error) {
      console.error(error);
      toast.error("Failed to save");
    } finally {
      setIsSaving(false);
    }
  };

  // ---------------- CODE TAB (Monaco) ----------------
  const handleCodeCancel = () => setDrafts({});

  const handleCodeSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const newFiles = files.map((file) => ({ ...file, content: fileText(file) }));
      const ok = await onSave?.(activeArtifact.id, newFiles);
      if (!ok) {
        toast.error("Failed to save. Your edits are still here, try again.");
        return;
      }
      setDrafts({});
      toast.success("Saved Successfully");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fileText(activeFile));
      toast.success("Code Copied Successfully");
    } catch {
      toast.error("Could not copy");
    }
  };

  const tabClass = (name) =>
    `flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
      tab === name
        ? "bg-white text-[#0f0f10] shadow-sm"
        : "text-neutral-400 hover:text-white"
    }`;

  const iconButton =
    "rounded-lg p-2 text-neutral-500 transition hover:bg-white/[0.06] hover:text-white";

  return (
    <div className="flex h-full w-full flex-col bg-[#0f0f10]/95">
      {/* Toolbar */}
      <div className="flex h-[65px] shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-3">
        <div className="flex min-w-0 items-center gap-2">
          {/* Preview / Code switch */}
          <div className="flex shrink-0 items-center rounded-xl border border-white/[0.08] bg-white/[0.03] p-0.5">
            <button
              type="button"
              onClick={() => !codeDirty && setTab("preview")}
              disabled={codeDirty}
              title={codeDirty ? "Save or cancel your changes first" : undefined}
              className={`${tabClass("preview")} disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <Eye size={14} />
              Preview
            </button>

            <button
              type="button"
              onClick={() => !isEdit && setTab("code")}
              disabled={isEdit}
              title={isEdit ? "Save or cancel your edits first" : undefined}
              className={`${tabClass("code")} disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <Code2 size={14} />
              Code
            </button>
          </div>

          {/* Device switch (preview only) */}
          {tab === "preview" && canPreview && (
            <div className="flex shrink-0 items-center rounded-xl border border-white/[0.08] bg-white/[0.03] p-0.5 max-lg:hidden">
              {DEVICES.map(({ name, icon: Icon }) => (
                <button
                  key={name}
                  type="button"
                  title={name[0].toUpperCase() + name.slice(1)}
                  onClick={() => setDevice(name)}
                  className={`rounded-lg p-1.5 transition ${
                    device === name
                      ? "bg-white/10 text-white"
                      : "text-neutral-500 hover:text-white"
                  }`}
                >
                  <Icon size={15} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div data-edit-toolbar className="flex shrink-0 items-center gap-1">
          {editing ? (
            <>
              {/* Cancel = back to the original version, Save = write to the db */}
              <button
                type="button"
                onClick={isEdit ? handleCancel : handleCodeCancel}
                disabled={isSaving}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-transparent px-3.5 py-2 text-xs font-semibold text-neutral-300 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
              >
                <X size={14} />
                Cancel
              </button>
              <button
                type="button"
                onClick={isEdit ? handleSave : handleCodeSave}
                disabled={isSaving}
                className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black transition hover:bg-neutral-200 active:scale-[0.98] disabled:opacity-70"
              >
                {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                {isSaving ? "Saving..." : "Save"}
              </button>
            </>
          ) : (
            <>
              {tab === "preview" && canPreview && (
                <button
                  type="button"
                  title="Reload preview"
                  onClick={() => setReloadKey((key) => key + 1)}
                  className={iconButton}
                >
                  <RotateCw size={15} />
                </button>
              )}

              {tab === "preview" && canEdit && (
                <button
                  type="button"
                  title="Edit"
                  onClick={() => setIsEdit(true)}
                  className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:border-white/30 active:scale-[0.98]"
                >
                  <Pencil size={14} />
                  Edit
                </button>
              )}

              <button
                type="button"
                title="Download"
                onClick={downloadFile}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:border-white/30 hover:bg-neutral-900 active:scale-[0.98]"
              >
                <Download size={14} />
                Download
              </button>
            </>
          )}

          <button
            type="button"
            title="Close panel"
            onClick={onClose}
            className={iconButton}
          >
            <X size={17} />
          </button>
        </div>
      </div>

      {/* File line */}
      <div className="flex shrink-0 items-center gap-2 px-4 pt-3 text-[11px] text-neutral-500">
        <span className="truncate font-medium text-neutral-300">
          {activeArtifact.title}
        </span>
        <span className="shrink-0 rounded-md bg-white/[0.08] px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
          {activeArtifact.type} · {files.length} {files.length === 1 ? "file" : "files"}
        </span>
      </div>

      {/* Versions (only when the chat has more than one artifact) */}
      {artifacts.length > 1 && (
        <div className="flex shrink-0 gap-1.5 overflow-x-auto px-3 pt-2 [scrollbar-width:none]">
          {artifacts.map((artifact, index) => (
            <button
              key={artifact.id}
              type="button"
              onClick={() => onSelect(artifact.id)}
              title={artifact.title}
              className={`shrink-0 rounded-full border px-3 py-1 text-[10px] font-medium transition ${
                artifact.id === activeArtifact.id
                  ? "border-white bg-white text-black"
                  : "border-white/[0.04] bg-white/[0.025] text-neutral-400 hover:border-white/30 hover:bg-white/[0.06] hover:text-neutral-200"
              }`}
            >
              {index + 1}. {artifact.title.slice(0, 18)}
            </button>
          ))}
        </div>
      )}

      {/* Body */}
      <div className="min-h-0 flex-1 p-3">
        {tab === "preview" ? (
          canPreview ? (
            <div className="relative h-full">
              <div className="flex h-full justify-center overflow-auto rounded-xl border border-white/[0.08] bg-[#070707] p-2">
                <iframe
                  ref={iframeRef}
                  key={`${activeArtifact.id}-${reloadKey}`}
                  title={activeArtifact.title}
                  srcDoc={editorDoc}
                  sandbox="allow-scripts"
                  onLoad={() => sendToPreview({ type: "SET_EDIT_MODE", payload: isEdit })}
                  style={{ width: deviceWidth, maxWidth: "100%" }}
                  className="h-full rounded-lg bg-white transition-[width] duration-300"
                />
              </div>

              {/* Same edit panel as the Website Builder */}
              {isEdit && selectedElement && (
                <EditedPanel
                  selectedElement={selectedElement}
                  onUpdate={handleUpdate}
                  onDelete={handleDelete}
                  onClose={closeEditPanel}
                />
              )}
            </div>
          ) : (
            <div className="flex h-full items-center justify-center rounded-xl border border-white/[0.08] bg-[#070707] px-6 text-center text-xs text-neutral-500">
              Preview is not available for this project. Use the Code tab.
            </div>
          )
        ) : (
          <div className="flex h-full flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#070707]">
            {/* One tab per file (index.html, style.css, script.js ...) */}
            <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/[0.06] px-2 pt-2 [scrollbar-width:none]">
              {files.map((file, index) => (
                <button
                  key={file.name}
                  type="button"
                  onClick={() => setFileIndex(index)}
                  className={`shrink-0 rounded-t-lg px-3 py-1.5 font-mono text-[11px] transition ${
                    index === fileIndex
                      ? "bg-white/[0.08] text-white"
                      : "text-neutral-500 hover:text-neutral-200"
                  }`}
                >
                  {file.name}
                </button>
              ))}

              <button
                type="button"
                title="Copy code"
                onClick={handleCopy}
                className="ml-auto mb-1 shrink-0 rounded-lg p-1.5 text-neutral-500 transition hover:bg-white/[0.06] hover:text-white"
              >
                <Copy size={14} />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <Editor
                height="100%"
                // path = one Monaco model per file, so undo history and scroll position are kept per file
                path={`${activeArtifact.id}/${activeFile.name}`}
                language={MONACO_LANG[fileLanguage(activeFile.name)] || "plaintext"}
                value={fileText(activeFile)}
                onChange={(value) =>
                  setDrafts((prev) => ({ ...prev, [activeFile.name]: value ?? "" }))
                }
                theme="sloth-dark"
                beforeMount={defineTheme}
                loading={<div className="p-4 text-xs text-neutral-500">Loading editor...</div>}
                options={{
                  fontSize: 12,
                  lineHeight: 20,
                  tabSize: 2,
                  minimap: { enabled: false },
                  wordWrap: "on",
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  padding: { top: 12, bottom: 12 },
                  fontFamily: "var(--font-mono), Menlo, Consolas, monospace",
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
