# Legal QA review portal: design system

| Field | Value |
| --- | --- |
| Status | Phase 03 proposal for approval. No frontend code exists yet. |
| Date | 2026-12-06 |
| Source | `Draftly-LK/draftly-platform` at commit `b7b7591`, read-only shallow clone outside this repository; nothing modified |
| Related | `UI_UX_SPECIFICATION.md`, `ARCHITECTURE.md` ADR-009 to ADR-011 |

The portal must look like part of Draftly while staying independently
buildable and deployable. It achieves that by copying Draftly's design
tokens, licensed fonts and component conventions into the portal, recording
where each one came from. Nothing is imported from draftly-platform at build
time or run time.

## 1. What is reused, adapted or excluded

| Element | draftly-platform source | Portal treatment |
| --- | --- | --- |
| Colour, border, state and shadow tokens | `frontend/src/styles/globals.css` lines 5–100 | Reused verbatim in `tokens.css` (§3) |
| Type scale | `frontend/tailwind.config.ts` lines 15–24 | Reused, ported to Tailwind v4 `@theme` (§4) |
| Fonts: IBM Plex Sans, Source Serif 4 | `frontend/src/app/fonts/*.woff2` and `*.OFL.txt` | Reused byte-for-byte with their OFL 1.1 licence files (§5) |
| Fonts: Noto Sans and Noto Serif Sinhala | Same folder | Not included. The UI is English only (OQ-04); add them with their licences if a Sinhala UI is approved. |
| Radius, shadows, focus ring, reduced motion, print rules | `tailwind.config.ts`, `globals.css` lines 100–205 | Reused (§4, §7) |
| Button, field and status conventions | `components/ui/button.tsx`, `field.tsx`, `status-chip.tsx`, `status-badge.tsx` | Visual rules re-implemented on shadcn/ui primitives (§6); no code copied wholesale |
| Navy backdrop (gradient plus parcel texture) | `components/shell/navy-backdrop.tsx`, platform `CLAUDE.md` design rules | Re-created from the written rule for the sign-in panel and admin sidebar only (§7.3) |
| UI rules (status never colour alone, icon sizes, no zinc or slate greys, allowed gradients) | Platform `CLAUDE.md`, "Design system (enforced, not advisory)" | Adopted as rules for the portal (§8) |
| Logo marks `frontend/public/images/logo-mark-*.png` | No licence note found | Used from the UI enhancement (2026-12-06) at the project lead's direction, as re-centred web copies `brand-mark-*.png` (§7.4). **D10 owner confirmation is still outstanding.** |
| `landing-page/` (all tokens, fonts, images, scripts) | A scraped copy of a third-party site | **Excluded entirely** (R12) |
| Aceternity effects, Clerk, next-intl, zustand, Tiptap, Next.js | Platform runtime dependencies | Not used; the portal needs none of them |

## 2. Technology and tooling

| Concern | Choice | Notes |
| --- | --- | --- |
| Styling engine | Tailwind CSS v4 through `@tailwindcss/vite` | CSS-first configuration; no `tailwind.config.ts` |
| Primitives | shadcn/ui source files copied into `frontend/src/components/ui/`, built on individual `@radix-ui/react-*` packages | Only the primitives in §6.1. Classes are rewritten to Draftly utilities (§6.2). |
| Variant composition | `Record<Variant, string>` maps plus `cn()` (`clsx` + `tailwind-merge` v3) | Same pattern as draftly-platform; no `class-variance-authority` |
| Icons | `lucide-react` | Same library as draftly-platform |
| Animation | CSS transitions only | No `tw-animate-css` unless a primitive needs entry animations; reduced motion always respected |

Versions are chosen in Phase 04 under the existing rule: exact pins, public
for at least two weeks.

## 3. Tokens (`frontend/src/styles/tokens.css`)

Values are copied verbatim from draftly-platform `frontend/src/styles/globals.css`
at commit `b7b7591`. The file header records that source. Re-syncing is a
reviewed change, not an automatic one.

