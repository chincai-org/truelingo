import type {
  ContentCollection,
  ContentFilter,
  ContentItem,
  LearningItem,
} from "./types";

export class ContentRegistrationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "ContentRegistrationError";
  }
}

function itemMatchesFilter(item: LearningItem, filter: ContentFilter): boolean {
  if (filter.type !== undefined && item.type !== filter.type) {
    return false;
  }
  if (filter.level !== undefined && item.level !== filter.level) {
    return false;
  }
  if (filter.tag !== undefined && !item.tags.includes(filter.tag)) {
    return false;
  }
  return true;
}

export interface ContentRegistry {
  /** Increases whenever a collection is registered or removed. */
  readonly revision: number;
  register(collection: ContentCollection): void;
  remove(collectionId: string): void;
  get(collectionId: string): ContentCollection | undefined;
  /**
   * Lists collections. Language and category filter collection metadata;
   * level, tag, and type include a collection when at least one item matches.
   */
  list(filter?: ContentFilter): readonly ContentCollection[];
  getItem(itemId: string): ContentItem | undefined;
  listItems(
    collectionId: string,
    filter?: ContentFilter,
  ): readonly ContentItem[];
  itemCount(): number;
}

export function createContentRegistry(): ContentRegistry {
  const collections = new Map<string, ContentCollection>();
  const items = new Map<string, ContentItem>();
  let revision = 0;

  const registry: ContentRegistry = {
    get revision() {
      return revision;
    },

    register(collection) {
      if (collections.has(collection.id)) {
        throw new ContentRegistrationError(
          `Collection "${collection.id}" is already registered.`,
        );
      }

      const pendingItemIds = new Set<string>();
      for (const item of collection.items) {
        if (item.id.trim().length === 0) {
          throw new ContentRegistrationError(
            "A content item is missing an ID.",
          );
        }
        if (item.collectionId !== collection.id) {
          throw new ContentRegistrationError(
            `Item "${item.id}" does not belong to collection "${collection.id}".`,
          );
        }
        if (item.languageId !== collection.languageId) {
          throw new ContentRegistrationError(
            `Item "${item.id}" does not match collection language "${collection.languageId}".`,
          );
        }
        if (item.type !== collection.category) {
          throw new ContentRegistrationError(
            `Item "${item.id}" type "${item.type}" does not match collection category "${collection.category}".`,
          );
        }
        if (items.has(item.id) || pendingItemIds.has(item.id)) {
          throw new ContentRegistrationError(
            `Item "${item.id}" is already registered.`,
          );
        }
        pendingItemIds.add(item.id);
      }

      collections.set(collection.id, collection);
      for (const item of collection.items) {
        items.set(item.id, item);
      }
      revision += 1;
    },

    get(collectionId) {
      return collections.get(collectionId);
    },

    remove(collectionId) {
      const collection = collections.get(collectionId);
      if (collection === undefined) {
        return;
      }
      for (const item of collection.items) {
        if (items.get(item.id) === item) {
          items.delete(item.id);
        }
      }
      collections.delete(collectionId);
      revision += 1;
    },

    list(filter = {}) {
      const result: ContentCollection[] = [];
      for (const collection of collections.values()) {
        if (
          filter.languageId !== undefined &&
          collection.languageId !== filter.languageId
        ) {
          continue;
        }
        if (
          filter.category !== undefined &&
          collection.category !== filter.category
        ) {
          continue;
        }
        if (
          (filter.level !== undefined ||
            filter.tag !== undefined ||
            filter.type !== undefined) &&
          !collection.items.some((item) => itemMatchesFilter(item, filter))
        ) {
          continue;
        }
        result.push(collection);
      }
      return result;
    },

    getItem(itemId) {
      return items.get(itemId);
    },

    listItems(collectionId, filter = {}) {
      const collection = collections.get(collectionId);
      if (collection === undefined) {
        return [];
      }
      return collection.items.filter((item) => itemMatchesFilter(item, filter));
    },

    itemCount() {
      return items.size;
    },
  };

  return registry;
}
