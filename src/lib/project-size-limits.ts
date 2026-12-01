/** Complete project manifest plus original PDF bytes. */
export const MAX_PROJECT_BYTES = 256 * 1024 * 1024;

/** ZIP headers, directory entries and compression expansion have a separate allowance. */
export const PROJECT_ARCHIVE_OVERHEAD_BYTES = 1024 * 1024;
export const MAX_PROJECT_ARCHIVE_BYTES = MAX_PROJECT_BYTES + PROJECT_ARCHIVE_OVERHEAD_BYTES;