| Group | Tokens and values |
| --- | --- |
| Surfaces | `--canvas #f3f5f8`, `--surface #ffffff`, `--bg var(--canvas)` |
| Text | `--ink #0f1b2e`, `--muted-ink #566377`, `--text-primary var(--ink)`, `--text-secondary var(--muted-ink)` |
| Borders | `--border #dce2ea`, `--border-strong #a7b3c2`, `--border-control #7b8899`, `--border-active rgb(15 31 56 / 0.15)` |
| Interaction | `--hover-bg #eef2f7`, `--active-bg #e2e8f0`, `--selected-bg #eaf0f8`, `--ring #1b3358`, `--ring-on-dark #c69436` |
| Disabled | `--disabled-fg #929dac`, `--disabled-bg #eef1f5` |
| Navy | `--navy-950 #0b1628`, `--navy-900 #0f1f38`, `--navy-800 #172b4b`, `--forest #1b3358`, `--surface-inverse var(--navy-900)` |
| Gold | `--gold #c69436`, `--gold-strong #74510f`, `--gold-soft #f6eedc`, `--gold-hover #b78628` |
| Primary action | `--primary-bg rgb(249 232 198 / 0.96)`, `--primary-end rgb(237 205 147 / 0.96)`, `--primary-hover #f5deb0`, `--primary-pressed #f9edc8`, `--primary-border #ad7b24`, `--primary-icon #95651c`, `--primary-ink var(--navy-950)` |
| Status | `--teal #176b75` / `--teal-bg #e0eef0` (info); `--red #a43d45` / `--red-bg #f5e3e5` / `--red-hover #8b323a` (danger); `--success #1f6b3a` / `--success-bg #e4f1e8`; `--amber var(--border-control)` / `--amber-bg var(--hover-bg)` / `--amber-text var(--ink)` (warning) |
| On dark | `--on-dark var(--canvas)`, `--on-dark-muted`, `--border-on-dark`, `--panel-dark`, `--scrim` (all `color-mix` as in the source) |
| Shadows | `--shadow-popover 0 8px 24px rgb(15 27 46 / 0.12)`, `--shadow-dialog 0 16px 48px rgb(15 27 46 / 0.16)`, `--shadow-toast 0 6px 20px rgb(15 27 46 / 0.14)`, `--shadow-sidebar 6px 0 16px -8px rgb(11 22 40 / 0.55)` |
| Chart (portal) | `--chart-submitted var(--success)`, `--chart-draft` (`--teal` 55% with white), `--chart-not-started var(--border)`: the review-status hues; draft is lightened so it stays distinct from submitted (OKLab ΔE 19.6 normal vision, 17.5 protan/deutan) |
| Scrollbars (portal) | `--scrollbar-thumb` (`--muted-ink` at 45%), `--scrollbar-thumb-hover` (70%); on `data-surface="inverse"`, `--on-dark` at 28% / 45%. Applied in `globals.css`: 10 px, rounded thumb, clear track, no arrow buttons; mouse and trackpad only, never in forced colours |
| Scale controls | `--type-scale 1`, `--lh-scale 1` |

Two tokens differ between draftly-platform's documentation and its code:

- `amber-text`: the docs say `#784405`, the code uses `var(--ink)`.
- `selected-bg`: the docs say `#EAF0F7`, the code uses `#eaf0f8`.

The portal follows the code, which is what users see today. The discrepancy
should be raised with the platform owners.

Portal-only tokens are added only when a portal feature needs them, and
each is derived from existing tokens:

| Token | Value | Use |
| --- | --- | --- |
| `--highlight-bg` | `var(--gold-soft)` | Statute pinpoint highlight (`<mark>`) |
| `--highlight-edge` | `var(--gold-strong)` | 2px underline on the highlight, so the highlight does not rely on colour alone |
| `--pane-queue` | `280px` | Queue pane width |
| `--pane-evidence` | `min(440px, 34vw)` | Evidence pane width |
| `--reading-measure` | `72ch` | Maximum line length for legal prose |

