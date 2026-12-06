// F-C5: annotation workspace (P06, P07, P08; FR-012 to FR-015, FR-020 to FR-025, FR-030 to FR-037).
// Synthetic question and statute fixtures; fake live data, writer and corpus. No Firebase.
import { toStored, type InstrumentDoc, type QuestionDoc, type SectionDoc } from "@draftly-portal/contract";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { ReviewerBackendProvider, ReviewerDataProvider } from "@/app/reviewer-data/reviewer-data-provider";
import { SessionProvider } from "@/app/session/session-provider";
import type { CorpusSource } from "@/lib/corpus/corpus-source";
import { DataError } from "@/lib/errors";
import type { ReviewStatus } from "@/lib/firestore/model";
import { assignment, fakeReviewerBackend, review, V } from "@/test/fake-reviewer-data";
import { fakeSessionBackend, ready, userA } from "@/test/fake-session";
import { CorpusProvider } from "./evidence-panel";
import type { ReviewWriter } from "./model/review-editor";
import { ReviewWriterProvider } from "./review-writer";
import { WorkspacePage } from "./workspace-page";

const QID = "M001-Q01";
const QUESTION: QuestionDoc = {
  id: QID,
  matter: "M001",
  date: "2019-04-01",
  session: "APRIL 2019",
  question: "Can the buyer rescind the sale?",
  background: "A sold land to B by a notarially executed deed.",
  facts: [{ id: "F1", text: "The deed was attested by one witness only." }],
  answer: {
    issue: "Whether the sale is valid.",
    rule: "A deed must be attested by two witnesses.",
    application: "Only one witness attested.",
    conclusion: "The sale is void.",
  },
  claims: [
    { id: "C1", type: "rule", text: "Two witnesses are required.", citations: ["PROV-A"], facts: ["F1", "BG-2"] },
  ],
  citations: [
    {
      id: "PROV-A",
      sectionId: "ACT1/s2",
      actId: "ACT1",
      citation: "Prevention of Frauds Ordinance s. 2",
      excerpt: "two or more witnesses",
      pinpoint: { id: null, text: "in the presence of two or more witnesses" },
      subsection: null,
    },
    {
      id: "PROV-B",
      sectionId: "ACT1/s3",
      actId: "ACT1",
      citation: "Prevention of Frauds Ordinance s. 3",
      excerpt: "witness",
      pinpoint: null,
      subsection: "(2)",
    },
  ],
  citationIds: ["PROV-A", "PROV-B"],
  order: 0,
};

const ACT1: InstrumentDoc = {
  id: "ACT1",
  title: "Prevention of Frauds Ordinance",
  label: "PFO",
  edition: "2019-consolidated-edition",
  publisher: "LawNet",
  amends: null,
  source: "https://example.test/pfo",
  contents: [
    { id: "ACT1/s2", number: "2", heading: "Sale of land" },
    { id: "ACT1/s3", number: "3", heading: "Witnesses" },
  ],
};
const ACT2: InstrumentDoc = {
  ...ACT1,
  id: "ACT2",
  title: "Amending Act",
  edition: "as-enacted",
  amends: "ACT1",
  contents: [{ id: "ACT2/s1", number: "1", heading: "Amendment" }],
};
const SECTIONS: Record<string, SectionDoc> = {
  "ACT1/s2": {
    id: "ACT1/s2",
    number: "2",
    heading: "Sale of land",
    citation: "s. 2",
    body: "No sale of land shall be valid unless signed in the presence of two or more witnesses.",
    events: [
      { operation: "amended", instrument: "ACT2", year: 1990, amending_section: "1", target: "ACT2/s1", hasAct: true },
      { operation: "repealed", instrument: "ACT9", year: 1901, amending_section: "4", target: null, hasAct: false },
    ],
    linked: [],
  },
  "ACT1/s3": {
    id: "ACT1/s3",
    number: "3",
    heading: "Witnesses",
    citation: "s. 3",
    body: "A witness and a witness.",
    events: [],
    linked: [],
  },
  "ACT2/s1": {
    id: "ACT2/s1",
    number: "1",
    heading: "Amendment",
    citation: "s. 1",
    body: "Section 2 is amended.",
    events: [],
    linked: [],
  },
};

