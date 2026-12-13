import type { AppContext } from "./app-context";
import type { RouteDefinition } from "./core/router";
import { builtinCourses } from "./courses/builtin";
import { validateCourses } from "./courses/validation";
import { createDashboardView } from "./features/dashboard/view";
import { createDictionaryView } from "./features/dictionary/view";
import { createCourseView } from "./features/learn/course";
import { createLearnDashboardView } from "./features/learn/dashboard";
import { createLessonView } from "./features/learn/lesson";
import { createItemDetailView } from "./features/library/detail";
import {
  createCollectionDetailView,
  createLibraryView,
} from "./features/library/view";
import { createProgressView } from "./features/progress/view";
import { createSettingsView } from "./features/settings/view";
import { createStudyDashboardView } from "./features/study/dashboard";
import { createStudySetView } from "./features/study/detail";
import { createStudySetEditorView } from "./features/study/editor";
import { createStudySessionView } from "./features/study/session";

export function createRoutes(context: AppContext): readonly RouteDefinition[] {
  const ensureLanguage = async (): Promise<void> => {
    await context.contentStore.ensureLanguage(context.language.id);
    const problems = validateCourses(
      builtinCourses.filter(
        (course) => course.languageId === context.language.id,
      ),
      context.content,
    );
    if (problems.length > 0) {
      console.warn("TrueLingo course problems", problems);
    }
  };

  /**
   * A study set can reference collections from more than one language, for
   * example after switching languages. Load every referenced collection so
   * editing and sessions see the whole set instead of silently losing the
   * collections that the active language filter did not preload.
   */
  const ensureStudySetContent = async (
    studySetId: string | undefined,
  ): Promise<void> => {
    await ensureLanguage();
    if (studySetId === undefined) {
      return;
    }
    const studySet = await context.study.get(studySetId);
    if (studySet === undefined) {
      return;
    }
    await Promise.all(
      studySet.collectionIds.map((collectionId) =>
        context.contentStore.ensure(collectionId),
      ),
    );
  };

  return [
    {
      id: "dashboard",
      path: "/",
      title: "Dashboard",
      navId: "dashboard",
      view: () => createDashboardView(context),
    },
    {
      id: "learn",
      path: "/learn",
      title: "Learn",
      navId: "learn",
      view: () => createLearnDashboardView(context),
    },
    {
      id: "learn-course",
      path: "/learn/course/:courseId",
      title: "Course",
      navId: "learn",
      prepare: ensureLanguage,
      view: (route) => createCourseView(context, route.params.courseId ?? ""),
    },
    {
      id: "learn-lesson",
      path: "/learn/course/:courseId/lesson/:lessonId",
      title: "Lesson",
      navId: "learn",
      prepare: ensureLanguage,
      view: (route) =>
        createLessonView(
          context,
          route.params.courseId ?? "",
          route.params.lessonId ?? "",
        ),
    },
    {
      id: "study",
      path: "/study",
      title: "Study",
      navId: "study",
      view: () => createStudyDashboardView(context),
    },
    {
      id: "study-new",
      path: "/study/new",
      title: "New study set",
      navId: "study",
      prepare: ensureLanguage,
      view: () => createStudySetEditorView(context, undefined),
    },
    {
      id: "study-set",
      path: "/study/:studySetId",
      title: "Study set",
      navId: "study",
      prepare: (route) => ensureStudySetContent(route.params.studySetId),
      view: (route) =>
        createStudySetView(context, route.params.studySetId ?? ""),
    },
    {
      id: "study-set-edit",
      path: "/study/:studySetId/edit",
      title: "Edit study set",
      navId: "study",
      prepare: (route) => ensureStudySetContent(route.params.studySetId),
      view: (route) =>
        createStudySetEditorView(context, route.params.studySetId ?? ""),
    },
    {
      id: "study-set-session",
      path: "/study/:studySetId/session",
      title: "Study session",
      navId: "study",
      prepare: (route) => ensureStudySetContent(route.params.studySetId),
      view: (route) =>
        createStudySessionView(context, route.params.studySetId ?? ""),
    },
    {
      id: "library",
      path: "/library",
      title: "Library",
      navId: "library",
      view: () => createLibraryView(context),
    },
    {
      id: "library-collection",
      path: "/library/:collectionId",
      title: "Collection",
      navId: "library",
      prepare: async (route) => {
        await context.contentStore.ensure(route.params.collectionId ?? "");
      },
      view: (route) => createCollectionDetailView(context, route),
    },
    {
      id: "library-item",
      path: "/library/:collectionId/item/:itemId",
      title: "Item",
      navId: "library",
      prepare: async (route) => {
        await context.contentStore.ensure(route.params.collectionId ?? "");
        const item = context.content.getItem(route.params.itemId ?? "");
        const hasMissingRelation = item?.relatedItemIds?.some(
          (relatedId) => context.content.getItem(relatedId) === undefined,
        );
        if (hasMissingRelation === true && item !== undefined) {
          // Related items can live in another collection (for example a
          // sentence linking to a grammar pattern). Load the item's language,
          // not the active interface language, because a mixed-language study
          // set can open an item from a language other than the active one.
          await context.contentStore.ensureLanguage(item.languageId);
        }
      },
      view: (route) =>
        createItemDetailView(
          context,
          route.params.collectionId ?? "",
          route.params.itemId ?? "",
        ),
    },
    {
      id: "dictionary",
      path: "/dictionary",
      title: "Dictionary",
      navId: "dictionary",
      prepare: ensureLanguage,
      view: (route) => createDictionaryView(context, route),
    },
    {
      id: "progress",
      path: "/progress",
      title: "Progress",
      navId: "progress",
      prepare: ensureLanguage,
      view: () => createProgressView(context),
    },
    {
      id: "settings",
      path: "/settings",
      title: "Settings",
      navId: "settings",
      view: () => createSettingsView(context),
    },
  ];
}
