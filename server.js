/**
 * server.js
 *
 * Web UI for the Figma extractor pipeline.
 * Users enter their own FIGMA_TOKEN and FILE_KEY via the browser.
 *
 * Routes:
 *   GET  /           — serves the UI
 *   POST /run        — starts the pipeline, streams progress via SSE
 *   GET  /download   — streams design-tokens.zip to the browser
 */

const express = require("express");
const path    = require("path");
const fs      = require("fs");

const { main: extract  } = require("./extract-figma");
const { main: organize } = require("./auto-organize");
const { createZip }      = require("./zip-output");

const app     = express();
const PORT    = process.env.PORT || 3000;
const ZIP_PATH = path.join(__dirname, "design-tokens.zip");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Allow requests from Live Server / any local origin during development
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// ─── Pipeline runner with SSE ────────────────────────────────────────────────

app.post("/run", async (req, res) => {
  const { token, fileKey } = req.body;
  // Figma URLs use "16-8" but the API requires "16:8" — normalise automatically
  const nodeId = (req.body.nodeId || "").replace(/-/g, ":") || undefined;

  if (!token || !fileKey) {
    return res.status(400).json({ error: "token and fileKey are required" });
  }

  // Set up SSE
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const send = (msg, type = "log") => {
    res.write(`data: ${JSON.stringify({ type, msg })}\n\n`);
  };

  // Temporarily redirect console output to SSE
  const origLog  = console.log.bind(console);
  const origWarn = console.warn.bind(console);
  console.log  = (...args) => { const m = args.join(" "); origLog(m);  send(m, "log");  };
  console.warn = (...args) => { const m = args.join(" "); origWarn(m); send(m, "warn"); };

  try {
    send("=== Step 1/3: Extracting from Figma ===", "step");
    await extract({ token, fileKey, nodeId: nodeId || undefined });

    send("=== Step 2/3: Organizing assets ===", "step");
    await organize();

    send("=== Step 3/3: Creating ZIP ===", "step");
    const { size } = await createZip(
      path.join(__dirname, "design-system", "organized"),
      ZIP_PATH
    );

    send(`ZIP ready — ${(size / 1024).toFixed(1)} KB`, "log");
    send("done", "done");
  } catch (err) {
    origLog("[Pipeline error]", err.message);
    send(err.message, "error");
    send("failed", "failed");
  } finally {
    console.log  = origLog;
    console.warn = origWarn;
    res.end();
  }
});

// ─── ZIP download ────────────────────────────────────────────────────────────

app.get("/download", (req, res) => {
  if (!fs.existsSync(ZIP_PATH)) {
    return res.status(404).json({ error: "No ZIP found. Run the pipeline first." });
  }
  res.download(ZIP_PATH, "design-tokens.zip");
});

// ─── Start ───────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`Figma Extractor UI running at http://localhost:${PORT}`);
});
