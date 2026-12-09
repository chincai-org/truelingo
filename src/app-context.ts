import type { ContentCatalog } from "./content/catalog";
import type { ContentManager } from "./content/import/manager";
import type { LazyContentStore } from "./content/lazy";
import type { ContentLoadFailure } from "./content/loader";
import type { ContentRegistry } from "./content/registry";
import type { AppConfiguration } from "./core/configuration";
import type { StatusStore } from "./core/status";
import type { CourseService } from "./courses/service";
import type { LanguageModule } from "./languages/types";
import type { MediaResolver } from "./media/resolve";
import type { OfflineManager } from "./offline/offline-manager";
import type { StorageAdapter } from "./storage/types";
import type { StudyService } from "./study/service";

export interface AppContext {
  readonly config: AppConfiguration;
  /** Metadata for every manifest collection, loaded or not. */
  readonly catalog: ContentCatalog;
  readonly content: ContentRegistry;
  readonly contentStore: LazyContentStore;
  readonly courses: CourseService;
  readonly contentFailures: readonly ContentLoadFailure[];
  readonly contentManager: ContentManager;
  /** Replaced in place when the learner switches language. */
  language: LanguageModule;
  readonly media: MediaResolver;
  readonly status: StatusStore;
  readonly offline: OfflineManager;
  readonly storage: StorageAdapter;
  readonly study: StudyService;
}
