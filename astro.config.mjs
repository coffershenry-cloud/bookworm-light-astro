
import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import AutoImport from "astro-auto-import";
import gtm from "astro-gtm-lite";
import { defineConfig, fontProviders, sharpImageService } from "astro/config";
import config from "./src/config/config.json";
import theme from "./src/config/theme.json";

/*
 * Convert migrated HTML tables that Markdown mistakenly interprets
 * as code blocks back into actual HTML.
 */
function remarkRenderHtmlTables() {
  return (tree) => {
    const visit = (node) => {
      if (
        node.type === "code" &&
        !node.lang &&
        /<table\b[\s\S]*<\/table>/i.test(node.value)
      ) {
        node.type = "html";
        node.value = node.value.trim();
        delete node.lang;
        delete node.meta;
      }

      if (Array.isArray(node.children)) {
        node.children.forEach(visit);
      }
    };

    visit(tree);
  };
}

/*
 * Remove standalone manual article recommendation sections.
 * Contextual links inside normal article paragraphs are preserved.
 */
function remarkRemoveManualRecommendations() {
  const recommendationHeading =
    /<(?:p|h[2-6])\b[^>]*>\s*(?:<(?:strong|b)\b[^>]*>)?\s*(?:Explore more (?:small business )?(?:software|finance|insurance)? guides|Related reading on InkGlobe|More small business (?:finance|software|insurance) resources)\s*(?:<\/(?:strong|b)>)?\s*<\/(?:p|h[2-6])>/i;

  const disclaimerHeading =
    /<p\b[^>]*>\s*<(?:strong|b)\b[^>]*>\s*(?:Editorial disclaimer|Disclaimer:|Sources and Further Reading)/i;

  return (tree) => {
    const visit = (node) => {
      if (node.type === "html" && typeof node.value === "string") {
        let content = node.value;
        let match = recommendationHeading.exec(content);

        while (match) {
          const start = match.index;
          const afterHeading = start + match[0].length;
          const remaining = content.slice(afterHeading);
          const disclaimer = disclaimerHeading.exec(remaining);

          if (disclaimer) {
            content =
              content.slice(0, start) +
              remaining.slice(disclaimer.index);
          } else {
            content = content.slice(0, start);
          }

          match = recommendationHeading.exec(content);
        }

        node.value = content;
      }

      if (Array.isArray(node.children)) {
        node.children.forEach(visit);
      }
    };

    visit(tree);
  };
}

/*
 * Make article content headings follow the page heading hierarchy.
 * The page template supplies the main H1, so content H1 headings
 * become H2 headings. Skipped heading levels are normalized.
 */
function remarkNormalizeHeadingLevels() {
  return (tree) => {
    let previousDepth = 1;

    const visit = (node) => {
      if (node.type === "heading") {
        let depth = node.depth;

        if (depth === 1) {
          depth = 2;
        }

        if (depth > previousDepth + 1) {
          depth = previousDepth + 1;
        }

        node.depth = depth;
        previousDepth = depth;
      }

      if (Array.isArray(node.children)) {
        node.children.forEach(visit);
      }
    };

    visit(tree);
  };
}

/*
 * Give HTML images a fallback alt attribute when the source content
 * has omitted one. Existing descriptive alt attributes are preserved.
 */
function remarkAddImageAltText() {
  return (tree) => {
    const visit = (node) => {
      if (node.type === "image" && !node.alt?.trim()) {
        node.alt = "Article image";
      }

      if (node.type === "html" && typeof node.value === "string") {
        node.value = node.value.replace(
          /<img\b[^>]*>/gi,
          (tag) => {
            if (/\balt\s*=/i.test(tag)) return tag;

            return tag.replace(/\/?>$/, (ending) => {
              return ` alt="Article image"${ending}`;
            });
          },
        );
      }

      if (Array.isArray(node.children)) {
        node.children.forEach(visit);
      }
    };

    visit(tree);
  };
}

// Helper to parse font string format.
function parseFontString(fontStr) {
  const [name, weightPart] = fontStr.split(":");
  let weights = [400];

  if (weightPart) {
    const weightMatch = weightPart.match(/wght@?([\d;]+)/);

    if (weightMatch) {
      weights = weightMatch[1]
        .split(";")
        .map((w) => parseInt(w, 10));
    }
  }

  const cleanName = name.replace(/\+/g, " ");

  return { name: cleanName, weights };
}

// Build fonts configuration from theme.json.
const fontsConfig = Object.entries(theme.fonts.font_family)
  .filter(([key]) => !key.includes("_type"))
  .map(([key, fontStr]) => {
    const { name, weights } = parseFontString(fontStr);
    const typeKey = `${key}_type`;
    const fallback = theme.fonts.font_family[typeKey] || "sans-serif";

    return {
      name,
      cssVariable: `--font-${key}`,
      provider: fontProviders.google(),
      weights,
      display: "swap",
      fallbacks: [fallback],
    };
  });

// Keep generated sitemap URLs on the canonical InkGlobe domain.
function cleanSitemapEntry(item) {
  const url = new URL(item.url);

  if (url.origin !== "https://www.inkglobe.com") {
    return undefined;
  }

  if (
    url.pathname === "/tags" ||
    url.pathname.startsWith("/tags/") ||
    url.pathname === "/affiliate-disclosure" ||
    url.pathname === "/affiliate-disclosure/"
  ) {
    return undefined;
  }

  if (url.pathname !== "/" && !url.pathname.endsWith("/")) {
    url.pathname += "/";
  }

  url.search = "";
  url.hash = "";

  item.url = url.toString();

  return item;
}

// Astro configuration.
export default defineConfig({
  site: "https://www.inkglobe.com",

  trailingSlash: "always",

  base: config.site.base_path
    ? config.site.base_path
    : "/",

  image: {
    service: sharpImageService(),
  },

  vite: {
    plugins: [tailwindcss()],
  },

  fonts: fontsConfig,

  integrations: [
    react(),

    sitemap({
      serialize: cleanSitemapEntry,
    }),

    AutoImport({
      imports: [
        "@/shortcodes/Button",
        "@/shortcodes/Accordion",
        "@/shortcodes/Notice",
        "@/shortcodes/Video",
        "@/shortcodes/Youtube",
        "@/shortcodes/Tabs",
        "@/shortcodes/Tab",
      ],
    }),

    mdx(),

    gtm({
      enable: config.google_tag_manager.enable,
      id: config.google_tag_manager.gtm_id,
      devMode: true,
    }),
  ],

  markdown: {
    processor: unified({
      remarkPlugins: [
        remarkRenderHtmlTables,
        remarkRemoveManualRecommendations,
        remarkNormalizeHeadingLevels,
        remarkAddImageAltText,
      ],
    }),

    shikiConfig: {
      theme: "one-dark-pro",
      wrap: true,
    },
  },
});
