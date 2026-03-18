require("dotenv").config();
const axios = require("axios");
const fs = require("fs");
const path = require("path");

// ─── Config ────────────────────────────────────────────────────────────────
const DEFAULT_TARGET_NODE_ID = "57:14775";
const DEFAULT_OUT_DIR = path.join(__dirname, "design-system");

// Initialized in main() so the token can be supplied via config
let API = null;

// ─── Helpers ───────────────────────────────────────────────────────────────

function rgbToHex(r, g, b) {
  const toHex = (v) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbaToHex(r, g, b, a = 1) {
  const hex = rgbToHex(r, g, b);
  if (a === 1) return hex;
  const alphaHex = Math.round(a * 255)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
  return `${hex}${alphaHex}`;
}

// Node types we care about traversing
const TRAVERSE_TYPES = new Set([
  "DOCUMENT",
  "CANVAS",
  "FRAME",
  "GROUP",
  "COMPONENT",
  "COMPONENT_SET",
  "INSTANCE",
  "VECTOR",
  "RECTANGLE",
  "ELLIPSE",
  "POLYGON",
  "STAR",
  "LINE",
  "TEXT",
  "BOOLEAN_OPERATION",
  "SECTION",
]);

// ─── Extraction ────────────────────────────────────────────────────────────

// These are module-level but reset inside main() per-run
let colors = new Map(); // hex → {hex, r, g, b, a, occurrences}
let fonts = new Map();  // key → font style object
let imageNodes = [];    // { id, name } objects for image nodes
let structure = [];     // simplified doc tree

function extractColors(paints) {
  if (!Array.isArray(paints)) return;
  for (const paint of paints) {
    if (paint.visible === false) continue;
    if (paint.type === "SOLID" && paint.color) {
      const { r, g, b } = paint.color;
      const a = paint.opacity !== undefined ? paint.opacity : (paint.color.a ?? 1);
      const hex = rgbaToHex(r, g, b, a);
      if (colors.has(hex)) {
        colors.get(hex).occurrences++;
      } else {
        colors.set(hex, {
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
}

function extractFont(style) {
  if (!style || !style.fontFamily) return;
  const key = `${style.fontFamily}__${style.fontWeight}__${style.fontSize}`;
  if (!fonts.has(key)) {
    fonts.set(key, {
      fontFamily: style.fontFamily,
      fontWeight: style.fontWeight ?? null,
      fontSize: style.fontSize ?? null,
      lineHeightPx: style.lineHeightPx ?? null,
      lineHeightPercent: style.lineHeightPercent ?? null,
      letterSpacing: style.letterSpacing ?? null,
      textCase: style.textCase ?? null,
      textDecoration: style.textDecoration ?? null,
      italic: style.italic ?? false,
    });
  }
}

function buildStructureNode(node) {
  return {
    id: node.id,
    name: node.name,
    type: node.type,
    ...(node.absoluteBoundingBox
      ? {
          bounds: {
            x: Math.round(node.absoluteBoundingBox.x),
            y: Math.round(node.absoluteBoundingBox.y),
            width: Math.round(node.absoluteBoundingBox.width),
            height: Math.round(node.absoluteBoundingBox.height),
          },
        }
      : {}),
    children: [],
  };
}

function traverse(node, parentStructure) {
  if (!node || !TRAVERSE_TYPES.has(node.type)) return;

  const structNode = buildStructureNode(node);
  if (parentStructure) {
    parentStructure.push(structNode);
  }

  // Colors — fills & strokes
  extractColors(node.fills);
  extractColors(node.strokes);

  // Background color (frames/components)
  if (node.backgroundColor) {
    const { r, g, b, a } = node.backgroundColor;
    const hex = rgbaToHex(r, g, b, a ?? 1);
    if (!colors.has(hex)) {
      colors.set(hex, {
        hex,
        r: Math.round(r * 255),
        g: Math.round(g * 255),
        b: Math.round(b * 255),
        a: parseFloat((a ?? 1).toFixed(3)),
        occurrences: 1,
      });
    } else {
      colors.get(hex).occurrences++;
    }
  }

  // Fonts — text nodes
  if (node.type === "TEXT") {
    extractFont(node.style);
    // Also extract from per-character style overrides
    if (node.styleOverrideTable) {
      Object.values(node.styleOverrideTable).forEach(extractFont);
    }
  }

  // Images — only nodes with explicit IMAGE fills
  if (node.fills && Array.isArray(node.fills)) {
    const hasImage = node.fills.some((f) => f.type === "IMAGE");
    if (hasImage) {
      imageNodes.push({ id: node.id, name: node.name });
    }
  }

  // Recurse
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      traverse(child, structNode.children);
    }
  }
}

// ─── Asset downloading ─────────────────────────────────────────────────────

async function downloadImage(url, filepath) {
  const response = await axios.get(url, { responseType: "arraybuffer" });
  fs.writeFileSync(filepath, Buffer.from(response.data));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, retries = 4, baseDelay = 10000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await API.get(url);
    } catch (err) {
      const status = err.response?.status;
      if (status === 429 && attempt < retries) {
        // Use exponential backoff; ignore Retry-After (Figma sometimes returns absurd values)
        const wait = baseDelay * attempt;
        console.warn(`  Rate limited (429). Waiting ${wait / 1000}s before retry ${attempt}/${retries - 1}...`);
        await sleep(wait);
        continue;
      }
      throw err;
    }
  }
}

async function fetchAndDownloadAssets(nodeObjects, fileKey, assetsDir) {
  if (nodeObjects.length === 0) return [];

  // Build a map from nodeId → nodeName for lookup after URL fetch
  const nameMap = Object.fromEntries(nodeObjects.map(({ id, name }) => [id, name]));

  // Send all IDs in one request to minimise Tier-1 API calls.
  // Figma /images is rate-limited per call, not per node ID — fewer calls = fewer 429s.
  const assets = [];
  const ids = nodeObjects.map((n) => n.id).join(",");

  console.log(`  Requesting image URLs for all ${nodeObjects.length} nodes in one call...`);

  let imageMap;
  try {
    const res = await fetchWithRetry(
      `/images/${fileKey}?ids=${encodeURIComponent(ids)}&format=png&scale=2`
    );
    imageMap = res.data.images ?? {};
  } catch (err) {
    const status = err.response?.status;
    const planTier  = err.response?.headers?.["x-figma-plan-tier"]  ?? "unknown";
    const seatType  = err.response?.headers?.["x-figma-rate-limit-type"] ?? "unknown";
    console.warn(`  Image URL fetch failed (${status}). Plan: ${planTier}, Seat: ${seatType}`);
    if (status === 429) {
      console.warn("  Figma Tier-1 rate limit exhausted. Viewer seats get 6 calls/month.");
      console.warn("  Tip: use a Dev/Full seat token, or wait for your quota to reset.");
    }
    return assets;
  }

  for (const [nodeId, url] of Object.entries(imageMap)) {
    if (!url) continue;
    const safeName = nodeId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const filename = `${safeName}.png`;
    const filepath = path.join(assetsDir, filename);
    const nodeName = nameMap[nodeId] ?? "";

    // Skip re-downloading if the file already exists (preserves quota on re-runs)
    if (fs.existsSync(filepath)) {
      process.stdout.write(`  Already exists (skipped): ${filename}\n`);
      assets.push({ nodeId, nodeName, filename, url });
      continue;
    }

    try {
      await downloadImage(url, filepath);
      assets.push({ nodeId, nodeName, filename, url });
      process.stdout.write(`  Downloaded: ${filename}\n`);
    } catch (err) {
      console.warn(`  Failed to download ${nodeId}:`, err.message);
      assets.push({ nodeId, nodeName, filename: null, url, error: err.message });
    }
  }

  return assets;
}

// ─── Main ──────────────────────────────────────────────────────────────────

async function main(config = {}) {
  const token   = config.token   || process.env.FIGMA_TOKEN;
  const fileKey = config.fileKey || process.env.FIGMA_FILE_KEY;
  // Accept both URL format ("16-8") and API format ("16:8")
  const nodeId  = (config.nodeId || DEFAULT_TARGET_NODE_ID).replace(/-/g, ":");
  const outDir  = config.outDir  || DEFAULT_OUT_DIR;
  const assetsDir = path.join(outDir, "assets");

  if (!token || !fileKey) {
    throw new Error("Missing FIGMA_TOKEN or FIGMA_FILE_KEY");
  }

  // Create (or recreate) the API instance for this run
  API = axios.create({
    baseURL: "https://api.figma.com/v1",
    headers: { "X-Figma-Token": token },
  });

  // Reset per-run state
  colors = new Map();
  fonts = new Map();
  imageNodes = [];
  structure.length = 0;

  // Recreate output dir but KEEP the assets/ subfolder so already-downloaded
  // PNGs survive re-runs and don't burn Figma Tier-1 image quota needlessly.
  if (fs.existsSync(outDir)) {
    // Remove only the JSON files, leave assets/ intact
    for (const f of ["colors.json", "fonts.json", "figma-structure.json", "assets.json"]) {
      const fp = path.join(outDir, f);
      if (fs.existsSync(fp)) fs.rmSync(fp);
    }
  }
  [outDir, assetsDir].forEach((d) => {
    if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  });

  console.log("Fetching Figma node...");
  console.log(`Extracting from node: ${nodeId}`);

  let rootNode;
  let fileMeta = {};
  try {
    const res = await fetchWithRetry(`/files/${fileKey}/nodes?ids=${encodeURIComponent(nodeId)}`);
    fileMeta = { name: res.data.name, lastModified: res.data.lastModified, version: res.data.version };
    rootNode = res.data.nodes[nodeId]?.document;
    if (!rootNode) {
      throw new Error(`Node "${nodeId}" not found in the Figma file. Check your File Key and Node ID.`);
    }
  } catch (err) {
    // Re-throw if it's already our own formatted error (e.g. node not found)
    if (!err.response) throw err;
    const msg = err.response?.data?.err ?? err.message;
    throw new Error(`Failed to fetch Figma node: ${msg}`);
  }

  console.log("Traversing document tree...");

  // Traverse only the target subtree
  traverse(rootNode, structure);

  // ── Save figma-structure.json ──────────────────────────────────────────
  fs.writeFileSync(
    path.join(outDir, "figma-structure.json"),
    JSON.stringify(
      {
        ...fileMeta,
        targetNodeId: nodeId,
        structure,
      },
      null,
      2
    )
  );

  // ── Save colors.json ───────────────────────────────────────────────────
  const colorList = Array.from(colors.values()).sort(
    (a, b) => b.occurrences - a.occurrences
  );
  fs.writeFileSync(
    path.join(outDir, "colors.json"),
    JSON.stringify(colorList, null, 2)
  );

  // ── Save fonts.json ────────────────────────────────────────────────────
  const fontList = Array.from(fonts.values()).sort((a, b) =>
    a.fontFamily.localeCompare(b.fontFamily)
  );
  fs.writeFileSync(
    path.join(outDir, "fonts.json"),
    JSON.stringify(fontList, null, 2)
  );

  // ── Fetch & download assets ────────────────────────────────────────────
  console.log(`\nFound ${imageNodes.length} image node(s). Downloading...`);
  // Deduplicate by id
  const seen = new Set();
  const dedupedNodes = imageNodes.filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const assetList = await fetchAndDownloadAssets(dedupedNodes, fileKey, assetsDir);

  fs.writeFileSync(
    path.join(outDir, "assets.json"),
    JSON.stringify(assetList, null, 2)
  );

  // ── Summary ────────────────────────────────────────────────────────────
  console.log("\n─────────────────────────────");
  console.log("Extraction complete");
  console.log(`Total colors found: ${colorList.length}`);
  console.log(`Total fonts found:  ${fontList.length}`);
  console.log(`Total assets found: ${assetList.length}`);
  console.log("─────────────────────────────");
  console.log(`Output: ${outDir}`);
}

if (require.main === module) main().catch((err) => { console.error(err.message); process.exit(1); });
module.exports = { main };
