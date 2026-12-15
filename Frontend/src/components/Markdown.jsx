import { useState, useRef, useEffect, Children, isValidElement } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, ExternalLink } from "lucide-react";
// Light build: only the languages registered below are bundled (keeps the app small)
import SyntaxHighlighter from "react-syntax-highlighter/dist/esm/prism-light";
import oneDark from "react-syntax-highlighter/dist/esm/styles/prism/one-dark";
import javascript from "react-syntax-highlighter/dist/esm/languages/prism/javascript";
import jsx from "react-syntax-highlighter/dist/esm/languages/prism/jsx";
import typescript from "react-syntax-highlighter/dist/esm/languages/prism/typescript";
import tsx from "react-syntax-highlighter/dist/esm/languages/prism/tsx";
import python from "react-syntax-highlighter/dist/esm/languages/prism/python";
import bash from "react-syntax-highlighter/dist/esm/languages/prism/bash";
import json from "react-syntax-highlighter/dist/esm/languages/prism/json";
import css from "react-syntax-highlighter/dist/esm/languages/prism/css";
import markup from "react-syntax-highlighter/dist/esm/languages/prism/markup";
import sql from "react-syntax-highlighter/dist/esm/languages/prism/sql";
import java from "react-syntax-highlighter/dist/esm/languages/prism/java";
import c from "react-syntax-highlighter/dist/esm/languages/prism/c";
import cpp from "react-syntax-highlighter/dist/esm/languages/prism/cpp";
import csharp from "react-syntax-highlighter/dist/esm/languages/prism/csharp";
import go from "react-syntax-highlighter/dist/esm/languages/prism/go";
import rust from "react-syntax-highlighter/dist/esm/languages/prism/rust";
import php from "react-syntax-highlighter/dist/esm/languages/prism/php";
import yaml from "react-syntax-highlighter/dist/esm/languages/prism/yaml";
import markdown from "react-syntax-highlighter/dist/esm/languages/prism/markdown";
import diff from "react-syntax-highlighter/dist/esm/languages/prism/diff";

// Register each language once. The 2nd name is what the AI writes after ```
[
  ["javascript", javascript], ["jsx", jsx], ["typescript", typescript], ["tsx", tsx],
  ["python", python], ["bash", bash], ["json", json], ["css", css], ["markup", markup],
  ["sql", sql], ["java", java], ["c", c], ["cpp", cpp], ["csharp", csharp], ["go", go],
  ["rust", rust], ["php", php], ["yaml", yaml], ["markdown", markdown], ["diff", diff],
].forEach(([name, grammar]) => SyntaxHighlighter.registerLanguage(name, grammar));

// Other names the AI uses for the same language
const LANGUAGE_ALIASES = {
  js: "javascript", mjs: "javascript", cjs: "javascript", node: "javascript",
  ts: "typescript", py: "python", python3: "python",
  sh: "bash", shell: "bash", zsh: "bash", console: "bash",
  html: "markup", xml: "markup", svg: "markup",
  yml: "yaml", md: "markdown", "c++": "cpp", cs: "csharp", golang: "go", rs: "rust",
  postgres: "sql", mysql: "sql",
};

const getLanguage = (language) => {
  const name = String(language || "").toLowerCase();
  return LANGUAGE_ALIASES[name] || name || "text";
};

// Renders AI replies (GitHub-flavoured Markdown) in the SlothAi theme.
// react-markdown builds React elements (no innerHTML) so output is XSS-safe;
// remark-gfm adds tables, task lists, strikethrough and autolinks.

const BR = " "; // placeholder for <br> (raw HTML is not rendered)

// Some models write odd invisible/narrow spaces (U+202F, U+00A0...) and non-breaking
// hyphens (U+2011). They render as cramped or missing spaces, so use normal ones.
const cleanChars = (text) =>
  text
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, " ")
    .replace(/[\u2010\u2011]/g, "-");

// Models sometimes write tables without the "| --- |" header line and without outer pipes
// ("1 | Show | 8.7"), which Markdown shows as plain text. This turns such lines into a real table.
const splitCells = (line) =>
  line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

const isSeparatorLine = (line) =>
  /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

