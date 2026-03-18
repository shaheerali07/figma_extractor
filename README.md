# Figma Extractor

A Node.js tool that pulls design data from any Figma file and produces structured,
ready-to-use artifacts: colour palettes, typography tokens, and image assets — all
packaged into a single `design-tokens.zip` for hand-off or theme integration.

---

## Features

- **Colors** — every solid fill, stroke, and background colour, deduplicated and sorted by frequency
- **Fonts** — every text style (family, weight, size, line-height, letter-spacing, case)
- **Images** — all IMAGE-fill nodes downloaded as 2× PNGs
- **Auto-organisation** — assets categorised into `products / rewards / graphics / logos / icons / misc`
- **ZIP export** — one clean archive ready for delivery
- **Web UI** — browser form; no CLI knowledge required

---

## Quick Start

### 1. Install

```bash
npm install
```

### 2. Get your Figma credentials

| What | Where to find it |
|------|-----------------|
| **Personal Access Token** | Figma → avatar → Settings → Security → Personal access tokens |
| **File Key** | The alphanumeric segment in the file URL: `figma.com/design/FILE_KEY/…` |
| **Node ID** | Right-click a frame → Copy link, then read `node-id=X-Y` from the URL (enter as `X:Y`) |

### 3. Run via Web UI (recommended)

```bash
npm run server
# open http://localhost:3000
```

Paste your token and file key into the form, click **Run Pipeline**, watch live
progress, then click **Download design-tokens.zip**.

### 4. Run via CLI

```bash
# All three steps in one command
node pipeline.js [NODE_ID]

# Or run steps individually
node extract-figma.js   # Step 1 — fetch & download from Figma
node auto-organize.js   # Step 2 — rename & categorise assets
node zip-output.js      # Step 3 — create design-tokens.zip
```

For CLI use, create a `.env` file first:

```
FIGMA_TOKEN=your_personal_access_token
FIGMA_FILE_KEY=your_file_key
```

---

## Output

After a successful run:

```
design-system/
├── colors.json             # All colours (hex, rgb, alpha, occurrence count)
├── fonts.json              # All font styles
├── assets.json             # Raw image node list
├── figma-structure.json    # Flattened node tree
└── organized/
    ├── colors.json
    ├── fonts.json
    ├── asset-manifest.json
    ├── products/
    ├── rewards/
    ├── graphics/
    ├── logos/
    ├── icons/
    └── misc/

design-tokens.zip           # Everything above, zipped for delivery
```

---

## Project Structure

```
figma-extractor/
├── extract-figma.js    # Step 1 — Figma API fetch, traverse, download
├── auto-organize.js    # Step 2 — auto-name & categorise assets
├── zip-output.js       # Step 3 — ZIP the organised output
├── pipeline.js         # Orchestrates all 3 steps (CLI entry point)
├── server.js           # Express server + SSE for the Web UI
├── public/
│   └── index.html      # Browser UI
├── resources/          # Documentation
└── .env                # Credentials (never committed)
```

---

## Figma API Rate Limits

The `/images` render endpoint is **Tier 1** — Figma's most restricted:

| Seat type | Quota |
|-----------|-------|
| Viewer / Collaborator | 6 calls **per month** |
| Dev / Full (Starter) | 10 calls / minute |
| Dev / Full (Professional+) | 15–20 calls / minute |

The tool retries automatically on 429 with exponential backoff and skips
re-downloading images that already exist on disk to preserve quota across runs.

---

## Scripts

| Command | What it does |
|---------|-------------|
| `npm run server` | Start the Web UI at `http://localhost:3000` |
| `npm run pipeline` | Run the full CLI pipeline |
| `npm run extract` | Step 1 only |
| `npm run organize` | Step 2 only |
| `npm run zip` | Step 3 only |

---

## Resources

- [`resources/user-guide.md`](resources/user-guide.md) — end-user guide (sharable with clients)
- [`resources/dev-figma-api-training.md`](resources/dev-figma-api-training.md) — developer training: Figma API for design-to-code
