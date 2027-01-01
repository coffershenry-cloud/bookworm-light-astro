import registry from "@/data/taxonomy-registry.json";
import industries from "@/data/industries.json";
import businessTypes from "@/data/business-types.json";
import problems from "@/data/business-problems.json";
import solutions from "@/data/solutions.json";

export type EntityStatus =
  | "proposed"
  | "active"
  | "deprecated"
  | "merged";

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
  industry:
    "A defined industry or economic sector in which businesses operate.",
  "business-type":
    "A defined type of business, organization or operating enterprise.",
  "business-problem":
    "A challenge, operational need or risk experienced by a business.",
  solution:
    "A product, service or resource that addresses a business need.",
};

export function normalizeRegistryTerm(value: string): string {
  return value
    .normalize("NFKD")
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
    existing.metadata = {
      ...existing.metadata,
      ...metadata,
    };
    return existing;
  }

  const entity: RegistryEntity = {
    id,
    type,
    name: name.trim(),
    slug: slugify(name),
    definition: definitions[type],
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

// Load all existing controlled vocabulary.
for (const industry of industries) {
  addEntity("industry", industry.name, {
    legacySlug: industry.slug,
  });
}

for (const item of businessTypes) {
  addEntity("business-type", item.name);
}

for (const item of problems) {
  addEntity("business-problem", item.name);
}

for (const item of solutions) {
  addEntity("solution", item.name);
}

const relationships = new Map<string, RegistryRelationship>();

function addRelationship(
  source: RegistryEntity,
  type: string,
  target: RegistryEntity,
): void {
  if (source.id === target.id) return;

  const id = `rel-${source.id}-${type}-${target.id}`;

  if (relationships.has(id)) return;

  relationships.set(id, {
    id,
    source: source.id,
    type,
    target: target.id,
    status: "active",
  });
}

// Connect existing business types, problems and solutions to industries.
for (const industry of industries) {
  const industryEntity = addEntity("industry", industry.name);

  for (const name of industry.businessTypes ?? []) {
    const entity = addEntity("business-type", name);
    addRelationship(entity, "applies-to", industryEntity);
  }

  for (const name of industry.problems ?? []) {
    const entity = addEntity("business-problem", name);
    addRelationship(entity, "applies-to", industryEntity);
  }

  for (const name of industry.solutions ?? []) {
    const entity = addEntity("solution", name);
    addRelationship(entity, "applies-to", industryEntity);
  }
}

const registryData = registry as {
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
  governance: Record<string, any>;
  migrations: Array<Record<string, unknown>>;
};

export const taxonomyRegistry = {
  ...registryData,
  entities: [...entities.values()],
  relationships: [...relationships.values()],
};

export const registryCategories = registryData.categories;
export const registryEntityTypes = registryData.entityTypes;
export const registryRelationshipTypes =
  registryData.relationshipTypes;
export const registryGovernance = registryData.governance;

export function getRegistryEntityById(
  id: string,
): RegistryEntity | undefined {
  return taxonomyRegistry.entities.find(
    (entity) => entity.id === id,
  );
}

export function getActiveRegistryEntities(
  type?: string,
): RegistryEntity[] {
  return taxonomyRegistry.entities.filter(
    (entity) =>
      entity.status === "active" &&
      (!type || entity.type === type),
  );
}

export function findRegistryEntity(
  type: string,
  value: string,
): RegistryEntity | undefined {
  const target = normalizeRegistryTerm(value);

  if (!target) return undefined;

  return taxonomyRegistry.entities.find((entity) => {
    if (entity.type !== type || entity.status !== "active") {
      return false;
    }

    return [
      entity.name,
      entity.slug,
      ...entity.aliases,
    ].some(
      (candidate) =>
        normalizeRegistryTerm(candidate) === target,
    );
  });
}

export function getRegistryRelationships(
  entityId: string,
  relationshipType?: string,
): RegistryRelationship[] {
  return taxonomyRegistry.relationships.filter(
    (relationship) =>
      relationship.status === "active" &&
      (relationship.source === entityId ||
        relationship.target === entityId) &&
      (!relationshipType ||
        relationship.type === relationshipType),
  );
}

export function getRelatedRegistryEntities(
  entityId: string,
  relationshipType?: string,
): RegistryEntity[] {
  const relatedIds = getRegistryRelationships(
    entityId,
    relationshipType,
  ).map((relationship) =>
    relationship.source === entityId
      ? relationship.target
      : relationship.source,
  );

  return relatedIds
    .map(getRegistryEntityById)
    .filter(
      (entity): entity is RegistryEntity =>
        Boolean(entity && entity.status === "active"),
    );
}

export function isPublicPageApproved(
  entity: RegistryEntity,
): boolean {
  return (
    entity.status === "active" &&
    entity.publicPage.enabled &&
    entity.publicPage.approved &&
    Boolean(entity.publicPage.path) &&
    entity.publicPage.indexable
  );
}

export function validateTaxonomyRegistry(): RegistryIssue[] {
  const issues: RegistryIssue[] = [];
  const entityIds = new Set<string>();
  const relationshipIds = new Set<string>();

  const validEntityTypes = new Set(
    registryData.entityTypes.map((type) => type.id),
  );

  const validRelationshipTypes = new Set(
    registryData.relationshipTypes.map((type) => type.id),
  );

  const validStatuses = new Set([
    "proposed",
    "active",
    "deprecated",
    "merged",
  ]);

  for (const entity of taxonomyRegistry.entities) {
    if (entityIds.has(entity.id)) {
      issues.push({
        code: "ENTITY_ID_DUPLICATE",
        message: `Duplicate entity ID: ${entity.id}`,
        entityId: entity.id,
      });
    }

    entityIds.add(entity.id);

    if (!validEntityTypes.has(entity.type)) {
      issues.push({
        code: "ENTITY_TYPE_INVALID",
        message: `Unknown entity type: ${entity.type}`,
        entityId: entity.id,
      });
    }

    if (!validStatuses.has(entity.status)) {
      issues.push({
        code: "ENTITY_STATUS_INVALID",
        message: `Invalid status for ${entity.id}`,
        entityId: entity.id,
      });
    }

    if (!entity.name.trim() || !entity.definition.trim()) {
      issues.push({
        code: "ENTITY_DETAILS_MISSING",
        message: `Missing entity details: ${entity.id}`,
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

  for (const relationship of taxonomyRegistry.relationships) {
    if (relationshipIds.has(relationship.id)) {
      issues.push({
        code: "RELATIONSHIP_ID_DUPLICATE",
        message: `Duplicate relationship: ${relationship.id}`,
      });
    }

    relationshipIds.add(relationship.id);

    if (!validRelationshipTypes.has(relationship.type)) {
      issues.push({
        code: "RELATIONSHIP_TYPE_INVALID",
        message: `Unknown relationship type: ${relationship.type}`,
      });
    }

    if (!entityIds.has(relationship.source)) {
      issues.push({
        code: "RELATIONSHIP_SOURCE_MISSING",
        message: `Missing source: ${relationship.source}`,
      });
    }

    if (!entityIds.has(relationship.target)) {
      issues.push({
        code: "RELATIONSHIP_TARGET_MISSING",
        message: `Missing target: ${relationship.target}`,
      });
    }
  }

  return issues;
}
