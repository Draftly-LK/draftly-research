// U-C1 (TEST_PLAN.md section 7.2).
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button, buttonClass } from "./button";

describe("[U-C1][NFR-07] Button", () => {
  it("defaults to type=button and runs clicks", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.getAttribute("type")).toBe("button");
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("while loading: stays focusable, ignores clicks and is announced busy", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Submit review
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Submit review" });
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.hasAttribute("disabled")).toBe(false);
    button.focus();
    expect(document.activeElement).toBe(button);
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("uses Draftly tokens: primary gradient, pill radius and a 3:1 control border for secondary", () => {
    expect(buttonClass("primary")).toContain("primary-action");
    expect(buttonClass("primary")).toContain("rounded-control");
    expect(buttonClass("secondary")).toContain("border-border-control");
    expect(buttonClass("primary", "sm")).toContain("min-h-10");
  });
});
