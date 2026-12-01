import { useEffect, useState } from "react";
import { readAuxiliaryStorageUsage, subscribeToAuxiliaryStorageUsage } from "../lib/auxiliary-persistence";
import { isNearStorageCapacity, MAX_AUXILIARY_STORAGE_BYTES } from "../lib/storage-budget";

export function LibraryCapacityAdvice() {
  const [usedBytes, setUsedBytes] = useState<number | null>(null);
  useEffect(() => {
    let initialReadPending = true;
    const unsubscribe = subscribeToAuxiliaryStorageUsage((bytes) => {
      initialReadPending = false;
      setUsedBytes(bytes);
    });
    void readAuxiliaryStorageUsage().then((bytes) => {
      if (initialReadPending) setUsedBytes(bytes);
    }).catch(() => {
      // An unavailable measurement should not affect either library.
    });
    return () => {
      initialReadPending = false;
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
