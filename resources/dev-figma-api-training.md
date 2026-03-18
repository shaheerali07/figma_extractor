# Figma API for Design-to-Code — Developer Training

**Document type:** Internal developer training
**Audience:** Frontend and full-stack developers
**Goal:** Understand how to use the Figma REST API to extract design data programmatically
and translate it into production code — without relying on MCP or Figma plugins

---

## Table of Contents

1. [Why Figma API Instead of MCP?](#1-why-figma-api-instead-of-mcp)
2. [Figma API Fundamentals](#2-figma-api-fundamentals)
3. [Authentication](#3-authentication)
4. [Core Endpoints You Will Use](#4-core-endpoints-you-will-use)
5. [Understanding the Figma Document Tree](#5-understanding-the-figma-document-tree)
6. [Extracting Colors](#6-extracting-colors)
7. [Extracting Typography](#7-extracting-typography)
8. [Extracting Images and Assets](#8-extracting-images-and-assets)
9. [Rate Limits — What Every Developer Must Know](#9-rate-limits--what-every-developer-must-know)
10. [Translating Tokens to Code](#10-translating-tokens-to-code)
11. [How This Codebase Uses the API](#11-how-this-codebase-uses-the-api)
12. [Practical Exercises](#12-practical-exercises)
13. [Reference](#13-reference)

---

## 1. Why Figma API Instead of MCP?

**MCP (Model Context Protocol)** lets an AI assistant talk to Figma directly inside
a design tool. It is useful for isolated, interactive design questions but has hard
limits for engineering workflows:

| | Figma API | MCP |
|--|-----------|-----|
| Automation | Full — scriptable, CI/CD-able | None — requires manual prompting |
| Batch processing | Yes — all nodes in one traversal | No — one interaction at a time |
| Output format | You control it entirely | Depends on the AI's interpretation |
| Rate limits | Known, documented, manageable | Hidden inside the MCP layer |
| Reproducibility | Identical output every run | Non-deterministic |
| Integration | Direct — pipe into your theme system | Requires copy-paste or plugin |

**When to use Figma API:** Anytime you need to extract design data programmatically,
generate code artifacts (CSS variables, TypeScript constants, asset manifests), or
automate the handoff between design and development.

**When MCP is fine:** Quick one-off questions about a design, or exploration inside
the Figma desktop app.

---

## 2. Figma API Fundamentals

The Figma REST API base URL is:
```
https://api.figma.com/v1
```

Every Figma file has two identifiers you will use constantly:

```
https://www.figma.com/design/FILE_KEY/File-Name?node-id=NODE_ID
                             ^^^^^^^^                   ^^^^^^^
```

| Identifier | Format | Example |
|------------|--------|---------|
| **File Key** | Alphanumeric string | `HQ46r0Je1jjgEXXisg2uzm` |
| **Node ID** | Two numbers separated by `:` (URL uses `-`) | `16:8` (URL: `16-8`) |

> Always convert the URL node ID format: replace `-` with `:` before passing to the API.

---

## 3. Authentication

All API calls require your **Personal Access Token** in a header:

```http
X-Figma-Token: your_token_here
```

In Node.js with axios:
```js
const API = axios.create({
  baseURL: "https://api.figma.com/v1",
  headers: { "X-Figma-Token": process.env.FIGMA_TOKEN },
});
```

**Personal Access Token vs OAuth:**

- **PAT** — simplest, good for personal tools and internal scripts. Rate limits are
  shared across all tools using the same token.
- **OAuth** — required for apps used by multiple accounts. Each user authenticates
  independently and gets their own rate limit budget.

---

## 4. Core Endpoints You Will Use

### GET /files/:fileKey

Returns the entire file tree — every page, frame, layer, and their properties.

```
GET /files/HQ46r0Je1jjgEXXisg2uzm
```

Use this for small files. For large files it can be slow and return MB of JSON.

### GET /files/:fileKey/nodes?ids=NODE_ID

Returns only the subtree rooted at the given node(s). This is the efficient approach —
only fetch the frame you actually need.

```
GET /files/HQ46r0Je1jjgEXXisg2uzm/nodes?ids=16%3A8
```

Response shape:
```json
{
  "name": "My Figma File",
  "lastModified": "2024-01-15T10:30:00Z",
  "version": "1234567890",
  "nodes": {
    "16:8": {
      "document": { /* the node tree starts here */ },
      "components": {},
      "styles": {}
    }
  }
}
```

### GET /images/:fileKey?ids=NODE_ID,NODE_ID&format=png&scale=2

Renders one or more nodes as images and returns temporary CDN URLs (expire after ~1 hour).

```
GET /images/HQ46r0Je1jjgEXXisg2uzm?ids=94%3A17802%2C96%3A17814&format=png&scale=2
```

Response:
```json
{
  "images": {
    "94:17802": "https://figma-alpha-api.s3.us-west-2.amazonaws.com/...",
    "96:17814": "https://figma-alpha-api.s3.us-west-2.amazonaws.com/..."
  }
}
```

> This is a **Tier 1** endpoint — the most rate-limited. See section 9.

### GET /files/:fileKey/styles

Returns named styles (colour styles, text styles) defined in the file.

---

## 5. Understanding the Figma Document Tree

Every Figma file is a tree of **nodes**. Each node has a `type` and can have `children`.

```
DOCUMENT
└── CANVAS (Page)
    ├── FRAME (Top-level frame / artboard)
    │   ├── GROUP
    │   │   ├── RECTANGLE  ← has fills, strokes
    │   │   ├── TEXT       ← has style (font data)
    │   │   └── VECTOR
    │   └── INSTANCE       ← component instance
    └── FRAME
```

**Node types you will encounter:**

| Type | What it is |
|------|-----------|
| `DOCUMENT` | Root of the file |
| `CANVAS` | A page |
| `FRAME` | Artboard or layout frame |
| `GROUP` | Logical grouping |
| `COMPONENT` | Component definition |
| `INSTANCE` | Component usage |
| `RECTANGLE` / `ELLIPSE` / `VECTOR` | Shape nodes |
| `TEXT` | Text layer |
| `BOOLEAN_OPERATION` | Combined shapes |
| `SECTION` | Figma section container |

**Traversal pattern — the core of extraction:**

```js
function traverse(node, callback) {
  callback(node);
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      traverse(child, callback);
    }
  }
}

traverse(rootNode, (node) => {
  // inspect every node in the tree
  console.log(node.type, node.name);
});
```

---

## 6. Extracting Colors

Colors live in three places on every node:

1. `node.fills` — array of paint objects (background fills)
2. `node.strokes` — array of paint objects (borders)
3. `node.backgroundColor` — frame-level background (only on FRAME/CANVAS)

**Paint object structure:**

```json
{
  "type": "SOLID",
  "color": { "r": 0.247, "g": 0.067, "b": 0.635, "a": 1.0 },
  "opacity": 1.0,
  "visible": true
}
```

> Figma stores colors as **floats 0–1**, not 0–255. Convert with `Math.round(r * 255)`.

**Extraction function:**

```js
function extractColors(paints, colorMap) {
  if (!Array.isArray(paints)) return;
  for (const paint of paints) {
    if (paint.visible === false) continue;
    if (paint.type !== "SOLID") continue;      // skip gradients, images

    const { r, g, b } = paint.color;
    const a = paint.opacity ?? paint.color.a ?? 1;
    const hex = toHex(r, g, b);

    if (colorMap.has(hex)) {
      colorMap.get(hex).occurrences++;
    } else {
      colorMap.set(hex, {
        hex,
        r: Math.round(r * 255),
        g: Math.round(g * 255),
        b: Math.round(b * 255),
        a: parseFloat(a.toFixed(3)),
        occurrences: 1,
      });
    }
  }
}
```

**Gotchas:**
- Always check `paint.visible !== false` — hidden fills are in the array but should be skipped
- `opacity` on the paint overrides `color.a` — use `paint.opacity` first
- Gradient paints (`LINEAR`, `RADIAL`) have a different structure — extract them separately if needed

---

## 7. Extracting Typography

Font data lives on `TEXT` nodes in `node.style`:

```json
{
  "type": "TEXT",
  "style": {
    "fontFamily": "DM Sans",
    "fontWeight": 700,
    "fontSize": 24,
    "lineHeightPx": 32,
    "lineHeightPercent": 133.33,
    "letterSpacing": 0,
    "textCase": "UPPER",
    "textDecoration": "NONE",
    "italic": false
  },
  "styleOverrideTable": {
    "0": { "fontWeight": 400 },
    "1": { "fontFamily": "DM Mono", "fontSize": 14 }
  }
}
```

**`styleOverrideTable`** — a text node can have multiple styles applied to different
character ranges. Each entry in this table is a partial style override. Always extract
from both `node.style` and all entries in `node.styleOverrideTable`.

```js
function extractFont(style, fontMap) {
  if (!style?.fontFamily) return;
  const key = `${style.fontFamily}__${style.fontWeight}__${style.fontSize}`;
  if (!fontMap.has(key)) {
    fontMap.set(key, {
      fontFamily: style.fontFamily,
      fontWeight: style.fontWeight ?? null,
      fontSize:   style.fontSize   ?? null,
      lineHeightPx: style.lineHeightPx ?? null,
      letterSpacing: style.letterSpacing ?? null,
      textCase: style.textCase ?? null,
      italic: style.italic ?? false,
    });
  }
}

// In traversal:
if (node.type === "TEXT") {
  extractFont(node.style, fontMap);
  if (node.styleOverrideTable) {
    Object.values(node.styleOverrideTable).forEach(s => extractFont(s, fontMap));
  }
}
```

---

## 8. Extracting Images and Assets

**Step 1 — Identify image nodes during traversal:**

A node contains an image if its `fills` array has a paint with `type === "IMAGE"`:

```js
const hasImageFill = node.fills?.some(f => f.type === "IMAGE");
if (hasImageFill) {
  imageNodes.push({ id: node.id, name: node.name });
}
```

**Step 2 — Fetch render URLs from the images endpoint:**

Send all node IDs in one request (one request = one rate-limit token):

```js
const ids = imageNodes.map(n => n.id).join(",");
const res = await API.get(
  `/images/${fileKey}?ids=${encodeURIComponent(ids)}&format=png&scale=2`
);
const imageMap = res.data.images; // { "16:8": "https://cdn.figma.com/..." }
```

**Step 3 — Download from the CDN URLs:**

The URLs are temporary S3/CDN links — not Figma API calls, not rate-limited:

```js
const response = await axios.get(cdnUrl, { responseType: "arraybuffer" });
fs.writeFileSync(outputPath, Buffer.from(response.data));
```

**Why the two-step approach?**

The `/images` API call renders the node server-side and returns a CDN URL.
The actual image download bypasses the Figma API entirely (it's just S3).
Only step 2 counts against your rate limit.

---

## 9. Rate Limits — What Every Developer Must Know

Figma's API uses a tiered rate-limit system. The tier is determined by the endpoint.

### Tier classification

| Tier | Endpoints | Limit (Dev/Full, Pro plan) |
|------|-----------|---------------------------|
| **Tier 1** | `GET /images` | 15 requests / minute |
| **Tier 2** | `GET /files/:key/styles`, `GET /files/:key/components` | 50 requests / minute |
| **Tier 3** | `GET /files`, `GET /files/:key/nodes` | 100 requests / minute |

Viewer/Collaborator seats have drastically lower limits — `/images` is effectively
**6 calls per month** for viewers.

### Handling 429 responses

Always implement retry with backoff. Do NOT trust `Retry-After` — Figma sometimes
returns absurdly large values:

```js
async function fetchWithRetry(url, retries = 4, baseDelay = 10000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await API.get(url);
    } catch (err) {
      if (err.response?.status === 429 && attempt < retries) {
        const wait = baseDelay * attempt; // 10s, 20s, 30s
        console.warn(`Rate limited. Waiting ${wait / 1000}s (attempt ${attempt})...`);
        await new Promise(r => setTimeout(r, wait));
        continue;
      }
      throw err;
    }
  }
}
```

### Strategies to stay within limits

1. **Batch all node IDs into one `/images` call** — one call regardless of how many nodes
2. **Cache downloaded images** — skip re-downloading files that already exist on disk
3. **Use Dev/Full seats** for programmatic access — never use Viewer tokens in scripts
4. **Avoid re-running immediately** — wait 60 seconds between full pipeline runs

---

## 10. Translating Tokens to Code

### Colors → CSS custom properties

```js
const css = colors.map(c =>
  `  --color-${c.hex.slice(1).toLowerCase()}: ${c.hex};`
).join("\n");

const output = `:root {\n${css}\n}`;
```

### Colors → Tailwind config

```js
const palette = Object.fromEntries(
  colors.map((c, i) => [`brand-${i + 1}`, c.hex])
);
// { "brand-1": "#3F11A2", "brand-2": "#FFFFFF", ... }
```

### Fonts → CSS @font-face + variables

```js
const vars = fonts.map(f =>
  `  --font-${f.fontFamily.toLowerCase().replace(/\s/g, "-")}-${f.fontWeight}: ${f.fontSize}px/${f.lineHeightPx}px;`
).join("\n");
```

### Assets → TypeScript manifest

```ts
export const assets = {
  products: {
    carlingBlackLabelSingle: "/assets/branding/products/carling-black-label-single.png",
    carlingBlackLabel6pack:  "/assets/branding/products/carling-black-label-6pack.png",
  },
  graphics: {
    header: "/assets/branding/graphics/header.png",
  },
} as const;

export type AssetKey = keyof typeof assets;
```

---

## 11. How This Codebase Uses the API

### File: `extract-figma.js`

| Function | What it does |
|----------|-------------|
| `traverse(node, parent)` | Recursively walks the node tree, calling `extractColors`, `extractFont`, and collecting image node IDs |
| `fetchWithRetry(url)` | Wraps `API.get` with exponential backoff on 429 |
| `fetchAndDownloadAssets(nodes, fileKey, dir)` | Sends all image node IDs in one `/images` call, then downloads each PNG |
| `main(config)` | Orchestrates everything; accepts config object so it can be called from the server or CLI |

### File: `auto-organize.js`

Reads `assets.json` (which now includes `nodeName`) and uses heuristic keyword
matching on node names to assign categories (`products`, `rewards`, `graphics`, etc.)
and generate slug-based filenames.

### File: `server.js`

- Patches `console.log` and `console.warn` during a pipeline run to redirect output
  to SSE so the browser sees live progress
- Restores original console methods in `finally` — critical so the server keeps logging
  after the run completes
- Each pipeline step throws on failure rather than calling `process.exit` so the
  Express process stays alive

---

## 12. Practical Exercises

Work through these to solidify your understanding:

### Exercise 1 — Read a file's metadata
```js
const res = await API.get(`/files/${FILE_KEY}`);
console.log(res.data.name, res.data.lastModified);
```
**Goal:** Confirm authentication works and understand the response shape.

### Exercise 2 — Fetch a specific node
```js
const res = await API.get(`/files/${FILE_KEY}/nodes?ids=${NODE_ID}`);
const node = res.data.nodes[NODE_ID].document;
console.log(node.type, node.name, node.children?.length);
```
**Goal:** Understand the nodes response shape and practice node ID encoding.

### Exercise 3 — Extract all colors from a frame
Write a `traverse` function and collect all unique SOLID fill colors. Sort by
occurrence and print the top 5.

### Exercise 4 — Render one image node
1. Find a node with `type === "IMAGE"` fill in the tree
2. Call `/images/:fileKey?ids=NODE_ID`
3. Download the PNG from the returned URL
4. Verify the file was written to disk

### Exercise 5 — Generate a CSS variables file
Take `colors.json` from a pipeline run and write a script that outputs a
`:root { }` block with one CSS variable per color.

---

## 13. Reference

### Key API endpoints

```
GET  /files/:fileKey                              File metadata + full tree
GET  /files/:fileKey/nodes?ids=A:B,C:D            Subtree for specific nodes
GET  /images/:fileKey?ids=A:B,C:D&format=png      Render image export URLs
GET  /files/:fileKey/styles                       Named styles in the file
GET  /files/:fileKey/components                   Components defined in the file
```

### Node properties quick reference

| Property | Type | What it holds |
|----------|------|--------------|
| `node.id` | string | Unique node ID (`"16:8"`) |
| `node.name` | string | Layer name in Figma |
| `node.type` | string | Node type (`FRAME`, `TEXT`, `RECTANGLE`, etc.) |
| `node.fills` | Paint[] | Fill paints (colors, images, gradients) |
| `node.strokes` | Paint[] | Stroke paints |
| `node.backgroundColor` | Color | Frame background |
| `node.style` | TextStyle | Font data (TEXT nodes only) |
| `node.styleOverrideTable` | object | Per-character style overrides (TEXT nodes only) |
| `node.absoluteBoundingBox` | Rect | `{ x, y, width, height }` in canvas coordinates |
| `node.children` | Node[] | Child nodes |

### Official documentation

- API reference: `https://www.figma.com/developers/api`
- Rate limits: `https://developers.figma.com/docs/rest-api/rate-limits/`
- Node types: `https://www.figma.com/developers/api#node-types`

---

*Document maintained by the development team. Update this document when the
extraction logic or API integration changes.*
