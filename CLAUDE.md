# Figma Extractor — Project Context

## What This Project Does

A Node.js CLI tool that pulls design data from a Figma file and outputs structured,
consumable artifacts: color palettes, typography tokens, and image assets. The extracted
output is designed to feed directly into a frontend application's theme system.

---

## Project Structure

```
figma-extractor/
├── extract-figma.js       # Step 1 — fetch & extract raw data from Figma API
├── organize-assets.js     # Step 2 — rename, classify, and copy assets; generate TS manifest
├── .env                   # FIGMA_TOKEN and FIGMA_FILE_KEY (never commit)
├── design-system/         # Output of extract-figma.js (regenerated on each run)
│   ├── colors.json        # All colors found (hex, rgb, alpha, occurrence count)
│   ├── fonts.json         # All font styles found (family, weight, size, line-height, etc.)
│   ├── figma-structure.json  # Flattened node tree of the extracted Figma frame
│   ├── assets.json        # Raw list of image nodes that were downloaded
│   ├── asset-report.json  # Output of organize-assets.js (categorized, renamed assets)
│   └── assets/            # Downloaded PNGs named by Figma node ID
└── .claude/
    └── commands/          # Project-specific Claude slash commands
```

The parent project (one level up, `../`) is expected to be a frontend app with:
```
../public/assets/branding/{category}/*.png   ← where organize-assets.js copies images
../src/theme/assets.ts                       ← TypeScript asset manifest (auto-generated)
```

---

## Two-Step Extraction Flow

### Step 1 — `extract-figma.js`

Connects to the Figma REST API using `FIGMA_TOKEN` and `FIGMA_FILE_KEY` from `.env`.
Targets a specific node (`TARGET_NODE_ID = "57:14775"`) within the file.

**What it extracts:**
- **Colors** — from `fills`, `strokes`, and `backgroundColor` on every node. Deduplicates
  by hex value, counts occurrences, outputs `colors.json`.
- **Fonts** — from `TEXT` nodes (`style` + `styleOverrideTable`). Deduplicates by
  `fontFamily__fontWeight__fontSize`, outputs `fonts.json`.
- **Images** — nodes that have `IMAGE` type fills. Downloads them as PNGs (2× scale)
  via the `/images/{fileKey}` endpoint, outputs `assets.json` + `assets/` folder.
- **Structure** — a simplified tree of node IDs, names, types, and bounding boxes,
  output to `figma-structure.json`. Used to cross-reference image labels with positions.

Cleans the `design-system/` output directory on every run (fresh start).

### Step 2 — `organize-assets.js`

Reads the downloaded `assets/` folder and copies files to the parent app's
`public/assets/branding/` with human-readable names.

**How it works:**
- A hardcoded `MAPPING` array maps original node-ID filenames → semantic names + categories.
  The mapping was built by correlating x/y coordinates from `figma-structure.json` with
  product label text nodes to identify which image belongs to which product.
- Categories: `logos`, `products`, `icons`, `rewards`, `graphics`, `misc`
- Also generates `src/theme/assets.ts` — a TypeScript `const` object keyed by camelCase
  asset names for type-safe imports in the frontend.

---

## Environment Variables

| Variable        | Purpose                                         |
|-----------------|-------------------------------------------------|
| `FIGMA_TOKEN`   | Personal access token from Figma account settings |
| `FIGMA_FILE_KEY` | The alphanumeric ID in the Figma file URL      |

These live in `.env` and are loaded by `dotenv`. `.env` is in `.gitignore`.

---

## Current Hardcoded Values

- `TARGET_NODE_ID = "57:14775"` — the specific Figma frame being extracted. This must be
  updated when targeting a different file or frame.
- The `MAPPING` array in `organize-assets.js` is fully hardcoded to the current Figma file's
  node IDs and product names. When a new file is extracted, a new mapping must be built by
  inspecting `assets.json` + `figma-structure.json`.

---

## Running the Scripts

```bash
# Step 1 — Extract from Figma
node extract-figma.js

# Step 2 — Organize extracted assets into the parent app
node organize-assets.js
```

Dependencies: `axios`, `dotenv` (install via `npm install`).

---

## Output Formats

### `colors.json`
```json
[{ "hex": "#3F11A2", "r": 63, "g": 17, "b": 162, "a": 1, "occurrences": 42 }]
```
Sorted by occurrence count (descending).

### `fonts.json`
```json
[{
  "fontFamily": "DM Sans",
  "fontWeight": 700,
  "fontSize": 24,
  "lineHeightPx": 32,
  "lineHeightPercent": 133.33,
  "letterSpacing": 0,
  "textCase": "UPPER",
  "textDecoration": null,
  "italic": false
}]
```
Sorted alphabetically by font family.

### `assets.json`
```json
[{ "nodeId": "94:17802", "filename": "94_17802.png", "url": "https://..." }]
```

### `asset-report.json`
```json
[{
  "original": "94_17802.png",
  "renamed": "gordons-gin-750ml.png",
  "category": "products",
  "nodeId": "94:17802",
  "nodeName": "image 7 — GORDON'S GIN 750ML BOTTLE",
  "destPath": "/assets/branding/products/gordons-gin-750ml.png"
}]
```

---

## Planned Future Features

### 1. Generalized Extraction (remove hardcoded node/mapping)
- Accept `TARGET_NODE_ID` as a CLI arg or env var
- Auto-generate the asset mapping by parsing Figma structure labels instead of hardcoding

### 2. ZIP Export
- After extraction + organization, compress `design-system/` (or a curated subset) into a
  `.zip` file
- The ZIP should contain: `colors.json`, `fonts.json`, `assets/` (renamed), `asset-report.json`

### 3. Web UI
- A simple frontend where the user inputs `FIGMA_TOKEN` and `FILE_KEY`
- On submit: triggers the extraction pipeline via a backend (Node/Express or similar)
- Shows live progress (SSE or polling)
- On completion: automatically triggers ZIP download in the browser

### 4. Design Token Generation
- Transform `colors.json` and `fonts.json` into CSS custom properties or W3C design tokens
  format (`tokens.json`) for direct consumption by design systems

---

## Key Decisions & Constraints

- `organize-assets.js` depends on the parent directory being a specific frontend project.
  When making this a standalone tool, the destination paths must be configurable.
- The MAPPING in `organize-assets.js` encodes spatial reasoning (matching images to labels
  by x-coordinate proximity) that was done manually. Automating this requires parsing the
  `figma-structure.json` tree to find text siblings near image nodes.
- `extract-figma.js` destroys and recreates `design-system/` on every run — this is
  intentional to avoid stale data.
