import type { Draft } from "@/lib/letter/types";

const eventName = "omoi-save-conflict";
const memory = new Set<string>();

function conflictKey(owner: string, book: string, revision: number) {
  return `omoi:save-conflict:${owner}:${book}:${revision}`;
}

export function rememberSaveConflict(owner: string, book: string, revision: number) {
  const key = conflictKey(owner, book, revision);
  memory.add(key);
  try { localStorage.setItem(key, "1"); } catch { /* Keep this tab paused if storage is full. */ }
  window.dispatchEvent(new Event(eventName));
}

export function hasSaveConflict(owner?: string, draft?: Draft | null) {
  if (!owner || !draft?.cloudId) return false;
  const key = conflictKey(owner, draft.cloudId, draft.cloudRevision ?? 0);
  if (memory.has(key)) return true;
  try { return localStorage.getItem(key) === "1"; } catch { return false; }
}

export function subscribeSaveConflicts(onChange: () => void) {
  window.addEventListener(eventName, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(eventName, onChange);
    window.removeEventListener("storage", onChange);
  };
}
