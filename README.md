# Ad Cover

A small Firefox extension for hiding baked-in video ads, sponsor logos, polls, and other burned-in overlays behind solid black rectangles that you draw yourself. Made for YouTube and Twitch, but works on any normal HTML page with a `<video>`.

No build step, no network access, no data collection — everything is stored locally in Firefox.

## Features

- **Draw covers in place.** Click the toolbar icon → **Select area to cover**, or press <kbd>Option/Alt</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd>, then drag a box over the ad. Drag as many boxes as you need in one session; press <kbd>Esc</kbd>, right-click, or click **Done** to finish.
- **Move and resize covers.** Open **Edit on page** from the popup:
  - drag the cover body to move it,
  - drag any of the 8 handles (4 corners + 4 edges) to resize it,
  - click **×** on a cover to remove it.
  - Covers stay inside the video frame, keep a minimum size, and changes are saved when you release.
  - Press <kbd>Esc</kbd> while dragging to cancel that move/resize; press <kbd>Esc</kbd> again (or **Done**) to leave edit mode.
- **Multiple covers.** Covers can be added anywhere, including several at once, and are listed in the popup.
- **Reusable named templates.** Save the current page’s covers as a named template (for example a streamer’s VOD layout or a YouTube series layout), then apply it to another video with one click. Templates are stored globally in Firefox, keep their video/screen anchoring and normalized positions, and replace the covers on the current page when applied (the popup tells you how many covers were replaced). **Replace** updates a saved template with the page’s current covers; both **Replace** and **Delete** need two clicks: the first changes the button to **Confirm**, and the second performs the action and briefly shows **Replaced** or **Deleted**. Saving with an existing name also updates that template.
- **Follows the video.** Each cover is anchored to the rendered video frame (including letterboxing), so it stays put when the player is resized, switched between YouTube theater/normal modes, or made fullscreen.
- **Fullscreen support.** Works both for players that go fullscreen as a container (YouTube, Twitch) and for a `<video>` element that itself goes fullscreen. You can draw, move, resize, and delete covers while fullscreen.
- **Per-page memory.** Covers are saved automatically and restored when you return:
  - YouTube: per video (`watch?v=…`; Shorts are keyed by their path)
  - Twitch: per channel/path
  - Other sites: per origin + path (query string ignored)
  - If a page has no `<video>` at all, the cover is anchored to the screen viewport instead (shown as `screen` in the popup).
- **Popup controls:** remove individual covers, **Edit on page**, **Clear all**, and a global **Show covers** switch for quickly comparing with the original.
- **Any page:** declared for `<all_urls>`; the extension is inert until you add covers (or start selecting). It does not run in cross-origin iframes/embedded players — open the video on YouTube/Twitch directly.

## Install

Firefox 142+ is required (the overlay uses the Popover API top layer to sit above fullscreen video).

### Temporary (works in any Firefox, including Developer Edition)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Choose `extension/manifest.json` (or the packaged `dist/ad-cover-firefox.xpi`).
4. Pin **Ad Cover** from the extensions (puzzle-piece) menu so its icon is visible in the toolbar.

Temporary add-ons are removed when Firefox quits. You can also launch it directly with [`web-ext`](https://extensionworkshop.com/documentation/develop/getting-started-with-web-ext/):

```sh
npx web-ext run --source-dir extension
```

### Persistent

Firefox normally requires extensions to be signed for permanent installation.

- **Signed route:** upload `dist/ad-cover-firefox.xpi` to [addons.mozilla.org](https://addons.mozilla.org/developers/) as an unlisted/self-distributed add-on, then install the signed `.xpi`.
- **Developer Edition / Nightly:** if your build allows disabling signature enforcement (`xpinstall.signatures.required` → `false` in `about:config`, then restart), you can install the unsigned `dist/ad-cover-firefox.xpi` via `about:addons` → gear → **Install Add-on From File…**. Regular release Firefox ignores this pref.

## Usage

1. Open a video or stream.
2. Click **Ad Cover** in the toolbar (or press <kbd>Option/Alt</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd>).
3. Drag a box over the ad/logo. A preview appears while dragging; releasing turns it into a solid black cover. Keep dragging to add more.
4. Press <kbd>Esc</kbd> or click **Done** when finished. The covers stay on the video.
5. On a new video with the same layout, open the popup and click **Apply** next to a saved template (save one first with **Save** under **Templates**).
6. Reopen the popup to:
   - remove a cover from the list,
   - **Edit on page** to move covers (drag body), resize them (corner/edge handles), or delete them with **×** — works in fullscreen too,
   - save the page’s current covers as a named template under **Templates** (type a name → **Save**),
   - apply a saved template to the current page with **Apply** (replaces existing covers on this page; ideal for a new video with the same ad layout),
   - update a template with the page’s current covers with **Replace** (two clicks: **Confirm**, then **Replaced** briefly), or
   - delete a template with **Delete** (two clicks: **Confirm**, then **Deleted** briefly), or
   - **Clear all** covers on this page, or
   - switch **Show covers** off/on globally.

Templates are remembered across pages and sites. To update one, arrange the covers the way you want on a page and press **Replace** twice (first click shows **Confirm**), or save again with the same template name.

If the suggested shortcut conflicts with something on your system, change it in `about:addons` → **Ad Cover** → **Options/Manage Extension Shortcuts**.

## Layout

```
ad-cover-firefox/
├── extension/                 # load manifest.json from here (source)
│   ├── manifest.json
│   ├── background.js
│   ├── content.js
│   ├── popup.html / popup.css / popup.js
│   └── icons/
├── dist/
│   └── ad-cover-firefox.xpi   # packaged unsigned add-on
└── README.md
```

Development checks: `npx web-ext lint --source-dir extension`.

## Licence

Public domain under the [Unlicense](LICENSE).
