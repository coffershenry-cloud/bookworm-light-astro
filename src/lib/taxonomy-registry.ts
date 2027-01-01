
import registry from "@/data/taxonomy-registry.json";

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

type RegistryData = {
  schemaVersion: number;
  registryVersion: string;
  lastUpdated: string;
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
  entities: RegistryEntity[];
  relationships: RegistryRelationship[];
  migrations: Array<Record<string, unknown>>;
};

export const taxonomyRegistry = registry as RegistryData;
export const registryCategories = taxonomyRegistry.categories;
export const registryEntityTypes = taxonomyRegistry.entityTypes;
export const registryRelationshipTypes = taxonomyRegistry.relationshipTypes;
export const registryGovernance = taxonomyRegistry.governance;

export function normalizeRegistryTerm(value: string): string {
  return String(value ?? "")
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

export function getRegistryEntityById(
  id: string,
): RegistryEntity | undefined {
  return taxonomyRegistry.entities.find((entity) => entity.id === id);
}

export function getActiveRegistryEntities(type?: string): RegistryEntity[] {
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

  return taxonomyRegistry.entities.find(
    (entity) =>
      entity.type === type &&
      entity.status === "active" &&
      [entity.name, entity.slug, ...(entity.aliases ?? [])].some(
        (candidate) => normalizeRegistryTerm(candidate) === target,
      ),
  );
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
      (!relationshipType || relationship.type === relationshipType),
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
    .filter((entity): entity is RegistryEntity => Boolean(entity));
}

export function isPublicPageApproved(entity: RegistryEntity): boolean {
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
  const validTypes = new Set(
    taxonomyRegistry.entityTypes.map((item) => item.id),
  );
  const validRelationships = new Set(
    taxonomyRegistry.relationshipTypes.map((item) => item.id),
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

    if (!validTypes.has(entity.type)) {
      issues.push({
        code: "ENTITY_TYPE_INVALID",
        message: `Unknown entity type: ${entity.type}`,
        entityId: entity.id,
      });
    }

    if (!validStatuses.has(entity.status)) {
      issues.push({
        code: "ENTITY_STATUS_INVALID",
        message: `Invalid status: ${entity.status}`,
        entityId: entity.id,
      });
    }

    if (!entity.name?.trim() || !entity.definition?.trim()) {
      issues.push({
        code: "ENTITY_DETAILS_MISSING",
        message: `Missing name or definition: ${entity.id}`,
        entityId: entity.id,
      });
    }

    if (
      entity.status === "merged" &&
      (!entity.mergedInto ||
        !taxonomyRegistry.entities.some(
          (item) => item.id === entity.mergedInto,
        ))
    ) {
      issues.push({
        code: "MERGE_TARGET_MISSING",
        message: `Missing merge target: ${entity.id}`,
        entityId: entity.id,
      });
    }

    if (
      entity.publicPage?.indexable &&
      (!entity.publicPage.enabled ||
        !entity.publicPage.approved ||
        !entity.publicPage.path)
    ) {
      issues.push({
        code: "PUBLIC_PAGE_NOT_APPROVED",
        message: `Unapproved indexable page: ${entity.id}`,
        entityId: entity.id,
      });
    }
  }

  for (const relationship of taxonomyRegistry.relationships) {
    if (relationshipIds.has(relationship.id)) {
      issues.push({
        code: "RELATIONSHIP_ID_DUPLICATE",
        message: `Duplicate relationship ID: ${relationship.id}`,
      });
    }

    relationshipIds.add(relationship.id);

    if (!validRelationships.has(relationship.type)) {
      issues.push({
        code: "RELATIONSHIP_TYPE_INVALID",
        message: `Unknown relationship type: ${relationship.type}`,
      });
    }

    if (!entityIds.has(relationship.source)) {
      issues.push({
        code: "RELATIONSHIP_SOURCE_MISSING",
        message: `Missing relationship source: ${relationship.source}`,
      });
    }

    if (!entityIds.has(relationship.target)) {
      issues.push({
        code: "RELATIONSHIP_TARGET_MISSING",
        message: `Missing relationship target: ${relationship.target}`,
      });
    }

    if (relationship.source === relationship.target) {
      issues.push({
        code: "RELATIONSHIP_SELF_REFERENCE",
        message: `Self-referencing relationship: ${relationship.id}`,
      });
    }
  }

  const expectedCategories = ["Finance", "Insurance", "Software"];
  const actualCategories = taxonomyRegistry.categories.map(
    (category) => category.name,
  );

  if (
    JSON.stringify(actualCategories) !==
    JSON.stringify(expectedCategories)
  ) {
    issues.push({
      code: "CATEGORY_SET_INVALID",
      message:
        "The only editorial categories must be Finance, Insurance and Software.",
    });
  }

  return issues;
}
