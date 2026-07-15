# gogo-fig-to-pdf

Turns Figma article designs into small, real-text PDFs. Paste a Figma frame or
Section URL into the web UI, get back a compressed PDF with selectable,
searchable text and properly embedded images — no plugin required.

Live at: https://gogo-fig-to-pdf.onrender.com

## Why this exists

Figma's native PDF export (and most Figma PDF-export plugins) flatten every
text layer into vector outlines. The PDF looks right but the text can't be
selected, searched, or copied, and file sizes balloon because every letter is
now a shape instead of a font glyph.

This tool sidesteps that entirely:

1. Pulls the real text, layout, and image data straight from the **Figma
   REST API** (structured JSON — not a rendered image).
2. Rebuilds the design as pixel-accurate HTML/CSS, matching Figma's
   auto-layout with real CSS flexbox so text reflows the same way.
3. Renders that HTML to PDF with headless Chrome (Puppeteer) — text stays
   real, fonts get embedded, and Chrome's print engine compresses images
   properly.

## Setup

```bash
npm install
cp .env.example .env
```

Then get a Figma personal access token: **Figma → Settings → Account →
Personal access tokens → Generate new token**, and paste it into `.env`.

```bash
npm start
```

Open **http://localhost:3000**.

## Usage

In Figma, right-click the frame (single article page) or Section (a group of
pages) you want to export → **Copy link to selection**. Paste that URL into
the web UI and click **Generate PDF**.

- Target a single **frame** → you get a one-page PDF.
- Target a **Section** containing multiple frames → each frame becomes one
  page in a single combined PDF, in the order they appear in that Section.

## Project structure

```
server.js            Express app, POST /api/generate
lib/figma.js          Figma REST API client (node tree + image URLs)
lib/htmlBuilder.js     Figma node tree -> HTML/CSS converter
lib/pdf.js             Puppeteer HTML -> PDF
public/index.html      Frontend
```

## Known limitations

- **Vector illustrations/icons** are exported as flattened raster images via
  Figma's image API, not as live vectors. Fine for photos and icon-style
  graphics; a dedicated SVG export path would be needed for crisp
  infinitely-scalable vector art.
- **Fonts**: only Verdana (system font) and whatever's added to the Google
  Fonts `<link>` in `htmlBuilder.js` are guaranteed to render correctly. If a
  design uses a licensed/custom font, add it to that font-loading link (or
  self-host the font files) or it'll fall back to a default sans-serif.
- **Deeply nested mixed layouts** (absolute-positioned decorative elements
  sitting inside auto-layout containers, elements positioned via CSS
  `calc(50% + Npx)` centering, etc.) generally work but were specifically
  tuned and verified against the SmartMeasures "Webinar follow-up articles"
  Figma file. Wildly different file structures may need small tweaks in
  `lib/htmlBuilder.js`.
- Runs locally only right now — there's no auth/deployment story. Don't
  expose `npm start` directly to the internet without adding some.

## Extending it

The conversion logic lives entirely in `lib/htmlBuilder.js`
(`renderAbsoluteNode` / `renderFlowNode`). If a specific frame renders
incorrectly, the fastest fix is usually: fetch that node's JSON directly
(`GET /v1/files/:key/nodes?ids=...`), compare it against the HTML being
generated, and adjust the relevant `render*` function.
