import { describe, expect, it, vi } from "vitest";
import { ListenerRegistry } from "./listener-registry";

describe("[F-U2][FR-005] listener registry", () => {
  it("disposes every listener once, including after individual disposal", () => {
    const registry = new ListenerRegistry();
    const a = vi.fn();
    const b = vi.fn();
    const disposeA = registry.add(a);
    registry.add(b);
    disposeA();
    disposeA();
    registry.disposeAll();
    registry.disposeAll();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    expect(registry.size).toBe(0);
  });
});
