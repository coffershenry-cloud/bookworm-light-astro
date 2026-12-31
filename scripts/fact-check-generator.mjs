
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const POSTS_DIR = path.join(ROOT, "src/content/posts");
const OUTPUT_DIR = path.join(ROOT, "reports/fact-check-review");
const SUMMARY_FILE = path.join(OUTPUT_DIR, "summary.json");

const MAX_LINKS_PER_ARTICLE = 60;
const REQUEST_TIMEOUT = 12000;
const CONCURRENCY = 5;

const FACTUAL_SIGNALS =
  /\b(\d+(?:[,.]\d+)?%?|\$[\d,.]+|£[\d,.]+|€[\d,.]+|according to|reported|requires|required|regulation|law|licensed|founded|established|costs?|pricing|fees?|interest rate|coverage|eligible|eligibility|integrates? with|supports?|offers?|includes?|available in|years?|months?|states?|countries|customers|users|employees|revenue|statistics|survey|study|research)\b/i;

function walk(directory) {
  if (!fs.existsSync(directory)) {
    throw new Error(`Article directory not found: ${directory}`);
  }

  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) return walk(fullPath);

    if (
      entry.isFile() &&
      /\.(md|mdx)$/i.test(entry.name) &&
      !entry.name.startsWith("-")
    ) {
      return [fullPath];
    }

    return [];
  });
}

function parseArticle(raw, file) {
  const match = raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/);

  if (!match) {
    throw new Error("Article has no valid YAML frontmatter.");
  }

  const frontmatter = match[1];
  const body = match[2];

  const titleMatch = frontmatter.match(/^title:\s*(.+)$/m);
  const title = titleMatch
    ? titleMatch[1].trim().replace(/^["']|["']$/g, "")
    : path.basename(file).replace(/\.(md|mdx)$/i, "");

  const draft = /^draft:\s*true\s*$/mi.test(frontmatter);

  return { title, body, draft };
}

function cleanText(value) {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[#>*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractLinks(text) {
  const found = new Map();

  const markdown =
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)(?:\s+[^)]*)?\)/gi;

  const html =
    /<a\b[^>]*\bhref\s*=\s*["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  for (const match of text.matchAll(markdown)) {
    const url = normalizeUrl(match[2]);
    if (url) found.set(url, match[1].trim());
  }

  for (const match of text.matchAll(html)) {
    const url = normalizeUrl(match[1]);
    if (url) found.set(url, cleanText(match[2]) || url);
  }

  return [...found.entries()].map(([url, label]) => ({ url, label }));
}

function normalizeUrl(value) {
  try {
    const parsed = new URL(value);

    if (!["http:", "https:"].includes(parsed.protocol)) return null;

    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

function splitSentences(paragraph) {
  return cleanText(paragraph)
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'“])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 35);
}

function extractCandidates(body) {
  const paragraphs = body
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  const candidates = [];
  const seen = new Set();

  for (const paragraph of paragraphs) {
    const links = extractLinks(paragraph);
    const sentences = splitSentences(paragraph);

    for (const sentence of sentences) {
      if (!FACTUAL_SIGNALS.test(sentence)) continue;

      const hash = crypto
        .createHash("sha256")
        .update(sentence.toLowerCase())
        .digest("hex");

      if (seen.has(hash)) continue;
      seen.add(hash);

      candidates.push({
        claim: sentence,
        evidence_links: links,
        review_status: links.length
          ? "source_identified_review_required"
          : "source_needed",
      });
    }
  }

  return candidates;
}

async function checkUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

  try {
    let response = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "InkGlobe-Evidence-Review/1.0",
      },
    });

    if (response.status === 405 || response.status === 403) {
      response = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          Range: "bytes=0-0",
          "User-Agent": "InkGlobe-Evidence-Review/1.0",
        },
      });
    }

    return {
      url,
      status: response.status,
      accessible: response.ok,
      final_url: response.url,
      checked_at: new Date().toISOString(),
    };
  } catch (error) {
    return {
      url,
      status: null,
      accessible: false,
      final_url: null,
      error: error.name === "AbortError" ? "Request timed out" : error.message,
      checked_at: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;

  async function runWorker() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await worker(items[index]);
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(limit, items.length) },
      () => runWorker(),
    ),
  );

  return results;
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n", "utf8");
}

