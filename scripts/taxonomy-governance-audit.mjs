
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const ROOT = process.cwd();

const FILES = {
  registry: "src/data/taxonomy-registry.json",
  industries: "src/data/industries.json",
  businessTypes: "src/data/business-types.json",
  problems: "src/data/business-problems.json",
  solutions: "src/data/solutions.json",
};

const DEFINITIONS = {
  industry: "An economic sector in which businesses operate.",
  "business-type": "A defined kind of business or operating enterprise.",
  "business-model": "The way a business creates, delivers and earns value.",
  "business-problem": "A challenge or operational need experienced by a business.",
  solution: "A product, service or resource addressing a business need.",
  "product-category": "A category of products or services used by businesses.",
  topic: "A defined subject covered by one or more articles.",
  concept: "An internal concept used to classify and connect content.",
  audience: "A defined group of readers or businesses served by content.",
  "search-intent": "The purpose behind a search query.",
  "content-format": "The editorial format used to serve a reader's need.",
};

const TYPES = [
  ["industry", FILES.industries],
  ["business-type", FILES.businessTypes],
  ["business-problem", FILES.problems],
  ["solution", FILES.solutions],
];

const EXPECTED_CATEGORIES = ["Finance", "Insurance", "Software"];

function readJson(file) {
  return JSON.parse(
    fs.readFileSync(path.join(ROOT, file), "utf8"),
  );
}

function writeJson(file, data) {
  fs.writeFileSync(
    path.join(ROOT, file),
    `${JSON.stringify(data, null, 2)}\n`,
  );
}

function normalize(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function slug(value) {
  return normalize(value).replace(/\s+/g, "-");
}

function entityId(type, name) {
  return `${type}-${slug(name)}`;
}

function makeEntity(type, name, metadata = {}) {
  const cleanName = String(name).trim();

  return {
    id: entityId(type, cleanName),
    type,
    name: cleanName,
    slug: slug(cleanName),
    definition: DEFINITIONS[type] ??
      `A controlled ${type.replace(/-/g, " ")} classification.`,
    aliases: [],
    status: "active",
    publicPage: {
      enabled: false,
      approved: false,
      indexable: false,
    },
    metadata,
  };
}

function walkMarkdown(directory) {
  if (!fs.existsSync(directory)) return [];

  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) return walkMarkdown(fullPath);

    return entry.isFile() && /\.(md|mdx)$/i.test(entry.name)
      ? [fullPath]
      : [];
  });
}

function seedRegistry(registry) {
  const entities = new Map(
    (registry.entities ?? []).map((entity) => [entity.id, entity]),
  );

  const relationships = new Map(
    (registry.relationships ?? []).map((item) => [item.id, item]),
  );

  function add(type, name, metadata = {}) {
    const candidate = makeEntity(type, name, metadata);
    const existing = entities.get(candidate.id);

    if (existing) {
      existing.metadata = {
        ...(existing.metadata ?? {}),
        ...metadata,
      };
      return existing;
    }

    entities.set(candidate.id, candidate);
    return candidate;
  }

  for (const [type, file] of TYPES) {
    const records = readJson(file);

    for (const record of records) {
      add(type, record.name, { legacyRecord: record });
    }
  }

  const industryRecords = readJson(FILES.industries);

  for (const industry of industryRecords) {
    const industryEntity = add("industry", industry.name, {
      legacyRecord: industry,
    });

    const relations = [
      ["business-type", industry.businessTypes ?? []],
      ["business-problem", industry.problems ?? []],
      ["solution", industry.solutions ?? []],
    ];

    for (const [type, names] of relations) {
      for (const name of names) {
        const related = add(type, name);
        const id = `rel-${related.id}-applies-to-${industryEntity.id}`;

        relationships.set(id, {
          id,
          source: related.id,
          type: "applies-to",
          target: industryEntity.id,
          status: "active",
        });
      }
    }
  }

  // These controlled values are available for article classification.
  for (const name of [
    "Informational",
    "Commercial",
    "Transactional",
    "Navigational",
  ]) {
    add("search-intent", name);
  }

  for (const name of [
    "How-to guide",
    "Comparison",
    "Product review",
    "Explainer",
    "Checklist",
    "Tutorial",
    "Case study",
    "Resource guide",
  ]) {
    add("content-format", name);
  }

  registry.entities = [...entities.values()].sort(
    (a, b) => a.id.localeCompare(b.id),
  );

  registry.relationships = [...relationships.values()].sort(
    (a, b) => a.id.localeCompare(b.id),
  );

  registry.registryVersion = "1.1.0";
  registry.lastUpdated = new Date().toISOString().slice(0, 10);

  registry.migrations ??= [];

  if (
    !registry.migrations.some(
      (item) => item.id === "legacy-vocabulary-import",
    )
  ) {
    registry.migrations.push({
      id: "legacy-vocabulary-import",
      date: registry.lastUpdated,
      description:
        "Imported the existing PageCMS vocabularies and industry relationships into the central taxonomy registry.",
    });
  }

  return registry;
}

