/**
 * Dedicated high-reliability print helper for invoices and receipts
 * Works across desktop, mobile web, sandboxed iframes, and modern browsers
 */
export const printElementById = (
  elementId: string,
  documentTitle: string = 'Invoice',
  format: 'a4' | 'thermal' = 'a4'
): void => {
  const targetElement = document.getElementById(elementId);
  if (!targetElement) {
    if (typeof window !== 'undefined') {
      window.print();
    }
    return;
  }

  try {
    // Remove any leftover print iframes
    const oldIframe = document.getElementById('mf-dedicated-print-frame');
    if (oldIframe) {
      oldIframe.remove();
    }

    // Create an invisible iframe attached to body
    const iframe = document.createElement('iframe');
    iframe.id = 'mf-dedicated-print-frame';
    iframe.setAttribute('style', 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;');
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentWindow?.document;
    if (!frameDoc) {
      window.print();
      return;
    }

    // Collect all stylesheets and style blocks from the main document
    const styleTags = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((tag) => tag.outerHTML)
      .join('\n');

    const isThermal = format === 'thermal';
    const hasFrankRuhlLink = styleTags.includes('Frank+Ruhl+Libre');
    const invoiceFontLink =
      !isThermal && !hasFrankRuhlLink
        ? '<link href="https://fonts.googleapis.com/css2?family=Frank+Ruhl+Libre:wght@300..900&display=swap" rel="stylesheet">'
        : '';

    frameDoc.open();
    frameDoc.write(`
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>${documentTitle}</title>
          ${invoiceFontLink}
          ${styleTags}
          <style>
            @page {
              size: ${isThermal ? '80mm auto' : 'A4 portrait'};
              margin: ${isThermal ? '0' : '10mm'};
            }
            html, body {
              background: #ffffff !important;
              color: #171717 !important;
              margin: 0 !important;
              padding: 0 !important;
              font-family: ${
                isThermal
                  ? 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
                  : "'Frank Ruhl Libre', 'Hind Siliguri', Georgia, serif"
              };
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .print\\:hidden, button {
              display: none !important;
            }
            #${elementId} {
              width: ${isThermal ? '80mm' : '100%'} !important;
              max-width: ${isThermal ? '80mm' : '100%'} !important;
              margin: ${isThermal ? '0 auto' : '0'} !important;
              padding: ${isThermal ? '4mm' : '0'} !important;
              display: block !important;
              visibility: visible !important;
            }
            ${
              !isThermal
                ? `
            #${elementId} .invoice-a4-sheet {
              min-height: 271mm !important;
              display: flex !important;
              flex-direction: column !important;
              justify-content: space-between !important;
              font-family: 'Frank Ruhl Libre', 'Hind Siliguri', Georgia, serif !important;
            }
            `
                : ''
            }
          </style>
        </head>
        <body>
          <div id="${elementId}">
            ${targetElement.innerHTML}
          </div>
        </body>
      </html>
    `);
    frameDoc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (err) {
        console.warn('Iframe print failed, falling back to window.print():', err);
        window.print();
      } finally {
        setTimeout(() => {
          const frame = document.getElementById('mf-dedicated-print-frame');
          if (frame) frame.remove();
        }, 2000);
      }
    };

    const fontsReady = (frameDoc as Document & { fonts?: FontFaceSet }).fonts?.ready;
    if (fontsReady) {
      Promise.race([fontsReady, new Promise((resolve) => setTimeout(resolve, 750))]).then(() => {
        setTimeout(triggerPrint, 120);
      });
    } else {
      setTimeout(triggerPrint, 450);
    }
  } catch (err) {
    console.warn('Dedicated print error, falling back:', err);
    window.print();
  }
};
