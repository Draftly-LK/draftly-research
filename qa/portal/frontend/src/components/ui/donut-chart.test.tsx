// Donut chart: accessible name, legend counts, segment geometry and the hover readout.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DonutChart, donutArcs, type DonutSegment } from "./donut-chart";

const parts = (submitted: number, draft: number, notStarted: number): DonutSegment[] => [
  { key: "submitted", label: "Submitted", value: submitted, colorClass: "text-chart-submitted" },
  { key: "draft", label: "Draft", value: draft, colorClass: "text-chart-draft" },
  { key: "not-started", label: "Not started", value: notStarted, colorClass: "text-chart-not-started" },
];

const circumference = 2 * Math.PI * 57;

describe("DonutChart", () => {
  it("is an image named by its label, with a legend giving every part's count", () => {
    render(<DonutChart segments={parts(3, 2, 5)} label="3 of 10 submitted" />);
    expect(screen.getByRole("img", { name: "3 of 10 submitted" })).toBeTruthy();
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["Submitted3", "Draft2", "Not started5"]);
  });

  it("draws one arc per part with a value, proportional, separated by 2 px gaps", () => {
    const arcs = donutArcs(parts(3, 0, 5));
    expect(arcs.map((a) => a.segment.key)).toEqual(["submitted", "not-started"]);
    const visible = arcs.map((a) => Number(a.dash.split(" ")[0]));
    expect(visible[0]).toBeCloseTo((3 / 8) * circumference - 2, 6);
    expect(visible[1]).toBeCloseTo((5 / 8) * circumference - 2, 6);
    // Each arc starts half a gap after the previous one ends.
    expect(arcs[0]!.offset).toBeCloseTo(-1, 6);
    expect(arcs[1]!.offset).toBeCloseTo(-((3 / 8) * circumference + 1), 6);
  });

  it("draws a single part as a full ring without a gap", () => {
    const [only] = donutArcs(parts(4, 0, 0));
    expect(Number(only!.dash.split(" ")[0])).toBeCloseTo(circumference, 6);
    expect(only!.offset).toBeCloseTo(0, 6);
  });

  it("shows the first part's share in the centre, and the pointed-at part's share on hover", () => {
    const { container } = render(<DonutChart segments={parts(3, 2, 5)} label="progress" />);
    const centre = container.querySelector("[aria-hidden='true'].absolute")!;
    expect(centre.textContent).toBe("30%Submitted");
    fireEvent.pointerEnter(screen.getByText("Not started").closest("li")!);
    expect(centre.textContent).toBe("50%Not started");
    expect(container.querySelector("[data-segment='submitted']")!.getAttribute("class")).toContain("opacity-35");
    fireEvent.pointerLeave(screen.getByRole("list"));
    expect(centre.textContent).toBe("30%Submitted");
  });

  it("shows an empty neutral ring when every part is zero", () => {
    const { container } = render(<DonutChart segments={parts(0, 0, 0)} label="nothing assigned" />);
    expect(container.querySelectorAll("[data-segment]")).toHaveLength(0);
    expect(container.querySelector("circle.stroke-border")).toBeTruthy();
  });
});
