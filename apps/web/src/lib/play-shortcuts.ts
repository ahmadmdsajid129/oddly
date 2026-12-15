/**
 * @file play-shortcuts.ts
 * @package @oddly/web
 *
 * EF-06: Desktop keyboard shortcuts in play (1-4 pick, Enter lock in, arrows, Esc).
 * Must NOT fire inside text inputs, textareas, selects, or contentEditable elements.
 */

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = (el.tagName || "").toUpperCase();
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    Boolean(el.isContentEditable)
  );
}

export interface PlayShortcutHandlers {
  onPickIndex?: (index: number) => void;
  onConfirm?: () => void;
  onNavigate?: (delta: -1 | 1) => void;
  onEscape?: () => void;
}

export function handlePlayKeyDown(
  event: { key: string; target: EventTarget | null; preventDefault?: () => void },
  handlers: PlayShortcutHandlers
): boolean {
  if (isEditableTarget(event.target)) return false;

  if (event.key >= "1" && event.key <= "4") {
    handlers.onPickIndex?.(Number(event.key) - 1);
    return true;
  }
  if (event.key === "Enter") {
    handlers.onConfirm?.();
    return true;
  }
  if (event.key === "ArrowDown" || event.key === "ArrowRight") {
    event.preventDefault?.();
    handlers.onNavigate?.(1);
    return true;
  }
  if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
    event.preventDefault?.();
    handlers.onNavigate?.(-1);
    return true;
  }
  if (event.key === "Escape") {
    handlers.onEscape?.();
    return true;
  }
  return false;
}