vi.mock("@/lib/firestore/datasets-repo", () => ({
  questionQuery: (v: string, qid: string) => ({
    queryKey: ["question", v, qid],
    queryFn: async () => ({ ...QUESTION, id: qid }),
  }),
}));
const setLastQuestion = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/lib/firestore/reviewer-backend", () => ({ setLastQuestion }));

function fakeCorpus(fail = false): CorpusSource {
  return {
    kind: "firestore",
    getInstrument: async (_v, id) => {
      if (fail) throw new DataError("unavailable");
      const act = { ACT1, ACT2 }[id];
      if (!act) throw new DataError("not-found");
      return act;
    },
    getSection: async (_v, id) => {
      const s = SECTIONS[id];
      if (!s) throw new DataError("not-found");
      return s;
    },
  };
}

function fakeWriter(overrides: { save?: Mock<ReviewWriter["save"]> } = {}) {
  return {
    save: overrides.save ?? vi.fn<ReviewWriter["save"]>(async () => undefined),
    submit: vi.fn<ReviewWriter["submit"]>(async () => undefined),
    readServer: vi.fn<ReviewWriter["readServer"]>(async () => null),
  };
}

const ownAssignment = () => assignment(QID, { id: `${V}__${QID}__${userA.uid}`, citationIds: ["PROV-A", "PROV-B"] });
const ownReview = (state: "draft" | "submitted", extra: Partial<ReviewStatus> = {}) =>
  review(QID, state, 1_765_000_000_000, { id: `${V}__${QID}__${userA.uid}`, ...extra });

