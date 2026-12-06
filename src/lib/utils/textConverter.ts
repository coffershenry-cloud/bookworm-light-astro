
import { slug } from "github-slugger";
import { marked } from "marked";

// slugify
export const slugify = (content: string) => {
  return slug(content);
};

// markdownify
export const markdownify = (content: string, div?: boolean) => {
  return div ? marked.parse(content) : marked.parseInline(content);
};

// humanize
export const humanize = (content: string) => {
  return content
    .replace(/^[\s_]+|[\s_]+$/g, "")
    .replace(/[_\s]+/g, " ")
    .replace(/[-\s]+/g, " ")
    .replace(/^[a-z]/, function (m) {
      return m.toUpperCase();
    });
};

// titleify
export const titleify = (content: string) => {
  const humanized = humanize(content);
  return humanized
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

// plainify
export const plainify = (content: string) => {
  const parseMarkdown: any = marked.parse(content);
  const filterBrackets = parseMarkdown.replace(/<\/?[^>]+(>|$)/gm, "");
  const filterSpaces = filterBrackets.replace(/[\r\n]\s*[\r\n]/gm, " ");
  return htmlEntityDecoder(filterSpaces).replace(/\s+/g, " ").trim();
};

// Decode common HTML entities, including normal and double-encoded non-breaking spaces.
const htmlEntityDecoder = (value: string) => {
  const entities: Record<string, string> = {
    "&nbsp;": " ",
    "&lt;": "<",
    "&gt;": ">",
    "&amp;": "&",
    "&quot;": '"',
    "&apos;": "'",
    "&#39;": "'",
    "&#160;": " ",
    "&#xa0;": " ",
  };

  const decodeOnce = (input: string) =>
    input.replace(
      /&(?:nbsp|lt|gt|amp|quot|apos);|&#(?:39|160);|&#x0*a0;/gi,
      (entity) => entities[entity.toLowerCase()] ?? entity,
    );

  return decodeOnce(decodeOnce(value));
};
