import type { AppContext } from "../app-context";
import { createBuiltinContentStore } from "../content/builtin";
import {
  createContentManager,
  loadStoredContent,
} from "../content/import/manager";
import { builtinCourses } from "../courses/builtin";
import { createCourseService } from "../courses/service";
import { createNotFoundView } from "../features/not-found";
import {
  createActiveLanguageStore,
  findLanguage,
  type LanguageModule,
} from "../languages";
import { createMediaResolver } from "../media/resolve";
import { createOfflineManager } from "../offline/offline-manager";
import { createRoutes } from "../routes";
import { initializeStorage } from "../storage";
import { createObservableStorage } from "../storage/changes";
import { createStudyService } from "../study/service";
import { flushAutoSync, initializeAutoSync } from "../sync/auto-sync";
import { completeOAuthRedirect } from "../sync/oauth-session";
import { pauseAllAudio } from "../ui/audio-player";
import { showLanguageChooser } from "../ui/language-chooser";
import { createAppShell } from "../ui/layouts/app-shell";
import { initializeTheme } from "../ui/theme";
import { loadConfiguration } from "./configuration";
import {
  describeError,
  installGlobalErrorHandling,
  renderFatalError,
} from "./errors";
import { createRouter, type Router } from "./router";
import { type AppStatus, createStatusStore } from "./status";

function initialStatus(): AppStatus {
  return {
    storage: {
      mode: "memory",
      persistent: false,
      detail: "Checking storage availability.",
    },
    offline: {
      supported: false,
      state: "checking",
      ready: false,
      updateAvailable: false,
      detail: "Checking offline support.",
    },
  };
}

function showLoading(container: HTMLElement): void {
  const wrapper = document.createElement("main");
  wrapper.className = "boot-screen";
  wrapper.setAttribute("role", "status");
  wrapper.setAttribute("aria-live", "polite");

  const brand = document.createElement("p");
  brand.className = "boot-screen__brand";
  brand.textContent = "TrueLingo";

  const text = document.createElement("p");
  text.textContent = "Loading application…";

  wrapper.append(brand, text);
  container.replaceChildren(wrapper);
}

async function bootstrap(runtime: "web" | "standalone"): Promise<void> {
  const container = document.getElementById("app");
  if (container === null) {
    throw new Error("The application root element #app is missing.");
  }

  window.__TRUELINGO_RUNTIME__ = runtime;
  initializeTheme();
  showLoading(container);

  const config = loadConfiguration(runtime);
  // A provider redirect lands here with an authorization code. Exchange it
  // before routing so the clean settings URL can replace the callback URL.
  if (runtime === "web") {
    try {
      const redirect = await completeOAuthRedirect(window.location.href);
      if (redirect !== undefined) {
        window.history.replaceState(null, "", redirect.url);
      }
    } catch {
      // Never log redirect details: the callback URL can contain an
      // authorization code.
      console.warn("TrueLingo OAuth redirect could not be completed.");
    }
  }
  const status = createStatusStore(initialStatus());
  const contentStore = createBuiltinContentStore();
  const initialized = await initializeStorage();
  const adapter = createObservableStorage(initialized.adapter);
  const storage = { ...initialized, adapter };
  initializeAutoSync({ storage: adapter });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      void flushAutoSync();
    }
  });
  // pagehide covers the bfcache and close paths; the browser may stop the
  // request, so this is a best-effort flush, not a guarantee.
  window.addEventListener("pagehide", () => {
    void flushAutoSync();
  });
  status.update({ storage: storage.capability });

  const contentFailures = contentStore.failures();
  try {
    const storedFailures = await loadStoredContent(
      storage.adapter,
      contentStore.registry,
    );
    if (storedFailures.length > 0) {
      contentFailures.push(...storedFailures);
      console.warn("TrueLingo stored content problems", storedFailures);
    }
  } catch (error) {
    contentFailures.push({
      collectionId: "stored-content",
      message:
        error instanceof Error
          ? error.message
          : "Installed content could not be loaded.",
    });
  }

  const activeLanguage = createActiveLanguageStore(storage.adapter);
  const storedLanguageId = await activeLanguage.get();
  const language: LanguageModule = findLanguage(storedLanguageId);

  const offline = createOfflineManager({
    config,
    onChange: (offlineStatus) => {
      status.update({ offline: offlineStatus });
    },
  });

  const context: AppContext = {
    config,
    catalog: contentStore.catalog,
    content: contentStore.registry,
    contentStore,
    courses: createCourseService(
      storage.adapter,
      contentStore.registry,
      builtinCourses,
    ),
    contentFailures,
    contentManager: createContentManager(
      storage.adapter,
      contentStore.registry,
    ),
    language,
    media: createMediaResolver({
      storage: storage.adapter,
      baseUri: () => document.baseURI,
    }),
    status,
    offline,
    storage: storage.adapter,
    study: createStudyService(storage.adapter, contentStore.registry),
  };
  const shell = createAppShell({
    config,
    status: status.get(),
    language,
    onLanguageChange: (languageId) => {
      void switchLanguage(languageId);
    },
  });
  container.replaceChildren(shell.root);

  status.subscribe((nextStatus) => {
    shell.setStatus(nextStatus);
  });

  const switchLanguage = async (languageId: string): Promise<void> => {
    const next = findLanguage(languageId);
    if (next.id === context.language.id) {
      return;
    }
    // Progress is per item, so a switch only changes what is shown. Nothing is
    // migrated or deleted.
    context.language = next;
    await activeLanguage.set(next.id);
    document.documentElement.lang = next.id;
    shell.setLanguage(next);
    router.refresh();
  };

  const router: Router = createRouter({
    routes: createRoutes(context),
    outlet: shell.outlet,
    notFound: createNotFoundView,
    onNavigate: (match) => {
      pauseAllAudio();
      shell.setActive(match?.route.navId);
      // Status fields are rendered by the route that just mounted, so apply
      // the current status after every navigation.
      shell.setStatus(status.get());
    },
  });
  router.start();

  // Offline registration runs after first paint so a slow Service Worker
  // install never blocks the application shell.
  void offline.register();

  document.documentElement.lang = language.id;

  if (storedLanguageId === undefined) {
    showLanguageChooser((languageId) => {
      void switchLanguage(languageId);
    });
  }

  window.__TRUELINGO_READY__ = true;
}

export async function startApplication(
  runtime: "web" | "standalone",
): Promise<void> {
  const container = document.getElementById("app");

  installGlobalErrorHandling((error) => {
    console.error("TrueLingo runtime error", error);
  });

  try {
    await bootstrap(runtime);
  } catch (error) {
    console.error("TrueLingo failed to start", error);
    if (container !== null) {
      renderFatalError(container, error);
    } else {
      document.body.textContent = `TrueLingo failed to start: ${describeError(error)}`;
    }
  }
}
