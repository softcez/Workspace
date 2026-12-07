import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { AlertCircle, ExternalLink, Loader2 } from 'lucide-react';

// Configure local bundled worker from pdfjs-dist (Vite resolves URL cleanly)
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface PdfInlineViewerProps {
  fileUrl: string;
  fileName: string;
  versionKey?: number | string;
  fetchPdfBytes: (url: string) => Promise<ArrayBuffer>;
}

export const PdfInlineViewer: React.FC<PdfInlineViewerProps> = ({
  fileUrl,
  fileName,
  versionKey = 1,
  fetchPdfBytes,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const [containerWidth, setContainerWidth] = useState<number>(680);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string>('');

  // Track responsive container width
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.max(240, Math.floor(el.clientWidth - 24));
      setContainerWidth((prev) => (Math.abs(prev - next) > 8 ? next : prev));
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Load authorized PDF bytes
  useEffect(() => {
    let cancelled = false;
    let localUrl = '';
    setLoading(true);
    setError(null);
    setPdfBytes(null);
    setNumPages(0);
    setBlobUrl('');

    fetchPdfBytes(fileUrl)
      .then((buf) => {
        if (cancelled) return;
        const bytes = new Uint8Array(buf);
        const blob = new Blob([bytes], { type: 'application/pdf' });
        localUrl = URL.createObjectURL(blob);
        setBlobUrl(localUrl);
        setPdfBytes(bytes);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load PDF document.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (localUrl) {
        URL.revokeObjectURL(localUrl);
      }
    };
  }, [fileUrl, versionKey, fetchPdfBytes]);

  // Parse PDF document & render all pages
  useEffect(() => {
    if (!pdfBytes) return;
    let cancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
    const renderTasks: Array<{ cancel: () => void }> = [];

    const renderAll = async () => {
      try {
        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          await loadedDoc.cleanup();
          return;
        }
        setNumPages(loadedDoc.numPages);
        setLoading(false);

        await new Promise((r) => setTimeout(r, 0));
        if (cancelled || !loadedDoc) return;

        const dpr = Math.min(2, window.devicePixelRatio || 1);
        for (let pageNum = 1; pageNum <= loadedDoc.numPages; pageNum += 1) {
          if (cancelled || !loadedDoc) break;
          const page = await loadedDoc.getPage(pageNum);
          if (cancelled) break;
          const canvas = canvasRefs.current[pageNum - 1];
          if (!canvas) continue;
          const baseViewport = page.getViewport({ scale: 1 });
          const targetWidth = Math.max(240, containerWidth);
          const scale = targetWidth / baseViewport.width;
          const viewport = page.getViewport({ scale: scale * dpr });

          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = `${Math.floor(targetWidth)}px`;
          canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          const task = page.render({ canvasContext: ctx, viewport, canvas });
          renderTasks.push(task);
          await task.promise;
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Unable to render PDF pages.';
        if (!msg.toLowerCase().includes('cancelled')) {
          setError(msg);
          setLoading(false);
        }
      }
    };

    void renderAll();

    return () => {
      cancelled = true;
      for (const t of renderTasks) {
        try {
          t.cancel();
        } catch {
          // ignore
        }
      }
      if (loadedDoc) {
        void loadedDoc.cleanup();
      }
      void loadingTask.destroy().catch(() => {});
    };
  }, [pdfBytes, containerWidth]);

  return (
    <div
      ref={containerRef}
      className="rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#15181C] p-3"
    >
      {loading && (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[#5A626D] dark:text-[#A3ACB8]">
          <Loader2 className="w-5 h-5 animate-spin text-[#30465A] dark:text-[#9DB6CE]" />
          <span>Rendering {fileName}...</span>
        </div>
      )}

      {error && (
        <div className="py-8 px-4 text-center space-y-2">
          <AlertCircle className="w-5 h-5 text-[#B91C1C] dark:text-[#F87171] mx-auto" />
          <p className="text-xs text-[#B91C1C] dark:text-[#F87171] font-medium">{error}</p>
          {blobUrl && (
            <a
              href={blobUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#30465A] dark:text-[#9DB6CE] hover:underline"
            >
              <span>Open PDF in browser viewer</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {!error && numPages > 0 && (
        <div
          className="max-h-[75vh] overflow-y-auto space-y-4 pr-1 flex flex-col items-center"
          aria-label={`${fileName} (${numPages} page${numPages === 1 ? '' : 's'})`}
        >
          {Array.from({ length: numPages }, (_, idx) => (
            <div
              key={idx}
              className="bg-white rounded-lg shadow-[0_2px_8px_rgba(35,39,45,0.08)] overflow-hidden"
            >
              <canvas
                ref={(el) => {
                  canvasRefs.current[idx] = el;
                }}
                aria-label={`${fileName} page ${idx + 1} of ${numPages}`}
                className="block max-w-full"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
