/**
 * organize-assets.js
 *
 * Classifies, renames, and copies Figma-extracted images into a clean
 * public/assets/branding/ structure, then generates:
 *   - src/theme/assets.ts        (TypeScript manifest)
 *   - design-system/asset-report.json
 */

const fs   = require("fs");
const path = require("path");

// ─── Paths ──────────────────────────────────────────────────────────────────

const SRC_ASSETS  = path.join(__dirname, "design-system", "assets");
const PROJECT_ROOT = path.join(__dirname, "..");
const DEST_ROOT   = path.join(PROJECT_ROOT, "public", "assets", "branding");
const THEME_DIR   = path.join(PROJECT_ROOT, "src", "theme");

// ─── Asset mapping ──────────────────────────────────────────────────────────
//
// Built by correlating:
//   1. assets.json  (nodeId → original filename)
//   2. figma-structure.json text labels at matching x-coordinates
//
// Product images (y≈5345) matched to their text labels (y≈5179) by x-proximity.
// Reward images (y≈7300-7500) matched to reward text labels (y≈8160).
// Basket / MD items are component-instance image overrides used in the
// simulation UI (13 items + 1 header graphic).
// ────────────────────────────────────────────────────────────────────────────

const MAPPING = [
  // ── Basket UI item images (MD component instances) ──────────────────────
  {
    original : "I59_15548_17442_6774_2367_28169_2668_25441.png",
    renamed  : "basket-item-01.png",
    category : "products",
    nodeId   : "I59:15548;17442:6774;2367:28169;2668:25441",
    nodeName : "MD",
  },
  {
    original : "I59_15549_17442_6802_2367_28169_2668_25441.png",
    renamed  : "basket-item-02.png",
    category : "products",
    nodeId   : "I59:15549;17442:6802;2367:28169;2668:25441",
    nodeName : "MD",
  },
  {
    original : "I59_15550_17442_6924_2367_28169_2668_25441.png",
    renamed  : "basket-item-03.png",
    category : "products",
    nodeId   : "I59:15550;17442:6924;2367:28169;2668:25441",
    nodeName : "MD",
  },
  {
    original : "I59_15551_17442_7419_2367_28169_2668_25441.png",
    renamed  : "basket-item-04.png",
    category : "products",
    nodeId   : "I59:15551;17442:7419;2367:28169;2668:25441",
    nodeName : "MD",
  },
  {
    original : "I59_15552_17442_7055_2367_28169_2668_25441.png",
    renamed  : "basket-item-05.png",
    category : "products",
    nodeId   : "I59:15552;17442:7055;2367:28169;2668:25441",
    nodeName : "MD",
  },
  {
    original : "I59_15554_17442_7441_2367_28169_2668_25441.png",
    renamed  : "basket-item-06.png",
    category : "products",
    nodeId   : "I59:15554;17442:7441;2367:28169;2668:25441",
    nodeName : "MD",
  },
  {
    original : "I59_15555_17442_6896_2367_28169_2668_25441.png",
    renamed  : "basket-item-07.png",
    category : "products",
    nodeId   : "I59:15555;17442:6896;2367:28169;2668:25441",
    nodeName : "MD",
  },
  {
    original : "I59_15556_17442_6982_2367_28169_2668_25441.png",
    renamed  : "basket-item-08.png",
    category : "products",
    nodeId   : "I59:15556;17442:6982;2367:28169;2668:25441",
    nodeName : "MD",
  },
  {
    original : "I59_15557_17442_6829_2367_28169_2668_25441.png",
    renamed  : "basket-item-09.png",
    category : "products",
    nodeId   : "I59:15557;17442:6829;2367:28169;2668:25441",
    nodeName : "MD",
  },
  {
    original : "I59_15558_17442_6857_2367_28169_2668_25441.png",
    renamed  : "basket-item-10.png",
    category : "products",
    nodeId   : "I59:15558;17442:6857;2367:28169;2668:25441",
    nodeName : "MD",
  },
  {
    original : "I59_15572_17442_7235_2367_28169_2668_25441.png",
    renamed  : "basket-item-11.png",
    category : "products",
    nodeId   : "I59:15572;17442:7235;2367:28169;2668:25441",
    nodeName : "MD",
  },
  {
    original : "I59_15572_17442_7246.png",
    renamed  : "basket-item-12.png",
    category : "products",
    nodeId   : "I59:15572;17442:7246",
    nodeName : "MD",
  },
  {
    original : "I59_15573_17442_8550_2367_28169_2668_25441.png",
    renamed  : "basket-item-13.png",
    category : "products",
    nodeId   : "I59:15573;17442:8550;2367:28169;2668:25441",
    nodeName : "MD",
  },

  // ── Header graphic ────────────────────────────────────────────────────────
  {
    original : "I59_15562_2367_28169_2668_25441.png",
    renamed  : "header.png",
    category : "graphics",
    nodeId   : "I59:15562;2367:28169;2668:25441",
    nodeName : "Header",
  },

  // ── Drink products (matched by x-coordinate proximity to product labels) ──
  {
    // Label "CARLING BLACK LABEL SINGLE BOTTLE" x=64  | Image x=-180
    original : "80_24740.png",
    renamed  : "carling-black-label-single.png",
    category : "products",
    nodeId   : "80:24740",
    nodeName : "image 1 — CARLING BLACK LABEL SINGLE BOTTLE",
  },
  {
    // Label "CARLING BLACK LABEL 6X PACK" x=799  | Image x=532
    original : "85_24744.png",
    renamed  : "carling-black-label-6pack.png",
    category : "products",
    nodeId   : "85:24744",
    nodeName : "Untitled design (3) 1 — CARLING BLACK LABEL 6X PACK",
  },
  {
    // Label "CASTLE LITE SINGLE BOTTLE" x=1838  | Image x=1541
    original : "86_24752.png",
    renamed  : "castle-lite-single.png",
    category : "products",
    nodeId   : "86:24752",
    nodeName : "Untitled design (4) 1 — CASTLE LITE SINGLE BOTTLE",
  },
  {
    // Label "CASTLE LITE 6X PACK" x=2509  | Image x=2308
    original : "85_24750.png",
    renamed  : "castle-lite-6pack.png",
    category : "products",
    nodeId   : "85:24750",
    nodeName : "image 2 — CASTLE LITE 6X PACK",
  },
  {
    // Label "BRUTAL FRUIT SINGLE BOTTLE" x=3612  | Image x=3302
    original : "88_17750.png",
    renamed  : "brutal-fruit-single.png",
    category : "products",
    nodeId   : "88:17750",
    nodeName : "Untitled design (5) 1 — BRUTAL FRUIT SINGLE BOTTLE",
  },
  {
    // Label "BRUTAL FRUIT 6X PACK" x=4283  | Image x=4065
    original : "86_24786.png",
    renamed  : "brutal-fruit-6pack.png",
    category : "products",
    nodeId   : "86:24786",
    nodeName : "image 3 — BRUTAL FRUIT 6X PACK",
  },
  {
    // Label "CASTLE LAGER SINGLE BOTTLE" x=5453  | Image x=5137
    original : "91_17768.png",
    renamed  : "castle-lager-single.png",
    category : "products",
    nodeId   : "91:17768",
    nodeName : "Untitled design (6) 1 — CASTLE LAGER SINGLE BOTTLE",
  },
  {
    // Label "CASTLE LAGER 6X PACK" x=6124  | Image x=5891
    original : "91_17773.png",
    renamed  : "castle-lager-6pack.png",
    category : "products",
    nodeId   : "91:17773",
    nodeName : "image 4 — CASTLE LAGER 6X PACK",
  },
  {
    // Label "SAVANNA SINGLE BOTTLE" x=7294  | Image x=7028
    original : "91_17779.png",
    renamed  : "savanna-single.png",
    category : "products",
    nodeId   : "91:17779",
    nodeName : "image 5 — SAVANNA SINGLE BOTTLE",
  },
  {
    // Label "SAVANNA 6X PACK" x=8019  | Image x=7769
    original : "91_17785.png",
    renamed  : "savanna-6pack.png",
    category : "products",
    nodeId   : "91:17785",
    nodeName : "image 6 — SAVANNA 6X PACK",
  },
  {
    // Label "HUNTER'S DRY SINGLE BOTTLE" x=9189  | Image x=8870
    original : "94_17793.png",
    renamed  : "hunters-dry-single.png",
    category : "products",
    nodeId   : "94:17793",
    nodeName : "Untitled design (8) 1 — HUNTER'S DRY SINGLE BOTTLE",
  },
  {
    // Label "HUNTER'S DRY 6X PACK" x=9914  | Image x=9598
    original : "94_17794.png",
    renamed  : "hunters-dry-6pack.png",
    category : "products",
    nodeId   : "94:17794",
    nodeName : "Untitled design (7) 1 — HUNTER'S DRY 6X PACK",
  },
  {
    // Label "GORDON'S GIN 750ML BOTTLE" x=11171  | Image x=11154
    original : "94_17802.png",
    renamed  : "gordons-gin-750ml.png",
    category : "products",
    nodeId   : "94:17802",
    nodeName : "image 7 — GORDON'S GIN 750ML BOTTLE",
  },
  {
    // Label "HENNESSY COGNAC 1L BOTTLE" x=12150  | Image x=12007
    original : "96_17814.png",
    renamed  : "hennessy-cognac-1l.png",
    category : "products",
    nodeId   : "96:17814",
    nodeName : "image 8 — HENNESSY COGNAC 1L BOTTLE",
  },
  {
    // Label "GRANT'S WHISKEY 750ML BOTTLE" x=13039  | Image x=12701
    original : "96_17818.png",
    renamed  : "grants-whiskey-750ml.png",
    category : "products",
    nodeId   : "96:17818",
    nodeName : "Untitled design 1 — GRANT'S WHISKEY 750ML BOTTLE",
  },

  // ── Reward images (y≈7300-7500, matched to reward text labels y≈8160) ────
  {
    // Near "BARCODE SCANNER OR CUSTOMISED STAFF UNIFORMS" x=206 | x=293
    original : "99_17838.png",
    renamed  : "reward-barcode-scanner.png",
    category : "rewards",
    nodeId   : "99:17838",
    nodeName : "YOUR BUSINESS 1 — BARCODE SCANNER OR CUSTOMISED STAFF UNIFORMS",
  },
  {
    // Near "BARCODE SCANNER" x=206 | small overlay image x=81
    original : "96_17837.png",
    renamed  : "reward-barcode-scanner-alt.png",
    category : "rewards",
    nodeId   : "96:17837",
    nodeName : "Untitled design 2 — BARCODE SCANNER (alt)",
  },
  {
    // Near "POS SYSTEM" x=1490 | x=1373
    original : "96_17825.png",
    renamed  : "reward-pos-system.png",
    category : "rewards",
    nodeId   : "96:17825",
    nodeName : "260309 Thrive POS 1 — POS SYSTEM",
  },
  {
    // Near "DJ RESIDENCY" x=2915 | x=2951
    original : "96_17833.png",
    renamed  : "reward-dj-residency.png",
    category : "rewards",
    nodeId   : "96:17833",
    nodeName : "image 10 — DJ RESIDENCY (1x weekend)",
  },
  {
    // Near "DJ RESIDENCY" x=2915 | x=3220 (secondary DJ image)
    original : "96_17832.png",
    renamed  : "reward-dj-residency-alt.png",
    category : "rewards",
    nodeId   : "96:17832",
    nodeName : "image 9 — DJ RESIDENCY alt",
  },
];

