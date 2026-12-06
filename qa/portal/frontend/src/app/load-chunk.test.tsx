// F-U13 (Phase 09): on-demand module loading retries once, then reports the failure plainly.
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoadFailed, loadChunk } from "./load-chunk";

describe("[F-U13] loadChunk", () => {
  it("returns the module when the first attempt succeeds", async () => {
    const load = vi.fn().mockResolvedValue("module");
    await expect(loadChunk(load, 0)).resolves.toBe("module");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("retries once after a failed download", async () => {
    const load = vi.fn().mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValue("module");
    await expect(loadChunk(load, 0)).resolves.toBe("module");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("rejects after the retry also fails", async () => {
    const load = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expect(loadChunk(load, 0)).rejects.toThrow("fetch failed");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("explains the failure in plain words with a reload action", () => {
    render(<LoadFailed standalone />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("The portal could not finish loading");
    expect(alert.textContent).toContain("Work that was already saved is not affected");
    expect(screen.getByRole("button", { name: "Reload the page" })).toBeTruthy();
    expect(screen.getByRole("main").contains(alert)).toBe(true);
  });
});
