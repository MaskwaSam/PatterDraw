import type { OfflineAppShellEntry } from "./offline-service-worker.mjs";

export const CHROME_EXTENSION_ARCHIVE: string;
export function createChromeExtensionArchive(
  outputDirectory: string,
  runtimeEntries: readonly OfflineAppShellEntry[],
): Promise<Uint8Array>;
