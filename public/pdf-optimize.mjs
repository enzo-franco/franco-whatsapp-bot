const MB = 1024 * 1024;
const TARGET_BYTES = 15 * MB;
const PRESETS = [
  { dpi: 110, quality: 0.70 },
  { dpi: 96, quality: 0.62 },
  { dpi: 82, quality: 0.55 }
];

let librariesPromise;
async function libraries() {
  if (!librariesPromise) {
    librariesPromise = (async () => {
      const pdfjs = await import('/vendor/pdfjs.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs.worker.min.mjs';
      if (!window.PDFLib) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = '/vendor/pdf-lib.min.js';
          script.onload = resolve;
          script.onerror = () => reject(new Error('Não foi possível carregar o redutor de PDF.'));
          document.head.append(script);
        });
      }
      return { pdfjs, PDFLib: window.PDFLib };
    })();
  }
  return librariesPromise;
}

function canvasJpeg(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Falha ao converter uma página do PDF.')), 'image/jpeg', quality);
  });
}

export async function optimizePdf(file, onProgress = () => {}) {
  const { pdfjs, PDFLib } = await libraries();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let source;
  try {
    source = await task.promise;
    if (!source.numPages) throw new Error('O PDF não contém páginas.');
    for (let attempt = 0; attempt < PRESETS.length; attempt++) {
      const preset = PRESETS[attempt];
      const output = await PDFLib.PDFDocument.create();
      for (let number = 1; number <= source.numPages; number++) {
        onProgress({ page: number, pages: source.numPages, attempt: attempt + 1, attempts: PRESETS.length });
        const page = await source.getPage(number);
        const normal = page.getViewport({ scale: 1 });
        const view = page.getViewport({ scale: preset.dpi / 72 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(view.width);
        canvas.height = Math.ceil(view.height);
        try {
          const context = canvas.getContext('2d', { alpha: false });
          if (!context) throw new Error('Não foi possível preparar a imagem do PDF.');
          await page.render({ canvasContext: context, viewport: view }).promise;
          const jpeg = await canvasJpeg(canvas, preset.quality);
          const image = await output.embedJpg(await jpeg.arrayBuffer());
          output.addPage([normal.width, normal.height]).drawImage(image, {
            x: 0, y: 0, width: normal.width, height: normal.height
          });
        } finally {
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup();
        }
      }
      const bytes = await output.save();
      if (bytes.length <= TARGET_BYTES) {
        const name = file.name.replace(/\.pdf$/i, '') + '_leve.pdf';
        return new File([bytes], name, { type: 'application/pdf', lastModified: Date.now() });
      }
    }
    throw new Error('O PDF continua muito grande após a redução. Divida-o em partes menores.');
  } finally {
    await task.destroy();
  }
}
