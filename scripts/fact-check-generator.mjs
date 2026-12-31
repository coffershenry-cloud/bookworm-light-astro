import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import matter from "gray-matter";

const ROOT = process.cwd();
const POSTS_DIR = path.join(ROOT, "src/content/posts");
const INDEX_FILE = path.join(ROOT, "src/data/fact-check-index.json");
const REPORT_DIR = path.join(ROOT, "reports");

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-6.3-astra";

const API_URL = "https://api.openai.com/v1/responses";
const GENERATOR_VERSION = "1.0.0";
const MAX_TOOL_CALLS = 8;
const MAX_CONTENT_CHARS = 42000;
const CONCURRENCY = 2;

if (!OPENAI_API_KEY) {
  throw new Error("The OPENAI_API_KEY environment variable is required.");
}

const REPORT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    checks: {
      type: "array",
      minItems: 1,
      maxItems: 10,
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          title: {
            type: "string",
          },
          detail: {
            type: "string",
          },
          references: {
            type: "array",
            minItems: 1,
            maxItems: 5,
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                label: {
                  type: "string",
                },
                url: {
                  type: "string",
                },
                context: {
                  type: "string",
                },
              },
              required: ["label", "url", "context"],
            },
          },
        },
        required: ["title", "detail", "references"],
      },
    },
  },
  required: ["checks"],
};

const DEVELOPER_INSTRUCTIONS = `
You are the fact-checking research engine for InkGlobe, a publication
covering Finance, Insurance and Software for small businesses.

Your task is to examine one complete article and prepare its
article-specific fact-check report.

RESEARCH REQUIREMENTS

1. Read the article carefully and identify its material factual claims.
2. Examine the article's existing external and internal links first.
3. Use web search to verify the important claims against the actual
   source material.
4. Prefer primary sources:
   - Government agencies and regulators for laws, regulations and
     official requirements.
   - Official product documentation and vendor pricing pages for
     product features, plans and prices.
   - Original research and recognised institutions for statistics.
   - Official company documentation for company-specific claims.
5. Open and assess the sources. A search-result title alone is not
   sufficient evidence.
6. Verify numbers, dates, pricing, eligibility conditions, product
   features and regulatory statements carefully.
7. Check pricing against the actual billing period and plan conditions.
   Do not turn an estimate into a confirmed price.
8. Where a claim is outdated, ambiguous, unsupported or contradicted,
   leave it out of the report.
9. Do not invent a source, quotation, statistic, product feature,
   regulatory requirement or URL.
10. Every report item must have at least one genuine supporting source.
11. Use the exact source URL returned by web search or supplied in the
    article's existing source links.
12. Do not cite the article itself as evidence for its own claims.
13. Do not create generic checks such as "the article is accurate",
    "the content is well researched" or "the information is reliable".
14. Do not include opinions, recommendations or subjective rankings
    as factual checks.
15. Select only the most useful factual points for the reader.
    Usually produce 3 to 8 checks. Produce fewer when the article
    contains fewer independently verifiable factual claims.

REPORT WRITING

Each title should identify the factual subject being checked.

Each detail should explain the specific point verified in clear,
concise language. Include relevant conditions or qualifications
where they materially affect the claim.

Each reference must identify the actual source and explain what
that source supports.

The article's subject determines the checks. For example:
- A software comparison may need product features, pricing and
  integration checks.
- An insurance article may need policy terms, coverage conditions
  and regulatory checks.
- A finance article may need fees, eligibility rules and official
  financial product terms.
- A practical business guide may need only the factual or regulatory
  statements that appear in that particular guide.

Never add checks for subjects the article does not discuss.

Return only the JSON object required by the supplied schema.
`;

function walk(directory) {
  if (!fs.existsSync(directory)) {
    throw new Error(`Article directory not found: ${directory}`);
  }

  return fs.readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const fullPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        return walk(fullPath);
      }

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

function normalizeUrl(value) {
  try {
    const url = new URL(value);

    if (!["http:", "https:"].includes(url.protocol)) {
      return null;
    }

    url.hash = "";
    url.search = "";

    if (url.pathname.length > 1) {
      url.pathname = url.pathname.replace(/\/+$/, "");
    }

    return url.toString().toLowerCase();
  } catch {
    return null;
  }
}

function extractArticleLinks(content) {
  const links = new Set();

  const htmlPattern =
    /<a\b[^>]*\bhref\s*=\s*["'](https?:\/\/[^"']+)["']/gi;

  const markdownPattern =
    /\]\((https?:\/\/[^)\s]+)(?:\s+[^)]*)?\)/gi;

  for (const match of content.matchAll(htmlPattern)) {
    const normalized = normalizeUrl(match[1]);
    if (normalized) links.add(normalized);
  }

  for (const match of content.matchAll(markdownPattern)) {
    const normalized = normalizeUrl(match[1]);
    if (normalized) links.add(normalized);
  }

  return [...links];
}