function buildProjections(registry) {
  const active = registry.entities.filter(
    (entity) =>
      entity.status === "active" &&
      ["industry", "business-type", "business-problem", "solution"].includes(
        entity.type,
      ),
  );

  const projections = {
    [FILES.industries]: [],
    [FILES.businessTypes]: [],
    [FILES.problems]: [],
    [FILES.solutions]: [],
  };

  const destinations = {
    industry: FILES.industries,
    "business-type": FILES.businessTypes,
    "business-problem": FILES.problems,
    solution: FILES.solutions,
  };

  for (const entity of active) {
    const destination = destinations[entity.type];
    const legacy = entity.metadata?.legacyRecord;

    if (entity.type === "industry") {
      projections[destination].push(
        legacy ?? {
          name: entity.name,
          slug: entity.slug,
          businessTypes: [],
          problems: [],
          solutions: [],
        },
      );
    } else {
      projections[destination].push(
        legacy ?? { name: entity.name },
      );
    }
  }

  for (const file of Object.values(projections)) {
    file.sort((a, b) => a.name.localeCompare(b.name));
  }

  return projections;
}

function validateRegistry(registry) {
  const errors = [];
  const entityIds = new Set();
  const relationshipIds = new Set();
  const entityTypes = new Set(
    registry.entityTypes.map((item) => item.id),
  );
  const relationshipTypes = new Set(
    registry.relationshipTypes.map((item) => item.id),
  );
  const validStatuses = new Set([
    "proposed",
    "active",
    "deprecated",
    "merged",
  ]);

  for (const entity of registry.entities) {
    if (!entity.id || entityIds.has(entity.id)) {
      errors.push(`Missing or duplicate entity ID: ${entity.id}`);
    }

    entityIds.add(entity.id);

    if (!entityTypes.has(entity.type)) {
      errors.push(`Unknown entity type: ${entity.type}`);
    }

    if (!validStatuses.has(entity.status)) {
      errors.push(`Invalid status on ${entity.id}: ${entity.status}`);
    }

    if (!entity.name?.trim() || !entity.definition?.trim()) {
      errors.push(`Missing name or definition: ${entity.id}`);
    }

    if (
      entity.publicPage?.indexable &&
      (!entity.publicPage.enabled ||
        !entity.publicPage.approved ||
        !entity.publicPage.path)
    ) {
      errors.push(`Unapproved indexable page: ${entity.id}`);
    }

    if (
      entity.status === "merged" &&
      !registry.entities.some(
        (candidate) => candidate.id === entity.mergedInto,
      )
    ) {
      errors.push(`Missing merge target: ${entity.id}`);
    }
  }

  for (const relationship of registry.relationships) {
    if (
      !relationship.id ||
      relationshipIds.has(relationship.id)
    ) {
      errors.push(
        `Missing or duplicate relationship ID: ${relationship.id}`,
      );
    }

    relationshipIds.add(relationship.id);

    if (!relationshipTypes.has(relationship.type)) {
      errors.push(`Unknown relationship type: ${relationship.type}`);
    }

    if (!entityIds.has(relationship.source)) {
      errors.push(`Missing relationship source: ${relationship.source}`);
    }

    if (!entityIds.has(relationship.target)) {
      errors.push(`Missing relationship target: ${relationship.target}`);
    }

    if (relationship.source === relationship.target) {
      errors.push(`Self-referencing relationship: ${relationship.id}`);
    }
  }

  const categories = registry.categories.map((item) => item.name);

  if (JSON.stringify(categories) !== JSON.stringify(EXPECTED_CATEGORIES)) {
    errors.push(
      "Editorial categories must remain Finance, Insurance and Software.",
    );
  }

  if (registry.governance.allowAutomaticPublicPageCreation !== false) {
    errors.push("Automatic public page creation must remain disabled.");
  }

  if (registry.governance.allowAutomaticEntityCreation !== false) {
    errors.push("Automatic entity creation must remain disabled.");
  }

  return errors;
}