## 4. Tailwind v4 theme (`frontend/src/styles/globals.css`)

```css
@import "tailwindcss";
@import "./tokens.css";

@theme inline {
  /* Remove Tailwind's default palette and type scale: only Draftly tokens exist
     (this also enforces "no zinc/slate greys"). */
  --color-*: initial;
  --text-*: initial;

  --color-canvas: var(--canvas);
  --color-surface: var(--surface);
  --color-ink: var(--ink);
  --color-muted-ink: var(--muted-ink);
  --color-border: var(--border);
  --color-border-strong: var(--border-strong);
  --color-border-control: var(--border-control);
  --color-ring: var(--ring);
  --color-hover-bg: var(--hover-bg);
  --color-active-bg: var(--active-bg);
  --color-selected-bg: var(--selected-bg);
  /* … one line per token in section 3 … */

  --font-ui: "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif;
  --font-display: "Source Serif 4", Georgia, serif;

  --text-xs: calc(12px * var(--type-scale));      --text-xs--line-height: calc(16px * var(--lh-scale));
  --text-compact: calc(13px * var(--type-scale)); --text-compact--line-height: calc(20px * var(--lh-scale));
  --text-sm: calc(14px * var(--type-scale));      --text-sm--line-height: calc(20px * var(--lh-scale));
  --text-base: calc(16px * var(--type-scale));    --text-base--line-height: calc(24px * var(--lh-scale));
  --text-lg: calc(18px * var(--type-scale));      --text-lg--line-height: calc(26px * var(--lh-scale));
  --text-xl: calc(20px * var(--type-scale));      --text-xl--line-height: calc(28px * var(--lh-scale));
  --text-2xl: calc(24px * var(--type-scale));     --text-2xl--line-height: calc(32px * var(--lh-scale));
  --text-3xl: calc(30px * var(--type-scale));     --text-3xl--line-height: calc(38px * var(--lh-scale));

  --radius-ui: 12px;        /* platform DEFAULT */
  --radius-card: 16px;
  --radius-dialog: 16px;
  --radius-control: 9999px; /* pills: buttons, inputs, chips */

  --shadow-popover: var(--shadow-popover);
  --shadow-dialog: var(--shadow-dialog);
  --shadow-toast: var(--shadow-toast);
  --shadow-sidebar: var(--shadow-sidebar);

  --breakpoint-phone: 43.75rem;      /* 700px: legacy queue drawer breakpoint */
  --breakpoint-workspace: 65rem;     /* 1040px: legacy evidence drawer breakpoint */
  --breakpoint-wide: 80rem;          /* 1280px: three full panes */
}

@layer base { /* body font, focus ring, reduced motion, print: section 7 */ }
@layer utilities { .primary-action { background-image: var(--primary-gradient); } /* as platform */ }
```

Rules for the port:

- Never use the bare `rounded` utility. Its meaning differs between Tailwind
  v3 and v4. Use `rounded-ui`, `rounded-card`, `rounded-dialog` or
  `rounded-control`.
- The platform's `rail:` sidebar variant becomes
  `@custom-variant rail (...)` only if the admin sidebar gets a collapsed
  rail (§7.3).
- `tailwind-merge` v3 is configured with the custom radius and font-size
  names, as the platform's `cn()` does, so the classes merge correctly.

## 5. Typography

