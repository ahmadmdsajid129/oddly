import { describe, it, expect, vi } from "vitest";
import { handlePlayKeyDown } from "./play-shortcuts";

describe("EF-06 desktop play keyboard shortcuts", () => {
  it("handles 1-4 picks, Enter, arrows, and Escape on non-editable targets", () => {
    const onPickIndex = vi.fn();
    const onConfirm = vi.fn();
    const onNavigate = vi.fn();
    const onEscape = vi.fn();

    const divTarget = { tagName: "DIV" } as unknown as EventTarget;
    expect(handlePlayKeyDown({ key: "2", target: divTarget }, { onPickIndex })).toBe(true);
    expect(onPickIndex).toHaveBeenCalledWith(1);

    expect(handlePlayKeyDown({ key: "Enter", target: divTarget }, { onConfirm })).toBe(true);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    expect(handlePlayKeyDown({ key: "ArrowDown", target: divTarget }, { onNavigate })).toBe(true);
    expect(onNavigate).toHaveBeenCalledWith(1);

    expect(handlePlayKeyDown({ key: "Escape", target: divTarget }, { onEscape })).toBe(true);
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it("ignores shortcuts inside INPUT, TEXTAREA, SELECT, or contentEditable", () => {
    const onPickIndex = vi.fn();
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
      const target = { tagName } as unknown as EventTarget;
      expect(handlePlayKeyDown({ key: "1", target }, { onPickIndex })).toBe(false);
    }
    const editable = { tagName: "DIV", isContentEditable: true } as unknown as EventTarget;
    expect(handlePlayKeyDown({ key: "1", target: editable }, { onPickIndex })).toBe(false);
    expect(onPickIndex).not.toHaveBeenCalled();
  });
});

