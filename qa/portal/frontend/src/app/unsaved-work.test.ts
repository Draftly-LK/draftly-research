// F-U7: unsaved-work registry used by sign-out, tab close and suspension (3.4, ST-A3).
import { afterEach, describe, expect, it, vi } from "vitest";
import { UnsavedWorkRegistry, type UnsavedWork } from "./unsaved-work";

const work = (unsaved: boolean, flush: () => Promise<boolean>): UnsavedWork => ({ hasUnsaved: () => unsaved, flush });

afterEach(() => vi.useRealTimers());

describe("[F-U7] UnsavedWorkRegistry", () => {
  it("reports unsaved work and flushes only editors that have it", async () => {
    const r = new UnsavedWorkRegistry();
    const clean = vi.fn(() => Promise.resolve(true));
    const dirty = vi.fn(() => Promise.resolve(true));
    r.register(work(false, clean));
    r.register(work(true, dirty));
    expect(r.hasUnsaved()).toBe(true);
    expect(await r.flushAll()).toBe(true);
    expect(clean).not.toHaveBeenCalled();
    expect(dirty).toHaveBeenCalledOnce();
  });

  it("is false when any save fails", async () => {
    const r = new UnsavedWorkRegistry();
    r.register(work(true, () => Promise.resolve(true)));
    r.register(work(true, () => Promise.resolve(false)));
    expect(await r.flushAll()).toBe(false);
  });

  it("gives up after the time limit when a save is never acknowledged, so sign-out can ask", async () => {
    vi.useFakeTimers();
    const r = new UnsavedWorkRegistry();
    r.register(work(true, () => new Promise<boolean>(() => {})));
    const result = r.flushAll(10_000);
    await vi.advanceTimersByTimeAsync(9_999);
    let settled = false;
    void result.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toBe(false);
  });
});