| Role | Family | Size and line height | Weight | Use |
| --- | --- | --- | --- | --- |
| Display | Source Serif 4 | `text-3xl` (30/38) | 600 | Landing headline, page titles in the page header band |
| Heading 1 | IBM Plex Sans | `text-2xl` (24/32) | 600 | "Scenario" heading in the workspace, admin page titles |
| Heading 2 | IBM Plex Sans | `text-xl` (20/28) | 600 | Workspace sections: Question, Proposed answer, Missing authorities, Review decision |
| Heading 3 | IBM Plex Sans | `text-lg` (18/26) | 600 | IRAC parts, statute section heading |
| Reading prose | IBM Plex Sans | `text-base` (16/24) at most `72ch` wide | 400 | Scenario, question, IRAC text, statute text |
| UI text | IBM Plex Sans | `text-sm` (14/20) | 400 / 500 | Controls, tables, panes |
| Meta | IBM Plex Sans | `text-compact` (13/20) or `text-xs` (12/16) | 400 | IDs, dates, help text |

- **Weights:** Plex is served for 400–600 and Source Serif 4 for 500–700,
  the same ranges draftly-platform uses.
- **Spacing:** headings use letter-spacing `-0.01em`; display text uses
  `-0.015em`.
- **Numerals:** tables, counts and times use tabular numerals.
- **Reading prose is larger than UI text** (16px against 14px) because
  lawyers read long statutory text in it. The platform's body text is 14px.
- **Font loading:** `@font-face` with `font-display: swap`, the
  `woff2-variations` format, and `<link rel="preload">` for Plex only.
  Fonts are self-hosted: no Google Fonts request, so the CSP keeps
  `font-src 'self'`.
- **Fonts copied** to `frontend/src/assets/fonts/`:
  - `ibm-plex-sans.woff2` (SHA-256 `e291b60b…f04361c`) with
    `ibm-plex-sans.OFL.txt` (`7e6b2818…adb07da`). Copyright 2017 IBM Corp.;
    "Plex" is a Reserved Font Name.
  - `source-serif-4.woff2` (`11003b78…b315e7`) with
    `source-serif-4.OFL.txt` (`5f94c3fd…ebf9fd9`). Copyright 2014 The Source
    Serif 4 Project Authors.
  - A `README.md` recording the draftly-platform commit, the upstream
    google/fonts commit `34596296…`, the checksums above and the licence.
    Phase 04 verifies the checksums after copying.
- **OFL obligations:** each font ships with its licence text. The fonts are
  not modified, renamed or sold on their own. The application's "About and
  licences" section (Account page) lists both fonts.

## 6. Components

### 6.1 Primitives (`components/ui/`)

| Component | Base | Variants and states | Platform reference |
| --- | --- | --- | --- |
| `Button` | native `<button>` | `primary` (cream gradient, navy text, amber outline, amber 16px icon), `secondary`, `ghost`, `destructive`; sizes `md` (min 40px, 44px on coarse pointers) and `sm`; `loading` keeps focus and sets `aria-busy` | `button.tsx` |
| `IconButton` | `Button` plus `Tooltip` | Requires an accessible name | `icon-button.tsx` |
| `Field`, `TextArea`, `Select`, `SearchInput` | native controls | Label, help, error with icon, `aria-invalid`, `aria-describedby`; 3.61:1 boundary (`border-control`) | `field.tsx` |
| `Dialog`, `AlertDialog` | `@radix-ui/react-dialog`, `@radix-ui/react-alert-dialog` | Focus trap, return focus to the opener, Escape closes, title required | `command-palette.tsx` uses Radix Dialog |
| `Sheet` (drawer) | `@radix-ui/react-dialog` | Left (queue) and right (evidence) drawers below the breakpoints | legacy `panel-dialog` |
| `DropdownMenu` | `@radix-ui/react-dropdown-menu` | Account menu, row actions | `menu.tsx` |
| `Tooltip` | `@radix-ui/react-tooltip` | Rendered in a portal; never the only place information lives | `tooltip.tsx` |
| `ToggleGroup` | `@radix-ui/react-toggle-group` (single, deselectable) | Citation label choice: Essential / Supporting / Not needed. Pressing the chosen label again clears it, as legacy does. | legacy label buttons |
| `Collapsible` | `@radix-ui/react-collapsible` | "Claims and citations (n)" under each IRAC part | legacy `<details>` |
| `StatusChip`, `StatusBadge` | span | Tones `neutral`, `success`, `warning`, `danger`, `info`; always icon plus text | `status-chip.tsx`, `status-badge.tsx` |
| `Alert`, `InlineNotice` | `div role="status"` or `role="alert"` | info, warning, danger, success | `alert.tsx` |
| `Skeleton` | div | Respects reduced motion | `skeleton.tsx` |
| `EmptyState`, `ErrorState` | composite | 24px icon, title, guidance, optional action | `empty-state.tsx`, `error-state.tsx` |
| `Progress` | native `<progress>` with a visible text label | Bulk assignment progress | legacy queue |
| `DonutChart` | SVG `role="img"` plus a legend list | Reviewer progress: submitted, draft, not started in the review-status hues (`--chart-*`), 2px surface gaps, the share in the centre (the pointed-at part on hover), every count in the legend and every name, count and share in the accessible name | `donut-chart.tsx` |
| `Toast` | `role="status"` live region | Non-blocking confirmations only; nothing important appears only in a toast | `--shadow-toast` |
| `Table` | native `<table>` | 40–44px rows, tabular numerals, sortable headers as buttons. Headers are centred; short values (IDs, statuses, dates, counts, names, actions) are centred; running text of several words is left-aligned (`tdText` in `features/admin/common.tsx`) | platform table rule |
| `Kbd` | `<kbd>` | Keyboard shortcut hints | — |

