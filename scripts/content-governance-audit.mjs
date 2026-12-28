

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const ROOT = process.cwd();
const POSTS_DIR = path.join(ROOT, "src/content/posts");
const REPORT_DIR = path.join(ROOT, "reports");

const VALID_CATEGORIES = new Set([
  "finance",
  "insurance",
  "software",
]);

const VALID_INTENTS = new Set([
  "informational",
  "commercial",
  "transactional",
  "navigational",
]);

function normalize(value) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) return [value];
  return [];
}

function walk(directory) {
  if (!fs.existsSync(directory)) {
    throw new Error(`Posts directory not found: ${directory}`);
  }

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

const files = walk(POSTS_DIR).sort();
const articles = [];
const parsingErrors = [];

for (const file of files) {
  const relativePath = path.relative(ROOT, file).split(path.sep).join("/");

  try {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = matter(raw);
    const data = parsed.data ?? {};

    articles.push({
      path: relativePath,
      title: String(data.title ?? "").trim(),
      draft: data.draft === true,
      categories: asArray(data.categories),
      industries: asArray(data.industries),
      businessTypes: asArray(data.business_types),
      problems: asArray(data.problems),
      solutions: asArray(data.solutions),
      primaryKeyword: String(data.primary_keyword ?? "").trim(),
      targetKeywords: asArray(data.target_keywords),
      searchIntent: String(data.search_intent ?? "").trim(),
      keywordDifficulty: data.keyword_difficulty,
      keywordDifficultySource: String(
        data.keyword_difficulty_source ?? ""
      ).trim(),
      keywordDifficultyVerifiedAt: data.keyword_difficulty_verified_at,
    });
  } catch (error) {
    parsingErrors.push({
      path: relativePath,
      error: error.message,
    });
  }
}

const published = articles.filter((article) => !article.draft);
const drafts = articles.filter((article) => article.draft);

const findings = {
  duplicateTitles: [],
  duplicatePrimaryKeywords: [],
  sharedTargetKeywords: [],
  metadataIssues: [],
  invalidCategories: [],
  invalidSearchIntents: [],
  keywordDifficultyIssues: [],
};

function collectDuplicates(items, keyFunction) {
  const groups = new Map();

  for (const item of items) {
    const key = keyFunction(item);

    if (!key) continue;

    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  return [...groups.entries()]
    .filter(([, group]) => group.length > 1)
    .map(([value, group]) => ({
      value,
      articles: group.map((article) => ({
        title: article.title,
        path: article.path,
        status: article.draft ? "Draft" : "Published",
      })),
    }));
}

findings.duplicateTitles = collectDuplicates(
  articles.filter((article) => article.title),
  (article) => normalize(article.title)
);

findings.duplicatePrimaryKeywords = collectDuplicates(
  articles.filter((article) => article.primaryKeyword),
  (article) => normalize(article.primaryKeyword)
);

const keywordOwners = new Map();

for (const article of articles) {
  const keywords = new Set(
    article.targetKeywords
      .map(normalize)
      .filter(Boolean)
  );

  for (const keyword of keywords) {
    if (!keywordOwners.has(keyword)) keywordOwners.set(keyword, []);
    keywordOwners.get(keyword).push(article);
  }
}

findings.sharedTargetKeywords = [...keywordOwners.entries()]
  .filter(([, owners]) => owners.length > 1)
  .map(([keyword, owners]) => ({
    keyword,
    articles: owners.map((article) => ({
      title: article.title,
      path: article.path,
      status: article.draft ? "Draft" : "Published",
    })),
  }));

for (const article of articles) {
  const missing = [];

  if (!article.title) missing.push("title");
  if (!article.categories.length) missing.push("categories");
  if (!article.primaryKeyword) missing.push("primary_keyword");
  if (!article.targetKeywords.length) missing.push("target_keywords");
  if (!article.industries.length) missing.push("industries");
  if (!article.businessTypes.length) missing.push("business_types");
  if (!article.problems.length) missing.push("problems");
  if (!article.solutions.length) missing.push("solutions");
  if (!article.searchIntent) missing.push("search_intent");

  if (missing.length) {
    findings.metadataIssues.push({
      title: article.title || "(Missing title)",
      path: article.path,
      status: article.draft ? "Draft" : "Published",
      missing,
    });
  }

  const categories = article.categories.map(normalize);
  const unrecognised = categories.filter(
    (category) => !VALID_CATEGORIES.has(category)
  );

  if (unrecognised.length) {
    findings.invalidCategories.push({
      title: article.title,
      path: article.path,
      categories: unrecognised,
    });
  }

  if (
    article.searchIntent &&
    !VALID_INTENTS.has(normalize(article.searchIntent))
  ) {
    findings.invalidSearchIntents.push({
      title: article.title,
      path: article.path,
      value: article.searchIntent,
    });
  }

  const hasDifficulty =
    article.keywordDifficulty !== undefined &&
    article.keywordDifficulty !== null &&
    article.keywordDifficulty !== "";

  if (hasDifficulty) {
    const issues = [];

    const score = Number(article.keywordDifficulty);

    if (!Number.isFinite(score) || score < 0 || score > 100) {
      issues.push("Difficulty must be a number from 0 to 100");
    }

    if (!article.keywordDifficultySource) {
      issues.push("Missing keyword_difficulty_source");
    }

    if (!article.keywordDifficultyVerifiedAt) {
      issues.push("Missing keyword_difficulty_verified_at");
    }

    if (issues.length) {
      findings.keywordDifficultyIssues.push({
        title: article.title,
        path: article.path,
        issues,
      });
    }
  }
}

function markdownCell(value) {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

function articleList(articlesToShow) {
  return articlesToShow
    .map((article) =>
      `- **${markdownCell(article.title)}** (${article.status}) — \`${article.path}\``
    )
    .join("\n");
}

function duplicateSection(title, groups, keyName) {
  if (!groups.length) return `## ${title}\n\nNo matches found.\n`;

  return `## ${title}\n\n` + groups.map((group) => {
    const value = group[keyName] ?? group.value;
    return `### ${markdownCell(value)}\n\n${articleList(group.articles)}\n`;
  }).join("\n");
}

const reportDate = new Date().toISOString();

const summary = {
  generatedAt: reportDate,
  totalArticles: articles.length,
  publishedArticles: published.length,
  draftArticles: drafts.length,
  parsingErrors: parsingErrors.length,
  duplicateTitleGroups: findings.duplicateTitles.length,
  duplicatePrimaryKeywordGroups:
    findings.duplicatePrimaryKeywords.length,
  sharedTargetKeywordGroups: findings.sharedTargetKeywords.length,
  articlesWithMetadataIssues: findings.metadataIssues.length,
  invalidCategoryRecords: findings.invalidCategories.length,
  invalidSearchIntentRecords: findings.invalidSearchIntents.length,
  keywordDifficultyIssues: findings.keywordDifficultyIssues.length,
};

const markdown = `# InkGlobe Content Governance Audit

Generated: ${reportDate}

## Inventory

| Measure | Count |
|---|---:|
| Total articles scanned | ${summary.totalArticles} |
| Published articles | ${summary.publishedArticles} |
| Draft articles | ${summary.draftArticles} |
| Files with parsing errors | ${summary.parsingErrors} |

Both published articles and drafts are included in all duplicate checks.

## Findings summary

| Check | Finding groups or records |
|---|---:|
| Duplicate title groups | ${summary.duplicateTitleGroups} |
| Duplicate primary keyword groups | ${summary.duplicatePrimaryKeywordGroups} |
| Shared target keyword groups | ${summary.sharedTargetKeywordGroups} |
| Articles with missing metadata | ${summary.articlesWithMetadataIssues} |
| Invalid category records | ${summary.invalidCategoryRecords} |
| Invalid search intent records | ${summary.invalidSearchIntentRecords} |
| Keyword difficulty records needing correction | ${summary.keywordDifficultyIssues} |

${duplicateSection("Duplicate titles", findings.duplicateTitles, "value")}

${duplicateSection("Duplicate primary keywords", findings.duplicatePrimaryKeywords, "value")}

${duplicateSection("Shared target keywords", findings.sharedTargetKeywords, "keyword")}

## Missing metadata

${findings.metadataIssues.length
  ? findings.metadataIssues.map((item) =>
      `- **${markdownCell(item.title)}** (${item.status}) — \`${item.path}\`: missing ${item.missing.join(", ")}`
    ).join("\n")
  : "No missing metadata fields found."}

## Invalid categories

${findings.invalidCategories.length
  ? findings.invalidCategories.map((item) =>
      `- **${markdownCell(item.title)}** — \`${item.path}\`: ${item.categories.join(", ")}`
    ).join("\n")
  : "No invalid categories found."}

Allowed categories: Finance, Insurance and Software.

## Invalid search intents

${findings.invalidSearchIntents.length
  ? findings.invalidSearchIntents.map((item) =>
      `- **${markdownCell(item.title)}** — \`${item.path}\`: ${item.value}`
    ).join("\n")
  : "No invalid search intents found."}

## Keyword difficulty checks

${findings.keywordDifficultyIssues.length
  ? findings.keywordDifficultyIssues.map((item) =>
      `- **${markdownCell(item.title)}** — \`${item.path}\`: ${item.issues.join("; ")}`
    ).join("\n")
  : "No keyword difficulty records requiring correction."}

## Files that could not be parsed

${parsingErrors.length
  ? parsingErrors.map((item) =>
      `- \`${item.path}\`: ${markdownCell(item.error)}`
    ).join("\n")
  : "All scanned files were parsed successfully."}

## Important limitations

This audit identifies exact duplicate titles, duplicate primary keywords,
shared target keywords and missing metadata. It does not determine whether
two differently worded articles satisfy the same Google search intent.
Potential semantic cannibalisation still requires editorial review.

No article content is changed, deleted, published or automatically reassigned.
Keyword difficulty is checked for completeness and valid formatting only;
this audit does not retrieve or verify live Semrush or Google metrics.
`;

fs.mkdirSync(REPORT_DIR, { recursive: true });

fs.writeFileSync(
  path.join(REPORT_DIR, "content-governance-audit.md"),
  markdown,
  "utf8"
);

fs.writeFileSync(
  path.join(REPORT_DIR, "content-governance-audit.json"),
  JSON.stringify(
    { summary, findings, parsingErrors },
    null,
    2
  ),
  "utf8"
);

console.log("INKGLOBE CONTENT GOVERNANCE AUDIT");
console.log(JSON.stringify(summary, null, 2));
console.log("Reports written to reports/");
