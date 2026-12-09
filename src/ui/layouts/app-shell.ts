import type { AppConfiguration } from "../../core/configuration";
import type { AppStatus } from "../../core/status";
import { AVAILABLE_LANGUAGES, type LanguageModule } from "../../languages";
import { el, link } from "../dom";
import { applyStatus } from "../status-view";
import { currentTheme, toggleTheme } from "../theme";

interface NavItem {
  readonly id: string;
  readonly label: string;
  readonly path: string;
}

const navItems: readonly NavItem[] = [
  { id: "dashboard", label: "Dashboard", path: "/" },
  { id: "learn", label: "Learn", path: "/learn" },
  { id: "study", label: "Study", path: "/study" },
  { id: "library", label: "Library", path: "/library" },
  { id: "dictionary", label: "Dictionary", path: "/dictionary" },
  { id: "progress", label: "Progress", path: "/progress" },
  { id: "settings", label: "Settings", path: "/settings" },
];

export interface AppShell {
  readonly root: HTMLElement;
  readonly outlet: HTMLElement;
  setActive(navId: string | undefined): void;
  setStatus(status: AppStatus): void;
  /** Reflects an already-applied language switch in the header. */
  setLanguage(language: LanguageModule): void;
}

function createLanguagePicker(
  active: LanguageModule,
  onChange: (languageId: string) => void,
): HTMLSelectElement {
  const select = el("select", {
    className: "language-picker",
    attributes: {
      id: "language-picker",
      "aria-label": "Active language",
    },
  });
  for (const language of AVAILABLE_LANGUAGES) {
    const option = el("option", {
      text: language.nativeName,
      attributes: { value: language.id },
    });
    option.selected = language.id === active.id;
    select.append(option);
  }
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

function createBrand(config: AppConfiguration): HTMLAnchorElement {
  const brand = el("a", {
    className: "brand",
    attributes: { href: "#/", "aria-label": "TrueLingo home" },
  });
  brand.append(
    el("img", {
      className: "brand__mark",
      attributes: {
        src: new URL("media/brand-mark.svg", config.baseUrl).href,
        alt: "",
        width: "28",
        height: "28",
      },
    }),
    el("span", { className: "brand__name", text: config.appName }),
  );
  return brand;
}

function createThemeToggle(): HTMLButtonElement {
  const button = el("button", {
    className: "theme-toggle",
    attributes: { type: "button" },
  });
  const icon = el("span", { attributes: { "aria-hidden": "true" } });
  const label = el("span", { className: "visually-hidden" });
  button.append(icon, label);

  const sync = (): void => {
    const theme = currentTheme();
    const dark = theme === "dark";
    icon.textContent = dark ? "☀" : "☾";
    label.textContent = dark ? "Switch to light theme" : "Switch to dark theme";
    button.setAttribute("aria-label", label.textContent);
    button.setAttribute("aria-pressed", String(dark));
    button.title = label.textContent;
  };

  sync();
  button.addEventListener("click", () => {
    toggleTheme();
    sync();
  });
  return button;
}

function createNavigation(): {
  readonly nav: HTMLElement;
  readonly links: Map<string, HTMLAnchorElement>;
} {
  const links = new Map<string, HTMLAnchorElement>();
  const nav = el("nav", {
    className: "nav",
    attributes: { "aria-label": "Primary" },
  });

  for (const item of navItems) {
    const anchor = link(`#${item.path}`, item.label, "nav__link");
    anchor.dataset.navId = item.id;
    links.set(item.id, anchor);
    nav.append(anchor);
  }

  return { nav, links };
}

export function createAppShell(options: {
  readonly config: AppConfiguration;
  readonly status: AppStatus;
  readonly language: LanguageModule;
  readonly onLanguageChange: (languageId: string) => void;
}): AppShell {
  const { config, status, language, onLanguageChange } = options;
  const { nav, links } = createNavigation();

  const outlet = el("main", {
    className: "content",
    attributes: { id: "main-content", tabindex: "-1" },
  });

  const root = el("div", { className: "app" }, [
    el("a", {
      className: "skip-link",
      text: "Skip to content",
      attributes: { href: "#main-content" },
    }),
    el("header", { className: "header" }, [
      createBrand(config),
      nav,
      el("div", { className: "header__actions" }, [
        createThemeToggle(),
        createLanguagePicker(language, onLanguageChange),
      ]),
    ]),
    outlet,
  ]);

  applyStatus(root, status);

  return {
    root,
    outlet,
    setActive(navId) {
      for (const [id, anchor] of links) {
        const active = id === navId;
        anchor.classList.toggle("nav__link--active", active);
        if (active) {
          anchor.setAttribute("aria-current", "page");
        } else {
          anchor.removeAttribute("aria-current");
        }
      }
    },
    setStatus(nextStatus) {
      applyStatus(root, nextStatus);
    },
    setLanguage(nextLanguage) {
      const picker = root.querySelector("#language-picker");
      if (picker instanceof HTMLSelectElement) {
        picker.value = nextLanguage.id;
      }
    },
  };
}
