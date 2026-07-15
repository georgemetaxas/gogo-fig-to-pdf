const puppeteer = require('puppeteer');

/**
 * Render an HTML string to a PDF buffer with headless Chrome.
 * width/height (in pt) come from the Figma page node's own bounding box,
 * so the PDF page size always matches the design exactly.
 *
 * By default this launches its own Chrome subprocess, which is what most
 * hosting environments want. If CHROME_REMOTE_URL is set, it connects to
 * an already-running Chrome instead (e.g. `chrome --remote-debugging-port`)
 * — needed in sandboxes that let a process open network sockets but block
 * it from spawning child processes.
 */
async function renderPdf(html, { width, height } = {}) {
  const remoteUrl = process.env.CHROME_REMOTE_URL;
  const browser = remoteUrl
    ? await puppeteer.connect({ browserURL: remoteUrl })
    : await puppeteer.launch({
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
  try {
    const page = await browser.newPage();
    try {
      await page.setContent(html, { waitUntil: 'networkidle0', timeout: 60000 });
      const pdfOptions = {
        printBackground: true,
        margin: { top: 0, right: 0, bottom: 0, left: 0 },
      };
      if (width && height) {
        // Puppeteer's PDF sizing only understands px/in/cm/mm, so convert
        // Figma's point-based frame dimensions (1pt = 1/72in) to inches.
        pdfOptions.width = `${width / 72}in`;
        pdfOptions.height = `${height / 72}in`;
      } else {
        pdfOptions.preferCSSPageSize = true;
      }
      return await page.pdf(pdfOptions);
    } finally {
      await page.close();
    }
  } finally {
    // A connected (remote) browser is shared across requests and must
    // outlive this one — disconnect, don't close it. A launched browser
    // is ours alone and should shut down with this request.
    if (remoteUrl) await browser.disconnect();
    else await browser.close();
  }
}

module.exports = { renderPdf };
