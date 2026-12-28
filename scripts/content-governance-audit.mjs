
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const ROOT = process.cwd();
const POSTS_DIR = path.join(ROOT, "src", "content", "posts");
const OUTPUT_DIR = path.join(ROOT, "reports");

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "best", "by", "can",
  "for", "from", "how", "in", "is", "it", "of", "on", "or", "small",
  "the", "their", "to", "what", "when", "where", "which", "with",
  "your", "business", "businesses", "guide", "ways", "using"
]);

function normalize(value = "") {
  return String(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function terms(value = "") {
  return normalize(value)
    .split(" ")
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word));
}

function unique(values = []) {
  const seen = new Set();

  return values
    .filter((value) => typeof value === "string")
    .map((value) => value.trim())
    .filter((value) => {
      const key = normalize(value);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function walk(directory) {
  if (!fs.existsSync(directory)) return [];

  return fs.readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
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

function readPost(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = matter(raw);
  const data = parsed.data ?? {};
  const relativePath = path.relative(ROOT, filePath);
  const filename = path.basename(filePath).replace(/\.mdx?$/i, "");

  const categories = Array.isArray(data.categories)
    ? data.categories
    : data.categories ? [data.categories] : [];

  const industries = Array.isArray(data.industries)
    ? data.industries
    : data.industries ? [data.industries] : [];

  const targetKeywords = Array.isArray(data.target_keywords)
    ? data.target_keywords
    : data.target_keywords ? [data.target_keywords] : [];

  return {
    id: filename,
    path: relativePath,
    title: String(data.title ?? filename),
    description: String(data.description ?? ""),
    draft: data.draft === true,
    categories: unique(categories),
    industries: unique(industries),
    businessTypes: unique(data.business_types ?? []),
    problems: unique(data.problems ?? []),
    solutions: unique(data.solutions ?? []),
    primaryKeyword: String(data.primary_keyword ?? "").trim(),
    targetKeywords: unique(targetKeywords),
    searchIntent: String(data.search_intent ?? ""),
    keywordDifficulty: data.keyword_difficulty ?? null,
    keywordDifficultySource: String(
      data.keyword_difficulty_source ?? ""
    ),
    keywordDifficultyVerifiedAt: data.keyword_difficulty_verified_at ?? null,
    hasDescription: Boolean(data.description),
    hasDate: Boolean(data.date),
    wordCount: parsed.content.trim().split(/\s+/).filter(Boolean).length,
    titleKey: normalize(data.title ?? filename)
  };
}

function buildKeywordOwners(posts) {
  const owners = new Map();

  for (const post of posts) {
    const keywords = unique([
      post.primaryKeyword,
      ...post.targetKeywords
    ]);

    for (const keyword of keywords) {
      const key = normalize(keyword);
      if (!key) continue;

      if (!owners.has(key)) owners.set(key, []);

      owners.get(key).push({
        id: post.id,
        title: post.title,
        path: post.path,
        draft: post.draft,
        keyword
      });
    }
  }

  return [...owners.entries()]
    .filter(([, matches]) => matches.length > 1)
    .map(([keyword, matches]) => ({
      keyword,
      owners: matches
    }));
}

function jaccardSimilarity(a, b) {
  const left = new Set(terms(a));
  const right = new Set(terms(b));

  if (!left.size || !right.size) return 0;

  const intersection = [...left].filter((word) => right.has(word)).length;
  const union = new Set([...left, ...right]).size;

  return intersection / union;
}

function buildTopicOverlap(posts) {
  const overlaps = [];

  for (let i = 0; i < posts.length; i++) {
    for (let j = i + 1; j < posts.length; j++) {
      const a = posts[i];
      const b = posts[j];

      const similarity = jaccardSimilarity(a.title, b.title);
      const aPrimary = normalize(a.primaryKeyword);
      const bPrimary = normalize(b.primaryKeyword);

      const samePrimary = aPrimary && aPrimary === bPrimary;

      if (samePrimary || similarity >= 0.55) {
        overlaps.push({
          type: samePrimary ? "same-primary-keyword" : "similar-titles",
          similarity: Number(similarity.toFixed(3)),
          first: {
            id: a.id,
            title: a.title,
            draft: a.draft,
            path: a.path
          },
          second: {
            id: b.id,
            title: b.title,
            draft: b.draft,
            path: b.path
          }
        });
      }
    }
  }

  return overlaps.sort((a, b) => b.similarity - a.similarity);
}

function buildMetadataIssues(posts) {
  const issues = [];

  for (const post of posts) {
    if (!post.primaryKeyword) {
      issues.push({
        id: post.id,
        title: post.title,
        draft: post.draft,
        issue: "Missing primary_keyword"
      });
    }

    if (!post.categories.length) {
      issues.push({
        id: post.id,
        title: post.title,
        draft: post.draft,
        issue: "Missing publication category"
      });
    }

    if (!post.industries.length) {
      issues.push({
        id: post.id,
        title: post.title,
        draft: post.draft,
        issue: "No industry assignment"
      });
    }

    if (!post.description) {
      issues.push({
        id: post.id,
        title: post.title,
        draft: post.draft,
        issue: "Missing meta description"
      });
    }

    if (
      post.keywordDifficulty !== null &&
      (
        typeof post.keywordDifficulty !== "number" ||
        post.keywordDifficulty < 0 ||
        post.keywordDifficulty > 100 ||
        !post.keywordDifficultySource ||
        !post.keywordDifficultyVerifiedAt
      )
    ) {
      issues.push({
        id: post.id,
        title: post.title,
        draft: post.draft,
        issue: "Keyword difficulty lacks complete verification details"
      });
    }
  }

  return issues;
}

function markdownReport(report) {
  const lines = [
    "# InkGlobe Content Governance Audit",
    "",
    `Generated: ${report.generatedAt}`,
    "",
    "## Inventory",
    "",
    `- Total articles: ${report.summary.total}`,
    `- Published articles: ${report.summary.published}`,
    `- Draft articles: ${report.summary.drafts}`,
    `- Exact keyword conflicts: ${report.summary.keywordConflicts}`,
    `- Potential topic overlaps: ${report.summary.topicOverlaps}`,
    `- Metadata issues: ${report.summary.metadataIssues}`,
    "",
    "## Exact keyword conflicts",
    ""
  ];

  if (!report.keywordConflicts.length) {
    lines.push("No exact keyword conflicts found.", "");
  } else {
    for (const conflict of report.keywordConflicts) {
      lines.push(`### ${conflict.keyword}`);

      for (const owner of conflict.owners) {
        lines.push(
          `- ${owner.title} (${owner.draft ? "Draft" : "Published"}) — ${owner.path}`
        );
      }

      lines.push("");
    }
  }

  lines.push("## Potential topic overlaps", "");

  if (!report.topicOverlaps.length) {
    lines.push("No title overlaps met the review threshold.", "");
  } else {
    for (const overlap of report.topicOverlaps) {
      lines.push(
        `- **${overlap.type} (${overlap.similarity})**: ${overlap.first.title} [${overlap.first.draft ? "Draft" : "Published"}] / ${overlap.second.title} [${overlap.second.draft ? "Draft" : "Published"}]`
      );
    }

    lines.push("");
  }

  lines.push("## Metadata issues", "");

  if (!report.metadataIssues.length) {
    lines.push("No metadata issues found.", "");
  } else {
    for (const issue of report.metadataIssues) {
      lines.push(
        `- **${issue.issue}**: ${issue.title} (${issue.draft ? "Draft" : "Published"})`
      );
    }
  }

  lines.push(
    "",
    "## Review rules",
    "",
    "- Published articles and drafts are both included.",
    "- Exact keyword conflicts require editorial resolution.",
    "- Similar-title matches are review flags, not automatic proof of cannibalization.",
    "- Keyword difficulty is considered verified only when its value, source and verification date are present.",
    ""
  );

  return lines.join("\n");
}

const files = walk(POSTS_DIR);
const posts = files.map(readPost);

const keywordConflicts = buildKeywordOwners(posts);
const topicOverlaps = buildTopicOverlap(posts);
const metadataIssues = buildMetadataIssues(posts);

const report = {
  generatedAt: new Date().toISOString(),
  summary: {
    total: posts.length,
    published: posts.filter((post) => !post.draft).length,
    drafts: posts.filter((post) => post.draft).length,
    keywordConflicts: keywordConflicts.length,
    topicOverlaps: topicOverlaps.length,
    metadataIssues: metadataIssues.length
  },
  keywordConflicts,
  topicOverlaps,
  metadataIssues,
  inventory: posts
};

fs.mkdirSync(OUTPUT_DIR, { recursive: true });

fs.writeFileSync(
  path.join(OUTPUT_DIR, "content-governance-report.json"),
  JSON.stringify(report, null, 2)
);

fs.writeFileSync(
  path.join(OUTPUT_DIR, "content-governance-report.md"),
  markdownReport(report)
);

console.log("InkGlobe content governance audit complete.");
console.log(JSON.stringify(report.summary, null, 2));
console.log("Reports saved in /reports/");