async function show({
  reviews = [] as ReviewStatus[],
  writer = fakeWriter(),
  corpus = fakeCorpus(),
}: { reviews?: ReviewStatus[]; writer?: ReturnType<typeof fakeWriter>; corpus?: CorpusSource } = {}) {
  const session = fakeSessionBackend();
  const data = fakeReviewerBackend({ assignments: [ownAssignment()], reviews });
  const router = createMemoryRouter(
    [
      {
        path: "/review/:datasetVersion/:questionId",
        element: (
          <ReviewerDataProvider uid={userA.uid}>
            <WorkspacePage />
          </ReviewerDataProvider>
        ),
      },
      { path: "/review", element: <h1>Dashboard</h1> },
    ],
    { initialEntries: [`/review/${V}/${QID}`] },
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SessionProvider backend={session.backend}>
        <ReviewerBackendProvider backend={data.backend}>
          <ReviewWriterProvider writer={writer}>
            <CorpusProvider value={corpus}>
              <RouterProvider router={router} />
            </CorpusProvider>
          </ReviewWriterProvider>
        </ReviewerBackendProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
  await act(async () => {
    await session.emitAuth(userA);
    session.profile(userA.uid, ready("active", "R01"));
  });
  await screen.findByRole("heading", { level: 1, name: "Scenario" });
  return { router, data, writer, session, user: userEvent.setup() };
}

/** Viewport width for useMediaQuery: wide desktop (three panes) unless a test narrows it. */
let viewport = 1440;
beforeEach(() => {
  viewport = 1440;
  vi.stubGlobal("matchMedia", (query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    return {
      matches: viewport >= min,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
  });
});
afterEach(() => vi.unstubAllGlobals());

const citations = () => screen.getByRole("complementary", { name: "Citations and sources" });
const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Submit review" }));
const message = () => screen.getByTestId("submit-message").textContent;

describe("[F-C5][P06-1][FR-012][FR-013] original research content", () => {
  it("shows the question exactly, with facts, IRAC parts, claims and citation links; nothing is editable", async () => {
    await show();
    expect(screen.getByText(`${QID} · 2019-04-01`)).toBeTruthy();
    expect(screen.getAllByText(QUESTION.question).length).toBeGreaterThan(0);
    expect(screen.getByText(QUESTION.background)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Facts added by the research team" })).toBeTruthy();
    for (const [h, text] of Object.entries({
      Issue: "issue",
      Rule: "rule",
      Application: "application",
      Conclusion: "conclusion",
    })) {
      expect(screen.getByRole("heading", { level: 3, name: h })).toBeTruthy();
      expect(screen.getByText(QUESTION.answer[text as keyof QuestionDoc["answer"]])).toBeTruthy();
    }
    expect(screen.getByText("Claims and citations (1)")).toBeTruthy();
    expect(screen.getByText("Two witnesses are required.")).toBeTruthy();
    // LQ-11: BG labels are preserved and shown as labels, never as invented records.
    expect(screen.getByText(/background fact label, no separate record/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "F1" }).getAttribute("href")).toBe("#fact-F1");
    // Evidence list in legacy order with excerpts.
    const items = within(citations()).getAllByRole("listitem");
    expect(items.map((i) => within(i).getAllByRole("button")[0]?.textContent)).toEqual([
      "Prevention of Frauds Ordinance s. 2",
      "Prevention of Frauds Ordinance s. 3",
    ]);
    expect(screen.getByText("two or more witnesses")).toBeTruthy();
    // Only review controls are editable; no research text is in a form field.
    for (const box of screen.queryAllByRole("textbox"))
      expect((box as HTMLTextAreaElement).value).not.toContain("witness");
  });

  it("[FR-025][P06-12] shows no agent notes or research status, before or after submission", async () => {
    await show({
      reviews: [
        ownReview("submitted", {
          body: toStored({
            verdict: "Unsure",
            statutesOnly: "No",
            note: "open",
            labels: {},
            suggestions: {},
            missing: [],
          }),
        }),
      ],
    });
    expect(screen.getByText(/Research notes are not shown in this study phase/)).toBeTruthy();
    expect(screen.queryByText(/agent/i)).toBeNull();
    expect(screen.queryByText(/blocker/i)).toBeNull();
  });
});

describe("[F-C5][NFR-07] landmarks (Phase 09)", () => {
  it("every named landmark on the page has its own name, so screen reader users can tell them apart", async () => {
    await show();
    const names = ["region", "complementary", "navigation"].flatMap((role) =>
      screen
        .getAllByRole(role)
        .map((el) => `${role}:${el.getAttribute("aria-label") ?? el.getAttribute("aria-labelledby") ?? ""}`),
    );
    const resolved = names.map((n) => {
      const [role, label] = n.split(":") as [string, string];
      const byId = document.getElementById(label);
      return `${role}:${byId ? byId.textContent : label}`;
    });
    expect(new Set(resolved).size).toBe(resolved.length);
    expect(screen.getByRole("region", { name: "Question and review" })).toBeTruthy();
  });
});

describe("[F-C5][NFR-12][S11] markup in research text is shown as text (Phase 09)", () => {
  it("HTML in the scenario and in statute text never becomes elements or runs script", async () => {
    const payload = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
    const original = QUESTION.background;
    QUESTION.background = `Scenario ${payload}`;
    const base = fakeCorpus();
    const corpus: CorpusSource = {
      ...base,
      getSection: async (v, id) => ({ ...(await base.getSection(v, id)), body: `Section ${payload}` }),
    };
    try {
      const { user } = await show({ corpus });
      expect(screen.getByText(`Scenario ${payload}`)).toBeTruthy();
      await user.click(within(citations()).getByRole("button", { name: "Prevention of Frauds Ordinance s. 3" }));
      expect((await screen.findByTestId("section-body")).textContent).toContain(payload);
      expect(document.querySelector("img[src='x'], script:not([src])")).toBeNull();
      expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
    } finally {
      QUESTION.background = original;
    }
  });
});

describe("[F-C5][P06-4][FR-030][FR-031] entering review fields", () => {
  it("labels toggle and clear, suggestions, missing authorities and the decision are captured and saved on request", async () => {
    const { user, writer } = await show();
    const group = within(citations()).getByRole("group", { name: "Label for Prevention of Frauds Ordinance s. 2" });
    const essential = within(group).getByRole("button", { name: "Essential" });
    await user.click(essential);
    expect(essential.getAttribute("aria-pressed")).toBe("true");
    await user.click(essential);
    expect(essential.getAttribute("aria-pressed")).toBe("false");
    await user.click(within(group).getByRole("button", { name: "Supporting" }));

    const issue = screen.getByRole("heading", { level: 3, name: "Issue" }).parentElement!;
    await user.click(within(issue).getByRole("button", { name: "Suggest a change" }));
    await user.type(screen.getByLabelText("Suggestion for issue"), "Name the exception.");

    await user.click(screen.getByRole("button", { name: "Add missing authority" }));
    await user.type(screen.getByLabelText("Citation, if known"), "Notaries Ordinance s. 31");
    await user.type(screen.getByLabelText("What does it support?"), "Attestation rules.");

    await user.selectOptions(screen.getByLabelText("Can statutes alone answer the question?"), "Yes");
    await user.selectOptions(screen.getByLabelText("Verdict"), "Needs changes");
    await user.type(screen.getByLabelText("Suggestion or unresolved issue"), "Overall note.");

    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByTestId("save-status").textContent).toMatch(/^Saved/));
    const [, body] = writer.save.mock.calls.at(-1)!;
    expect(body).toMatchObject({
      verdict: "Needs changes",
      statutesOnly: "Yes",
      note: "Overall note.",
      labels: { "PROV-A": "Supporting" },
      suggestions: { issue: "Name the exception." },
      missingReasons: expect.any(Object),
    });
    expect(Object.values(body.missingCitations)).toEqual(["Notaries Ordinance s. 31"]);

    await user.click(screen.getByRole("button", { name: "Remove missing source 1" }));
    expect(screen.queryByLabelText("What does it support?")).toBeNull();
  });

  it("[P06-6][SV-3] a failed save is never shown as saved and offers Retry now", async () => {
    const writer = fakeWriter({
      save: vi.fn<ReviewWriter["save"]>(async () =>
        Promise.reject(Object.assign(new Error("x"), { code: "unavailable" })),
      ),
    });
    const { user } = await show({ writer });
    await user.click(within(within(citations()).getAllByRole("group")[0]!).getByRole("button", { name: "Essential" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByTestId("save-status").textContent).toBe("Not saved. Retrying"));
    expect(screen.getByRole("button", { name: "Retry now" })).toBeTruthy();
    expect(screen.getByText(/did not reach the server/)).toBeTruthy();
  });
});

describe("[F-C5][P06-7][FR-032] submission validation (VAL-01 to VAL-06) with legacy messages and focus", () => {
  it("each rule shows its message and focuses the first offending control", async () => {
    const { user } = await show();
    const labelGroup = (i: number) => within(citations()).getAllByRole("group")[i]!;

    await submit(user);
    expect(message()).toBe("Choose a verdict and say whether statutes alone can answer the question.");
    await waitFor(() => expect(document.activeElement?.id).toBe("statutes-only"));

    await user.selectOptions(screen.getByLabelText("Can statutes alone answer the question?"), "No");
    expect(message()).toBe(""); // any edit clears the message
    await user.selectOptions(screen.getByLabelText("Verdict"), "Needs changes");
    await submit(user);
    expect(message()).toBe("Describe the change in the suggestion box or beside the answer or citation.");
    await waitFor(() => expect(document.activeElement?.id).toBe("review-note"));

    await user.selectOptions(screen.getByLabelText("Verdict"), "Unsure");
    await submit(user);
    expect(message()).toBe("Explain what remains unresolved.");

    await user.type(screen.getByLabelText("Suggestion or unresolved issue"), "Unclear date.");
    await submit(user);
    expect(message()).toMatch(/^Label each citation/);
    await waitFor(() =>
      expect(within(labelGroup(0)).getByRole("button", { name: "Essential" })).toBe(document.activeElement),
    );
    expect(screen.getAllByText("Choose a label, or explain below why you cannot.")).toHaveLength(2);

    await user.click(within(labelGroup(0)).getByRole("button", { name: "Essential" }));
    await user.click(within(labelGroup(1)).getByRole("button", { name: "Not needed" }));
    await user.click(screen.getByRole("button", { name: "Add missing authority" }));
    await submit(user);
    expect(message()).toBe("Explain what each missing authority supports, or remove the empty entry.");
    await waitFor(() => expect((document.activeElement as HTMLElement).id).toMatch(/^reason-/));

    await user.type(screen.getByLabelText("What does it support?"), "The rate.");
    await user.selectOptions(screen.getByLabelText("Verdict"), "Approve");
    await submit(user);
    expect(message()).toBe("Use Needs changes or Unsure when the draft still needs an authority.");
    await waitFor(() => expect(document.activeElement?.id).toBe("verdict"));
  });
});

describe("[F-C5][P08][FR-034][FR-035] confirmation, submission and the read-only view", () => {
  it("a valid review opens the summary; confirming submits once and locks the review", async () => {
    const { user, writer } = await show();
    const groups = within(citations()).getAllByRole("group");
    await user.click(within(groups[0]!).getByRole("button", { name: "Essential" }));
    await user.click(within(groups[1]!).getByRole("button", { name: "Supporting" }));
    await user.selectOptions(screen.getByLabelText("Can statutes alone answer the question?"), "Yes");
    await user.selectOptions(screen.getByLabelText("Verdict"), "Approve");
    await submit(user);
    const dialog = await screen.findByRole("dialog", { name: "Submit this review?" });
    expect(within(dialog).getByText("Verdict: Approve · Statutes alone: Yes")).toBeTruthy();
    expect(within(dialog).getByText(/Citations labelled: 2 of 2 · Suggestions: 0 · Missing: 0/)).toBeTruthy();
    expect(within(dialog).getByText("Submitted reviews can't be changed or withdrawn.")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Submit review" }));
    await waitFor(() => expect(screen.getByText(/This review is final/)).toBeTruthy());
    expect(writer.submit).toHaveBeenCalledTimes(1);
    // Blur flushes saved a draft first, so the submission is the next revision of that document.
    const saves = writer.save.mock.calls.length;
    expect(writer.submit.mock.calls[0]).toEqual([
      expect.objectContaining({ questionId: QID }),
      expect.objectContaining({ verdict: "Approve" }),
      saves + 1,
      saves === 0,
    ]);
    expect(screen.queryByRole("button", { name: "Submit review" })).toBeNull();
    for (const b of within(citations()).getAllByRole("button", { name: "Essential" }))
      expect((b as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Verdict") as HTMLSelectElement).disabled).toBe(true);
  });

  it("Keep editing closes the summary without submitting", async () => {
    const { user, writer } = await show({
      reviews: [
        ownReview("draft", {
          body: toStored({
            verdict: "Unsure",
            statutesOnly: "No",
            note: "open",
            labels: { "PROV-A": "Essential", "PROV-B": "Essential" },
            suggestions: {},
            missing: [],
          }),
        }),
      ],
    });
    await submit(user);
    await user.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(writer.submit).not.toHaveBeenCalled();
  });
});

describe("[F-C5][P06-9][FR-036] a change from another tab", () => {
  it("is adopted when clean, and is a conflict with Compare and Use latest when local edits exist", async () => {
    const base = toStored({
      verdict: "Unsure",
      statutesOnly: "No",
      note: "first",
      labels: {},
      suggestions: {},
      missing: [],
    });
    const { user, data } = await show({ reviews: [ownReview("draft", { revision: 2, body: base })] });
    await act(async () =>
      data.emitReviews([ownReview("draft", { revision: 3, body: { ...base, note: "from tab B" } })]),
    );
    expect((screen.getByLabelText("Suggestion or unresolved issue") as HTMLTextAreaElement).value).toBe("from tab B");

    await user.type(screen.getByLabelText("Suggestion or unresolved issue"), " plus mine");
    await act(async () =>
      data.emitReviews([ownReview("draft", { revision: 4, body: { ...base, note: "tab B again" } })]),
    );
    expect(await screen.findByText(/This review was changed in another tab or device/)).toBeTruthy();
    expect(screen.getByTestId("save-status").textContent).toBe("Changed elsewhere");
    await user.click(screen.getByRole("button", { name: "Compare" }));
    const compare = await screen.findByRole("dialog", { name: /Compare your changes/ });
    expect(within(compare).getByText("from tab B plus mine")).toBeTruthy();
    expect(within(compare).getByText("tab B again")).toBeTruthy();
    await user.click(within(compare).getByRole("button", { name: "Close" }));
    await user.click(screen.getByRole("button", { name: "Use latest" }));
    expect((screen.getByLabelText("Suggestion or unresolved issue") as HTMLTextAreaElement).value).toBe("tab B again");
  });
});

describe("[F-C5][P07][FR-020 to FR-024] statute source viewer", () => {
  it("opens the exact section with highlight, edition, source link, temporal warning and amendments; Back returns", async () => {
    const { user, router } = await show();
    await user.click(within(citations()).getByRole("button", { name: "Prevention of Frauds Ordinance s. 2" }));
    expect(await screen.findByRole("heading", { name: "Statute source" })).toBeTruthy();
    expect(router.state.location.search).toBe("?source=ACT1%2Fs2&cite=PROV-A");
    expect(screen.getByRole("heading", { name: "s. 2 · Sale of land" })).toBeTruthy();
    expect(screen.getByText("2019 consolidated edition · LawNet")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Open source/ });
    expect(link.getAttribute("href")).toBe("https://example.test/pfo");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByText("This edition does not establish the wording in force on 2019-04-01.")).toBeTruthy();
    expect(screen.getByTestId("section-body").querySelector("mark")?.textContent).toBe(
      "in the presence of two or more witnesses",
    );
    expect(screen.getByText("Amendment text unavailable in this corpus.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "ACT2 · 1990 · amended" }));
    expect(await screen.findByRole("heading", { name: "s. 1 · Amendment" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Open principal Act" }));
    expect(await screen.findByRole("heading", { name: "s. 2 · Sale of land" })).toBeTruthy();
    expect(screen.getByTestId("section-body").querySelector("mark")).toBeNull(); // not opened from a citation
    await user.click(screen.getByRole("button", { name: "Back to citations" }));
    expect(await screen.findByRole("heading", { name: "Cited provisions (2)" })).toBeTruthy();
  });

  it("[FR-022] a repeated excerpt is not highlighted; the subsection warning is shown", async () => {
    const { user } = await show();
    await user.click(within(citations()).getByRole("button", { name: "Prevention of Frauds Ordinance s. 3" }));
    expect(await screen.findByText("The cited subsection could not be highlighted exactly.")).toBeTruthy();
    expect(screen.getByTestId("section-body").querySelector("mark")).toBeNull();
  });

  it("[FR-024][U-U7] a late answer for an earlier citation never replaces the section now open (Phase 09)", async () => {
    const base = fakeCorpus();
    let releaseS2: () => void = () => undefined;
    const slowS2 = new Promise<void>((resolve) => {
      releaseS2 = resolve;
    });
    const corpus: CorpusSource = {
      ...base,
      getSection: async (v, id) => {
        if (id === "ACT1/s2") await slowS2;
        return base.getSection(v, id);
      },
    };
    const { user } = await show({ corpus });
    await user.click(within(citations()).getByRole("button", { name: "Prevention of Frauds Ordinance s. 2" }));
    await user.click(await screen.findByRole("button", { name: "Back to citations" }));
    await user.click(within(citations()).getByRole("button", { name: "Prevention of Frauds Ordinance s. 3" }));
    expect(await screen.findByRole("heading", { name: "s. 3 · Witnesses" })).toBeTruthy();
    await act(async () => {
      releaseS2();
      await slowS2;
    });
    expect(screen.getByRole("heading", { name: "s. 3 · Witnesses" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "s. 2 · Sale of land" })).toBeNull();
    expect(screen.getByTestId("section-body").textContent).toContain("A witness and a witness.");
  });

  it("[FR-024] a load failure offers Retry and Back", async () => {
    const { user } = await show({ corpus: fakeCorpus(true) });
    await user.click(within(citations()).getByRole("button", { name: "Prevention of Frauds Ordinance s. 2" }));
    expect(await screen.findByText("Source text could not be loaded.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry source" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to citations" })).toBeTruthy();
  });
});

describe("[F-C5][P06-3][FR-015] narrow layouts", () => {
  it("below 1040px the queue and citations open as drawers, and draft text survives opening and closing them", async () => {
    viewport = 800;
    const { user } = await show();
    expect(screen.queryByRole("complementary", { name: "Citations and sources" })).toBeNull();
    await user.selectOptions(screen.getByLabelText("Verdict"), "Unsure");
    await user.type(screen.getByLabelText("Suggestion or unresolved issue"), "Kept while drawers move.");
    await user.click(screen.getByRole("button", { name: "Citations" }));
    const drawer = await screen.findByRole("dialog", { name: "Citations and sources" });
    await user.click(within(drawer).getAllByRole("button", { name: "Essential" })[0]!);
    await user.click(within(drawer).getByRole("button", { name: "Close" }));
    await user.click(screen.getByRole("button", { name: "Questions" }));
    expect(await screen.findByRole("dialog", { name: "Question list" })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect((screen.getByLabelText("Suggestion or unresolved issue") as HTMLTextAreaElement).value).toBe(
      "Kept while drawers move.",
    );
  });
});

describe("[F-C5][P06-3][FR-015] 1040 to 1279 px: the queue is a 56 px rail (Phase 09)", () => {
  it("shows the rail with progress, opens the list as a drawer from it, and keeps the citations inline", async () => {
    viewport = 1100;
    const { user } = await show();
    const rail = screen.getByRole("navigation", { name: "Question list" });
    expect(screen.getByRole("complementary", { name: "Citations and sources" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Citations" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Questions" })).toHaveLength(1);
    const open = within(rail).getByRole("button", { name: "Questions" });
    expect(open.getAttribute("aria-expanded")).toBe("false");
    expect(rail.textContent).toMatch(/\d+\/\d+/);
    await user.selectOptions(screen.getByLabelText("Verdict"), "Unsure");
    await user.type(screen.getByLabelText("Suggestion or unresolved issue"), "Kept beside the rail.");
    await user.click(open);
    const list = await screen.findByRole("dialog", { name: "Question list" });
    await user.click(within(list).getByRole("button", { name: "Close" }));
    expect((screen.getByLabelText("Suggestion or unresolved issue") as HTMLTextAreaElement).value).toBe(
      "Kept beside the rail.",
    );
  });
});

// Phase 08 security review: losing access while the question is open (ST-A3, ST-A6; SECURITY.md S30).
describe("[F-C5][ST-A6][ST-A3][S30] lost access removes research content and keeps only the reviewer's input", () => {
  const RESTRICTED = [
    "Can the buyer rescind the sale?",
    "A sold land to B by a notarially executed deed.",
    "Two witnesses are required.",
  ];

  async function withUnsavedNote() {
    const ctx = await show();
    await ctx.user.selectOptions(screen.getByLabelText("Verdict", { exact: true }), "Unsure");
    await ctx.user.type(
      screen.getByLabelText("Suggestion or unresolved issue", { exact: true }),
      "Witness rule unclear",
    );
    return ctx;
  }

  it("revoked with unsaved text: question, facts, claims and citations disappear; the text can be copied", async () => {
    const { data, writer } = await withUnsavedNote();
    const saves = writer.save.mock.calls.length;
    act(() => data.emitAssignments([{ ...ownAssignment(), active: false }]));
    await screen.findByText("This question is no longer assigned to you. Your saved work is kept.");
    for (const text of RESTRICTED) expect(screen.queryByText(text, { exact: false })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Scenario" })).toBeNull();
    expect(screen.queryByText("Prevention of Frauds Ordinance s. 2", { exact: false })).toBeNull();
    const copy = screen.getByLabelText("Everything you entered, as plain text");
    expect((copy as HTMLTextAreaElement).value).toContain("Witness rule unclear");
    expect((copy as HTMLTextAreaElement).value).toContain("Verdict: Unsure");
    expect(
      (screen.getByLabelText("Suggestion or unresolved issue", { exact: true }) as HTMLTextAreaElement).value,
    ).toBe("Witness rule unclear");
    expect((screen.getByLabelText("Verdict", { exact: true }) as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Submit review" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("link", { name: "Back to your reviews" })).toBeTruthy();
    expect(writer.save.mock.calls.length).toBe(saves);
    expect(writer.submit).not.toHaveBeenCalled();
  });

  it("suspended with unsaved text: the same reduced view, pointing to the account status", async () => {
    const { session } = await withUnsavedNote();
    act(() => session.profile(userA.uid, ready("suspended", "R01")));
    await screen.findByText("Your access has been paused. Nothing more can be saved.");
    for (const text of RESTRICTED) expect(screen.queryByText(text, { exact: false })).toBeNull();
    expect(screen.getByRole("link", { name: "See your account status" })).toBeTruthy();
    expect((screen.getByLabelText("Everything you entered, as plain text") as HTMLTextAreaElement).value).toContain(
      "Witness rule unclear",
    );
  });

  it("assignment listener refused, then suspended (offline suspension, F-E38): the text is kept, nothing saved", async () => {
    const { data, session, writer } = await withUnsavedNote();
    const saves = writer.save.mock.calls.length;
    act(() => data.failAssignments("permission-denied"));
    await screen.findByText("Your access to this question could not be confirmed. Nothing more can be saved here.");
    for (const text of RESTRICTED) expect(screen.queryByText(text, { exact: false })).toBeNull();
    expect((screen.getByLabelText("Everything you entered, as plain text") as HTMLTextAreaElement).value).toContain(
      "Witness rule unclear",
    );
    act(() => session.profile(userA.uid, ready("suspended", "R01")));
    await screen.findByText("Your access has been paused. Nothing more can be saved.");
    expect((screen.getByLabelText("Everything you entered, as plain text") as HTMLTextAreaElement).value).toContain(
      "Witness rule unclear",
    );
    expect(writer.save.mock.calls.length).toBe(saves);
    expect(writer.submit).not.toHaveBeenCalled();
  });

  it("revoked with nothing unsaved: no copy box, and the question content is gone too", async () => {
    const { data } = await show();
    act(() => data.emitAssignments([{ ...ownAssignment(), active: false }]));
    await screen.findByText("This question is no longer assigned to you. Your saved work is kept.");
    expect(screen.queryByLabelText("Everything you entered, as plain text")).toBeNull();
    for (const text of RESTRICTED) expect(screen.queryByText(text, { exact: false })).toBeNull();
  });
});
