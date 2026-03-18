# Figma Extractor — User Guide

**Document type:** End-user guide
**Audience:** Designers, project managers, and clients who need to export design tokens and assets from a Figma file
**Tool:** Figma Extractor Web UI

---

## Table of Contents

1. [What This Tool Does](#1-what-this-tool-does)
2. [What You Will Get](#2-what-you-will-get)
3. [Before You Start — Prerequisites](#3-before-you-start--prerequisites)
4. [Step-by-Step: Getting Your Figma Credentials](#4-step-by-step-getting-your-figma-credentials)
5. [Running the Pipeline](#5-running-the-pipeline)
6. [Understanding the Output](#6-understanding-the-output)
7. [Common Errors and Fixes](#7-common-errors-and-fixes)
8. [Frequently Asked Questions](#8-frequently-asked-questions)

---

## 1. What This Tool Does

Figma Extractor connects to any Figma file using your personal access token and
automatically extracts:

- Every **colour** used in the design (hex codes, RGB values, usage frequency)
- Every **font style** (typeface, weight, size, line-height, letter-spacing)
- Every **image asset** (logos, product images, graphics, icons) as high-resolution PNGs
- A clean, organised **ZIP file** ready to hand off to a developer or drop into a theme system

The entire process runs in your browser in three steps — Extract → Organise → ZIP —
with live progress shown on screen.

---

## 2. What You Will Get

After a successful run you receive a single file: **`design-tokens.zip`**

Inside the ZIP:

```
design-tokens/
├── colors.json             ← All colours with hex, RGB, and how often each appears
├── fonts.json              ← All typography styles
├── asset-manifest.json     ← Index of every image with its category and path
└── assets/
    ├── products/           ← Product images
    ├── rewards/            ← Reward / incentive images
    ├── graphics/           ← Backgrounds, headers, banners
    ├── logos/              ← Brand logos
    ├── icons/              ← Icon assets
    └── misc/               ← Everything else
```

---

## 3. Before You Start — Prerequisites

| Requirement | Details |
|-------------|---------|
| Access to the Figma file | You must be a member of the Figma file (not just have the share link) |
| Figma seat type | A **Dev or Full seat** is required to export images via the API. Viewer seats are limited to 6 image exports per month |
| Node.js installed | The server must be running on someone's machine (or a hosted environment) |

---

## 4. Step-by-Step: Getting Your Figma Credentials

You need three pieces of information: a **Personal Access Token**, a **File Key**,
and optionally a **Node ID**.

### 4a. Personal Access Token

This is a private key that lets the tool access Figma on your behalf.

1. Open [figma.com](https://figma.com) and log in
2. Click your **avatar** (top-right corner)
3. Select **Settings**
4. Scroll to the **Security** section
5. Click **Generate new token**
6. Give it a name (e.g. "Figma Extractor") and click **Generate**
7. **Copy the token immediately** — Figma will not show it again

> ⚠️ Keep this token private. It has the same access as your Figma account.
> Do not share it in Slack, email, or screenshots.

### 4b. File Key

The File Key is the unique ID of your Figma file. It lives in the URL.

**Example URL:**
```
https://www.figma.com/design/HQ46r0Je1jjgEXXisg2uzm/My-Project/?node-id=16-8
```

**File Key** = `HQ46r0Je1jjgEXXisg2uzm` (the segment between `/design/` and the next `/`)

### 4c. Node ID (optional)

If you want to extract only a specific frame or section rather than the whole file,
you can provide a Node ID.

1. In Figma, right-click the frame you want to extract
2. Select **Copy link**
3. Paste the link somewhere and look for `node-id=16-8`
4. Enter it as `16:8` (replace the dash with a colon)

If you leave this blank, the tool uses the default frame configured by your developer.

---

## 5. Running the Pipeline

1. Make sure the server is running (ask your developer to start it — they run `npm run server`)
2. Open your browser and go to `http://localhost:3000`
3. Fill in the form:
   - **Figma Personal Access Token** — paste the token from step 4a
   - **File Key** — paste the file key from step 4b
   - **Target Node ID** — optional; paste from step 4c, or leave blank
4. Click **Run Pipeline**
5. Watch the live log output — you will see each step complete in real time:
   - `=== Step 1/3: Extracting from Figma ===`
   - `=== Step 2/3: Organizing assets ===`
   - `=== Step 3/3: Creating ZIP ===`
6. When complete, a green **Download design-tokens.zip** button appears
7. Click it to download your file

The process typically takes **30 seconds to 3 minutes** depending on the number of
image assets and your Figma plan's API quota.

---

## 6. Understanding the Output

### colors.json

```json
[
  { "hex": "#3F11A2", "r": 63, "g": 17, "b": 162, "a": 1, "occurrences": 42 },
  { "hex": "#FFFFFF", "r": 255, "g": 255, "b": 255, "a": 1, "occurrences": 38 }
]
```

Sorted from most-used to least-used. Give this to your developer to generate CSS
variables or a theme palette.

### fonts.json

```json
[
  {
    "fontFamily": "DM Sans",
    "fontWeight": 700,
    "fontSize": 24,
    "lineHeightPx": 32,
    "letterSpacing": 0,
    "textCase": "UPPER",
    "italic": false
  }
]
```

Every distinct text style found in the design. Developers use this to configure
typography in the theme system.

### asset-manifest.json

```json
[
  {
    "original": "94_17802.png",
    "renamed": "gordons-gin-750ml-bottle.png",
    "category": "products",
    "nodeId": "94:17802",
    "nodeName": "image 7 — GORDON'S GIN 750ML BOTTLE",
    "destPath": "/assets/branding/products/gordons-gin-750ml-bottle.png"
  }
]
```

Maps every image from its raw Figma node ID to a human-readable filename and category.

---

## 7. Common Errors and Fixes

| Error message | Cause | Fix |
|---------------|-------|-----|
| `Missing token and fileKey` | Form was submitted empty | Fill in both fields |
| `Node "X" not found` | Wrong Node ID or File Key | Double-check both values from the URL |
| `Failed to fetch Figma node: Rate limit exceeded` | Too many requests in a short time | Wait 1–2 minutes and try again |
| `Rate limited (429) — Viewer seats get 6 calls/month` | Your Figma account is on a Viewer seat | Ask your Figma admin to upgrade your seat to Dev/Full |
| `assets.json not found` | Extraction failed before images were saved | Fix the error above first, then re-run |
| Images downloaded: 0 | The selected frame has no IMAGE-fill nodes | This is expected if the frame uses vector graphics rather than embedded images |

---

## 8. Frequently Asked Questions

**Q: Is my Figma token stored anywhere?**
A: No. The token is sent directly from your browser to the local server for that
single pipeline run. It is never written to disk, logged, or transmitted anywhere else.

**Q: Can I run it on a different file each time?**
A: Yes. Just change the File Key and Node ID in the form and click Run Pipeline again.
Each run starts completely fresh.

**Q: The pipeline finished but I got 0 images. Why?**
A: The tool only extracts nodes that have an IMAGE fill type in Figma. Frames that
contain only vector shapes, components, or illustrations drawn natively in Figma will
show 0 images — this is correct behaviour. The colours and fonts will still be extracted.

**Q: How do I share the ZIP with my developer?**
A: Download it from the browser and send it via your normal file-sharing method
(Slack, Google Drive, email, etc.).

**Q: Can multiple people run this at the same time?**
A: The server handles one pipeline run at a time. Running concurrently may cause
interference. For team use, consider hosting the server on a shared machine.

---

*Document maintained by the development team. For issues or feature requests,
contact the team lead.*