### 6.2 Converting shadcn/ui source

shadcn components reference shadcn's own token names (`bg-primary`,
`bg-accent`, `text-muted-foreground`, `border-input`, `bg-popover`,
`bg-destructive`). The portal does **not** add those tokens. Defining both
naming schemes would create a duplicate styling system, and shadcn's
`--accent` (a hover background) collides with Draftly's `--accent` (gold).
Each copied component is edited once, using this mapping:

| shadcn class | Draftly class |
| --- | --- |
| `bg-background`, `bg-card`, `bg-popover` | `bg-surface` (dialogs, popovers), `bg-canvas` (page) |
| `text-foreground`, `text-card-foreground`, `text-popover-foreground` | `text-ink` |
| `text-muted-foreground` | `text-muted-ink` |
| `bg-muted` | `bg-hover-bg` |
| `bg-accent`, `hover:bg-accent`, `focus:bg-accent` | `bg-hover-bg` / `bg-selected-bg` |
| `border`, `border-input` | `border-border` (decorative) / `border-border-control` (controls) |
| `ring-ring`, `focus-visible:ring-*` | the global `:focus-visible` outline (§7.1) |
| `bg-primary text-primary-foreground` | `Button variant="primary"` |
| `bg-destructive` | `bg-red text-white` |
| `rounded-md`, `rounded-lg` | `rounded-control` (controls), `rounded-card`, `rounded-dialog` |
| `shadow-md`, `shadow-lg` | `shadow-popover`, `shadow-dialog` |

A lint check in Phase 04 fails the build on any shadcn token class or bare
`rounded` left in `components/ui/`.

### 6.3 Layout and composite components (`components/layout/`)

