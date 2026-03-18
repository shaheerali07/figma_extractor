# /inspect-output

Inspect and summarize the current contents of the `design-system/` output directory.
Useful for reviewing what was extracted without re-running the pipeline.

## Prompt

Read and summarize the current extraction outputs:

1. **`design-system/colors.json`** — Show the top 10 most-used colors (hex + occurrences).
   Also report total unique color count.

2. **`design-system/fonts.json`** — List all unique font families and how many variants each
   has. Show total font style count.

3. **`design-system/assets.json`** — Report total image assets. List any that failed to
   download (entries where `filename` is null or `error` is set).

4. **`design-system/asset-report.json`** (if it exists) — Show the breakdown by category
   and list all asset names per category.

5. **`design-system/figma-structure.json`** — Show the top-level metadata (file name,
   last modified, version, target node ID) and the count of top-level structure nodes.

Format the output as a clean, readable summary — not raw JSON.
