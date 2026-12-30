// Shared by import, link extraction and both preview renderers. Keep PDF.js
// and the worker URL out of the blank board's startup module graph.
import { GlobalWorkerOptions } from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { withPdfWorkerMimeQuery } from "./worker-url";

GlobalWorkerOptions.workerSrc = withPdfWorkerMimeQuery(pdfWorkerUrl);

export { getDocument, OPS } from "pdfjs-dist";