const fixTables = (text) => {
  const lines = text.split("\n");
  const out = [];
  let i = 0;

  while (i < lines.length) {
    // collect a run of consecutive lines that contain a pipe
    let j = i;
    while (j < lines.length && lines[j].includes("|")) j++;
    const run = lines.slice(i, j);

    const cols = run.length ? splitCells(run[0]).length : 0;
    const looksLikeTable =
      run.length >= 2 &&
      cols >= 2 &&
      run.every((line) => isSeparatorLine(line) || splitCells(line).length === cols);
    const alreadyHasSeparator = run.length >= 2 && isSeparatorLine(run[1]);

    if (looksLikeTable && !alreadyHasSeparator) {
      if (out.length && out[out.length - 1].trim() !== "") out.push(""); // blank line before the table
      run.forEach((line, index) => {
        out.push(`| ${splitCells(line).join(" | ")} |`);
        if (index === 0) out.push(`| ${Array(cols).fill("---").join(" | ")} |`);
      });
      if (j < lines.length && lines[j].trim() !== "") out.push(""); // blank line after it, or the next text becomes a row
      i = j;
    } else if (run.length) {
      out.push(...run); // not a table (or already a proper one): keep as it is
      i = j;
    } else {
      out.push(lines[i]);
      i++;
    }
  }
  return out.join("\n");
};

// turn <br> into a placeholder, but leave fenced code blocks untouched
const prepare = (src) =>
  String(src ?? "")
    .split(/(```[\s\S]*?```)/g)
    .map((part) =>
      part.startsWith("```")
        ? part
        : fixTables(cleanChars(part)).replace(/<br\s*\/?>/gi, BR),
    )
    .join("");

// swap the placeholder for real <br/> inside text children
const withBr = (children) =>
  Children.map(children, (child) =>
    typeof child === "string" && child.includes(BR)
      ? child
          .split(BR)
          .flatMap((t, i, a) => (i < a.length - 1 ? [t, <br key={i} />] : [t]))
      : child,
  );

const textOf = (node) => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf(node.props.children);
  return "";
};

function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked – ignore */
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-white/10 bg-black/40">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-3 py-1.5">
        <span className="font-mono text-[11px] uppercase tracking-wide text-neutral-500">
          {language || "code"}
        </span>
        <button
          type="button"
          onClick={copy}
          className="flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] text-neutral-400 transition-colors hover:bg-white/10 hover:text-white"
          aria-label="Copy code"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <SyntaxHighlighter
        language={getLanguage(language)}
        style={oneDark}
        PreTag="div"
        customStyle={{
          margin: 0,
          padding: "12px",
          background: "transparent", // the card around it already has the dark background
          fontSize: "13px",
          lineHeight: "1.5rem",
        }}
        codeTagProps={{ style: { fontFamily: "var(--font-mono)" } }}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  )
}


// Image from the AI (e.g. a generated image).
// Shows a placeholder while loading, and a message if the link failed or expired.
function MarkdownImage({ src, alt }) {
  const [status, setStatus] = useState("loading"); // loading | ready | failed
  if (!src) return null;

  if (status === "failed") {
    return (
      <span className="my-3 block w-fit max-w-full rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-[13px] text-neutral-400">
        Couldn't load this image. The link may have expired or the file is gone.
      </span>
    );
  }

  return (
    <a href={src} target="_blank" rel="noopener noreferrer" className="my-3 block w-fit max-w-full">
      <span className="relative block">
        {status === "loading" && (
          <span className="block h-72 w-72 max-w-full animate-pulse rounded-lg border border-white/10 bg-white/[0.06]" />
        )}
        <img
          src={src}
          alt={alt || ""}
          onLoad={() => setStatus("ready")}
          onError={() => setStatus("failed")}
          className={
            status === "ready"
              ? "max-h-96 max-w-full rounded-lg border border-white/10"
              : "absolute left-0 top-0 h-0 w-0 opacity-0"
          }
        />
      </span>
    </a>
  );
}

