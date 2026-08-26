# Digipaint

[Digipaint](https://github.com/Double77x/digipaint) keeps old web images alive:

![1787757545626](image/README/1787757545626.png)

- **Imgur unblock** — Imgur is blocked in some regions (e.g. the UK shows "Content not viewable in your region"). All direct Imgur images are transparently proxied via DuckDuckGo (`external-content.duckduckgo.com/iu/`).
- **Photobucket hotlink fix** — Photobucket images are retried as `~original` URLs, with a manual "Try Wayback" link as a last resort.
- **Dead image revival** — on any page, broken `<img>` elements are looked up in the [Wayback Machine](https://web.archive.org) and swapped to the closest archived snapshot, so old forum threads (car DIYs, etc.) render their photos again. Revived images are counted in the popup.

Limitations: Imgur album/gallery pages can't be proxied (a banner offers a Wayback link instead); images whose host serves an anti-hotlink _placeholder_ never fire an error event, so they can't be auto-detected.

## Install

**Chrome / Brave / Edge** — [Chrome Web Store](https://chromewebstore.google.com/detail/imgur-unblocker/gnfldmcodokkpcejgdlffnjakifemick)

**Firefox** — Firefox Add-ons listing coming soon. Until then, use the manual install below.

**Windows one-liner (Chrome)** — downloads the latest release and loads it unpacked:

```powershell
irm https://raw.githubusercontent.com/Double77x/digipaint/master/install.ps1 | iex
```

### Manual install

Both browsers can be installed from any [Release](https://github.com/Double77x/digipaint/releases) — download the zip for your browser.

#### Chrome / Edge / Brave (Chromium)

1. Download `digipaint-<version>-chrome.zip` from Releases and unzip it.
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped `chrome-mv3` folder.
5. Pin Digipaint to the toolbar if you like — it stays installed until you delete the folder.

#### Firefox

Firefox requires signed extensions for permanent installs. Two options:

**Temporary (any Firefox, resets on restart — good for trying it out):**

1. Download `digipaint-<version>-firefox.zip` from Releases and unzip it.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select any file inside the unzipped folder (e.g. `manifest.json`).

**Permanent (Firefox Developer Edition / Nightly / ESR):**

1. Open `about:config` and set `xpinstall.signatures.required` to `false`.
2. Open `about:addons` → gear icon → **Install Add-on From File…** and select the `digipaint-<version>-firefox.zip` directly (no need to unzip).
3. Once the Add-ons store listing is live, this workaround won't be needed.

## Development

Requires Node 18+ and [pnpm](https://pnpm.io).

```powershell
pnpm install          # deps + wxt prepare
pnpm dev              # dev build + auto-open Brave (see wxt.config.ts)
pnpm dev:firefox      # dev build for Firefox
pnpm test             # vitest (unit tests)
pnpm compile          # tsc --noEmit
pnpm lint             # oxlint
pnpm fmt              # oxfmt
pnpm build            # production build (chrome-mv3)
pnpm build:firefox    # production build (firefox-mv2)
pnpm zip              # production build + store-ready zip
```

Releases are automated: pushing a tag `v*` (e.g. `v2.1.0`) builds, tests, and publishes both zips to GitHub Releases — see `.github/workflows/release.yml`.

See [AGENTS.md](./AGENTS.md) for architecture and contribution conventions.

## License

See [LICENSE.md](./LICENSE.md).
