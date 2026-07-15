const FIGMA_API = 'https://api.figma.com/v1';

/**
 * Fetch a node (and its full subtree) from the Figma REST API.
 * nodeId must be in "123:456" form (colon, not dash).
 */
async function fetchNodeTree(token, fileKey, nodeId) {
  const url = `${FIGMA_API}/files/${fileKey}/nodes?ids=${encodeURIComponent(nodeId)}`;
  const res = await fetch(url, { headers: { 'X-Figma-Token': token } });
  if (!res.ok) {
    throw new Error(`Figma API error ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  const entry = data.nodes[nodeId] || data.nodes[Object.keys(data.nodes)[0]];
  if (!entry) {
    throw new Error('Node not found. Double check the node-id in your Figma URL.');
  }
  return entry.document;
}

/**
 * Walk a set of page nodes, collect every node id that has an IMAGE fill,
 * and resolve them to downloadable URLs via the Figma images endpoint.
 * Returns { [nodeId]: url }.
 */
async function fetchImageUrls(token, fileKey, pageNodes) {
  const imageNodeIds = new Set();

  function walk(node) {
    if (node.fills && node.fills.some((f) => f.type === 'IMAGE' && f.visible !== false)) {
      imageNodeIds.add(node.id);
    }
    if (node.children) node.children.forEach(walk);
  }
  pageNodes.forEach(walk);

  if (imageNodeIds.size === 0) return {};

  const ids = Array.from(imageNodeIds).join(',');
  const url = `${FIGMA_API}/images/${fileKey}?ids=${encodeURIComponent(ids)}&format=png&scale=2`;
  const res = await fetch(url, { headers: { 'X-Figma-Token': token } });
  if (!res.ok) {
    throw new Error(`Figma image API error ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  if (data.err) throw new Error(`Figma image API error: ${data.err}`);
  return data.images || {};
}

/** Parse fileKey and node-id (colon form) out of a Figma design URL. */
function parseFigmaUrl(rawUrl) {
  const fileKeyMatch = rawUrl.match(/figma\.com\/(?:design|file)\/([a-zA-Z0-9]+)/);
  const nodeIdMatch = rawUrl.match(/node-id=([0-9]+-[0-9]+)/);
  return {
    fileKey: fileKeyMatch ? fileKeyMatch[1] : null,
    nodeId: nodeIdMatch ? nodeIdMatch[1].replace('-', ':') : null,
  };
}

module.exports = { fetchNodeTree, fetchImageUrls, parseFigmaUrl };