const components = {
  h1: ({ children }) => (
    <h2 className="mb-2 mt-6 border-b border-white/10 pb-1.5 text-xl font-semibold text-white first:mt-0">
      {withBr(children)}
    </h2>
  ),
  h2: ({ children }) => (
    <h3 className="mb-2 mt-6 text-lg font-semibold text-white first:mt-0">
      {withBr(children)}
    </h3>
  ),
  h3: ({ children }) => (
    <h4 className="mb-1.5 mt-5 text-base font-semibold text-white first:mt-0">
      {withBr(children)}
    </h4>
  ),
  h4: ({ children }) => (
    <h5 className="mb-1 mt-4 text-sm font-semibold text-white first:mt-0">
      {withBr(children)}
    </h5>
  ),
  h5: ({ children }) => (
    <h6 className="mb-1 mt-4 text-sm font-semibold text-neutral-300">
      {withBr(children)}
    </h6>
  ),
  h6: ({ children }) => (
    <h6 className="mb-1 mt-4 text-sm font-medium text-neutral-400">
      {withBr(children)}
    </h6>
  ),
  p: ({ children }) => <p className="my-3 first:mt-0 last:mb-0">{withBr(children)}</p>,
  strong: ({ children }) => (
    <strong className="font-semibold text-white">{withBr(children)}</strong>
  ),
  em: ({ children }) => <em className="italic">{withBr(children)}</em>,
  del: ({ children }) => <del className="text-neutral-500">{children}</del>,
  // Links. Three kinds:
  // - citation  [1](url)   -> small round number badge
  // - web link  https://   -> underlined, opens in a new tab, small "external" icon
  // - other (#section, mailto:, tel:) -> normal link in the same tab
  a: ({ href, children }) => {
    const label = textOf(children).trim();
    const isExternal = /^https?:\/\//i.test(href || "");
    const isCitation = /^\d{1,2}$/.test(label);
    const newTab = isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {};

    if (isCitation) {
      return (
        <a
          href={href}
          title={href}
          {...newTab}
          className="relative -top-0.5 mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-white/10 px-1 align-baseline text-[10px] font-semibold leading-none text-neutral-200 no-underline transition-colors hover:bg-white hover:text-black"
        >
          {label}
        </a>
      );
    }

    return (
      <a
        href={href}
        title={href}
        {...newTab}
        className="text-white underline decoration-white/30 underline-offset-2 transition-colors hover:decoration-white"
      >
        {children}
        {isExternal && (
          <ExternalLink size={11} className="ml-1 inline-block align-[-1px] opacity-50" />
        )}
      </a>
    );
  },
  // Bulleted list. Nested lists change the bullet: disc -> circle -> square.
  ul: ({ children, className }) => (
    <ul
      className={
        className?.includes("contains-task-list")
          ? "my-3 space-y-2 pl-1"
          : "my-3 list-disc space-y-2 pl-6 marker:text-neutral-400 [&_ul]:mt-2 [&_ul]:list-[circle] [&_ul_ul]:list-[square]"
      }
    >
      {children}
    </ul>
  ),
  // Numbered list. `start` keeps the real number (5., 6., ...) when a list continues
  // after a paragraph or code block. Nested lists: 1. -> a. -> i.
  ol: ({ children, start }) => (
    <ol
      start={start}
      className="my-3 list-decimal space-y-2 pl-7 marker:font-semibold marker:text-neutral-400 [&_ol]:mt-2 [&_ol]:list-[lower-alpha] [&_ol_ol]:list-[lower-roman]"
    >
      {children}
    </ol>
  ),
  li: ({ children, className }) => (
    <li
      className={
        className?.includes("task-list-item")
          ? "flex list-none items-start gap-2"
          : "pl-1.5 leading-7 [&>ol]:my-1.5 [&>p]:my-1 [&>ul]:my-1.5"
      }
    >
      {withBr(children)}
    </li>
  ),
  input: ({ type, checked }) =>
    type === "checkbox" ? (
      <input
        type="checkbox"
        checked={Boolean(checked)}
        readOnly
        disabled
        className="mt-1.5 h-3.5 w-3.5 shrink-0 accent-white"
      />
    ) : null,
  blockquote: ({ children }) => (
    <blockquote className="my-4 rounded-r-xl border-l-2 border-white/30 bg-white/[0.04] px-4 py-2.5 text-neutral-300 [&>p]:my-1">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-6 border-white/10" />,
  img: ({ src, alt }) => <MarkdownImage key={src} src={src} alt={alt} />,
  table: ({ children }) => (
    <div className="my-4 overflow-x-auto rounded-xl border border-white/10">
      <table className="w-full min-w-max border-collapse text-left text-[13px] leading-6">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-white/[0.06] text-white">{children}</thead>
  ),
  tr: ({ children }) => (
    <tr className="border-b border-white/[0.07] last:border-0">{children}</tr>
  ),
  th: ({ children, style }) => (
    <th
      style={style}
      className="whitespace-nowrap px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wide"
    >
      {withBr(children)}
    </th>
  ),
  td: ({ children, style }) => (
    <td style={style} className="px-3.5 py-2.5 align-top">
      {withBr(children)}
    </td>
  ),
  // block code is rendered by `pre`; this is only reached for inline code
  code: ({ children }) => (
    <code className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[0.85em] text-white">
      {children}
    </code>
  ),
  pre: ({ children }) => {
    const child = Children.toArray(children)[0];
    const language = /language-([\w-]+)/.exec(child?.props?.className || "")?.[1];
    const code = textOf(child?.props?.children).replace(/\n$/, "");
    return <CodeBlock language={language} code={code} />;
  },
};

export default function Markdown({ children }) {
  return (
    <div className="break-words">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {prepare(children)}
      </ReactMarkdown>
    </div>
  );
}
