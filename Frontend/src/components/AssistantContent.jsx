import Markdown from "./Markdown";
import MessageImages from "./MessageImages";

// Cuts the answer into blocks (paragraphs, headings, lists...) at blank lines.
// Fenced code blocks are kept whole, so a blank line inside code never splits it.
function splitBlocks(text) {
  return String(text || "")
    .split(/(```[\s\S]*?```)/g)
    .flatMap((part) => (part.startsWith("```") ? [part] : part.split(/\n{2,}/)))
    .map((block) => block.trim())
    .filter(Boolean);
}

// A normal paragraph: not a heading, list, quote, table or code block
const isParagraph = (block) =>
  !/^(#|[-*+]\s|\d+[.)]\s|>|\||```)/.test(block);

// Shows an AI answer with its images:
// - one paragraph answer     -> images first, then the text
// - longer answer            -> first paragraph, then the images, then the rest
// - no images                -> just the text
export default function AssistantContent({ content, images }) {
  const hasImages = Array.isArray(images) && images.length > 0;

  const textView = (text) => (
    <article className="break-words pt-1 text-left text-[15px] leading-7 text-neutral-200">
      <Markdown>{text}</Markdown>
    </article>
  );

  if (!hasImages) return textView(content);

  const blocks = splitBlocks(content);

  // Short answer: image on top
  if (blocks.length <= 1) {
    return (
      <>
        <MessageImages images={images} />
        {textView(content)}
      </>
    );
  }

  // Longer answer: put the images right after the first normal paragraph
  const firstParagraph = blocks.findIndex(isParagraph);

  if (firstParagraph === -1) {
    return (
      <>
        <MessageImages images={images} />
        {textView(content)}
      </>
    );
  }

  const before = blocks.slice(0, firstParagraph + 1).join("\n\n");
  const after = blocks.slice(firstParagraph + 1).join("\n\n");

  return (
    <>
      {textView(before)}
      <MessageImages images={images} />
      {after && textView(after)}
    </>
  );
}
