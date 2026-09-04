# AGENTS.md

Guidance for humans and AI agents working on this repository.

## What this is

**Digipaint** — a WebExtension (Manifest V3 on Chromium, MV2 on Firefox) built with [WXT](https://wxt.dev) + TypeScript. It fixes broken/blocked images on the web:

1. **Imgur proxy** — `public/rules.json` declarativeNetRequest rules rewrite Imgur image requests to the DuckDuckGo image proxy (`external-content.duckduckgo.com/iu/?u=<original>`).
2. **Photobucket** — DNR rule appends `~original`; the content script adds a manual "Try Wayback" link on failure.
3. **Wayback revival** — generic broken-image revival: on `<img>` error, query the archive.org availability API from the background worker, then swap the image to the raw snapshot URL (`web.archive.org/web/<ts>id_/<original>`).

## Commands

| Task                                               | Command                                                       |
| -------------------------------------------------- | ------------------------------------------------------------- |
| Install deps                                       | `pnpm install` (runs `wxt prepare`)                           |
| Dev (Brave, see `wxt.config.ts` `webExt.binaries`) | `pnpm dev`                                                    |
| Unit tests                                         | `pnpm test` (vitest, happy-dom)                               |
| Typecheck                                          | `pnpm compile`                                                |
| Lint / format                                      | `pnpm lint` / `pnpm fmt` (oxlint / oxfmt)                     |
| Production build                                   | `pnpm build` (chrome-mv3), `pnpm build:firefox` (firefox-mv2) |
| Store zip                                          | `pnpm zip`, `pnpm zip:firefox`                                |
| Regenerate icons                                   | `node scripts/generate-icons.mjs`                             |

**Before finishing any change, run all of:** `pnpm compile && pnpm lint && pnpm test && pnpm build`.

## Layout

```
entrypoints/
  background.ts     MV3 service worker: DNR-independent work — Wayback availability
                    lookups (cached, 10s timeout), badge updates, storage counters.
  content.ts        Runs on <all_urls>. Proxy/photobucket counting, imgur album
                    banner, and the broken-image reviver (error listener + scans).
  popup/            Toolbar popup: theme toggle, proxied/revived counters, reset.
utils/
  imgur.ts          Pure imgur URL detection + DDG proxy URL builders.
  photobucket.ts    Pure photobucket detection + archive link helpers.
  archive.ts        Pure Wayback helpers: availability API URL, response parsing,
                    id_ raw-snapshot URLs, revivable-URL eligibility.
  messaging.ts      Typed message contracts + type guards shared by all contexts.
public/
  rules.json        declarativeNetRequest rulesets (must mirror IMGUR_REGEX etc).
  icon/             Generated PNGs — toolbar (black chip + light flame, default).
  icon/dark/        Generated PNGs — toolbar dark-theme variant (white chip +
                    dark flame; Firefox theme_icons "light" key).
  logo-on-*.svg     Themed popup brand logos — bare glyphs swapped in
                    popup/main.ts (popup CSS paints its own chip).
scripts/
  generate-icons.mjs  Renders assets/icon-chip-on-*.svg → public/icon PNGs
                      (toolbar) and copies assets/icon-on-*.svg → public/
                      logo-on-*.svg (popup). Run via sharp/librsvg.
assets/
  logo.svg           Glassy brand master (store/README, not bundled).
  icon-on-*.svg      Bare flat glyphs for popup logos (two-tone, no background).
  icon-chip-on-*.svg Toolbar chips — flame on solid rounded square (mirrors
                     popup .mark chip; stays legible on any toolbar).
tests/               Vitest unit tests for utils/.
```

## Conventions

- **Pure logic lives in `utils/`** with unit tests in `tests/`. Entrypoints stay thin (browser API glue only). Keep new logic testable the same way.
- **Messaging is typed** — add new message types to `utils/messaging.ts` (type + guard) rather than sending ad-hoc objects. Background handlers must narrow with the guards.
- **Browser API access** goes through the `getApi()` pattern (`browser` if present, else `chrome`) and must tolerate both callback- and promise-style APIs (see `requestSnapshot` in `content.ts`).
- **No new permissions** without strong justification — `<all_urls>` host permission is already granted; use it from the background worker rather than adding anything.
- Comments: match the existing style — explain _why_ (constraints, gotchas), not what.

## Gotchas

- **WXT Firefox (MV2) manifest conversion** drops keys it doesn't know (`default_icon`, `theme_icons`). Per-browser manifest changes go through the `build:manifestGenerated` hook in `wxt.config.ts` — note it must mutate `manifest.browser_action` (not `action`) for MV2; both keys exist at hook time and only `browser_action` survives.
- **Firefox `theme_icons` semantics are inverted**: `light` = shown on dark themes (light text), `dark` = shown on light themes.
- **Content script runs on every page** — keep hot paths cheap: no full-DOM scans in mutation callbacks (they're debounced through `requestIdleCallback`), WeakSets for per-element guards, rate-limited background lookups (3 concurrent / 250ms gap). Don't add per-mutation work without debouncing.
- **`rules.json` regexes are RE2** (declarativeNetRequest): no lookaheads/backreferences. Keep `IMGUR_REGEX` in `utils/imgur.ts` in sync with the rule in `public/rules.json` — tests enforce behaviour, keep both sides aligned.
- **Wayback availability API is rate-limited** — never call it per-image without the existing dedupe (`inflight` map) and limiter. Negative results are cached; network errors are not (retry later is intentional).
- **Icons**: edit `assets/icon-on-light.svg` / `icon-on-dark.svg` (flat, high-contrast, no filters/masks — librsvg renders the PNGs), then run `node scripts/generate-icons.mjs`. `assets/logo.svg` is the glassy brand master (store listing/README only, not bundled). Toolbar chips are `assets/icon-chip-on-*.svg` (same flame paths on a solid rounded square).

## Release checklist

1. Bump `version` in `package.json` (manifest version comes from it).
2. `pnpm compile && pnpm lint && pnpm test`
3. `pnpm zip && pnpm zip:firefox` → upload `.output/digipaint-<version>-chrome.zip` / `.output/digipaint-<version>-firefox.zip` to the store / GitHub Releases (any name containing "chrome" works — `install.ps1` matches `chrome.*\.zip`).

Releases are automated: pushing a tag `v<version>` (e.g. `v2.1.0`) triggers `.github/workflows/release.yml`, which verifies the tag matches `package.json`, runs the full gate, builds both zips, and publishes them to GitHub Releases.
