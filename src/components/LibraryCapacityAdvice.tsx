import { useEffect, useState } from "react";
import { readAuxiliaryStorageUsage, subscribeToAuxiliaryStorageUsage } from "../lib/auxiliary-persistence";
import { isNearStorageCapacity, MAX_AUXILIARY_STORAGE_BYTES } from "../lib/storage-budget";

export function LibraryCapacityAdvice() {
  const [usedBytes, setUsedBytes] = useState<number | null>(null);
  useEffect(() => {
    let generation = 0;
    let refreshFrame = 0;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      const read = ++generation;
      void readAuxiliaryStorageUsage().then((bytes) => {
        if (read === generation) setUsedBytes(bytes);
      }).catch(() => {
        // Keep the last known usage when a refresh fails.
      });
    };
    const scheduleRefresh = () => {
      cancelAnimationFrame(refreshFrame);
      refreshFrame = requestAnimationFrame(refresh);
    };
    const unsubscribe = subscribeToAuxiliaryStorageUsage((bytes) => {
      generation++;
      setUsedBytes(bytes);
    });
    refresh();
    window.addEventListener("focus", scheduleRefresh);
    document.addEventListener("visibilitychange", scheduleRefresh);
    return () => {
      generation++;
      window.removeEventListener("focus", scheduleRefresh);
      document.removeEventListener("visibilitychange", scheduleRefresh);
      cancelAnimationFrame(refreshFrame);
      unsubscribe();
    };
  }, []);

  if (usedBytes === null || !isNearStorageCapacity(usedBytes, MAX_AUXILIARY_STORAGE_BYTES)) return null;
  return (
    <p className="storage-capacity-advice library-capacity-advice" data-testid="library-capacity-advice">
      The Personal and Screenshot Libraries are nearing their shared 128 MiB limit.
      Remove unused items or captures to make room.
    </p>
  );
}
