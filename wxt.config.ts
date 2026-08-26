import { defineConfig } from "wxt";

const DEFAULT_ICON = {
  16: "/icon/16.png",
  32: "/icon/32.png",
  48: "/icon/48.png",
  128: "/icon/128.png",
};

// Firefox only: swap toolbar icon with the browser theme. Note the inverted
// MDN semantics — "light" is shown on dark themes (light text) and vice
// versa. Chrome has no theme-aware toolbar icons and always uses
// default_icon (dark glyph, legible on light toolbars).
const THEME_ICONS = [
  { light: "/icon/dark/16.png", dark: "/icon/16.png", size: 16 },
  { light: "/icon/dark/32.png", dark: "/icon/32.png", size: 32 },
];

export default defineConfig({
  manifest: {
    name: "Digipaint",
    description:
      "Unblocks Imgur images and revives dead images on any page using the Wayback Machine.",
    permissions: ["declarativeNetRequest", "storage"],
    host_permissions: ["<all_urls>"],
    declarative_net_request: {
      rule_resources: [
        {
          id: "ruleset_1",
          enabled: true,
          path: "rules.json",
        },
      ],
    },
    icons: {
      16: "/icon/16.png",
      48: "/icon/48.png",
      128: "/icon/128.png",
    },
    action: {
      default_title: "Digipaint",
      default_icon: DEFAULT_ICON,
    },
  },
  hooks: {
    "build:manifestGenerated": (wxt, manifest) => {
      if (wxt.config.browser !== "firefox") return;
      // WXT's MV2 conversion builds browser_action from a known-key subset
      // (dropping default_icon) and later discards action — so mutate
      // browser_action when present.
      const raw = manifest as Record<string, any>;
      const action: Record<string, any> = raw.browser_action ?? raw.action;
      if (!action) return;
      if (!action.default_icon) action.default_icon = DEFAULT_ICON;
      action.theme_icons = THEME_ICONS;
    },
  },
  // `pnpm dev` defaults to chrome — point it at Brave so `pnpm dev` works without Chrome.
  // Override with `pnpm dev:chrome` / `pnpm dev:firefox` if needed.
  webExt: {
    binaries: {
      chrome: "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe",
    },
  },
});
