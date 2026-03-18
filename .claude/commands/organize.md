# /organize

Run Step 2 of the extraction pipeline: classify, rename, and copy the extracted assets
into the parent application's `public/assets/branding/` structure, and generate the
TypeScript asset manifest.

## Prerequisites

`/extract` must have been run first. `design-system/assets/` must be populated.

## What this does

Executes `node organize-assets.js`. This will:
1. Read each entry in the hardcoded `MAPPING` array
2. Copy files from `design-system/assets/{original}.png` → `../public/assets/branding/{category}/{renamed}.png`
3. Write `design-system/asset-report.json` (full categorized manifest)
4. Write `../src/theme/assets.ts` (TypeScript `const` with camelCase keys and public paths)

**Note:** The MAPPING is hardcoded for the current Figma file. When a new file is extracted,
the mapping must be rebuilt manually by cross-referencing `assets.json` node IDs with label
text from `figma-structure.json`.

## Prompt

Run the asset organization script and report the results:

```bash
node organize-assets.js
```

After it completes, read `design-system/asset-report.json` and summarize:
- How many assets were organized per category (logos, products, icons, rewards, graphics, misc)?
- Were any assets skipped (source not found)?
- Confirm that `../src/theme/assets.ts` was generated

If any assets were skipped, check whether the corresponding file exists in
`design-system/assets/` and explain the discrepancy.