async function processArticle(file) {
  const raw = fs.readFileSync(file, "utf8");
  const article = parseArticle(raw, file);

  if (article.draft) {
    return { status: "draft_skipped", file };
  }

  const candidates = extractCandidates(article.body);
  const allLinks = new Map();

  for (const candidate of candidates) {
    for (const link of candidate.evidence_links) {
      allLinks.set(link.url, link.label);
    }
  }

  const links = [...allLinks.entries()]
    .slice(0, MAX_LINKS_PER_ARTICLE)
    .map(([url, label]) => ({ url, label }));

  const linkResults = await runWithConcurrency(
    links,
    CONCURRENCY,
    (link) => checkUrl(link.url),
  );

  const linkMap = new Map(
    linkResults.map((result) => [result.url, result]),
  );

  const reviewedCandidates = candidates.map((candidate) => ({
    ...candidate,
    evidence_links: candidate.evidence_links.map((link) => ({
      ...link,
      availability: linkMap.get(link.url) ?? {
        accessible: false,
        status: null,
        error: "Link limit reached; not tested.",
      },
    })),
  }));

  const relativePath = path
    .relative(ROOT, file)
    .split(path.sep)
    .join("/");

  const slug = path.basename(file).replace(/\.(md|mdx)$/i, "");

  const report = {
    system: "InkGlobe Independent Evidence Review",
    version: 1,
    article: {
      title: article.title,
      slug,
      source_file: relativePath,
    },
    generated_at: new Date().toISOString(),
    status: "pending_editorial_review",
    notice:
      "This report identifies factual statements and checks source-link availability. It does not establish that a source supports a claim or that a claim is true. Editorial verification is required before publication.",
    totals: {
      candidate_claims: reviewedCandidates.length,
      claims_with_source_links: reviewedCandidates.filter(
        (item) => item.evidence_links.length > 0,
      ).length,
      claims_needing_sources: reviewedCandidates.filter(
        (item) => item.review_status === "source_needed",
      ).length,
      source_links_tested: linkResults.length,
      accessible_source_links: linkResults.filter(
        (item) => item.accessible,
      ).length,
      inaccessible_source_links: linkResults.filter(
        (item) => !item.accessible,
      ).length,
    },
    candidates: reviewedCandidates,
    source_link_checks: linkResults,
  };

  const outputFile = path.join(OUTPUT_DIR, `${slug}.json`);
  writeJson(outputFile, report);

  return {
    status: "prepared",
    file: relativePath,
    report: path.relative(ROOT, outputFile),
    ...report.totals,
  };
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const files = walk(POSTS_DIR).sort();
  const results = [];

  for (const file of files) {
    try {
      const result = await processArticle(file);
      results.push(result);
      console.log(`${result.status}: ${result.file}`);
    } catch (error) {
      results.push({
        status: "error",
        file: path.relative(ROOT, file),
        error: error.message,
      });

      console.error(`ERROR: ${file}: ${error.message}`);
    }
  }

  const summary = {
    generated_at: new Date().toISOString(),
    system: "InkGlobe Independent Evidence Review",
    total_articles: files.length,
    reports_prepared: results.filter(
      (item) => item.status === "prepared",
    ).length,
    drafts_skipped: results.filter(
      (item) => item.status === "draft_skipped",
    ).length,
    errors: results.filter(
      (item) => item.status === "error",
    ).length,
    results,
  };

  writeJson(SUMMARY_FILE, summary);

  console.log("\nINKGLOBE EVIDENCE REVIEW SUMMARY");
  console.log(JSON.stringify(summary, null, 2));

  if (summary.errors > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
