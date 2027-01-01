
import registry from "@/data/taxonomy-registry.json";
import industries from "@/data/industries.json";
import businessTypes from "@/data/business-types.json";
import problems from "@/data/business-problems.json";
import solutions from "@/data/solutions.json";

export type EntityStatus = "proposed" | "active" | "deprecated" | "merged";

export type RegistryEntity = {
  id: string;
  type: string;
  name: string;
  slug: string;
  definition: string;
  aliases: string[];
  status: EntityStatus;
  publicPage: {
    enabled: boolean;
    approved: boolean;
    path?: string;
    indexable: boolean;
  };
  metadata?: Record<string, unknown>;
  mergedInto?: string;
};

export type RegistryRelationship = {
  id: string;
  source: string;
  type: string;
  target: string;
  status: EntityStatus;
};

export type RegistryCategory = {
  id: string;
  name: string;
  slug: string;
  status: EntityStatus;
};

export type RegistryIssue = {
  code: string;
  message: string;
  entityId?: string;
};

const definitions: Record<string, string> = {
  industry: "An economic sector in which businesses operate.",
  "business-type": "A defined kind of business or operating enterprise.",
  "business-problem": "A challenge or operational need experienced by a business.",
  solution: "A product, service or resource addressing a business need.",
};

export function normalizeRegistryTerm(value: string): string {
  return value.normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ");
}

function slugify(value: string): string {
  return normalizeRegistryTerm(value).replace(/\s+/g, "-");
}

export function createEntityId(type: string, name: string): string {
  return `${type}-${slugify(name)}`;
}

const entities = new Map<string, RegistryEntity>();