// ─── Categories present in the mapping ─────────────────────────────────────

const CATEGORIES = ["logos", "products", "icons", "rewards", "graphics", "misc"];

// ─── Helpers ────────────────────────────────────────────────────────────────

function ensureDirs() {
  if (!fs.existsSync(THEME_DIR)) fs.mkdirSync(THEME_DIR, { recursive: true });
  for (const cat of CATEGORIES) {
    const dir = path.join(DEST_ROOT, cat);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }
}

function copyAsset(entry) {
  const src  = path.join(SRC_ASSETS, entry.original);
  const dest = path.join(DEST_ROOT, entry.category, entry.renamed);

  if (!fs.existsSync(src)) {
    console.warn(`  [SKIP] Source not found: ${entry.original}`);
    return false;
  }
  fs.copyFileSync(src, dest);
  return true;
}

// ─── TypeScript manifest builder ─────────────────────────────────────────────

function buildAssetsTs(report) {
  const byCategory = {};
  for (const entry of report) {
    if (!byCategory[entry.category]) byCategory[entry.category] = [];
    byCategory[entry.category].push(entry);
  }

  // Build a camelCase key from the renamed filename
  function toKey(filename) {
    return filename
      .replace(/\.png$/, "")
      .replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
  }

  const lines = [
    "// Auto-generated by organize-assets.js — do not edit manually",
    "// Re-run: node figma-extractor/organize-assets.js",
    "",
    "export const assets = {",
  ];

  for (const [cat, entries] of Object.entries(byCategory)) {
    lines.push(`  ${cat}: {`);
    for (const e of entries) {
      const key = toKey(e.renamed);
      lines.push(`    ${key}: "/assets/branding/${cat}/${e.renamed}",`);
    }
    lines.push("  },");
  }

  lines.push("} as const;");
  lines.push("");
  lines.push("export type AssetKey = keyof typeof assets;");
  lines.push("");

  return lines.join("\n");
}