| Component | Purpose |
| --- | --- |
| `PublicLayout` | Landing and sign-in, split screen: law photograph under a navy overlay with the brand and headline (58%), sign-in panel on the light canvas (42%). Below 1024px the image is a band above the panel. |
| `AccessLayout` | Pending, suspended, denied, session and error pages: centred card, no navigation into restricted areas |
| `AppShell` (`app-shell.tsx`) | Every signed-in page, reviewer and admin: `Sidebar`, a sticky 56px header with breadcrumbs (`crumbsFor`), and the page. Below 1024px the header has an "Open navigation" button and the navigation is a left drawer. |
| `Sidebar` (`sidebar.tsx`) | Navy navigation, 248px expanded and 64px collapsed. Brand row (logo and collapse button) aligned with the header; "Workspace" and "Administration" groups; account menu at the bottom; tooltips when collapsed. The choice is kept in `localStorage` (`draftly.sidebar`). `SidebarInsetContext` gives the workspace the sidebar width for its breakpoints. |
| `WorkspaceLayout` | Three panes (queue, reading, evidence) with independent scrolling, a skip link, and drawers below the breakpoints |
| `AdminLayout` | Admin backend provider and the 1240px page container. Admin sections are links in the shared `Sidebar`. |
| `PageHeader` | `bg-surface` band, serif `text-3xl` title, `max-w-3xl` description (platform `page-header.tsx`) |
| `SaveStatus` | Autosave state (§9): icon plus text, `aria-live="polite"` |

## 7. Foundations

### 7.1 Focus, interaction and motion

- **Focus:** `:focus-visible` draws a 2px outline at 2px offset, `--ring`
  on light surfaces (12.6:1 on white) and `--ring-on-dark` gold on navy
  (6.0:1). It is never removed.
- **Hover and selection:** hover is `bg-hover-bg`, pressed is
  `bg-active-bg`, and the selected state is `bg-selected-bg` **plus**
  a non-colour cue: a check icon or a 2px `--forest` border (§8).
- **Motion:** colour transitions take 150ms. `prefers-reduced-motion`
  removes transitions and animations, as in the platform's `globals.css`.
- **Pointers:** coarse-pointer targets are at least 44px, matching the
  platform's `[@media(pointer:coarse)]:min-h-11`.

### 7.2 Spacing and layout

- Tailwind's default 4px spacing scale. Workspace panes use 16px gutters
  on phones and 24px on desktops.
