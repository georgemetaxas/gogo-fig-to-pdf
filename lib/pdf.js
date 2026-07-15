const puppeteer = require('puppeteer');

/**
 * Render an HTML string to a PDF buffer with headless Chrome.
 * width/height (in pt) come from the Figma page node's own bounding box,
 * so the PDF page size always matches the design exactly.
 */
async function renderPdf(html, { width, height } = {}) {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 60000 });
    const pdfOptions = {
      printBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    };
    if (width && height) {
      pdfOptions.width = `${width}pt`;
      pdfOptions.height = `${height}pt`;
    } else {
      pdfOptions.preferCSSPageSize = true;
    }
    return await page.pdf(pdfOptions);
  } finally {
    await browser.close();
  }
}

module.exports = { renderPdf };
