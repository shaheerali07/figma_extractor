# /extract

Run Step 1 of the extraction pipeline: fetch design data from the Figma API and populate
the `design-system/` output directory.

## What this does

Executes `node extract-figma.js`. This will:
1. Read `FIGMA_TOKEN` and `FIGMA_FILE_KEY` from `.env`
2. Fetch the target Figma node (`TARGET_NODE_ID` hardcoded in the script)
3. Traverse the document tree and collect colors, fonts, and image nodes
4. Download all image assets as 2× PNGs
5. Write outputs to `design-system/`: `colors.json`, `fonts.json`, `figma-structure.json`,
   `assets.json`, and `assets/` folder

**Warning:** The `design-system/` directory is deleted and recreated on every run.

## Prompt

Run the Figma extraction script and report the results:

```bash
node extract-figma.js
```

After it completes, read `design-system/colors.json`, `design-system/fonts.json`, and
`design-system/assets.json` and give a brief summary:
- How many colors were extracted?
- How many font styles?
- How many image assets downloaded?
- Were there any errors or warnings?

If the script fails, diagnose the error (missing .env, invalid token, network issue, etc.)
and suggest a fix.