- Reading prose is capped at `--reading-measure` (72ch). Admin pages are
  capped at 1240px (the platform's `max-w-[1240px]`).
- No card shadows inside the workspace (platform rule). Cards are a border
  plus `bg-surface`.

### 7.3 Navy surfaces

A navy surface is a diagonal gradient (`#1B3156`, then `#0F1F38`, then
`#0B1628`) under a faint parcel-line texture: white lines at 7%, one inline
SVG, never tiled. It is used for the signed-in sidebar and its
drawer (a vertical gradient from `navy-800` to `navy-950`, no texture) and,
as an overlay on the photograph, for the left side of the public pages. Text on it uses `--on-dark`, which is 11.9:1 even on the lightest
gradient stop. The portal re-creates this from the platform's written rule
rather than copying the component; the source is credited in a code
comment (draftly-platform is Apache-2.0).

### 7.4 Brand marks (D10 owner confirmation outstanding)

- **Logo mark:** `assets/brand-mark-blue.png` on light surfaces and
  `brand-mark-white.png` on navy. They are 256×256 copies of the supplied
  `logo-mark-*.png`, centred on the mark's visual centre so it sits in the
  middle of round and square slots. The originals stay out of the
  repository. Provenance is in `frontend/src/assets/README.md`.
- **Wordmark:** the logo mark, the text "Draftly" in Source Serif 4 at
  weight 600, a thin divider, and "Research" in Plex at 500 in
  `--muted-ink`.
- **Hero photograph:** `assets/hero-law-960.webp` and `hero-law-1920.webp`
  (served with `srcset`), web copies of an image supplied by the project
  team. Its licence is not yet recorded.
- **Google mark:** `assets/google-g.svg` on the sign-in button, kept as an
  asset so brand colours stay out of component code (§8).
- **Favicon:** a generated monogram "D" in `--navy-900` on `--canvas`,
  created for the portal rather than copied from draftly-platform.

### 7.5 Print

The guide and the read-only submitted review are printable:

- app chrome and controls are hidden (`data-no-print`)
- text prints black on white
- the highlight prints as an underline
- the URL is printed after each statute link

This follows the platform's `@media print` approach.

## 8. Usage rules

1. **Status is never shown by colour alone.** Every state has an icon and
   text:
   - Not started: `CircleDashed`
   - Draft: `Pencil`
   - Submitted: `CircleCheck`
   - Revoked: `Lock`
   - Saving: `LoaderCircle`
   - Save failed: `TriangleAlert`
   - Offline: `CloudOff`
2. **Icons are lucide**, 16px in tables and inline text, 20px in toolbars,
   24px in empty states, always with a 1.5 stroke. Decorative icons get
   `aria-hidden="true"`.
3. **Two gradients only:** the navy backdrop and the primary button. No
   other gradients, blobs or decorative backgrounds. No Aceternity effects.
4. **One primary button per view region.** Gold fills always carry navy
   text, never white.
5. **No greys outside the tokens.** Tailwind's default palette is removed
   (§4).
6. **`--border-strong` is decorative only.** It measures 2.13:1 on white,
   below the 3:1 needed for a control boundary. Controls use
   `--border-control` (3.61:1).
7. **The citation label control** (Essential, Supporting, Not needed) shows
   its selected state with `bg-selected-bg`, a check icon, a 2px `--forest`
   border and `aria-pressed="true"`. The background colour alone would be
   about 1.1:1 against white.
8. **Legal text keeps its exact source.** No typographic "smartening" of
   quotes, no hyphenation (`hyphens: manual`), and `white-space: pre-wrap`
   wherever the corpus relies on line structure.

## 9. Contrast results (measured)

WCAG 2.x contrast ratios were computed from the token values on 2026-12-06,
with alpha blended over white:

| Pair | Ratio | Needed | Result |
| --- | ---: | ---: | --- |
| `ink` on `surface` / on `canvas` | 17.26 / 15.81 | 4.5 | Pass |
| `muted-ink` on `surface` / `canvas` / `hover-bg` | 6.09 / 5.58 / 5.42 | 4.5 | Pass |
| `ink` on `selected-bg` | 15.06 | 4.5 | Pass |
| `border-control` on `surface` (control boundary) | 3.61 | 3.0 | Pass |
| `border-strong` on `surface` | 2.13 | 3.0 | **Fail: decorative use only** (§8 rule 6) |
| `ring` on `surface` / `canvas` (focus) | 12.64 / 11.58 | 3.0 | Pass |
| `gold` focus ring on `navy-900` | 6.04 | 3.0 | Pass |
| `teal` on `teal-bg` (info chip) | 5.20 | 4.5 | Pass |
| `red` on `red-bg` (danger chip) / `red` on `surface` (error text) | 5.10 / 6.30 | 4.5 | Pass |
| `success` on `success-bg` | 5.60 | 4.5 | Pass |
| `navy-950` on `primary-bg` / on `primary-end` | 15.11 / 12.08 | 4.5 | Pass |
| `primary-border` on `surface`; `primary-icon` on `primary-bg` | 3.73; 4.21 | 3.0 | Pass |
| `canvas` text on `navy-900` / on lightest backdrop stop `#1b3156` | 15.10 / 11.87 | 4.5 | Pass |
| `gold-strong` on `gold-soft` | 6.21 | 4.5 | Pass |
| white on `red` (destructive button) | 6.30 | 4.5 | Pass |
| `ink` on `gold-soft` (statute highlight) | 14.95 | 4.5 | Pass |
| `disabled-fg` on `disabled-bg` | 2.43 | — | Exempt (disabled controls); never used for information |

Phase 09 repeats these checks with axe on the rendered pages.

## 10. Traceability

| Section | SRS IDs |
| --- | --- |
| §1, §7.4 | FR-001, D10, R12 |
| §3–§5 | FR-015, NFR-07, NFR-09 |
| §6 | FR-015, FR-020, FR-030, FR-031, NFR-07, NFR-09 |
| §7–§9 | NFR-07, NFR-08, NFR-12 (fonts are self-hosted, so the CSP stays strict) |