function calculateContentHash(data, content) {
  const relevantMetadata = {
    title: data.title ?? "",
    description: data.description ?? "",
    date: data.date ?? "",
    categories: data.categories ?? [],
  };

  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        metadata: relevantMetadata,
        content,
      }),
    )
    .digest("hex");
}

function collectUrls(value, result = new Set()) {
  if (!value) return result;

  if (Array.isArray(value)) {
    for (const item of value) {
      collectUrls(item, result);
    }

    return result;
  }

  if (typeof value === "object") {
    if (
      typeof value.url === "string" &&
      /^https?:\/\//i.test(value.url)
    ) {
      const normalized = normalizeUrl(value.url);
      if (normalized) result.add(normalized);
    }

    for (const child of Object.values(value)) {
      collectUrls(child, result);
    }
  }

  return result;
}

function extractResponseText(response) {
  const messages = (response.output ?? []).filter(
    (item) =>
      item.type === "message" &&
      item.role === "assistant",
  );

  const parts = [];

  for (const message of messages) {
    for (const content of message.content ?? []) {
      if (content.type === "refusal") {
        throw new Error(
          `The research model returned a refusal: ${content.refusal}`,
        );
      }

      if (
        content.type === "output_text" &&
        typeof content.text === "string"
      ) {
        parts.push(content.text);
      }
    }
  }

  const result = parts.join("\n").trim();

  if (!result) {
    throw new Error("The research model returned no structured report.");
  }

  return result;
}

async function callOpenAI(article, articleLinks) {
  const articleContent =
    article.content.length <= MAX_CONTENT_CHARS
      ? article.content
      : [
          article.content.slice(0, 30000),
          "\n\n[Middle section omitted for research context]\n\n",
          article.content.slice(-12000),
        ].join("");

  const userInput = `
ARTICLE TITLE:
${article.data.title}

ARTICLE CATEGORY:
${JSON.stringify(article.data.categories ?? [])}

ARTICLE PUBLICATION DATE:
${String(article.data.date ?? "Not supplied")}

ARTICLE SOURCE LINKS:
${JSON.stringify(articleLinks, null, 2)}

ARTICLE CONTENT:
${articleContent}

Prepare the article-specific fact-check report.

Use the article links as starting points, then independently research
and verify the important factual claims. Use web search where necessary.

Return only checks supported by genuine sources. Every check must
include at least one supporting reference.
`;

  const requestBody = {
    model: OPENAI_MODEL,
    reasoning: {
      effort: "medium",
    },
    tools: [
      {
        type: "web_search",
        search_context_size: "medium",
      },
    ],
    max_tool_calls: MAX_TOOL_CALLS,
    include: ["web_search_call.results"],
    input: [
      {
        role: "developer",
        content: [
          {
            type: "input_text",
            text: DEVELOPER_INSTRUCTIONS,
          },
        ],
      },
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text: userInput,
          },
        ],
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: "inkglobe_fact_check_report",
        strict: true,
        schema: REPORT_SCHEMA,
      },
    },
  };

  let lastError;

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(240000),
      });

      const responseBody = await response.json();

      if (!response.ok) {
        const message =
          responseBody?.error?.message ??
          `OpenAI API returned HTTP ${response.status}`;

        throw new Error(message);
      }

      const text = extractResponseText(responseBody);
      const parsed = JSON.parse(text);

      const sourceUrls = collectUrls(responseBody.output);
      const checks = validateChecks(
        parsed.checks,
        articleLinks,
        [...sourceUrls],
      );

      if (checks.length === 0) {
        throw new Error(
          "The research response contained no checks with validated supporting references.",
        );
      }

      return checks;
    } catch (error) {
      lastError = error;

      if (attempt === 4) break;

      const waitMs = Math.min(15000 * attempt, 60000);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  throw lastError ?? new Error("Fact-check research failed.");
}

function validateChecks(modelChecks, articleLinks, searchedUrls) {
  const allowedSources = new Set([
    ...articleLinks,
    ...searchedUrls,
  ]);

  const checks = [];

  for (const item of modelChecks ?? []) {
    const title = String(item.title ?? "").trim();
    const detail = String(item.detail ?? "").trim();

    if (
      title.length < 4 ||
      title.length > 120 ||
      detail.length < 25 ||
      detail.length > 900
    ) {
      continue;
    }

    const references = [];
    const seen = new Set();

    for (const reference of item.references ?? []) {
      const url = String(reference.url ?? "").trim();
      const normalized = normalizeUrl(url);

      if (!normalized || !allowedSources.has(normalized)) {
        continue;
      }

      if (seen.has(normalized)) continue;
      seen.add(normalized);

      const label = String(reference.label ?? "").trim();
      const context = String(reference.context ?? "").trim();

      if (!label) continue;

      references.push({
        label: label.slice(0, 160),
        url,
        ...(context
          ? { context: context.slice(0, 400) }
          : {}),
      });
    }

    if (references.length === 0) continue;

    checks.push({
      title,
      detail,
      references,
    });
  }

  return checks.slice(0, 10);
}

