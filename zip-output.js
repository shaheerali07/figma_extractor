/**
 * zip-output.js
 *
 * ZIPs the design-system/organized/ directory into design-tokens.zip.
 *
 * ZIP internal structure:
 *   design-tokens/
 *   ├── colors.json
 *   ├── fonts.json
 *   ├── asset-manifest.json
 *   └── assets/
 *       ├── products/
 *       ├── rewards/
 *       ├── graphics/
 *       ├── logos/
 *       ├── icons/
 *       └── misc/
 */

const fs       = require("fs");
const path     = require("path");
const archiver = require("archiver");

const CATEGORIES = ["products", "rewards", "graphics", "logos", "icons", "misc"];

/**
 * @param {string} sourceDir  - path to design-system/organized/
 * @param {string} outputPath - destination .zip path
 * @returns {Promise<{ size: number, path: string }>}
 */
function createZip(sourceDir, outputPath) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(sourceDir)) {
      return reject(new Error(`Source directory not found: ${sourceDir}`));
    }

    const output  = fs.createWriteStream(outputPath);
    const archive = archiver("zip", { zlib: { level: 9 } });

    output.on("close", () => resolve({ size: archive.pointer(), path: outputPath }));
    archive.on("warning", (err) => {
      if (err.code !== "ENOENT") reject(err);
    });
    archive.on("error", reject);

    archive.pipe(output);

    // JSON files at top level of ZIP
    for (const file of ["colors.json", "fonts.json", "asset-manifest.json"]) {
      const src = path.join(sourceDir, file);
      if (fs.existsSync(src)) {
        archive.file(src, { name: `design-tokens/${file}` });
      }
    }

    // Category asset folders under assets/
    for (const cat of CATEGORIES) {
      const catDir = path.join(sourceDir, cat);
      if (fs.existsSync(catDir)) {
        archive.directory(catDir, `design-tokens/assets/${cat}`);
      }
    }

    archive.finalize();
  });
}

if (require.main === module) {
  const sourceDir  = path.join(__dirname, "design-system", "organized");
  const outputPath = path.join(__dirname, "design-tokens.zip");

  createZip(sourceDir, outputPath)
    .then(({ size }) => {
      console.log(`ZIP created: ${outputPath}`);
      console.log(`Size: ${(size / 1024).toFixed(1)} KB`);
    })
    .catch((err) => {
      console.error("ZIP failed:", err.message);
      process.exit(1);
    });
}

module.exports = { createZip };
