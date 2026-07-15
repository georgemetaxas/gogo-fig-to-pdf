/**
 * Converts a Figma node tree (from the REST API) into a print-ready HTML
 * document. One top-level page node -> one <div class="page"> sized to its
 * own bounding box in points (Figma's coordinate units map 1:1 to CSS pt
 * for frames designed at print size, e.g. 612x792 = US Letter).
 *
 * Design intent:
 * - Nodes with layoutMode NONE (plain Figma frames/groups) are positioned
 *   absolutely, using coordinates relative to their parent's bounding box.
 * - Nodes with layoutMode HORIZONTAL/VERTICAL (Figma auto-layout) become
 *   real CSS flexbox containers so text reflows naturally instead of using
 *   brittle pre-computed offsets — this matters because auto-layout content
 *   height depends on text wrapping, which should be left to the browser.
 */

function buildHtml(pageNodes, imageUrls, opts = {}) {
  const fontImports = opts.googleFonts || 'Inter:wght@400;700&family=Open+Sans:wght@400;700';
  const pagesHtml = pageNodes.map((node) => renderPage(node, imageUrls)).join('\n');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=${fontImports}&display=swap" rel="stylesheet">
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: Verdana, Geneva, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { position: relative; overflow:hidden; page-break-after: always; background:#fff; }
  .page:last-child { page-break-after: auto; }
  img { display:block; }
  p { white-space: pre-wrap; }
  ul, ol { padding-left: 1.2em; }
  li { margin-bottom: 0; }
</style>
</head>
<body>
${pagesHtml}
</body>
</html>`;
}

function renderPage(node, imageUrls) {
  const { width, height } = node.absoluteBoundingBox;
  const bg = getFillColor(node) || '#fff';
  const inner = (node.children || [])
    .map((child) => renderAbsoluteNode(child, node.absoluteBoundingBox, imageUrls))
    .join('\n');
  return `<div class="page" style="width:${round(width)}pt;height:${round(height)}pt;background:${bg};">\n${inner}\n</div>`;
}

/** Render a node positioned absolutely relative to parentBox. */
function renderAbsoluteNode(node, parentBox, imageUrls) {
  if (node.visible === false) return '';
  const box = node.absoluteBoundingBox;
  if (!box) return '';

  const left = box.x - parentBox.x;
  const top = box.y - parentBox.y;
  const style = [
    'position:absolute',
    `left:${round(left)}pt`,
    `top:${round(top)}pt`,
    `width:${round(box.width)}pt`,
    `height:${round(box.height)}pt`,
  ];
  if (node.opacity !== undefined && node.opacity < 1) style.push(`opacity:${node.opacity}`);
  if (node.rotation) style.push(`transform:rotate(${round(-node.rotation * (180 / Math.PI))}deg)`);

  if (node.type === 'TEXT') {
    return renderText(node, style);
  }

  const imageUrl = getImageUrl(node, imageUrls);
  if (imageUrl) {
    return renderImage(node, style, imageUrl);
  }

  const bg = getFillColor(node);
  if (bg) style.push(`background:${bg}`);
  applyStroke(node, style);
  applyCornerRadius(node, style);

  // Auto-layout containers: switch children to normal (flex) flow.
  if (node.layoutMode && node.layoutMode !== 'NONE') {
    applyAutoLayout(node, style);
    const inner = (node.children || []).map((c) => renderFlowNode(c, imageUrls)).join('\n');
    return `<div style="${style.join(';')}">${inner}</div>`;
  }

  const inner = (node.children || []).map((c) => renderAbsoluteNode(c, box, imageUrls)).join('\n');
  return `<div style="${style.join(';')}">${inner}</div>`;
}

/** Render a node inside a flex (auto-layout) parent — normal document flow, no absolute positioning. */
function renderFlowNode(node, imageUrls) {
  if (node.visible === false) return '';

  if (node.type === 'TEXT') {
    return renderText(node, []);
  }

  const style = [];
  if (node.absoluteBoundingBox) {
    style.push(`width:${round(node.absoluteBoundingBox.width)}pt`);
  }
  const bg = getFillColor(node);
  if (bg) style.push(`background:${bg}`);
  applyStroke(node, style);
  applyCornerRadius(node, style);

  const imageUrl = getImageUrl(node, imageUrls);
  if (imageUrl) {
    return renderImage(node, style, imageUrl);
  }

  if (node.layoutMode && node.layoutMode !== 'NONE') {
    applyAutoLayout(node, style);
    const inner = (node.children || []).map((c) => renderFlowNode(c, imageUrls)).join('\n');
    return `<div style="${style.join(';')}">${inner}</div>`;
  }

  // Plain group inside a flex parent with no auto-layout of its own:
  // fall back to absolute-positioning its children relative to its own box.
  const box = node.absoluteBoundingBox;
  const inner = box
    ? (node.children || []).map((c) => renderAbsoluteNode(c, box, imageUrls)).join('\n')
    : '';
  style.unshift('position:relative');
  return `<div style="${style.join(';')}">${inner}</div>`;
}

function renderText(node, extraStyle) {
  const s = node.style || {};
  const style = [...extraStyle];
  style.push(`font-family:'${s.fontFamily || 'Verdana'}',sans-serif`);
  style.push(`font-size:${round(s.fontSize || 12)}pt`);
  style.push(`font-weight:${s.fontWeight || 400}`);
  if (s.fontStyle === 'italic' || s.italic) style.push('font-style:italic');
  if (s.textAlignHorizontal) style.push(`text-align:${s.textAlignHorizontal.toLowerCase()}`);
  if (s.lineHeightPx) style.push(`line-height:${round(s.lineHeightPx)}pt`);
  if (s.letterSpacing) style.push(`letter-spacing:${round(s.letterSpacing)}pt`);
  const color = getFillColor(node);
  if (color) style.push(`color:${color}`);
  const text = escapeHtml(node.characters || '');
  return `<p style="${style.join(';')}">${text}</p>`;
}

function renderImage(node, style, url) {
  const box = node.absoluteBoundingBox;
  const isCircle = node.cornerRadius && box && node.cornerRadius >= Math.min(box.width, box.height) / 2 - 0.5;
  const imgStyle = ['width:100%', 'height:100%', 'object-fit:cover', 'object-position:center'];
  if (isCircle) {
    // clip-path is more reliable than overflow:hidden+border-radius when
    // Chrome renders to PDF (the latter can fail to clip in print output).
    imgStyle.push('clip-path:circle(50%)');
  }
  return `<div style="${style.join(';')}"><img src="${url}" style="${imgStyle.join(';')}"></div>`;
}

function applyAutoLayout(node, style) {
  style.push('display:flex');
  style.push(`flex-direction:${node.layoutMode === 'VERTICAL' ? 'column' : 'row'}`);
  if (node.itemSpacing) style.push(`gap:${round(node.itemSpacing)}pt`);
  const pad = [node.paddingTop || 0, node.paddingRight || 0, node.paddingBottom || 0, node.paddingLeft || 0];
  if (pad.some((p) => p)) style.push(`padding:${pad.map((p) => round(p) + 'pt').join(' ')}`);
  style.push(`align-items:${mapCounterAlign(node.counterAxisAlignItems)}`);
  style.push(`justify-content:${mapPrimaryAlign(node.primaryAxisAlignItems)}`);
}

function applyStroke(node, style) {
  if (node.strokes && node.strokes.length && node.strokeWeight) {
    const stroke = node.strokes.find((s) => s.visible !== false);
    if (stroke) {
      const color = colorToCss(stroke.color, stroke.opacity);
      style.push(`border:${round(node.strokeWeight)}pt solid ${color}`);
    }
  }
}

function applyCornerRadius(node, style) {
  if (node.cornerRadius) style.push(`border-radius:${round(node.cornerRadius)}pt`);
  else if (node.rectangleCornerRadii) {
    style.push(`border-radius:${node.rectangleCornerRadii.map((r) => round(r) + 'pt').join(' ')}`);
  }
}

function mapCounterAlign(v) {
  switch (v) {
    case 'CENTER':
      return 'center';
    case 'MAX':
      return 'flex-end';
    default:
      return 'flex-start';
  }
}

function mapPrimaryAlign(v) {
  switch (v) {
    case 'CENTER':
      return 'center';
    case 'MAX':
      return 'flex-end';
    case 'SPACE_BETWEEN':
      return 'space-between';
    default:
      return 'flex-start';
  }
}

function getFillColor(node) {
  if (!node.fills || !node.fills.length) return null;
  const fill = node.fills.find((f) => f.type === 'SOLID' && f.visible !== false);
  if (!fill) return null;
  return colorToCss(fill.color, fill.opacity);
}

function colorToCss(color, opacity) {
  const { r, g, b, a } = color;
  const alpha = opacity !== undefined ? opacity : a !== undefined ? a : 1;
  return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${alpha})`;
}

function getImageUrl(node, imageUrls) {
  if (!node.fills) return null;
  const hasImage = node.fills.some((f) => f.type === 'IMAGE' && f.visible !== false);
  if (!hasImage) return null;
  return imageUrls[node.id] || null;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>');
}

function round(n) {
  return Math.round(n * 100) / 100;
}

module.exports = { buildHtml };
