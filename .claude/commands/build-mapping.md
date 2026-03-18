# /build-mapping

Analyze `design-system/assets.json` and `design-system/figma-structure.json` to propose
a new `MAPPING` array for `organize-assets.js`.

Use this command after running `/extract` on a new Figma file when the existing hardcoded
mapping in `organize-assets.js` is stale.

## How the mapping works

Each entry in `MAPPING` links:
- `original` — the filename in `design-system/assets/` (derived from the Figma node ID,
  colons replaced with underscores, e.g. `94_17802.png`)
- `renamed` — the human-readable slug (e.g. `gordons-gin-750ml.png`)
- `category` — one of: `logos`, `products`, `icons`, `rewards`, `graphics`, `misc`
- `nodeId` — the original Figma node ID (e.g. `94:17802`)
- `nodeName` — the node's name from Figma (used to confirm identity)

## Prompt

Read `design-system/assets.json` and `design-system/figma-structure.json`.

For each node ID in `assets.json`:
1. Find the corresponding node in `figma-structure.json` by matching the `id` field
   (note: instance nodes use `;` separated IDs — match the first segment for structure lookup)
2. Note the node's `name` field and its `bounds` (x, y, width, height)
3. Look for nearby TEXT nodes in the structure (same parent frame, similar x-coordinate)
   to identify what the image represents
4. Propose a human-readable `renamed` value (kebab-case, descriptive)
5. Assign a `category` based on content:
   - Product images → `products`
   - Brand logos → `logos`
   - UI icons → `icons`
   - Reward/prize images → `rewards`
   - Decorative illustrations → `graphics`
   - Anything unclear → `misc`

Output the proposed mapping as a JavaScript array of objects in the format used by
`organize-assets.js`. Include comments explaining the reasoning for ambiguous entries.

After proposing the mapping, ask for confirmation before modifying `organize-assets.js`.