function validateArticles(registry) {
  const errors = [];
  const entityMap = new Map(
    registry.entities.map((entity) => [entity.id, entity]),
  );

  const allowedCategories = new Set(
    EXPECTED_CATEGORIES.map(normalize),
  );

  const fields = {
    industry_ids: "industry",
    business_type_ids: "business-type",
    business_model_ids: "business-model",
    problem_ids: "business-problem",
    solution_ids: "solution",
    product_category_ids: "product-category",
    topic_ids: "topic",
    concept_ids: "concept",
    audience_ids: "audience",
    content_format_ids: "content-format",
    secondary_topic_ids: "topic",
    related_concept_ids: "concept",
  };

  const files = walkMarkdown(
    path.join(ROOT, "src/content/posts"),
  );

  for (const file of files) {
    const relative = path.relative(ROOT, file);
    const frontmatter = matter(
      fs.readFileSync(file, "utf8"),
    ).data;

    for (const category of frontmatter.categories ?? []) {
      if (!allowedCategories.has(normalize(category))) {
        errors.push(`${relative}: invalid category "${category}".`);
      }
    }

    for (const [field, expectedType] of Object.entries(fields)) {
      for (const id of frontmatter[field] ?? []) {
        const entity = entityMap.get(id);

        if (!entity || entity.type !== expectedType) {
          errors.push(
            `${relative}: ${field} contains invalid ${expectedType} ID "${id}".`,
          );
        }
      }
    }

    if (frontmatter.primary_topic_id) {
      const entity = entityMap.get(frontmatter.primary_topic_id);

      if (!entity || entity.type !== "topic") {
        errors.push(
          `${relative}: primary_topic_id is not a registered topic.`,
        );
      }
    }

    if (frontmatter.search_intent_id) {
      const entity = entityMap.get(frontmatter.search_intent_id);

      if (!entity || entity.type !== "search-intent") {
        errors.push(
          `${relative}: search_intent_id is not a registered search intent.`,
        );
      }
    }

    if (frontmatter.article_id) {
      const duplicate = files.some((otherFile) => {
        if (otherFile === file) return false;

        const other = matter(
          fs.readFileSync(otherFile, "utf8"),
        ).data;

        return other.article_id === frontmatter.article_id;
      });

      if (duplicate) {
        errors.push(
          `${relative}: duplicate article_id "${frontmatter.article_id}".`,
        );
      }
    }
  }

  return { errors, articleCount: files.length };
}

function main() {
  const registry = readJson(FILES.registry);

  // The first run migrates the current vocabulary data into the registry.
  // Once populated, the registry becomes the source for PageCMS projections.
  if (!registry.entities || registry.entities.length === 0) {
    seedRegistry(registry);
  }

  const projections = buildProjections(registry);

  const registryErrors = validateRegistry(registry);
  const articleResult = validateArticles(registry);
  const errors = [...registryErrors, ...articleResult.errors];

  const report = {
    generatedAt: new Date().toISOString(),
    registryVersion: registry.registryVersion,
    entityCount: registry.entities.length,
    relationshipCount: registry.relationships.length,
    articleFilesScanned: articleResult.articleCount,
    errors,
  };

  fs.mkdirSync(path.join(ROOT, "reports"), { recursive: true });

  writeJson(FILES.registry, registry);

  for (const [file, records] of Object.entries(projections)) {
    writeJson(file, records);
  }

  writeJson("reports/taxonomy-governance-audit.json", report);

  fs.writeFileSync(
    path.join(ROOT, "reports/taxonomy-governance-audit.md"),
    [
      "# InkGlobe Taxonomy Governance Audit",
      "",
      `Registry version: ${report.registryVersion}`,
      `Entities: ${report.entityCount}`,
      `Relationships: ${report.relationshipCount}`,
      `Article files scanned: ${report.articleFilesScanned}`,
      `Errors: ${errors.length}`,
      "",
      ...errors.map((error) => `- ${error}`),
      "",
    ].join("\n"),
  );

  console.log(JSON.stringify(report, null, 2));

  if (errors.length > 0) {
    process.exitCode = 1;
  }
}

main();
