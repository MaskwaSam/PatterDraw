import { useRef, type RefObject } from "react";
import type { RecentProjectSummary } from "../lib/recent-projects";
import { useModalDialog } from "./useModalDialog";

interface RecentProjectsDialogProps {
  activeTitle: string;
  entries: readonly RecentProjectSummary[] | null;
  error: string | null;
  busy: boolean;
  returnFocusRef: RefObject<HTMLElement>;
  onClose: () => void;
  onNew: () => void;
  onSave: () => void;
  onOpenFile: () => void;
  onOpen: (id: string) => void;
  onRemove: (entry: RecentProjectSummary) => void;
}

export function RecentProjectsDialog({
  activeTitle, entries, error, busy, returnFocusRef,
  onClose, onNew, onSave, onOpenFile, onOpen, onRemove,
}: RecentProjectsDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useModalDialog<HTMLDivElement>({
    initialFocusRef: closeRef,
    returnFocusRef,
    onClose: () => { if (!busy) onClose(); },
  });

  return (
    <div className="modal-backdrop recovery-history-backdrop">
      <div
        ref={dialogRef}
        className="recovery-history-dialog recent-projects-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="recent-projects-title"
        aria-busy={busy}
        tabIndex={-1}
      >
        <header className="recovery-history-heading">
          <h2 id="recent-projects-title">Recent Projects</h2>
          <button ref={closeRef} className="dialog-cancel" type="button" onClick={onClose} disabled={busy}>
            Close
          </button>
        </header>
        <p className="recovery-history-description">Current project · {activeTitle}</p>
        <div className="recent-projects-actions">
          <button className="dialog-primary" type="button" onClick={onNew} disabled={busy}>New Project</button>
          <button className="dialog-cancel" type="button" onClick={onOpenFile} disabled={busy}>Open Project File</button>
          <button className="dialog-cancel" type="button" onClick={onSave} disabled={busy}>Save Project File</button>
        </div>
        <ul className="recovery-history-list">
          {entries?.map((entry) => (
            <li key={entry.id} className="recent-project-row">
              <button className="recovery-history-entry" type="button" onClick={() => onOpen(entry.id)} disabled={busy}>
                <span className="recovery-history-entry-copy">
                  <strong>{entry.title}</strong>
                  <span>
                    {entry.classBlock ? `${entry.classBlock} · ` : ""}
                    {entry.pdfPageCount ? `${entry.pdfPageCount} PDF pages · ` : ""}
                    {new Date(entry.leftAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                </span>
              </button>
              <button
                className="dialog-cancel"
                type="button"
                onClick={() => onRemove(entry)}
                aria-label={`Remove ${entry.title} from Recent Projects`}
                disabled={busy}
              >
                Remove
              </button>
            </li>
          ))}
          {entries?.length === 0 ? (
            <li className="recovery-history-empty">
              <strong>No previous projects yet</strong>
              <span>Projects you switch away from will appear here.</span>
            </li>
          ) : null}
        </ul>
        {error ? <p className="recovery-history-status is-error" role="alert">{error}</p> : null}
        {entries === null && !error ? <p role="status">Loading projects…</p> : null}
      </div>
    </div>
  );
}
