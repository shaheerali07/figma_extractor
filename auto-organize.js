/**
 * auto-organize.js
 *
 * Reads design-system/assets.json (which includes nodeName) and organizes
 * assets into design-system/organized/{category}/ with human-readable names.
 * Also copies colors.json and fonts.json and generates asset-manifest.json.
 *
 * Does NOT depend on a hardcoded MAPPING or any external project path.
 */

const fs   = require("fs");
const path = require("path");

const DS_DIR       = path.join(__dirname, "design-system");
const ORGANIZED    = path.join(DS_DIR, "organized");
const CATEGORIES   = ["products", "rewards", "graphics", "logos", "icons", "misc"];

// ─── Name → slug ─────────────────────────────────────────────────────────────

function toSlug(name) {
  // "image 7 — GORDON'S GIN 750ML BOTTLE"  →  "gordons-gin-750ml-bottle"
  // "Untitled design (3) 1 — CARLING BLACK LABEL 6X PACK"  →  "carling-black-label-6x-pack"
  const cleaned = name
    .replace(/^(image|untitled design[^—\-]*)\s*\d*\s*[—\-]\s*/i, "")
    .replace(/['']/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return cleaned || "asset";
}

// ─── Categorization ──────────────────────────────────────────────────────────

function categorize(nodeName, nodeId) {
  const n = nodeName.toLowerCase();
  const id = nodeId.toLowerCase();

  if (/\blogo\b|\bbrand\b/.test(n)) return "logos";
  if (/\bicon\b/.test(n)) return "icons";
  if (/\breward\b|\bscanner\b|\bpos\b|\bdj\b|\buniform\b/.test(n)) return "rewards";
  if (/\bheader\b|\bbackground\b|\bbanner\b/.test(n)) return "graphics";
  // basket-item / MD component instances (IDs starting with I59: or names containing MD/basket)
  if (/^i59[_:]/.test(id) || /\bmd\b|\bbasket[\s-]?item\b/.test(n)) return "products";
  // Drink products by common name keywords
  if (/bottle|6x|pack|single|gin|cognac|whiskey|lager|lite|fruit|savanna|hunter|carling|castle|brutal|gordon|hennessy|grant/.test(n)) return "products";
  if (/\bheader\b/.test(n)) return "graphics";

  return "misc";
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function ensureDirs() {
  if (!fs.existsSync(ORGANIZED)) fs.mkdirSync(ORGANIZED, { recursive: true });
  for (const cat of CATEGORIES) {
    const dir = path.join(ORGANIZED, cat);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const assetsJsonPath = path.join(DS_DIR, "assets.json");
  if (!fs.existsSync(assetsJsonPath)) {
    throw new Error("assets.json not found. Extraction may have failed — check your token and file key.");
  }

  const assets = JSON.parse(fs.readFileSync(assetsJsonPath, "utf8"));
  ensureDirs();

  // Track slugs per category to de-duplicate
  const slugCounts = {}; // "category/slug" → count

  const manifest = [];

  console.log("Auto-organizing assets...\n");

  for (const asset of assets) {
    if (!asset.filename) continue; // skip failed downloads

    const category = categorize(asset.nodeName || "", asset.nodeId || "");
    const baseSlug = toSlug(asset.nodeName || asset.nodeId);

    const key = `${category}/${baseSlug}`;
    slugCounts[key] = (slugCounts[key] || 0) + 1;
    const count = slugCounts[key];
    const slug = count === 1 ? baseSlug : `${baseSlug}-${count}`;
    const renamed = `${slug}.png`;

    const srcPath  = path.join(DS_DIR, "assets", asset.filename);
    const destPath = path.join(ORGANIZED, category, renamed);

    if (!fs.existsSync(srcPath)) {
      console.warn(`  [SKIP] Source not found: ${asset.filename}`);
      continue;
    }

    fs.copyFileSync(srcPath, destPath);
    console.log(`  [${category.padEnd(8)}] ${asset.filename.padEnd(50)} → ${renamed}`);

    manifest.push({
      original : asset.filename,
      renamed,
      category,
      nodeId   : asset.nodeId,
      nodeName : asset.nodeName,
      destPath : `/assets/branding/${category}/${renamed}`,
    });
  }

  // ── Copy colors.json and fonts.json ────────────────────────────────────
  for (const file of ["colors.json", "fonts.json"]) {
    const src = path.join(DS_DIR, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(ORGANIZED, file));
    }
  }

  // ── Write asset-manifest.json ───────────────────────────────────────────
  fs.writeFileSync(
    path.join(ORGANIZED, "asset-manifest.json"),
    JSON.stringify(manifest, null, 2)
  );

  // ── Summary ────────────────────────────────────────────────────────────
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  for (const e of manifest) counts[e.category] = (counts[e.category] || 0) + 1;

  console.log("\n──────────────────────────────────────");
  console.log("Auto-organize complete\n");
  for (const cat of CATEGORIES) {
    console.log(`${cat.padEnd(10)}: ${counts[cat]}`);
  }
  console.log("──────────────────────────────────────");
  console.log(`Total assets organized: ${manifest.length}`);
  console.log(`\nOutput: ${ORGANIZED}`);
}

if (require.main === module) main().catch((err) => { console.error(err.message); process.exit(1); });
module.exports = { main };