// ─── Main ────────────────────────────────────────────────────────────────────

function main() {
  ensureDirs();

  const report  = [];
  const counts  = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));

  console.log("Organizing Figma assets...\n");

  for (const entry of MAPPING) {
    const ok = copyAsset(entry);
    if (ok) {
      counts[entry.category] = (counts[entry.category] || 0) + 1;
      report.push({
        original : entry.original,
        renamed  : entry.renamed,
        category : entry.category,
        nodeId   : entry.nodeId,
        nodeName : entry.nodeName,
        destPath : `/assets/branding/${entry.category}/${entry.renamed}`,
      });
      console.log(`  [${entry.category.padEnd(8)}] ${entry.original.padEnd(58)} → ${entry.renamed}`);
    }
  }

  // ── asset-report.json ────────────────────────────────────────────────────
  const reportPath = path.join(__dirname, "design-system", "asset-report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  // ── src/theme/assets.ts ──────────────────────────────────────────────────
  const tsPath = path.join(THEME_DIR, "assets.ts");
  fs.writeFileSync(tsPath, buildAssetsTs(report));

  // ── Summary ──────────────────────────────────────────────────────────────
  const total = report.length;
  console.log("\n──────────────────────────────────────");
  console.log("Asset restructuring complete\n");
  console.log(`Logos:    ${counts.logos}`);
  console.log(`Products: ${counts.products}`);
  console.log(`Icons:    ${counts.icons}`);
  console.log(`Rewards:  ${counts.rewards}`);
  console.log(`Graphics: ${counts.graphics}`);
  console.log(`Misc:     ${counts.misc}`);
  console.log("──────────────────────────────────────");
  console.log(`Total assets processed: ${total}`);
  console.log("\nOutputs:");
  console.log(`  public/assets/branding/   (copied + renamed images)`);
  console.log(`  src/theme/assets.ts        (TypeScript manifest)`);
  console.log(`  design-system/asset-report.json`);
}

main();
