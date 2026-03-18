/**
 * pipeline.js
 *
 * Single entry point for the full extraction pipeline:
 *   1. Extract design data from Figma (extract-figma.js)
 *   2. Auto-organize assets into categories (auto-organize.js)
 *   3. ZIP the organized output (zip-output.js)
 *
 * Usage:
 *   node pipeline.js [TARGET_NODE_ID]
 *
 * The optional TARGET_NODE_ID CLI argument overrides the default node.
 */

require("dotenv").config();
const path = require("path");

const { main: extract  } = require("./extract-figma");
const { main: organize } = require("./auto-organize");
const { createZip }      = require("./zip-output");

async function run() {
  const config = {
    token:   process.env.FIGMA_TOKEN,
    fileKey: process.env.FIGMA_FILE_KEY,
    nodeId:  process.argv[2] || undefined,
  };

  console.log("\n=== Step 1/3: Extracting from Figma ===");
  await extract(config);

  console.log("\n=== Step 2/3: Organizing assets ===");
  await organize();

  console.log("\n=== Step 3/3: Creating ZIP ===");
  const zipPath = path.join(__dirname, "design-tokens.zip");
  const { size } = await createZip(
    path.join(__dirname, "design-system", "organized"),
    zipPath
  );
  console.log(`\nZIP ready: design-tokens.zip (${(size / 1024).toFixed(1)} KB)`);
  console.log("Pipeline complete.");
}

run().catch((err) => {
  console.error("Pipeline failed:", err.message);
  process.exit(1);
});
