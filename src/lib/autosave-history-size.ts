import type { AutosaveHistorySummary } from "./autosave-history";

/** Bounded recovery pool; very large boards should use a downloaded archive. */
export const MAX_AUTOSAVE_HISTORY_BYTES = 512 * 1024 * 1024;

export function physicalHistoryBytes(entries: readonly AutosaveHistorySummary[]): number {
  let bytes = entries.reduce((total, entry) => total + entry.manifestBytes, 0);
  const pdfLengths = new Map<string, number>();
  for (const entry of entries) {
    for (const reference of entry.pdfReferences) {
      const existing = pdfLengths.get(reference.sha256);
      if (existing !== undefined && existing !== reference.byteLength) {
        throw new Error("Recovery history contains conflicting PDF content metadata.");
      }
      pdfLengths.set(reference.sha256, reference.byteLength);
    }
  }
  for (const byteLength of pdfLengths.values()) bytes += byteLength;
  if (!Number.isSafeInteger(bytes)) throw new Error("Recovery history is too large.");
  return bytes;
}
