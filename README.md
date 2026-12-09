<img src=".github/readme/icon.svg" width="72" height="72" alt="Shifteo icon">

# Shifteo

A free image and video converter and compressor that runs in your browser. Use it at [shifteo.mosi.sh](https://shifteo.mosi.sh).

Images are converted on your device with WebAssembly codecs in Web Workers, and videos with the browser’s own encoders (WebCodecs, through [Mediabunny](https://mediabunny.dev)). Nothing is uploaded, and there are no accounts, analytics or ads.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/screenshot-dark.webp">
  <img src=".github/readme/screenshot-light.webp" alt="Shifteo converting a 3.13 MB JPEG to a 2.27 MB WebP: the photo with a slider comparing original and result, and format, quality and size settings beside it.">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/video-dark.webp">
  <img src=".github/readme/video-light.webp" alt="Shifteo compressing a 9.22 MB MOV to a 3.22 MB MP4: a frame of a beach video with a slider comparing original and export, a timeline trimmed to 5 seconds, and format, quality, resolution and sound settings beside it.">
</picture>

<sub>Samples: Symi, Greece, by Jebulon (CC0), and Kühlungsborn, Germany, video by Lukas Beck (CC BY 4.0).</sub>

## What it does

- Converts to WebP, AVIF, JPEG, PNG, JPEG XL, TIFF, BMP and ICO.
- Opens all of those, plus HEIC/HEIF and SVG.
- Resizes, crops, rotates, flips, adjusts and applies effects.
- Compares each result with the original before you save.
- Saves one image, or a whole batch as a ZIP.
- Removes metadata from every image and video it saves.
- Compresses and converts videos to MP4 (H.264), HEVC where the device can make it, or WebM (VP9).
- Opens MP4, MOV, WebM and MKV videos, trims them, and fits them under a file size.
- Works offline once it has loaded.

## Run it locally

Install [Bun](https://bun.sh/), then:

```sh
bun install
bun run dev
```

## Build

```sh
bun run build
```

The build writes a static site to `dist/`. It renders each page to HTML in Google Chrome (`scripts/prerender.mjs`), so Chrome needs to be installed. To use a different domain for canonical URLs and the sitemap, set `VITE_SITE_URL` in `.env`.

To host your own copy, serve `dist/` from any static host that:

- sends `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on every response (see `public/_headers`), which the AVIF, JPEG XL and PNG encoders need to use threads;
- serves `/privacy` from `privacy.html`, and the same for the other pages;
- answers unknown paths with `404.html` and a 404 status.

## Checks

```sh
bun run test
bun run lint
bun run build
bun run e2e
```

## Project layout

```text
src/
  app/          app shell, routing, stores and page metadata
  components/   the workspace and page UI
  pages/        the converter, guides, privacy and licenses pages
  utils/        browser storage and file helpers
  workers/      image processing and format codecs
tests/e2e/      Playwright browser tests
scripts/        sitemap, page prerender and share image
```

## License

MIT. The [Licenses page](https://shifteo.mosi.sh/licenses) lists the open-source projects Shifteo is built on.

See [CONTRIBUTING.md](CONTRIBUTING.md) to contribute.
