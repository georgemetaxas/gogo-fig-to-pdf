require('dotenv').config();
const express = require('express');
const path = require('path');
const { fetchNodeTree, fetchImageUrls, parseFigmaUrl } = require('./lib/figma');
const { buildHtml } = require('./lib/htmlBuilder');
const { renderPdf } = require('./lib/pdf');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/generate', async (req, res) => {
  try {
    const { figmaUrl } = req.body || {};
    if (!figmaUrl) {
      return res.status(400).json({ error: 'figmaUrl is required' });
    }

    const token = process.env.FIGMA_TOKEN;
    if (!token) {
      return res.status(500).json({ error: 'FIGMA_TOKEN is not set. Copy .env.example to .env and add your token.' });
    }

    const { fileKey, nodeId } = parseFigmaUrl(figmaUrl);
    if (!fileKey || !nodeId) {
      return res.status(400).json({
        error: 'Could not parse a file key and node-id from that URL. Right-click the frame/section in Figma and use "Copy link to selection" — the URL needs a ?node-id=... part.',
      });
    }

    const document = await fetchNodeTree(token, fileKey, nodeId);

    // If the target is a Section, every direct FRAME child becomes one page
    // in the combined PDF. Otherwise the node itself is a single page.
    let pageNodes;
    if (document.type === 'SECTION' && document.children) {
      pageNodes = document.children.filter((c) => c.type === 'FRAME');
      if (pageNodes.length === 0) pageNodes = [document];
    } else {
      pageNodes = [document];
    }

    const imageUrls = await fetchImageUrls(token, fileKey, pageNodes);
    const html = buildHtml(pageNodes, imageUrls);

    const firstBox = pageNodes[0].absoluteBoundingBox;
    const pdfBuffer = await renderPdf(html, { width: firstBox.width, height: firstBox.height });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFilename(document.name)}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

function sanitizeFilename(name) {
  return (name || 'article').replace(/[^a-z0-9\-_]+/gi, '_');
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`gogo-fig-to-pdf running at http://localhost:${PORT}`);
});
