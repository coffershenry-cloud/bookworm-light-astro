import registry from "@/data/taxonomy-registry.json";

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
  governance: {
    allowedCategories: string[];
    entityStatuses: EntityStatus[];
    defaultEntityStatus: EntityStatus;
    newEntitiesRequireApproval: boolean;
    entityIdsArePermanent: boolean;
    entityIdsCanBeReused: boolean;
    publicPagesRequireApproval: boolean;
    publicPagesRequireDistinctSearchPurpose: boolean;
    publicPagesRequireSufficientContent: boolean;
    internalEntitiesMayHaveNoPublicPage: boolean;
    draftsCountForCoverageAndCannibalisation: boolean;
    preserveExistingArticleUrls: boolean;
    allowAutomaticPublicPageCreation: boolean;
    allowAutomaticEntityCreation: boolean;
  };
  entities: RegistryEntity[];
  relationships: RegistryRelationship[];
  migrations: Array<Record<string, unknown>>;
};

export const taxonomyRegistry = data;

export const registryCategories = data.categories;
export const registryEntityTypes = data.entityTypes;
export const registryRelationshipTypes = data.relationshipTypes;
export const registryGovernance = data.governance;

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

export function createEntityId(type: string, name: string): string {
  const slug = normalizeRegistryTerm(name).replace(/\s+/g, "-");
  const normalizedType = normalizeRegistryTerm(type).replace(/\s+/g, "-");

  return `${normalizedType}-${slug}`;
}

export function getRegistryEntityById(
  id: string,
): RegistryEntity | undefined {
  return data.entities.find((entity) => entity.id === id);
}

export function getActiveRegistryEntities(
  type?: string,
): RegistryEntity[] {
  return data.entities.filter(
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

  return data.entities.find((entity) => {
    if (entity.type !== type || entity.status !== "active") {
      return false;
    }

    const candidates = [
      entity.name,
      entity.slug,
      ...entity.aliases,
    ];

    return candidates.some(
      (candidate) => normalizeRegistryTerm(candidate) === target,
    );
  });
}

export function getRegistryRelationships(
  entityId: string,
  relationshipType?: string,
): RegistryRelationship[] {
  return data.relationships.filter(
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
  const relationships = getRegistryRelationships(
    entityId,
    relationshipType,
  );

  const relatedIds = relationships.map((relationship) =>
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
    data.entityTypes.map((type) => type.id),
  );
  const validRelationshipTypes = new Set(
    data.relationshipTypes.map((type) => type.id),
  );
  const validStatuses = new Set(data.governance.entityStatuses);

  for (const entity of data.entities) {
    if (!entity.id.trim()) {
      issues.push({
        code: "ENTITY_ID_MISSING",
        message: `Entity "${entity.name}" has no permanent ID.`,
      });
    } else if (entityIds.has(entity.id)) {
      issues.push({
        code: "ENTITY_ID_DUPLICATE",
        message: `Duplicate entity ID: ${entity.id}.`,
        entityId: entity.id,
      });
    }

    entityIds.add(entity.id);

    if (!validEntityTypes.has(entity.type)) {
      issues.push({
        code: "ENTITY_TYPE_INVALID",
        message: `Entity "${entity.name}" uses unknown type "${entity.type}".`,
        entityId: entity.id,
      });
    }

    if (!validStatuses.has(entity.status)) {
      issues.push({
        code: "ENTITY_STATUS_INVALID",
        message: `Entity "${entity.name}" has an invalid status.`,
        entityId: entity.id,
      });
    }

    if (!entity.name.trim() || !entity.definition.trim()) {
      issues.push({
        code: "ENTITY_DETAILS_MISSING",
        message: `Entity "${entity.id}" needs a name and definition.`,
        entityId: entity.id,
      });
    }

    if (
      entity.status === "merged" &&
      (!entity.mergedInto || entity.mergedInto === entity.id)
    ) {
      issues.push({
        code: "MERGE_TARGET_INVALID",
        message: `Merged entity "${entity.id}" needs a different target ID.`,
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
        message: `Entity "${entity.id}" cannot be indexable without an approved public page and path.`,
        entityId: entity.id,
      });
    }
  }

  for (const relationship of data.relationships) {
    if (relationshipIds.has(relationship.id)) {
      issues.push({
        code: "RELATIONSHIP_ID_DUPLICATE",
        message: `Duplicate relationship ID: ${relationship.id}.`,
      });
    }

    relationshipIds.add(relationship.id);

    if (!validRelationshipTypes.has(relationship.type)) {
      issues.push({
        code: "RELATIONSHIP_TYPE_INVALID",
        message: `Relationship "${relationship.id}" uses unknown type "${relationship.type}".`,
      });
    }

    if (!entityIds.has(relationship.source)) {
      issues.push({
        code: "RELATIONSHIP_SOURCE_MISSING",
        message: `Relationship "${relationship.id}" references missing source "${relationship.source}".`,
      });
    }

    if (!entityIds.has(relationship.target)) {
      issues.push({
        code: "RELATIONSHIP_TARGET_MISSING",
        message: `Relationship "${relationship.id}" references missing target "${relationship.target}".`,
      });
    }

    if (relationship.source === relationship.target) {
      issues.push({
        code: "RELATIONSHIP_SELF_REFERENCE",
        message: `Relationship "${relationship.id}" connects an entity to itself.`,
      });
    }
  }

  const categoryNames = data.categories.map((category) => category.name);
  const allowedCategories = data.governance.allowedCategories;

  for (const category of allowedCategories) {
    if (!categoryNames.includes(category)) {
      issues.push({
        code: "CATEGORY_REGISTRY_MISMATCH",
        message: `Allowed category "${category}" is missing from the category registry.`,
      });
    }
  }

  return issues;
}
