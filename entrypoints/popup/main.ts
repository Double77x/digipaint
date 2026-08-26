import "./style.css";
import { isExtensionMessage } from "@/utils/messaging";

// opencode.ai-style icons — square caps, 1.5 stroke, minimal
const sunIcon = `
  <svg viewBox="0 0 18 18" aria-hidden="true">
    <circle cx="9" cy="9" r="3.25"></circle>
    <path d="M9 1.5V3M9 15V16.5M15 9H16.5M1.5 9H3M13.24 4.76L12.18 5.82M5.82 12.18L4.76 13.24M13.24 13.24L12.18 12.18M5.82 5.82L4.76 4.76"></path>
  </svg>
`;

const moonIcon = `
  <svg viewBox="0 0 18 18" aria-hidden="true">
    <path d="M13.5 10.5A4.5 4.5 0 1 1 7.5 4.5A5.5 5.5 0 0 0 13.5 10.5Z"></path>
  </svg>
`;

function updateThemeUI(isDark: boolean, themeToggle: HTMLElement, body: HTMLElement): void {
  const brandLogo = document.getElementById("brandLogo") as HTMLImageElement | null;
  if (isDark) {
    body.classList.add("dark");
    themeToggle.innerHTML = sunIcon;
    themeToggle.title = "Switch to light";
    if (brandLogo) brandLogo.src = "/logo-on-light.svg";
  } else {
    body.classList.remove("dark");
    themeToggle.innerHTML = moonIcon;
    themeToggle.title = "Switch to dark";
    if (brandLogo) brandLogo.src = "/logo-on-dark.svg";
  }
}

function getSystemPrefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

document.addEventListener("DOMContentLoaded", () => {
  const themeToggle = document.getElementById("themeToggle");
  const body = document.body;
  if (!themeToggle) return;

  const savedTheme = localStorage.getItem("theme");
  const initialDark = savedTheme ? savedTheme === "dark" : getSystemPrefersDark();
  updateThemeUI(initialDark, themeToggle, body);

  // Auto-follow system preference when user hasn't chosen manually
  if (!savedTheme) {
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = (e: MediaQueryListEvent) => updateThemeUI(e.matches, themeToggle, body);
    // `addEventListener` is modern, fallback to `addListener` for older
    if (typeof mql.addEventListener === "function") mql.addEventListener("change", onSystemChange);
    else
      (
        mql as unknown as { addListener: (cb: (e: MediaQueryListEvent) => void) => void }
      ).addListener(onSystemChange);
  }

  themeToggle.addEventListener("click", () => {
    const isDark = body.classList.contains("dark");
    if (isDark) {
      localStorage.setItem("theme", "light");
      updateThemeUI(false, themeToggle, body);
    } else {
      localStorage.setItem("theme", "dark");
      updateThemeUI(true, themeToggle, body);
    }
  });

  const resetLink = document.getElementById("resetLink");
  resetLink?.addEventListener("click", (e) => {
    e.preventDefault();
    const api: any =
      typeof browser !== "undefined"
        ? browser
        : (globalThis as unknown as { chrome: typeof browser }).chrome;
    api.storage.local.set({ totalProxied: 0, revivedTotal: 0 }, () => {
      const el = document.getElementById("totalCount");
      if (el) el.textContent = "0";
      const revived = document.getElementById("revivedCount");
      if (revived) revived.textContent = "0";
    });
  });

  const api: any =
    typeof browser !== "undefined"
      ? browser
      : (globalThis as unknown as { chrome: typeof browser }).chrome;

  api.tabs.query({ active: true, currentWindow: true }, (tabs: any[]) => {
    const currentTab = tabs[0];
    if (currentTab?.id != null) {
      api.action.getBadgeText({ tabId: currentTab.id }, (text: string) => {
        const el = document.getElementById("currentCount");
        if (el) el.textContent = text || "0";
      });
    }
  });

  function updateTotalCount(): void {
    api.storage.local.get(["totalProxied", "revivedTotal"], (result: Record<string, number>) => {
      const count = result.totalProxied ?? 0;
      const el = document.getElementById("totalCount");
      if (el) el.textContent = count.toLocaleString();
      const revived = document.getElementById("revivedCount");
      if (revived) revived.textContent = (result.revivedTotal ?? 0).toLocaleString();
    });
  }

  updateTotalCount();

  api.runtime.onMessage.addListener((message: unknown) => {
    if (!isExtensionMessage(message)) return;
    if (message.type === "updateBadge") {
      const el = document.getElementById("currentCount");
      if (el) el.textContent = String(message.count);
    } else if (message.type === "incrementTotal" || message.type === "incrementRevived") {
      updateTotalCount();
    }
  });
});
