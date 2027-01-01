import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const root = process.cwd();
const postsDir = path.join(root, "src/content/posts");

const normalize = (value) => String(value ?? "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/&/g, " and ")
  .replace(/[^a-z0-9]+/g, " ")
  .trim()
  .replace(/\s+/g, " ");

const slug = (value) => normalize(value).replace(/\s+/g, "-");
const idFor = (type, name) => `${type}-${slug(name)}`;
const issues = [];

function walk(dir) {
  if (!fs.existsSync(dir)) throw new Error(`Directory not found: ${dir}`);

  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);

    if (entry.isDirectory()) return walk(file);

    return entry.isFile() &&
      /\.(md|mdx)$/i.test(entry.name) &&
      !entry.name.startsWith("-")
      ? [file]
      : [];
  });
}

const registry = JSON.parse(
  fs.readFileSync(path.join(root, "src/data/taxonomy-registry.json"), "utf8"),
);

const categories = new Set(
  registry.categories.map((item) => normalize(item.name)),
);

const vocabularies = [
  ["industry", "src/data/industries.json"],
  ["business-type", "src/data/business-types.json"],
  ["business-problem", "src/data/business-problems.json"],
  ["solution", "src/data/solutions.json"],
];

const known = new Map();
const duplicates = [];

for (const [type, file] of vocabularies) {
  const entries = JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
  const seen = new Set();

  for (const entry of entries) {
    const name = String(entry.name ?? "").trim();
    const key = normalize(name);

    if (!key) {
      issues.push(`Blank name in ${file}`);
      continue;
    }

    if (seen.has(key)) duplicates.push(`${type}: ${name}`);
    seen.add(key);
    known.set(idFor(type, name), type);
  }
}

const files = walk(postsDir);
let published = 0;
let drafts = 0;

const fields = [
  ["industries", "industry", "industry_ids"],
  ["business_types", "business-type", "business_type_ids"],
  ["problems", "business-problem", "problem_ids"],
  ["solutions", "solution", "solution_ids"],
];

for (const file of files) {
  const { data } = matter(fs.readFileSync(file, "utf8"));
  const relative = path.relative(root, file);

  if (data.draft === true) drafts++;
  else published++;

  for (const category of data.categories ?? []) {
    if (!categories.has(normalize(category))) {
      issues.push(`${relative}: invalid category "${category}"`);
    }
  }

  for (const [field, type, idField] of fields) {
    const values = Array.isArray(data[field]) ? data[field] : [];
    const ids = Array.isArray(data[idField]) ? data[idField] : [];

    for (const value of values) {
      if (!known.has(idFor(type, value))) {
        issues.push(`${relative}: unknown ${field} value "${value}"`);
      }
    }

    for (const id of ids) {
      if (known.get(id) !== type) {
        issues.push(`${relative}: invalid ${idField} value "${id}"`);
      }
    }
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  articlesScanned: files.length,
  published,
  drafts,
  vocabularyEntities: known.size,
  duplicateVocabularyTerms: duplicates,
  issues,
};

fs.mkdirSync(path.join(root, "reports"), { recursive: true });

fs.writeFileSync(
  path.join(root, "reports/taxonomy-governance-audit.json"),
  JSON.stringify(report, null, 2),
);

fs.writeFileSync(
  path.join(root, "reports/taxonomy-governance-audit.md"),
  [
    "# InkGlobe Taxonomy Governance Audit",
    "",
    `Articles scanned: ${files.length}`,
    `Published: ${published}`,
    `Drafts: ${drafts}`,
    `Vocabulary entities: ${known.size}`,
    `Duplicate terms: ${duplicates.length}`,
    "",
    "## Issues",
    "",
    ...(issues.length ? issues.map((item) => `- ${item}`) : ["No issues found."]),
  ].join("\n"),
);

console.log(JSON.stringify(report, null, 2));

if (issues.length || duplicates.length) {
  process.exitCode = 1;
}
