export type RenderQualityOptions = {
  maxSidePx: number;
  quality: number;
};

export type RenderedPageImage = {
  page: number;
  file: globalThis.File;
};

export const STANDARD_RENDER_OPTIONS: RenderQualityOptions = {
  maxSidePx: 1600,
  quality: 0.82,
};

export const HD_RENDER_OPTIONS: RenderQualityOptions = {
  maxSidePx: 2400,
  quality: 0.92,
};

export const HD_MAX_PAGES = 4;

let workerConfigured = false;

async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  if (!workerConfigured && typeof window !== 'undefined') {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).toString();
    workerConfigured = true;
  }
  return pdfjs;
}

function canvasToJpegBlob(
  canvas: globalThis.HTMLCanvasElement,
  quality: number,
): Promise<globalThis.Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('图片编码失败'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality,
    );
  });
}

function scaledDimensions(
  width: number,
  height: number,
  maxSidePx: number,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSidePx || longest <= 0) {
    return {
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
    };
  }
  const ratio = maxSidePx / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export async function inspectPdfPages(file: globalThis.File): Promise<number> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  try {
    const doc = await task.promise;
    return doc.numPages;
  } finally {
    await task.destroy();
  }
}

export async function renderPdfPagesToJpegs(
  file: globalThis.File,
  pages: readonly number[],
  options: RenderQualityOptions,
  signal?: AbortSignal,
): Promise<RenderedPageImage[]> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  const results: RenderedPageImage[] = [];

  try {
    const doc = await task.promise;
    for (const pageNo of pages) {
      if (signal?.aborted) {
        throw new DOMException('已取消', 'AbortError');
      }
      if (pageNo < 1 || pageNo > doc.numPages) continue;
      const page = await doc.getPage(pageNo);
      const baseViewport = page.getViewport({ scale: 1 });
      const longest = Math.max(baseViewport.width, baseViewport.height);
      const scale = longest > 0 ? Math.min(3, options.maxSidePx / longest) : 1;
      const viewport = page.getViewport({ scale });

      const canvas = globalThis.document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));

      await page.render({ canvas, viewport }).promise;
      page.cleanup();

      const blob = await canvasToJpegBlob(canvas, options.quality);
      canvas.width = 0;
      canvas.height = 0;
      results.push({
        page: pageNo,
        file: new globalThis.File([blob], `page-${pageNo}.jpg`, {
          type: 'image/jpeg',
        }),
      });
    }
    return results;
  } finally {
    await task.destroy();
  }
}

function loadImageElement(
  file: globalThis.File,
): Promise<globalThis.HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = globalThis.URL.createObjectURL(file);
    const img = new globalThis.Image();
    img.onload = () => {
      globalThis.URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      globalThis.URL.revokeObjectURL(url);
      reject(new Error(`图片「${file.name}」无法解析`));
    };
    img.src = url;
  });
}

export async function compressImageToJpeg(
  file: globalThis.File,
  page: number,
  options: RenderQualityOptions,
): Promise<RenderedPageImage> {
  const img = await loadImageElement(file);
  const { width, height } = scaledDimensions(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    options.maxSidePx,
  );
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器画布初始化失败');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await canvasToJpegBlob(canvas, options.quality);
  canvas.width = 0;
  canvas.height = 0;
  return {
    page,
    file: new globalThis.File([blob], `image-${page}.jpg`, {
      type: 'image/jpeg',
    }),
  };
}