function readIndex() {
  if (!fs.existsSync(INDEX_FILE)) {
    return {
      version: 1,
      articles: {},
    };
  }

  try {
    const parsed = JSON.parse(
      fs.readFileSync(INDEX_FILE, "utf8"),
    );

    return {
      version: 1,
      articles:
        parsed.articles &&
        typeof parsed.articles === "object"
          ? parsed.articles
          : {},
    };
  } catch {
    throw new Error(
      "The fact-check index could not be read. Check src/data/fact-check-index.json.",
    );
  }
}

function prepareArticle(file) {
  const raw = fs.readFileSync(file, "utf8");
  const parsed = matter(raw);
  const data = parsed.data ?? {};

  if (data.draft === true) {
    return null;
  }

  if (!String(data.title ?? "").trim()) {
    throw new Error("The article has no title.");
  }

  const content = String(parsed.content ?? "").trim();

  if (!content) {
    throw new Error("The article has no readable body content.");
  }

  const relativePath = path
    .relative(ROOT, file)
    .split(path.sep)
    .join("/");

  const hash = calculateContentHash(data, content);

  return {
    file,
    relativePath,
    raw,
    data,
    content,
    hash,
  };
}

async function processArticle(file, index, forceRefresh) {
  const article = prepareArticle(file);

  if (!article) {
    return {
      status: "draft",
      path: path.relative(ROOT, file),
    };
  }

  const existingHash = index.articles[article.relativePath];

  if (!forceRefresh && existingHash === article.hash) {
    return {
      status: "unchanged",
      path: article.relativePath,
    };
  }

  const existingChecks =
    article.data.fact_check?.checks ?? [];

  /*
   * Existing manually prepared reports are preserved during the
   * first backfill. Their current article hash is recorded so that
   * future article edits can trigger a fresh research run.
   */
  if (
    !forceRefresh &&
    !existingHash &&
    Array.isArray(existingChecks) &&
    existingChecks.length > 0
  ) {
    index.articles[article.relativePath] = article.hash;

    return {
      status: "existing-report-preserved",
      path: article.relativePath,
    };
  }

  const articleLinks = extractArticleLinks(article.content);

  const checks = await callOpenAI(
    article,
    articleLinks,
  );

  const updatedData = {
    ...article.data,
    fact_check: {
      checks,
    },
  };

  const updatedContent = matter.stringify(
    article.content,
    updatedData,
  );

  fs.writeFileSync(
    article.file,
    updatedContent,
    "utf8",
  );

  index.articles[article.relativePath] = article.hash;

  return {
    status: "generated",
    path: article.relativePath,
    checks: checks.length,
    references: checks.reduce(
      (total, check) => total + check.references.length,
      0,
    ),
  };
}

async function main() {
  const scope = process.argv.includes("--force")
    ? "refresh"
    : "backfill";

  const forceRefresh = scope === "refresh";

  fs.mkdirSync(path.dirname(INDEX_FILE), {
    recursive: true,
  });

  fs.mkdirSync(REPORT_DIR, {
    recursive: true,
  });

  const index = readIndex();

  const files = walk(POSTS_DIR).sort();

  const results = [];

  for (
    let position = 0;
    position < files.length;
    position += CONCURRENCY
  ) {
    const batch = files.slice(
      position,
      position + CONCURRENCY,
    );

    const batchResults = await Promise.all(
      batch.map(async (file) => {
        try {
          return await processArticle(
            file,
            index,
            forceRefresh,
          );
        } catch (error) {
          return {
            status: "error",
            path: path.relative(ROOT, file),
            error: String(error?.message ?? error),
          };
        }
      }),
    );

    results.push(...batchResults);

    fs.writeFileSync(
      INDEX_FILE,
      JSON.stringify(index, null, 2) + "\n",
      "utf8",
    );

    const completed = results.length;

    console.log(
      `Fact-check progress: ${completed}/${files.length}`,
    );
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    model: OPENAI_MODEL,
    generatorVersion: GENERATOR_VERSION,
    scope,
    totalFiles: files.length,
    generated: results.filter(
      (item) => item.status === "generated",
    ).length,
    unchanged: results.filter(
      (item) => item.status === "unchanged",
    ).length,
    existingReportsPreserved: results.filter(
      (item) => item.status === "existing-report-preserved",
    ).length,
    draftsSkipped: results.filter(
      (item) => item.status === "draft",
    ).length,
    errors: results.filter(
      (item) => item.status === "error",
    ).length,
  };

  fs.writeFileSync(
    path.join(REPORT_DIR, "fact-check-generation.json"),
    JSON.stringify(
      {
        summary,
        results,
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );

  console.log("\nINKGLOBE FACT-CHECK GENERATION");
  console.log(JSON.stringify(summary, null, 2));

  if (summary.errors > 0) {
    console.log(
      "\nSome articles need another research attempt. Successful reports have been saved.",
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