function addEntity(
  type: string,
  name: string,
  metadata: Record<string, unknown> = {},
): RegistryEntity {
  const id = createEntityId(type, name);
  const existing = entities.get(id);

  if (existing) {
    existing.metadata = { ...existing.metadata, ...metadata };
    return existing;
  }

  const entity: RegistryEntity = {
    id,
    type,
    name: name.trim(),
    slug: slugify(name),
    definition: definitions[type] ??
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

  entities.set(id, entity);
  return entity;
}

for (const item of industries) {
  addEntity("industry", item.name, { legacySlug: item.slug });
}

for (const item of businessTypes) addEntity("business-type", item.name);
for (const item of problems) addEntity("business-problem", item.name);
for (const item of solutions) addEntity("solution", item.name);

const relationships = new Map<string, RegistryRelationship>();

function addRelationship(
  source: RegistryEntity,
  type: string,
  target: RegistryEntity,
) {
  if (source.id === target.id) return;

  const id = `rel-${source.id}-${type}-${target.id}`;

  if (!relationships.has(id)) {
    relationships.set(id, {
      id,
      source: source.id,
      type,
      target: target.id,
      status: "active",
    });
  }
}

for (const industry of industries) {
  const target = addEntity("industry", industry.name);

  for (const name of industry.businessTypes ?? []) {
    addRelationship(addEntity("business-type", name), "applies-to", target);
  }

  for (const name of industry.problems ?? []) {
    addRelationship(addEntity("business-problem", name), "applies-to", target);
  }

  for (const name of industry.solutions ?? []) {
    addRelationship(addEntity("solution", name), "applies-to", target);
  }
}

const data = registry as {
  schemaVersion: number;
  registryVersion: string;
  categories: RegistryCategory[];
  entityTypes: Array<{
    id: string;
    label: string;
    description: string;
    allowsPublicPage: boolean;
  }>;
  relationshipTypes: Array<{
    id: string;
    label: string;
    inverse: string;
    description: string;
  }>;
  governance: Record<string, unknown>;
  migrations: Array<Record<string, unknown>>;
};

export const taxonomyRegistry = {
  ...data,
  entities: [...entities.values()],
  relationships: [...relationships.values()],
};

export const registryCategories = data.categories;
export const registryEntityTypes = data.entityTypes;
export const registryRelationshipTypes = data.relationshipTypes;
export const registryGovernance = data.governance;

export function getRegistryEntityById(id: string) {
  return taxonomyRegistry.entities.find((item) => item.id === id);
}

export function getActiveRegistryEntities(type?: string) {
  return taxonomyRegistry.entities.filter(
    (item) => item.status === "active" && (!type || item.type === type),
  );
}

export function findRegistryEntity(type: string, value: string) {
  const target = normalizeRegistryTerm(value);

  if (!target) return undefined;

  return taxonomyRegistry.entities.find((item) =>
    item.type === type &&
    item.status === "active" &&
    [item.name, item.slug, ...item.aliases].some(
      (candidate) => normalizeRegistryTerm(candidate) === target,
    ),
  );
}

export function getRegistryRelationships(
  entityId: string,
  relationshipType?: string,
) {
  return taxonomyRegistry.relationships.filter(
    (item) =>
      item.status === "active" &&
      (item.source === entityId || item.target === entityId) &&
      (!relationshipType || item.type === relationshipType),
  );
}

export function getRelatedRegistryEntities(
  entityId: string,
  relationshipType?: string,
) {
  const ids = getRegistryRelationships(entityId, relationshipType).map(
    (item) => item.source === entityId ? item.target : item.source,
  );

  return ids.map(getRegistryEntityById).filter(Boolean);
}

export function isPublicPageApproved(entity: RegistryEntity) {
  return entity.status === "active" &&
    entity.publicPage.enabled &&
    entity.publicPage.approved &&
    Boolean(entity.publicPage.path) &&
    entity.publicPage.indexable;
}

export function validateTaxonomyRegistry(): RegistryIssue[] {
  const issues: RegistryIssue[] = [];
  const entityIds = new Set<string>();
  const relationshipIds = new Set<string>();
  const validTypes = new Set(data.entityTypes.map((item) => item.id));
  const validRelations = new Set(data.relationshipTypes.map((item) => item.id));
  const statuses = new Set(["proposed", "active", "deprecated", "merged"]);

  for (const entity of taxonomyRegistry.entities) {
    if (entityIds.has(entity.id)) {
      issues.push({
        code: "ENTITY_ID_DUPLICATE",
        message: `Duplicate entity ID: ${entity.id}`,
        entityId: entity.id,
      });
    }

    entityIds.add(entity.id);

    if (!validTypes.has(entity.type)) {
      issues.push({
        code: "ENTITY_TYPE_INVALID",
        message: `Unknown entity type: ${entity.type}`,
        entityId: entity.id,
      });
    }

    if (!statuses.has(entity.status)) {
      issues.push({
        code: "ENTITY_STATUS_INVALID",
        message: `Invalid status: ${entity.status}`,
        entityId: entity.id,
      });
    }

    if (!entity.name.trim() || !entity.definition.trim()) {
      issues.push({
        code: "ENTITY_DETAILS_MISSING",
        message: `Missing details: ${entity.id}`,
        entityId: entity.id,
      });
    }

    if (
      entity.publicPage.indexable &&
      (!entity.publicPage.enabled ||
        !entity.publicPage.approved ||
        !entity.publicPage.path)
    ) {
      issues.push({
        code: "PUBLIC_PAGE_NOT_APPROVED",
        message: `Unapproved public page: ${entity.id}`,
        entityId: entity.id,
      });
    }
  }

  for (const relation of taxonomyRegistry.relationships) {
    if (relationshipIds.has(relation.id)) {
      issues.push({
        code: "RELATIONSHIP_ID_DUPLICATE",
        message: `Duplicate relationship: ${relation.id}`,
      });
    }

    relationshipIds.add(relation.id);

    if (!validRelations.has(relation.type)) {
      issues.push({
        code: "RELATIONSHIP_TYPE_INVALID",
        message: `Unknown relationship type: ${relation.type}`,
      });
    }

    if (!entityIds.has(relation.source)) {
      issues.push({
        code: "RELATIONSHIP_SOURCE_MISSING",
        message: `Missing source: ${relation.source}`,
      });
    }

    if (!entityIds.has(relation.target)) {
      issues.push({
        code: "RELATIONSHIP_TARGET_MISSING",
        message: `Missing target: ${relation.target}`,
      });
    }
  }

  return issues;
}
