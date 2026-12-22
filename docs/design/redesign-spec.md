# FitPlan redesign spec (Phase 14) — "Ember"

Status: design direction + implementable spec. No code has been changed by this document.
Audience: one FOUNDATION engineer (first), then five AREA engineers working in parallel worktrees.
Source of truth for what the app looks like today: `design-before/light|dark/*.png` (412 px phone captures) and the
code on `phase-14-redesign`.

Reading order: sections 2–4 are the system (everyone reads them). Section 6 is per screen. Section 7 says which
files you own. Section 8 is the list of things you must not break.

---

## 1. Critique: what is wrong today

Ignore the round "N" badge and the red "1 Issue" pill in the screenshots: they are the Next.js dev overlay.

1. **No hero, so no hierarchy (Today, Progress, Workout tab).** Today stacks nine equal-weight bordered cards
   (score, goal date, "Your week so far", calorie ring, workout, food, plan, weight, activity). The number the user acts
   on most (calories left) sits below the fold; a 100/100 score ring takes the whole first screen. Every card has the
   same border, radius, padding and title size, so nothing reads as primary.
2. **Two competing "primary" colours.** `--primary` is near-black and `--brand` is orange, and screens pick at random:
   "Start workout", "Save profile", "Finish" are orange; "Log this plan", "Save times", "Add front photo" are black;
   links are sometimes `text-primary` (black, 51 uses) and sometimes `text-brand-text`. The user cannot learn what
   "the main action" looks like.
3. **Orange is overused, so it stops meaning anything.** Workout tab: five full-width orange buttons on one screen
   (Start workout + four "Start routine"). Logger: exercise names, rest label, duration and Finish are all orange.
   Food: every meal has an orange "+" disc, an orange bar and an orange-tinted icon tile.
4. **Status colour is ad hoc.** Raw Tailwind `emerald-*` (68 uses), `amber-*` (55), `sky-*` (25), `red-*` are used
   directly, with different shades per screen and no dark-mode pairing. Success text ("Saved.", "Measurements saved.",
   "Reminder times saved.") is a loose green line that appears in a different place on every form.
5. **Inconsistent shape and size.** Radii in use: `md`, `lg` (102), `xl` (155), `2xl` (51), `3xl` (22), `full`.
   Button heights are overridden by hand at almost every call site (`h-9` 29, `h-10` 50, `h-11` 107, `h-12` 49)
   because the `Button` default is 32 px, below the 44 px touch minimum. Back links are "‹ Food" on some pages and
   "← Workout" on others; page titles are `text-2xl` everywhere with no supporting line or actions slot.
6. **The bottom of the screen is a pile-up.** Tab bar, active-workout bar, rest timer and sticky Save bars each
   position themselves. Captures show the active-workout bar covering card content (Today, Body, Reminders, Fasting,
   Plan: "Log this plan" is half hidden) and the routine editor's Cancel/Save bar floating over the set rows.
7. **Flat, grey, low-energy surfaces.** Light mode is white cards on near-white with a hairline: no depth, no warmth.
   Dark mode is pure neutral grey with `bg-muted/30` washes; cards barely separate from the page, and the logger's
   done rows are a saturated green slab that overpowers the numbers inside it.
8. **Numbers are not treated as the product.** Stats ("1,440 kg", "171.5 lb", "13 Apr 2027") use the same Geist
   semibold as body text, units are the same size as the value, and tabular figures are applied inconsistently, so
   timers and columns jitter.
9. **Navigation and IA.** More is a flat 12-row list mixing plan, devices, settings and account; Profile (the account
   entry) is last, Coach is buried, and Units/Appearance are duplicated inside Profile. Workout hides Statistics and
   Exercises as two small grey text links in the header and History inside a collapsed "Schedule & history" row.
   There is no fast path for the three most frequent actions (log food, log weight, start workout) from Today.
10. **Empty and first-run states are paragraphs.** "No strength sets in the last 7 days, so every muscle is ready…",
    "Not enough data yet…", dashed boxes with a sentence. No icon, no single clear action. Charts with one data point
    render as a full-size empty grid (Statistics).
11. **Motion is local to the logger.** Sheets, set-pop and confetti exist, but rings do not animate in, pages do not
    acknowledge presses, skeletons are plain grey blocks that do not match the content shape, and durations/easings
    are hard-coded per rule.
12. **Accessibility gaps.** White on the current light `--brand` is 3.8:1 (fails AA for button labels). Input borders
    (`oklch(0.922)`) are about 1.2:1 against the card. Several icon buttons are 28–36 px. Focus rings are a neutral
    grey that disappears on grey surfaces. Native checkboxes/date inputs are unstyled next to custom controls
    (Reminders, Body).

---

## 2. Direction: "Ember"

**Calm surface, hot signal.** A warm, quiet, paper-and-ink interface where a single ember-orange element on each
screen tells you what matters now. Feels: focused, athletic, warm, precise. Data-rich but glanceable; energetic at the
moments that deserve it (a logged set, a record, a closed ring) and silent the rest of the time.

Principles

1. **One hero per screen.** Each screen has exactly one hero (a number, a ring or a primary action). Everything else
   is one visual step quieter. If two things look primary, one is wrong.
2. **Orange is a signal, not a paint.** Brand orange is reserved for: the single primary action, progress toward the
   user's own goal (calorie ring, score ring, goal progress), and the current/selected state. Status uses the semantic
   colours (success/warning/danger/info). Names, headings and body are ink.
3. **Numbers are the interface.** Big numbers use the display face, condensed and heavy; the unit is smaller and
   muted; every number that updates or lines up in a column is tabular.
4. **Three calm levels.** Page (warm off-white / warm near-black) → card → inset. Depth comes from surface level and a
   very soft shadow, never from heavy borders.
5. **Thumb-first, two taps to log.** Controls are 44 px minimum, primary actions sit in the lower half, and the
   commonest logging actions are reachable from Today in two taps.
6. **Every action answers back, the same way everywhere.** Press feedback on all controls, one inline status style
   in one predictable place, motion that explains (fill, slide, settle) and is fully off under reduced motion.

Identity: our own orange stays the accent, with **ink-coloured text on orange** as the signature (it is also what makes
orange buttons pass AA in both themes). Icons stay lucide. We keep proven layout patterns (set table, week strip, bottom
sheets) but no other product's names, marks, colours or artwork.

---

## 3. Design tokens

### 3.1 What changes in meaning

- `--brand` = fills (primary buttons, rings, bars, selected dots). `--brand-foreground` = ink on those fills, **in both
  themes**. `--brand-text` = orange text/icons on any surface. New `--brand-soft` = tinted background.
- `--primary` **stays neutral ink** (light: near-black; dark: near-white). It is no longer "the primary action colour".
  This keeps every not-yet-migrated `text-primary` link AA-safe. Migration rule for AREA engineers:
  - `text-primary` used as a link/accent → `text-brand-text`.
  - hand-rolled `bg-primary text-primary-foreground` buttons → `<Button>` (default variant is now brand).
  - `border-primary bg-primary/5` "selected" tiles → the **selected** recipe in 4.9.
  - `bg-primary` logo tiles → `bg-brand text-brand-foreground`.
- `--muted`, `--secondary`, `--accent` all resolve to `--surface-2`; `--muted-foreground` is the secondary text level.
- New semantic sets: `success`, `warning`, `danger`, `info`, each with a fill, a `-text` and a `-soft` background.
  Raw `emerald-* / amber-* / red-* / sky-*` classes are replaced by these when a file is touched.
- `--viz-series-*`, `--viz-grid`, `--viz-axis`, `--viz-negative`, `--viz-positive`: **values unchanged** (already
  validated). Charts must sit on `--card`, not directly on the page background.

### 3.2 `:root` and `.dark` (replace the two existing blocks in `src/app/globals.css`)

```css
:root {
  /* Surfaces: page → card → inset → pressed */
  --background: oklch(0.975 0.004 75);   /* #f8f6f4 warm paper */
  --card: oklch(1 0 0);
  --surface-2: oklch(0.955 0.005 75);    /* #f2f0ec inset, tracks, secondary buttons */
  --surface-3: oklch(0.925 0.006 75);    /* #e9e6e2 pressed / hover on surface-2 */
  --popover: oklch(1 0 0);

  /* Text: three levels */
  --foreground: oklch(0.2 0.01 60);          /* #1a1512 ink */
  --muted-foreground: oklch(0.47 0.01 60);   /* #5f5a55 secondary text */
  --text-subtle: oklch(0.6 0.01 60);         /* #857f7a disabled + decorative only (4.0:1): never placeholders or real text */
  --card-foreground: var(--foreground);
  --popover-foreground: var(--foreground);

  /* Neutral roles kept for shadcn compatibility */
  --primary: oklch(0.2 0.01 60);
  --primary-foreground: oklch(0.985 0.002 75);
  --secondary: var(--surface-2);
  --secondary-foreground: var(--foreground);
  --muted: var(--surface-2);
  --accent: var(--surface-2);
  --accent-foreground: var(--foreground);

  /* Lines */
  --border: oklch(0.91 0.005 75);         /* hairlines, card edges, dividers (decorative) */
  --border-strong: oklch(0.62 0.008 75);  /* control outlines: 3.6:1 on card */
  --input: var(--border-strong);
  --ring: oklch(0.6 0.17 43);             /* focus ring: 4.2:1 on card */

  /* Brand (our orange) */
  --brand: oklch(0.66 0.19 43);            /* #ec6011 */
  --brand-foreground: oklch(0.18 0.02 50); /* #190f0a ink on orange: 5.6:1 */
  --brand-text: oklch(0.52 0.16 40);       /* ≈ #b53900: 5.9:1 on card, 5.5:1 on page */
  --brand-soft: oklch(0.95 0.028 55);      /* ≈ #ffeadc */

  /* Status */
  --success: oklch(0.6 0.14 155);
  --success-text: oklch(0.45 0.11 155);
  --success-soft: oklch(0.95 0.045 155);
  --warning: oklch(0.76 0.15 75);
  --warning-text: oklch(0.48 0.1 70);
  --warning-soft: oklch(0.96 0.04 85);
  --destructive: oklch(0.56 0.21 27);
  --destructive-foreground: oklch(1 0 0);  /* 5.2:1 */
  --danger-text: oklch(0.5 0.19 27);
  --danger-soft: oklch(0.955 0.025 25);
  --info-text: oklch(0.48 0.13 250);
  --info-soft: oklch(0.955 0.02 240);
  --done: var(--success-soft);             /* logged set row */

  /* Domain colours (always shown with a text label, never colour alone) */
  --water: oklch(0.62 0.13 235);
  --macro-protein: var(--viz-series-1);
  --macro-carbs: var(--viz-series-3);
  --macro-fat: oklch(0.74 0.15 85);

  /* Data-viz: unchanged */
  --viz-series-1: #2a78d6;
  --viz-series-2: #eb6834;
  --viz-series-3: #1baf7a;
  --viz-grid: #e4e3df;
  --viz-negative: #2a78d6;
  --viz-positive: #e34948;
  --viz-axis: #6b6a66;
  --chart-1: var(--viz-series-1);
  --chart-2: var(--viz-series-2);
  --chart-3: var(--viz-series-3);
  --chart-4: oklch(0.47 0.01 60);
  --chart-5: oklch(0.2 0.01 60);

  /* Shape */
  --radius: 0.75rem;

  /* Elevation (subtle, warm-tinted) */
  --shadow-1: 0 1px 2px oklch(0.2 0.01 60 / 0.05);
  --shadow-2: 0 1px 2px oklch(0.2 0.01 60 / 0.04), 0 6px 16px oklch(0.2 0.01 60 / 0.07);
  --shadow-3: 0 2px 6px oklch(0.2 0.01 60 / 0.06), 0 16px 40px oklch(0.2 0.01 60 / 0.16);

  /* Motion */
  --dur-fast: 120ms;    /* press, hover, colour */
  --dur-base: 200ms;    /* toggles, chips, small moves */
  --dur-slow: 320ms;    /* sheets, bars sliding in */
  --dur-fill: 700ms;    /* rings and progress bars filling on first paint */
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
  --ease-sheet: cubic-bezier(0.32, 0.72, 0, 1);
  --ease-pop: cubic-bezier(0.34, 1.56, 0.64, 1);

  /* Bottom stack contract (see 4.16) */
  --tabbar-h: 4rem;
  --dock-h: 0rem;

  /* Sidebar (desktop) */
  --sidebar: var(--background);
  --sidebar-foreground: var(--foreground);
  --sidebar-primary: var(--brand);
  --sidebar-primary-foreground: var(--brand-foreground);
  --sidebar-accent: var(--surface-2);
  --sidebar-accent-foreground: var(--foreground);
  --sidebar-border: var(--border);
  --sidebar-ring: var(--ring);
}

.dark {
  --background: oklch(0.155 0.004 60);   /* #0e0c0b warm near-black */
  --card: oklch(0.205 0.005 60);         /* #191715 */
  --surface-2: oklch(0.25 0.006 60);     /* #24211f */
  --surface-3: oklch(0.3 0.006 60);      /* #302d2b */
  --popover: oklch(0.23 0.006 60);

  --foreground: oklch(0.965 0.003 75);        /* #f5f3f1 */
  --muted-foreground: oklch(0.74 0.008 70);   /* #aeaaa5: 7.8:1 on card */
  --text-subtle: oklch(0.6 0.008 70);         /* 4.5:1 on card */

  --primary: oklch(0.965 0.003 75);
  --primary-foreground: oklch(0.18 0.02 50);

  --border: oklch(1 0 0 / 9%);
  --border-strong: oklch(0.52 0.008 70);  /* 3.3:1 on card */
  --ring: oklch(0.78 0.14 52);

  --brand: oklch(0.74 0.17 50);            /* #fd8537 */
  --brand-foreground: oklch(0.18 0.02 50); /* 7.7:1 */
  --brand-text: oklch(0.8 0.13 55);        /* ≈ #ffa460: 9.3:1 on card */
  --brand-soft: oklch(0.29 0.05 50);       /* #3f2313 */

  --success: oklch(0.72 0.16 155);
  --success-text: oklch(0.8 0.14 155);
  --success-soft: oklch(0.3 0.06 155);
  --warning: oklch(0.8 0.14 80);
  --warning-text: oklch(0.84 0.12 85);
  --warning-soft: oklch(0.3 0.05 80);
  --destructive: oklch(0.66 0.19 25);
  --destructive-foreground: oklch(0.18 0.02 50);  /* 5.6:1 */
  --danger-text: oklch(0.76 0.14 22);
  --danger-soft: oklch(0.29 0.06 25);
  --info-text: oklch(0.8 0.1 240);
  --info-soft: oklch(0.29 0.04 245);

  --water: oklch(0.74 0.12 235);
  --macro-fat: oklch(0.82 0.14 88);

  --viz-series-1: #3987e5;
  --viz-series-2: #d95926;
  --viz-series-3: #199e70;
  --viz-grid: #2e2e2c;
  --viz-negative: #3987e5;
  --viz-positive: #e66767;
  --viz-axis: #a3a29b;
  --chart-4: oklch(0.74 0.008 70);
  --chart-5: oklch(0.965 0.003 75);

  /* Shadows carry little on dark: separation comes from surface level + hairline */
  --shadow-1: none;
  --shadow-2: 0 6px 18px oklch(0 0 0 / 0.4);
  --shadow-3: 0 16px 40px oklch(0 0 0 / 0.55);
}
```

Variables not listed under `.dark` (`--secondary`, `--muted`, `--accent`, `--input`, `--done`, `--card-foreground`,
`--macro-protein`, `--sidebar*`, motion, radius, bottom stack) are `var()` references and follow automatically.

Measured contrast (WCAG 2.x, oklch → sRGB, script result; out-of-gamut values clipped):

| Pair | Light | Dark | Need |
|---|---|---|---|
| foreground on page / card / surface-2 | 16.9 / 18.1 / 15.9 | 17.7 / 16.2 / 14.5 | 4.5 |
| muted-foreground on page / card / surface-2 / surface-3 | 6.4 / 6.8 / 6.0 / 5.5 | 8.5 / 7.8 / 6.9 / 5.9 | 4.5 |
| text-subtle on card (disabled / decorative only) | 4.0 | 4.5 | 3 |
| brand-foreground on brand (button label) | 5.6 | 7.7 | 4.5 |
| brand-text on page / card / surface-2 / brand-soft | 5.5 / 5.9 / 5.2 / 5.1 | 10.1 / 9.3 / 8.3 / 7.4 | 4.5 |
| success-text on card / success-soft | 7.0 / 6.2 | 10.1 / 7.5 | 4.5 |
| warning-text on card / warning-soft | 6.7 / 5.9 | 10.9 / 8.3 | 4.5 |
| danger-text on card / danger-soft | 6.6 / 5.7 | 7.9 / 6.3 | 4.5 |
| info-text on card / info-soft | 6.5 / 5.7 | 9.7 / 7.6 | 4.5 |
| foreground / muted-foreground on done row | 15.9 / 6.0 | 12.0 / 5.8 | 4.5 |
| destructive-foreground on destructive | 5.2 | 5.6 | 4.5 |
| brand fill vs card / page (graphics) | 3.4 / 3.1 | 7.4 / 8.0 | 3 |
| border-strong vs card (control outline) | 3.6 | 3.3 | 3 |
| ring vs card (focus) | 4.2 | 8.5 | 3 |

Known and accepted: white on light brand is 3.4:1, so **never put white text on `bg-brand`**; light `--warning` and
`--macro-fat` fills are about 2.2:1 against the card, and light `--viz-series-3` is 2.8:1, so these are only used with
an adjacent text label/value (they always are today).

### 3.3 `@theme inline` (merge into the existing block)

Keep every existing line except: replace the seven `--radius-*` calc lines and the `--font-heading` line with the ones
below. Everything else here is new.

```css
@theme inline {
  /* new colour utilities: bg-surface-2, text-subtle, border-strong, bg-brand-soft, text-success-text, … */
  --color-surface-2: var(--surface-2);
  --color-surface-3: var(--surface-3);
  --color-subtle: var(--text-subtle);
  --color-border-strong: var(--border-strong);
  --color-brand-soft: var(--brand-soft);
  --color-success: var(--success);
  --color-success-text: var(--success-text);
  --color-success-soft: var(--success-soft);
  --color-warning: var(--warning);
  --color-warning-text: var(--warning-text);
  --color-warning-soft: var(--warning-soft);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-danger-text: var(--danger-text);
  --color-danger-soft: var(--danger-soft);
  --color-info-text: var(--info-text);
  --color-info-soft: var(--info-soft);
  --color-water: var(--water);
  --color-macro-protein: var(--macro-protein);
  --color-macro-carbs: var(--macro-carbs);
  --color-macro-fat: var(--macro-fat);

  /* fonts */
  --font-display: var(--font-display);
  --font-heading: var(--font-display);

  /* radius scale: replace the seven calc() lines with fixed steps */
  --radius-sm: 0.5rem;    /*  8px  tags, set-table cells */
  --radius-md: 0.625rem;  /* 10px  small buttons, chips inside rows */
  --radius-lg: 0.75rem;   /* 12px  buttons, inputs, list-row icon tiles */
  --radius-xl: 1rem;      /* 16px  inset tiles, stat tiles, banners */
  --radius-2xl: 1.25rem;  /* 20px  cards, list groups */
  --radius-3xl: 1.5rem;   /* 24px  hero cards, sheet top corners, floating bars */
  --radius-4xl: 2rem;

  /* elevation: shadow-card, shadow-raised, shadow-overlay */
  --shadow-card: var(--shadow-1);
  --shadow-raised: var(--shadow-2);
  --shadow-overlay: var(--shadow-3);

  /* easing: ease-out-soft, ease-sheet, ease-pop */
  --ease-out-soft: var(--ease-out);
  --ease-sheet: var(--ease-sheet);
  --ease-pop: var(--ease-pop);
}
```

Radius rule of thumb: **controls 12, tiles 16, cards 20, hero/sheets/floating 24, pills full.** Nothing else.

### 3.4 Spacing rhythm (Tailwind's 4 px scale; use only these)

| Use | Value |
|---|---|
| Page side padding | `px-4` (16) phone, `md:px-8` desktop; content max width `max-w-3xl` |
| Page top padding | `pt-5` phone, `md:pt-8` |
| Between page sections (the page grid gap) | `gap-6` (24) |
| Between cards inside one section | `gap-3` (12) |
| Section header → its content | `gap-3` (12) |
| Card padding | `p-4` (16); hero card `p-5` (20) |
| Inside a card between blocks | `gap-4` (16); tightly related lines `gap-1` (4) |
| List row | `min-h-14 px-4 py-3 gap-3` |
| Icon ↔ label in a control | `gap-2` (8) |

### 3.5 Typography

Fonts (both self-hosted at build by `next/font/google`, so `font-src 'self'` holds; no `<link>` to Google at runtime):

- **Geist** (unchanged, `--font-sans`): all UI text, tables, inputs, timers.
- **Archivo** (new, variable, with the width axis, `--font-display`): page titles and hero/stat numbers only, set
  semi-condensed and heavy for an athletic numeral.
- Geist Mono stays for codes/keys.

`src/app/layout.tsx`:

```ts
import { Archivo, Geist, Geist_Mono } from "next/font/google";
const display = Archivo({ variable: "--font-display", subsets: ["latin"], axes: ["wdth"], display: "swap" });
// add display.variable to the <html> className next to the two Geist variables
```

Verified: Next's bundled Google font data lists Archivo as variable with `wght` 100–900 and `wdth` 62–125, and
`axes` is documented in `node_modules/next/dist/docs/01-app/03-api-reference/02-components/font.md`.
Fallback if the build cannot fetch Archivo: drop the import and set `--font-display: var(--font-sans)` in `:root`; the
utilities below still work (heavier Geist). Do not add any other font source.

Type roles. Standard Tailwind sizes for text; five custom utilities for the display roles (add to `globals.css`):

```css
@utility type-hero {      /* the one hero number on a screen: calories left, score, timer value in a ring */
  font-family: var(--font-display); font-size: 3rem; line-height: 1; font-weight: 800;
  font-stretch: 88%; letter-spacing: -0.02em; font-variant-numeric: tabular-nums;
}
@utility type-stat {      /* stat tiles, goal date, summary numbers */
  font-family: var(--font-display); font-size: 1.625rem; line-height: 1.1; font-weight: 700;
  font-stretch: 90%; letter-spacing: -0.01em; font-variant-numeric: tabular-nums;
}
@utility type-title {     /* page title (h1) */
  font-family: var(--font-display); font-size: 1.75rem; line-height: 1.15; font-weight: 700;
  font-stretch: 92%; letter-spacing: -0.015em;
}
@utility type-overline {  /* date above a title, table column heads, group labels */
  font-size: 0.6875rem; line-height: 1rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase;
}
@utility type-unit {      /* the unit after a hero/stat number: "kcal", "kg", "of 100" */
  font-family: var(--font-sans); font-size: 0.8125rem; line-height: 1; font-weight: 500; letter-spacing: 0;
  color: var(--muted-foreground);
}
```

| Role | Classes | Size / line / weight |
|---|---|---|
| Hero number | `type-hero` | 48 / 48 / 800 display |
| Stat number | `type-stat` | 26 / 29 / 700 display |
| Page title (h1) | `type-title` | 28 / 32 / 700 display |
| Sheet / compact title (h1 in logger, sheet h2) | `text-lg font-semibold` | 18 / 28 / 600 |
| Section heading (h2) | `text-base font-semibold` | 16 / 24 / 600 |
| Card title / row title | `text-[15px] leading-5 font-medium` | 15 / 20 / 500 |
| Body | `text-sm` | 14 / 20 / 400 |
| Secondary / caption | `text-[13px] leading-[18px] text-muted-foreground` | 13 / 18 / 400 |
| Overline / column head | `type-overline text-muted-foreground` | 11 / 16 / 600 caps |
| Tab bar label | `text-[11px] leading-4 font-medium` | 11 / 16 / 500 |
| Button label | `text-[15px] font-semibold` (sm: `text-sm font-medium`) | 15 / — / 600 |
| Input text | `text-base` (never below 16 px: iOS zooms) | 16 / 24 / 400 |

Rules: every changing or column-aligned number gets `tabular-nums` (timers, set table, list trailing values, macros).
Running timers and set-table cells use Geist (`font-sans tabular-nums`), not the display face. Minimum text size 11 px,
and only for overlines/tab labels. Sentence case everywhere; overlines are the only uppercase.

### 3.6 Motion

Replace the hard-coded timings in the existing `.sheet`, `set-pop`, `row-flash`, `trophy-bounce`, `slide-up-in` rules
with the tokens, and add:

```css
.sheet { transition: transform var(--dur-slow) var(--ease-sheet), overlay var(--dur-slow) allow-discrete,
         display var(--dur-slow) allow-discrete; border-radius: 1.5rem 1.5rem 0 0; box-shadow: var(--shadow-3); }
.sheet::backdrop { transition-duration: var(--dur-slow); }
@keyframes row-flash {   /* same inset-shadow technique, token colour */
  0% { box-shadow: inset 0 0 0 100vmax color-mix(in oklch, var(--success) 35%, transparent); }
  100% { box-shadow: inset 0 0 0 100vmax transparent; }
}
@keyframes fade-up { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes ring-fill { from { stroke-dashoffset: var(--ring-circumference); } }
@keyframes bar-fill { from { transform: scaleX(0); } }
@keyframes shimmer { to { background-position: -200% 0; } }
.animate-fade-up { animation: fade-up var(--dur-slow) var(--ease-out) both; }
.animate-ring { animation: ring-fill var(--dur-fill) var(--ease-out) both; }
.animate-bar { transform-origin: left; animation: bar-fill var(--dur-fill) var(--ease-out) both; }
.animate-set-pop { animation: set-pop var(--dur-slow) var(--ease-pop); }
.animate-row-flash { animation: row-flash 600ms var(--ease-out); }
.animate-slide-up { animation: slide-up-in var(--dur-slow) var(--ease-sheet); }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important; animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important; scroll-behavior: auto !important;
  }
  .confetti-piece { display: none; }
}
```

Usage rules

- Press: every button/row/chip scales to `0.98` (`active:scale-[0.98]`) with `transition duration-(--dur-fast)`.
  Remove the old `active:translate-y-px`.
- Rings and bars fill once when they first render (`animate-ring` / `animate-bar`); later value changes transition
  `stroke-dashoffset`/`width` over `--dur-base`. No looping animation anywhere except the live "workout in progress"
  dot and skeleton shimmer.
- Streamed content (inside `Suspense`) enters with `animate-fade-up`; stagger at most the first three blocks by 40 ms
  (`[animation-delay:40ms]`, `80ms`).
- Celebration (confetti, trophy) only on: workout finished, personal record, achievement earned. Nothing else.
- No parallax, no page-transition animations, no animated gradients.

### 3.7 Base layer additions

```css
@layer base {
  * { @apply border-border outline-ring/60; }
  html { @apply font-sans; -webkit-tap-highlight-color: transparent; }
  body { @apply bg-background text-foreground; }
  :focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
  h1, h2, h3 { text-wrap: balance; }
  input[type="checkbox"], input[type="radio"] { accent-color: var(--brand); }
  input[type="date"], input[type="time"] { color-scheme: light; }
  .dark input[type="date"], .dark input[type="time"] { color-scheme: dark; }
}
```

Keep the existing rule `main > .grid:not([class*="grid-cols"]) { grid-template-columns: minmax(0, 1fr); }` unchanged
(see 8.6). Update `viewport.themeColor` in `layout.tsx` to the new page backgrounds (light `#f8f6f4`, dark `#0e0c0b`), and
`background_color`/`theme_color` in `src/app/manifest.ts` (one value each, `#171717` today) to `#0e0c0b`. `src/lib/theme.ts`
and `public/sw.js` hold no colours and are not touched.

---

## 4. Component specs

Conventions: recipes are Tailwind class strings. "Foundation builds" means a component file exists after the
foundation step; AREA engineers import it rather than re-typing the classes. All components are server-safe (no
`"use client"`) unless noted. Use `cn` from `@/lib/utils`.

### 4.1 Page scaffold and header — `src/components/layout/PageHeader.tsx`

A page stays what it is today: the page component returns one grid that is the **direct child of `<main>`**:

```tsx
<div className="grid grid-cols-[minmax(0,1fr)] gap-6"> <PageHeader … /> …sections… </div>
```

Do not wrap pages in any extra element between `<main>` and this grid.

`PageHeader` props: `title` (ReactNode, rendered in the `<h1>`), `overline?`, `description?`,
`back?: { href: string; label: string }`, `actions?: ReactNode`, `titleId?`.

```
<header className="grid gap-1">
  {back && <Link className="-ml-2 inline-flex h-11 w-fit items-center gap-1 rounded-lg px-2 text-sm font-medium
                           text-muted-foreground hover:text-foreground">
             <ChevronLeft className="size-4" aria-hidden /> {back.label}</Link>}
  <div className="flex items-end justify-between gap-3">
    <div className="min-w-0">
      {overline && <p className="type-overline text-muted-foreground">{overline}</p>}
      <h1 className="type-title truncate">{title}</h1>
    </div>
    {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
  </div>
  {description && <p className="text-sm text-muted-foreground">{description}</p>}
</header>
```

- Back link: always `ChevronLeft` + the parent's name (the existing visible text: "Food", "Workout", "Progress",
  "More", "Exercises"). Replace the `ArrowLeft` variants. Text stays the same.
- Header actions are icon buttons (`size="icon"`, ghost) **with their existing accessible name**, or one small tonal
  button. Max two.
- Long dynamic titles (routine/workout names): pass `title` and add `className="whitespace-normal"` via a `wrap` prop.

### 4.2 Card (levels) — `src/components/ui/card.tsx` (restyle, same exports)

| Level | When | Recipe |
|---|---|---|
| `Card` (default) | any grouped content | `rounded-2xl bg-card text-card-foreground border border-border/70 shadow-card` |
| `variant="hero"` | the one hero block of a screen | `rounded-3xl bg-card border border-border/70 shadow-raised p-5` |
| `variant="inset"` | a block inside a card, stat tiles, form groups | `rounded-xl bg-surface-2 border-0 shadow-none` |
| `variant="outline"` | de-emphasised / empty | `rounded-2xl bg-transparent border border-dashed border-border-strong/50 shadow-none` |
| `variant="tint"` + `tone` | banners: `brand`, `success`, `warning`, `danger`, `info` | `rounded-xl border-0 bg-{tone}-soft` |

Replace `ring-1 ring-foreground/10` with the border above. Default `--card-spacing` stays 16 px; `text-sm` stays.
`CardTitle` → `text-[15px] leading-5 font-semibold font-sans` (not the display face). `CardFooter` →
`border-t border-border/70 bg-transparent`. In dark mode the card border is `--border` (white 9%) and there is no shadow.
Never nest a default card in a default card: inner blocks use `inset`.

Hand-rolled `rounded-xl border bg-card …` / `rounded-3xl border bg-card p-4` blocks in pages become `<Card>` or the
classes above when the file is touched (keep the element type and its `aria-*`/`id` attributes: many are
`<section aria-labelledby=…>` that tests select).

### 4.3 Section header — `src/components/layout/SectionHeader.tsx`

Props: `title`, `id?` (goes on the `<h2>`, keep existing ids such as `weight-h`, `quick-start`), `icon?`, `count?`,
`action?` (a link or button).

```
<div className="flex min-h-8 items-center justify-between gap-3">
  <h2 id={id} className="flex items-center gap-2 text-base font-semibold">
    {Icon && <Icon className="size-4 text-muted-foreground" aria-hidden />}{title}
    {count != null && <span className="font-normal text-muted-foreground tabular-nums">{count}</span>}
  </h2>
  {action}   // link: "inline-flex h-11 items-center gap-1 text-sm font-medium text-brand-text"
</div>
```

One style for every section heading. "Quick start" (today a small grey label) uses this too.

### 4.4 List group and list row — `src/components/ui/list.tsx`

`ListGroup`: `<ul className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card divide-y divide-border/70">`.
Optional group label above it: `<h2 className="type-overline px-1 text-muted-foreground">`.

`ListRow` props: `href?` | `onClick?` (renders `Link` / `button` / `div`), `icon?`, `iconTone?: "neutral" | "brand" |
"success" | "warning" | "danger" | "info"`, `title`, `subtitle?`, `value?` (trailing text), `trailing?` (custom node),
`chevron?` (default true when `href`), `destructive?`.

```
<li>
 <Link className="flex min-h-14 items-center gap-3 px-4 py-3 text-left transition-colors duration-(--dur-fast)
                  hover:bg-surface-2 active:bg-surface-3 focus-visible:outline-offset-[-2px]">
  {icon && <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted-foreground
                            [&_svg]:size-[18px]">…</span>}          // tone brand: bg-brand-soft text-brand-text, etc.
  <span className="min-w-0 flex-1">
    <span className="block truncate text-[15px] leading-5 font-medium">{title}</span>
    {subtitle && <span className="block truncate text-[13px] leading-[18px] text-muted-foreground">{subtitle}</span>}
  </span>
  {value && <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{value}</span>}
  {chevron && <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />}
 </Link>
</li>
```

A single stand-alone link row (e.g. "Monthly report", "Your week so far") is a `ListGroup` with one `ListRow`.
`destructive` rows: title `text-danger-text`, icon tone danger, no chevron.

### 4.5 Stat tile and hero number — `src/components/ui/stat.tsx`

`StatGrid`: `<dl className="grid grid-cols-2 gap-3">` (`cols={3}` → `grid-cols-3`; switch to 2 below 360 px with
`max-[359px]:grid-cols-2`).

`StatTile` props: `label`, `value`, `unit?`, `hint?`, `icon?`, `tone?`, `href?`.

```
<div className="grid min-w-0 gap-1 rounded-xl bg-surface-2 p-3">
  <dt className="flex items-center gap-1.5 truncate text-[13px] leading-[18px] text-muted-foreground">{icon}{label}</dt>
  <dd className="min-w-0">
    <span className="type-stat">{value}</span>{unit && <span className="type-unit ml-1">{unit}</span>}
    {hint && <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-muted-foreground">{hint}</span>}
  </dd>
</div>
```

On the page background (not inside a card) tiles use `bg-card border border-border/70 shadow-card` instead of
`bg-surface-2`: pass `surface="card"`.

The existing value strings already contain the unit ("1,440 kg", "171.5 lb"). Do **not** change how the string is
built. Either render the whole string in `type-stat` (acceptable), or split presentation only when the value and unit
are already separate variables.

`HeroNumber` props: `value`, `unit?`, `label?`: value in `type-hero`, unit in `type-unit`, label as
`text-[13px] text-muted-foreground` below. Used inside rings and at the top of hero cards.

### 4.6 Progress ring and bar — `src/components/ui/progress.tsx`

`ProgressRing` props: `value` (0–1, clamp for drawing only), `size` (px), `stroke` (px), `tone?: "brand" | "success" |
"warning" | "danger" | "water" | "protein" | "carbs" | "fat"`, `children` (centre content), `label` (accessible name),
`over?: boolean`.

- SVG rotated −90°, `aria-hidden`; wrapper `role="img" aria-label={label}` (keep whatever role/label the existing ring
  has when you swap it in).
- Track: `stroke="var(--surface-2)"` (inside a card) ; progress: `stroke="var(--brand)"` (or tone), `strokeLinecap="round"`.
- Sizes: hero 184 px / stroke 14; medium 96 / 10; small (macro, score-in-row) 56 / 6; mini (inline) 28 / 4.
- First paint: `animate-ring` with `style={{ "--ring-circumference": c }}`; changes: `transition-[stroke-dashoffset]
  duration-(--dur-base)`.
- Over target (`over`): progress stroke switches to `var(--warning)`; the centre text says so in words (already does).
  Never signal "over" by colour alone.

`ProgressBar` props: `value` (0–1), `tone?`, `size?: "sm" | "md"`, `label?`.

```
<div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={…} aria-label={label}
     className="h-2 overflow-hidden rounded-full bg-surface-2">        // sm: h-1.5
  <div className="animate-bar h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
</div>
```

If the bar being replaced has no `role="progressbar"` today, omit the role (pass `decorative`) so the accessibility
tree tests see is unchanged.

### 4.7 Segmented control — `src/components/ui/segmented.tsx`

For 2–4 mutually exclusive views or values (7/30/90 days, Today/Tomorrow, cm / ft-in, Male/Female, chart metric).

```
list:  "grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-surface-2 p-1"
item:  "inline-flex h-9 min-w-0 items-center justify-center rounded-lg px-3 text-sm font-medium text-muted-foreground
        transition-[color,background-color,box-shadow] duration-(--dur-base) hover:text-foreground"
item (selected): "bg-card text-foreground shadow-card dark:bg-surface-3"
```

The list is 44 px tall (36 + 2×4 padding), so each segment's touch target is the full 44 px column.
Foundation exports both a `<Segmented>` component and the two class helpers `segmentedList` / `segmentedItem(selected)`.
Existing controls keep **their current element types, roles and names** (`radiogroup`/`radio`, `tablist`/`tab`, links):
apply the class helpers to the existing markup rather than swapping semantics. More than four options, or labels that do
not fit: use chips (4.8) in a horizontally scrolling row instead.

### 4.8 Chips — `src/components/ui/chip.tsx`

```
base:      "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium
            transition-colors duration-(--dur-fast) active:scale-[0.98]"
idle:      "border-border-strong/40 bg-card text-foreground hover:bg-surface-2"
selected:  "border-transparent bg-foreground text-background"
disabled:  "opacity-45"
```

- Filter chips (muscle, equipment, series toggles, weekdays): idle/selected as above; a selected chip is ink, not orange.
- Chip rows: `flex gap-2 overflow-x-auto -mx-4 px-4 [scrollbar-width:none]` (bleeds to the screen edge, no page overflow)
  or `flex flex-wrap gap-2`. Give rows `py-1` so the 36 px chips sit in a 44 px touch band.
- Static tags (the "Built-in", "Quick add", "v3" labels) use `Badge`: `h-5 rounded-md px-1.5 text-[11px] font-medium`,
  variants `secondary` (`bg-surface-2 text-muted-foreground`), `brand` (`bg-brand-soft text-brand-text`), `success`,
  `warning`, `outline`.
- Chart series toggles keep their series colour as an 8 px dot inside the chip, not as the chip background.

### 4.9 Buttons — `src/components/ui/button.tsx` (same API, new sizes and variants)

Base: `inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent font-semibold
whitespace-nowrap select-none transition-[color,background-color,border-color,transform,box-shadow]
duration-(--dur-fast) active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45
[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]` + the global focus outline.

| Variant | Recipe | Use |
|---|---|---|
| `default` (primary) | `bg-brand text-brand-foreground hover:bg-[color-mix(in_oklch,var(--brand),black_8%)]` | the one main action of a screen/sheet |
| `tonal` (new) | `bg-brand-soft text-brand-text hover:bg-[color-mix(in_oklch,var(--brand-soft),var(--brand)_12%)]` | repeated or second-rank positive actions ("Start routine" in a list, "+ Add", "Add set") |
| `secondary` | `bg-surface-2 text-foreground hover:bg-surface-3` | neutral actions |
| `outline` | `border-border-strong/50 bg-card text-foreground hover:bg-surface-2` | alternative next to a primary (Cancel, Shuffle, Back) |
| `ghost` | `text-foreground hover:bg-surface-2` (add `text-muted-foreground` for icon buttons) | toolbars, icon buttons, low-emphasis |
| `destructive` | `bg-danger-soft text-danger-text hover:bg-[color-mix(in_oklch,var(--danger-soft),var(--destructive)_14%)]` | delete entry points |
| `destructive-solid` (new) | `bg-destructive text-destructive-foreground` | the final confirm in a delete dialog only |
| `link` | `h-auto px-0 text-brand-text underline-offset-4 hover:underline` | inline text links |

| Size | Recipe | Touch |
|---|---|---|
| `sm` | `h-9 px-3 text-sm font-medium rounded-md` | 36 px visual; only inside a row/bar that is ≥ 44 px tall, or add `relative after:absolute after:-inset-1` |
| `default` | `h-11 px-4 text-[15px]` | 44 |
| `lg` | `h-12 px-5 text-[15px]` | 48: form submits, page-level CTAs |
| `xl` (new) | `h-14 px-6 text-base rounded-xl` | 56: the single hero CTA (Start workout, Finish workout, onboarding Next) |
| `icon` | `size-11` | 44 |
| `icon-sm` | `size-9 rounded-md` + `relative after:absolute after:-inset-1` | 36 visual / 44 hit |
| `icon-lg` | `size-12` | 48 |
| `xs` | `h-7 px-2 text-xs font-medium rounded-md` | never stand-alone; only inside table rows |

This changes the meaning of the existing sizes on purpose (default 32 → 44, `sm` 28 → 36, `lg` 36 → 48). Call sites that
pass `className="h-11 …"`/`h-12` keep working (the class still wins); AREA engineers delete those overrides as they touch
a file and pick the size prop instead. `buttonVariants()` on `<Link>` keeps working.

Rules: one `default` button per screen region (page, sheet, sticky bar). Paired actions: `outline` left, `default`
right, equal width (`grid grid-cols-2 gap-3`). Full-width buttons only inside cards, sheets and sticky bars. Loading:
keep the label, add a 16 px `Loader2` with `animate-spin` before it and `disabled`; do not change the label text unless
the code already does.

**Selected recipe** (choice cards, day pickers, option tiles that were `border-primary bg-primary/5`):
`border-brand bg-brand-soft text-foreground` + a `Check` icon in `text-brand-text` at the trailing edge; idle:
`border-border-strong/40 bg-card hover:bg-surface-2`. Selection is never colour-only: the check icon (or
`aria-checked`/`aria-pressed`, which already exist) carries it.

### 4.10 Inputs — `src/components/ui/input.tsx`, `label.tsx`, new `select.tsx`, `textarea.tsx`

```
Input:    "h-12 w-full min-w-0 rounded-lg border border-input bg-card px-3.5 text-base text-foreground
           placeholder:text-muted-foreground transition-[border-color,box-shadow] duration-(--dur-fast)
           hover:border-foreground/50 focus-visible:border-ring focus-visible:outline-none
           focus-visible:ring-3 focus-visible:ring-ring/25
           disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-60
           aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20
           dark:bg-surface-2"
Label:    "text-sm font-medium text-foreground"          // 6 px above the field (grid gap-1.5)
Hint:     "text-[13px] leading-[18px] text-muted-foreground"   // below the field
Error:    "flex items-center gap-1 text-[13px] leading-[18px] font-medium text-danger-text"  // CircleAlert 14 px + text
NativeSelect: Input recipe + "appearance-none pr-10 bg-no-repeat" with a ChevronDown (size-4, text-muted-foreground)
           absolutely positioned at right-3 in a relative wrapper
Textarea: Input recipe with "h-auto min-h-24 py-3"
Checkbox / radio (native): "size-5 rounded-[6px] accent-(--brand)" inside a label that is min-h-11
```

- Drop the `md:text-sm` shrink: inputs are 16 px at every width.
- Unit suffixes ("kg", "cm", "ft", "%") sit inside the field's right edge: wrapper `relative`, suffix
  `pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground`, input `pr-12`.
- Field stack: `grid gap-1.5`; fields in a form: `grid gap-4`; two short fields side by side: `grid grid-cols-2 gap-3`.
- Set-table cells (logger, routine editor) are the compact exception: `h-11 rounded-sm bg-surface-2 border-0
  text-center text-base font-semibold tabular-nums focus-visible:ring-2 focus-visible:ring-ring`, with the column head
  as their visible label and their existing `aria-label`.
- Existing `className="h-11 text-base"` overrides on inputs can be removed (default is now 48 px / 16 px).

### 4.11 Sheet and dialog — `src/components/ui/sheet.tsx`

Foundation moves `src/components/workout/Sheet.tsx` to `src/components/ui/sheet.tsx` **without changing behaviour or
props** (native `<dialog>`, silent-close handling, content only while open) and leaves
`src/components/workout/Sheet.tsx` as `export { Sheet } from "@/components/ui/sheet";` so the 13 importers keep working.

Visual changes only:

- Container (`.sheet`): `background: var(--card)`, top radius 24 px, `box-shadow: var(--shadow-3)`,
  `max-height: 88dvh`, `padding-bottom: env(safe-area-inset-bottom)`; `max-width: 34rem`. Backdrop
  `oklch(0 0 0 / 0.45)` (dark: `0.6`).
- Grab handle: `mx-auto mt-2 h-1 w-9 rounded-full bg-border-strong/40` (decorative, `aria-hidden`).
- Header: `sticky top-0 z-10 flex items-center justify-between gap-3 bg-card px-4 pt-3 pb-2`; title
  `text-lg font-semibold`; close = `Button variant="ghost" size="icon"` keeping its current accessible name.
- Body `px-4 pb-4 grid gap-4`. Footer actions (when present): `sticky bottom-0 bg-card px-4 pt-3
  pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-border/70`, primary button `size="lg" w-full`.
- Action-menu sheets (exercise options, meal menu, routine menu): a `ListGroup` without border/shadow
  (`divide-y`), rows 56 px, destructive row last and separated by `mt-2`.
- From `md` up the same dialog is centred: `inset: 0; margin: auto; border-radius: 1.5rem; max-height: 80dvh`, enter with
  opacity + `scale(0.98 → 1)` instead of the slide.
- Confirmations (delete workout, discard workout, delete account) are **in-page today** (state toggles such as
  `confirming` / `confirmingDiscard`, because browser `confirm()` is blocked in some views). Keep that mechanism and its
  text; restyle the revealed block as a `Card variant="tint" tone="danger"`: one sentence, then `outline` Cancel +
  `destructive-solid` confirm in a two-column grid. Do not convert them to sheets or to `confirm()`.

### 4.12 Status and feedback — `src/components/ui/status.tsx`

No toast library. Save/confirm feedback stays **inline and in place** (the tests look for these by `role="status"` and
text), but with one style and one position: directly above the submit button of the form it belongs to, or directly under
the control that caused it.

`StatusMessage` props: `tone: "success" | "error" | "info" | "warning"`, `children`, `role?` (pass through whatever the
element has today: `status` or `alert`; do not add a role where there is none).

```
"inline-flex w-fit max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-[13px] leading-[18px] font-medium
 animate-fade-up"
success: "bg-success-soft text-success-text"  + CircleCheck (size-4)
error:   "bg-danger-soft text-danger-text"    + CircleAlert
warning: "bg-warning-soft text-warning-text"  + TriangleAlert
info:    "bg-info-soft text-info-text"        + Info
```

Multi-line or blocking messages use `Alert` (`src/components/ui/alert.tsx`), restyled as a tint card:
`rounded-xl border-0 bg-{tone}-soft p-3.5 text-sm`, icon `size-[18px] text-{tone}-text`, title `font-semibold
text-foreground`, description `text-muted-foreground`. Variants: `default` (info), `destructive`, plus new `warning`,
`success`. Safety flags (below minimum calories, aggressive rate, under 18) always use `Alert`, never a pill.

Offline / unsynced state in the logger: a `warning` tint strip under the header, same text as today.

### 4.13 Empty state — `src/components/ui/empty-state.tsx`

No illustrations. Icon + one line + (optional) one action.

```
<div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-border-strong/50 px-6 py-8 text-center">
  <span className="grid size-11 place-items-center rounded-full bg-surface-2 text-muted-foreground"><Icon className="size-5" aria-hidden /></span>
  <p className="max-w-[32ch] text-sm text-muted-foreground">{text}</p>
  {action}     // Button variant="tonal" size="default"
</div>
```

`compact` variant (inside a card or tab panel): no border, `py-6`. The **text is the existing sentence** on that screen
(e.g. "Finished workouts will show up here."); this component only changes its frame. Charts with fewer than two points
show the chart's existing empty text in a compact empty state instead of an empty grid, only where the chart component
already has that branch; do not add new data conditions.

### 4.14 Skeleton — `src/components/ui/skeleton.tsx`, `src/components/PageSkeleton.tsx`

```
Skeleton: "rounded-lg bg-[linear-gradient(100deg,var(--surface-2)_40%,var(--surface-3)_50%,var(--surface-2)_60%)]
           bg-[length:200%_100%] animate-[shimmer_1.4s_linear_infinite]"
```

`PageSkeleton` keeps its props (`hero`, `cards`) and `aria-busy="true" aria-label="Loading"`, and gains
`variant?: "cards" | "list" | "stats" | "logger"`:

- `cards` (default): hero `h-56 rounded-3xl`, then `cards` × `h-24 rounded-2xl`, `gap-6`.
- `list`: one `rounded-2xl` block containing 5 rows of `h-14` separated by hairlines.
- `stats`: 2×2 grid of `h-20 rounded-xl`, then one `h-64 rounded-2xl`.
- `logger`: header bar `h-14`, three `h-20` stat blocks in a row, two exercise blocks `h-64`.

Skeletons must match the final layout's outer heights closely enough that content does not jump.

### 4.15 App shell: bottom tab bar and desktop sidebar — `src/components/app-shell/*`

Keep the five items, labels, hrefs, icons and `aria-current` logic in `nav.ts` unchanged.

Tab bar (phone):

```
<nav aria-label="Main" data-tabbar
     className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/85 backdrop-blur-xl
                pb-[env(safe-area-inset-bottom)] md:hidden">
  <ul className="mx-auto grid h-(--tabbar-h) max-w-lg grid-cols-5">
    <li><Link className="relative flex h-full flex-col items-center justify-center gap-1 text-[11px] leading-4 font-medium
                         text-muted-foreground transition-colors duration-(--dur-fast) active:scale-[0.96]">
          <span className="grid h-7 w-14 place-items-center rounded-full transition-colors duration-(--dur-base)">  // icon pill
            <Icon className="size-[22px]" aria-hidden /></span>
          {label}</Link></li>
```

Active tab: label `text-foreground font-semibold`; icon pill `bg-brand-soft text-brand-text`; icon `stroke-[2.25]`.
(Orange pill = "you are here": the selected-state use of the brand colour.)

Sidebar (md+): `sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border/70 bg-background px-3 py-5 md:flex`.
Logo tile `size-8 rounded-lg bg-brand text-brand-foreground`. Items: `flex h-11 items-center gap-3 rounded-lg px-3
text-sm font-medium text-muted-foreground hover:bg-surface-2 hover:text-foreground`; active: `bg-brand-soft
text-brand-text font-semibold`. A primary "Log" button (4.17) sits under the items on desktop.

`<main>`: `mx-auto w-full max-w-3xl flex-1 px-4 pt-5 md:px-8 md:pt-8
pb-[calc(var(--tabbar-h)+var(--dock-h)+env(safe-area-inset-bottom)+1.5rem)]`; shell wrapper `min-h-dvh bg-background md:flex`
(remove `bg-muted/30`).

### 4.16 Bottom stack contract (tab bar, active-workout bar, rest timer, sticky action bars, quick log)

One contract, driven by two CSS variables and `:has()`, so nothing overlaps content or each other again:

```css
@media (min-width: 48rem) { :root { --tabbar-h: 0rem; } }
/* A "dock" is the one floating bar above the tab bar: the active-workout bar or the logger's rest timer. */
body:has([data-dock]) { --dock-h: 4.5rem; }
/* Focus mode: the live logger hides the phone tab bar. */
body:has([data-focus-mode]) { --tabbar-h: 0rem; }
body:has([data-focus-mode]) [data-tabbar] { display: none; }
```

| Layer | Position | z |
|---|---|---|
| Tab bar | `bottom: 0` | 30 |
| Dock (`data-dock`) | `bottom: calc(var(--tabbar-h) + env(safe-area-inset-bottom) + 0.5rem)`, `inset-x-3`, `md:left-[15.75rem]` | 30 |
| Quick log button | `right: 1rem; bottom: calc(var(--tabbar-h) + var(--dock-h) + env(safe-area-inset-bottom) + 1rem)` | 30 |
| Sticky action bar | `position: sticky; bottom: calc(var(--tabbar-h) + var(--dock-h) + env(safe-area-inset-bottom) + 0.5rem)` | 20 |
| Sheets / dialogs | browser top layer | — |
| Confetti | fixed | 60 |

- `<main>`'s bottom padding (4.15) already reserves tab bar + dock, so the **last content is always scrollable into
  view**. Remove per-component spacers (`<div className="h-16" aria-hidden />` in `ActiveWorkoutBar`).
- Only one dock at a time: on `/workout/log/*` the active-workout bar is already not shown; the rest timer takes the slot.
- `StickyActionBar` (`src/components/layout/StickyActionBar.tsx`): `sticky z-20 -mx-1 flex gap-3 rounded-3xl border
  border-border/70 bg-card/95 p-2 shadow-raised backdrop-blur` + the `bottom` above. Used by the routine editor, workout
  editor, recipe editor, onboarding. It is in flow (sticky), so it never covers the last row once scrolled to the end.
- Focus mode: the logger page root gets `data-focus-mode`. The logger's own collapse chevron (existing) is the way back
  to the tabs; on desktop the sidebar stays.

### 4.17 Quick log ("+") — `src/components/app-shell/QuickLog.tsx` (client)

A global shortcut to the commonest logging actions. **Links only**: it adds no data fetching and no actions.

- Phone: a 56 px round button, `fixed` per 4.16, `rounded-full bg-brand text-brand-foreground shadow-raised`, `Plus`
  icon 24 px, `aria-label="Open quick log"`. Shown only on `/dashboard` and `/progress` (exact paths; Food and Workout
  already have their own "+" and Start actions, and nothing may float over the live logger).
- Desktop: a `Button` ("Log", `Plus` icon, `size="default"`, full width) under the sidebar items, on every page.
- Opens a `Sheet` titled "Log" with a `ListGroup` of rows (icon tile tone `brand`):

| Row title | Subtitle | Goes to |
|---|---|---|
| Food | Search, scan or quick add | `/food/add` |
| Water | Add a glass | `/food#water-h` |
| Weight | Today's weigh-in | `/progress#weight-h` |
| Workout | Start or resume | `/workout` |
| Activity | Cardio, sport, steps | `/activity` |
| Measurements & photos | Tape and progress photos | `/progress/body` |

The accessible name must not be "Quick add" (that name belongs to a tab in Add food and is used by tests).

### 4.18 Active-workout bar — `src/components/workout/ActiveWorkoutBar.tsx`

Keep: the link, its `aria-label` ("Resume {name} (workout in progress)"), the visible name, time, "rest m:ss" and the
word "Resume". Restyle as the dock:

```
wrapper: data-dock  "fixed inset-x-3 z-30 md:left-[15.75rem] md:right-4" + bottom from 4.16
link:    "animate-slide-up mx-auto flex h-14 max-w-3xl items-center gap-3 rounded-3xl bg-foreground px-4 text-background
          shadow-raised active:scale-[0.98]"
dot:     live dot uses bg-success (ping ring motion-safe only)
text:    name "truncate text-sm font-semibold"; meta "text-xs text-background/70 tabular-nums"
action:  "flex h-9 items-center gap-1 rounded-full bg-brand px-3 text-sm font-semibold text-brand-foreground"  → "Resume" + ChevronUp
```

An inverted (ink) bar is unmistakably "something is running" in both themes and never blends into the cards behind it
(today it is white on white). The rest timer dock in the logger (Workout area) uses the same wrapper position and an
`bg-card border border-border/70 shadow-raised rounded-3xl` body with its ring in brand.

### 4.19 Charts (Recharts) — shared chrome

- Always inside a `Card`; heading via `SectionHeader` or `CardTitle`; height 220 px phone, 280 px `md`.
- Grid: horizontal lines only, `stroke="var(--viz-grid)"`, no axis lines; ticks 11 px `fill="var(--viz-axis)"`,
  tabular; at most 5 y ticks and 4–5 x ticks.
- Lines 2 px, dots only on the last point and on hover/focus (r 4); bars `radius={[6,6,0,0]}`, max bar width 28.
- Series colours: `--viz-series-1..3` in order; a single-series chart of the user's own progress toward a goal may use
  `--brand` only for the target/reference line label, never for the series (keeps the validated palette).
- Legend for 2+ series (chips with colour dots, 4.8), tooltip (`ChartTooltip`: `rounded-xl border border-border/70
  bg-popover px-3 py-2 text-[13px] shadow-raised`, values tabular), and the existing "Show as table" disclosure styled
  as a `ghost` `sm` control. All three stay mandatory.

### 4.20 Icon tile — `src/components/ui/icon-tile.tsx`

`grid shrink-0 place-items-center rounded-lg` in sizes 36 (`size-9`, icon 18), 44 (`size-11 rounded-xl`, icon 22);
tones: neutral `bg-surface-2 text-muted-foreground`, brand `bg-brand-soft text-brand-text`, success, warning, danger,
info, water (`bg-info-soft text-water`). Replaces the ad hoc peach tiles (meal icons, "Muscle recovery", "Change
password", achievements). Earned achievements use the solid form: `bg-brand text-brand-foreground`.

---

## 5. Navigation and information architecture

**Tabs stay: Today, Food, Workout, Progress, More** (same labels, hrefs, icons, order). They already match the user's
mental model, and every test and deep link depends on them. Every existing route keeps working at the same URL; nothing
is moved between routes. Changes are to grouping, entry points and emphasis.

1. **Quick log** (4.17) on Today and Progress, and in the desktop sidebar.
2. **Workout tab: second-level destinations become real controls.** "Statistics" and "Exercises" stay in the header
   (one entry point each, same text) but as proper `secondary sm` buttons with icons instead of faint grey text.
   History and the schedule stay inside the "Schedule & history" disclosure (same text, still closed by default: a
   test opens it by clicking), which is restyled as a prominent list row so it reads as a destination.
3. **Progress becomes a hub**: a 2×2 tile grid at the top links to Weekly check-in, Measurements & photos, Achievements
   and Workout statistics (`/workout/stats`), then the charts.
4. **More is grouped** (section 6.5): account card first, then Plan, Health & devices, Preferences, Data. Units and
   Appearance remain reachable from Profile as today.
5. **Activity** keeps its route and its entries (Today row, More row) and gains one from Quick log.
6. **Coach** keeps `/coach`; it is promoted to the first row of the Plan group in More and linked from the weekly
   check-in's AI block (existing link, if present; do not add AI calls).
7. **Live logger is focus mode** on phones (tab bar hidden, 4.16).
8. Back links always name the parent screen (4.1); the browser/OS back gesture is unaffected.

No route is removed or renamed. No tab label changes.

---

## 6. Screen-by-screen

Format: top-to-bottom layout → what is primary → remove/merge → components. "Keep text" always applies (section 8):
when a note says merge or compact, the existing strings stay in the DOM unless a rename is listed in 8.2 (there are none).

**The code is the source of truth for what exists.** These notes were written from the screenshots and a read of each
screen's structure, not line by line. Where a note names a control, block or state the screen does not have (for
example a toggle, a "show more", a drop zone, a badge), **skip that part: never add controls, states, data or
conditions to match the spec.** Where the screen has something the note does not mention, keep it and style it with
the nearest recipe from section 4. The only new UI in this redesign is listed in 8.2.

### 6.1 Today — `/dashboard`

Primary: **calories left** (the hero ring). Second: today's workout action.

1. `PageHeader`: overline = date (`TodayDate`), title = existing greeting ("Hi, {name}" / "Today"). No actions.
2. `InstallTip` (when shown): `Card variant="tint" tone="info"`, one line + its existing buttons, dismiss as icon button.
3. **Hero card** (`Card variant="hero"`, content from `TodayOverview`): `ProgressRing` 184 px with `HeroNumber`
   (remaining kcal + existing caption) centred; under it the day-type line (training/rest target) as a `Badge`;
   then the three macros as a 3-column row of small labelled bars (`ProgressBar size="sm"` with tones
   protein/carbs/fat, label left, "8 / 144 g" tabular under). Replaces `bg-sky-500/emerald-500/amber-500`.
4. **Today's workout / rest day / steps** (existing `TodayWorkout` block): a `Card` with icon tile (brand), title,
   one meta line, and the existing link as a full-width `Button` (`default` if a session is due today, `tonal`
   otherwise). Rest day: neutral icon tile (Moon), no button emphasis.
5. **Daily score** (`DailyScoreSection`/`DailyScoreCard`, keep `section[aria-labelledby="daily-score-h"]`): compact.
   Header row: `ProgressRing` 72 px (score number in `type-stat`, "of 100" as unit) + "Today's score" title + the
   existing one-line verdict + "Badges" link (keep as a link named "Badges") at the trailing edge. Below: the existing
   part rows as label + value + `ProgressBar size="sm"`. Footnote text (incl. "This is not medical advice.") in caption
   style. The ring no longer dominates the first screen.
6. `AdjustmentCard` (only when actionable, as today): `Card variant="tint" tone="brand"`, primary button inside.
7. **Goal date** (`GoalDateCard`, owned by Progress; Today just places it): see 6.4.
8. Missing-data nudge (the amber link, when present): `Alert` warning style, whole block is the link.
9. **"Your day" list** (`ListGroup`), merging five separate cards into rows, each keeping its existing text and href:
   - Today's food / "Log your first meal" (Utensils) — subtitle: existing summary line; `/food`
   - Weight (Scale) — value: current → target; subtitle: 7-day avg; keep the "+ Weight" text as a trailing brand-text label; `/progress`
   - Activity (Activity) — existing title/subtitle; `/activity`
   - Your week so far (CalendarCheck); `/progress/week`
   - Your plan (ClipboardList) — value: existing plan summary; `/plan/{id}`
10. Quick log button floats bottom-right.

Remove/merge: the stand-alone "Your week so far" card, the two half-width plan/weight cards and the food/activity link
cards become the one list. Nothing else is removed.
Skeleton: `PageSkeleton` default with the hero at 320 px.

### 6.2 Food

**Food day — `/food`.** Primary: calories left for the selected day; second: the "+" on each meal.

1. Header: the existing day switcher row (prev / "Today" / next, same accessible names) as the page header: title in
   `type-title` centred, 44 px ghost icon buttons.
2. `WeekStrip`: seven equal columns; day letter as overline, date number `text-base font-semibold tabular-nums`;
   selected day = ink pill (`bg-foreground text-background rounded-xl`), today (when not selected) = `text-brand-text`;
   the logged-dot under each day stays (brand dot; on the selected pill it is `bg-background`). The selected day is no
   longer a large orange block.
3. **Hero** (`DayRings`, keep `section[aria-label="Today's calories and macros"]`): `Card variant="hero"`. Row: eaten
   (stat, left) · `ProgressRing` 168 px with `HeroNumber` "kcal left" · burned (stat, right). Below: three macro rings
   56 px (tones protein/carbs/fat) with label and "8 / 144 g". Footer line (day-type target) as caption.
4. `GapIdeasCard` ("Close the gap", keep `section[aria-labelledby="gap-ideas-title"]`, links with a first `<p>` name):
   a `Card` with icon tile (brand, Lightbulb), title + existing sentence, then idea rows as list rows: name, meta line,
   and the "+24 g protein, fits…" line as `text-[13px] text-success-text` (it is a positive fit, not a warning; today
   it is orange-red). Disclaimer in caption style.
5. **Meals** (`MealCard` ×5, keep `section[aria-labelledby="meal-{key}"]`): no new heading is
   added; the cards sit in a `gap-3` stack. Each card: icon tile (neutral for every meal), meal name (`text-base font-semibold`), "250 of 599 kcal"
   caption, the `…` menu (ghost icon button), and the add button as `Button variant="tonal" size="icon"` (Plus) with
   its existing accessible name. `ProgressBar size="sm"` under the header only when the meal has entries. Entries
   (`EntryRow`): hairline-divided rows, name `text-[15px] font-medium`, "1 × serving" caption + source `Badge`,
   trailing kcal `text-sm font-semibold tabular-nums`. Empty meals collapse to a single 64 px row (header only).
6. `CopyDayCard` (when shown): `Card variant="outline"` with one tonal button.
7. **Water** (`WaterCard`, keep `section[aria-labelledby="water-h"]`): icon tile tone water; `ProgressBar` tone water;
   the glasses row as 10 equal `aspect-[3/4] rounded-md` cells (filled `bg-water/20 border-water`, empty
   `border border-border-strong/40`); buttons: "Add a glass (250 ml)" as `secondary` with the water-coloured icon
   (not a blue filled button: the screen's single orange/primary emphasis stays on logging food), remove-glass as
   `ghost`. Settings icon button keeps its name.
8. **Fasting** (`FastingCard`/`FastingCardView`) and the two links "Plan my meals" / "Recipes": one `ListGroup` with
   three rows (Hourglass, Sparkles, ChefHat), existing titles/subtitles; when a fast is running the fasting row shows
   the elapsed time as its trailing value (`tabular-nums`).
9. Footnote ("Meal budgets are a suggested split… This is not medical advice.") caption, centred.

**Add food — `/food/add`.** Primary: the search field.
1. `PageHeader` with back "Food" and the existing title.
2. Meal picker (`radiogroup` "Meal", keep roles/names): chips row, horizontally scrollable.
3. Search field: `Input` with leading Search icon, 48 px, sticky under the header while results scroll
   (`sticky top-0 z-10 bg-background py-2`).
4. Entry-mode buttons (type / quick add / barcode; keep them `button`s with the same names incl. "Quick add"):
   a 3-column row of `secondary` buttons, icon above label, 64 px tall.
5. "Your foods" `tablist` (Recent / Frequent / Meals / My foods; keep `role="tab"`/`tabpanel` and names): segmented
   class helpers on the existing tabs; if four labels do not fit at 360 px, use the scrolling chip row.
6. Results (`FoodList`): `ListGroup` rows: name, "100 g · 165 kcal · 31 g protein" caption, source `Badge`, chevron.
7. `AmountPicker` (selected food): stays in place of the list (existing flow) as a `Card`: food name, serving
   `radio`s as chips (keep names such as "1 roti (40 g)" and `aria-checked`), amount `Input` with stepper buttons
   (`icon` size), live nutrition as a 4-up `StatGrid` (kcal, protein, carbs, fat; optional fibre/sugar/sodium as a
   caption row), primary `lg` button full width. "Back to search" = ghost button with ChevronLeft, same text.
8. Barcode tab: camera frame `rounded-2xl overflow-hidden bg-black aspect-[4/3]`, hint caption, manual code `Input`.
9. Empty tab panels: `EmptyState compact` with the existing sentences.

**Fasting — `/food/fasting`.** Primary: the timer ring.
1. `PageHeader` back "Food", title "Fasting".
2. Hero card: status title ("You're fasting" etc.) + meta caption; `FastingRing` at `min(72vw, 280px)`, stroke 14,
   brand progress, centre: overline "ELAPSED" (existing), time in `type-hero` **but Geist tabular** (it ticks every
   second: use `font-sans text-5xl font-bold tabular-nums`), "14 h to go" caption. Stage block ("Digesting…"):
   `Card variant="tint" tone="brand"` with icon. Goal-time sentence caption. Buttons: main action `lg` full width
   (`default` to start; "End fast early" stays `outline`), "Edit times or delete" as `ghost`.
3. Protocol choices (when not fasting): choice tiles with the selected recipe (4.9).
4. History: `ListGroup` rows (date, duration value, goal met `Badge success`). Stats above as `StatGrid cols={3}`.
5. Keep "This is not medical advice." where it is.

**Meal plan — `/food/plan`.** `PageHeader` back "Food"; Today/Tomorrow segmented; intro caption; each meal as a `Card`
(overline meal name, title, macro caption with tabular numbers); the totals/shortfall block as `Alert` (warning when
short, success when on target; same text); actions in a `StickyActionBar`: "Shuffle" `outline` + "Log this plan"
`default` (now orange, was black).

**Recipes — `/food/recipes`, `/new`, `/[id]`.** List: `PageHeader` with back "Food", title "Recipes", action "New
recipe" as a `tonal` `sm` link (same text). Rows in a `ListGroup` (ChefHat tile, name, "2 servings · 450 kcal · P 40 g"
caption). Empty: `EmptyState` with existing text + "New recipe". Editor (`RecipeEditor`): fields per 4.10; ingredients
as a `ListGroup` with trailing amount and remove icon button; per-serving nutrition (`"Per serving (of N)"`, incl.
"Fibre") as `StatGrid`; Save in a `StickyActionBar`. Detail: hero = per-serving kcal `type-stat` + macros, then
ingredients, then log controls (meal chips + servings stepper + primary button).

### 6.3 Workout

**Workout tab — `/workout`.** Primary: start today's session (one `xl` button). Everything else is tonal or neutral.

1. `PageHeader` title "Workout"; actions: the two existing links "Statistics" and "Exercises" as
   `Button variant="secondary" size="sm"` with their icons and visible text at every width (they fit at 360 px next to
   the title; if a longer locale ever breaks that, the title truncates first).
2. Streak (when > 0): `Badge brand` with Flame under the title ("1 week in a row", same text).
3. **Hero card** (`StartWorkoutForm` area): overline "Today"/next date, session name `type-title`, meta caption
   ("6 exercises · ~63 min · every set has a target"), `Button size="xl"` full width "Start workout" (same name).
   When a workout is open, the same card shows the resume form with its existing label. "Train today instead" stays
   `outline lg`.
4. **Quick start** (`h2#quick-start` "Quick start", keep heading and button name "Start an empty workout"):
   `SectionHeader` + a `secondary lg` button, left-aligned content with a Plus in `text-brand-text`.
5. **Muscle recovery** (`RecoveryMapSection`, keep `section[aria-labelledby="recovery-title"]`): `Card`; header with
   icon tile; body map centred on `bg-surface-2 rounded-xl p-3`; legend as dot + label chips. Map fills: Ready
   `var(--success)`, Recovering `var(--warning)`, Worked hard `var(--destructive)` with the existing hatch pattern
   (pattern stays: it is the non-colour cue). Text summary in caption style. "How it works" as a `ghost sm` disclosure
   (same text). Empty state: `EmptyState compact` (Activity icon) with the existing sentence.
6. **Routines** (`RoutineLibrary`): `SectionHeader` "Routines" with two `ghost sm` actions ("New routine",
   "New folder", same names) on the right instead of two large grey buttons. Folder headers ("My routines (0)", "My
   plan") as collapsible rows (keep the control and text). Each routine: `Card` with name (`text-base font-semibold`),
   exercise summary (2 lines, caption), meta caption, the copy/menu icon button top-right, and **"Start routine" as
   `Button variant="tonal" size="default"` full width** (same name). Only the hero is solid orange. Empty folder:
   `EmptyState compact` with the existing sentence.
7. Deload/plan warning (amber block): `Alert` warning.
8. "Schedule & history" disclosure (keep the `<details>`/summary text): styled as a `ListGroup` row with a brand
   icon tile (CalendarDays); open content:
   "Next 7 days" (`UpcomingWeek`: 7 day cells, today ringed in brand, gym days with a brand dot, cardio with an info
   dot; "Change days" link `text-brand-text`), "Cardio" (`CardioPlanCard`), "History" (`WorkoutCalendar` + 5
   `HistoryList` rows + link to all).

**Live logger — `/workout/log/[id]`** (`WorkoutLogger`, `ExerciseCard`, `RestTimer`, sheets). Primary: the next
unlogged set's check button. Focus mode (no tab bar on phones).

1. **Top bar** (sticky, `bg-background/90 backdrop-blur border-b border-border/70`, 56 px): collapse chevron (ghost
   icon, existing name), workout name `text-base font-semibold truncate` centred (existing `h1`), "Finish" as
   `Button size="sm"` `default` (name stays exactly "Finish"; raise its hit area to 44 px with the `after:` inset).
2. **Stat strip** under it (not sticky): three columns, label overline + value `text-lg font-semibold tabular-nums`:
   Duration (value in `text-brand-text`: the one live number), Volume, Sets. No card, hairline below.
3. Offline/unsynced notice: warning tint strip (existing text).
4. **Exercise sections** (keep `section[aria-labelledby^="ex-"]`, flat, separated by a 8 px `bg-surface-2` band
   edge-to-edge rather than cards):
   - Header: initials avatar `size-10 rounded-full bg-surface-2 text-xs font-semibold text-muted-foreground` (**keep
     the initials text and its place in the accessible name**), exercise name `text-base font-semibold text-foreground`
     (ink, not orange; it stays a link/button as today with a trailing ChevronRight 14 px in subtle), then the plate
     and `…` icon buttons (44 px, existing names).
   - Notes field: borderless `Input` (`h-10 px-0 bg-transparent border-0 placeholder:text-muted-foreground`).
   - Meta row: rest chip (`Timer` + "Rest: 2:30", `Badge brand`, tappable as today), target "4 × 6–8" caption,
     progress "2/4" caption right, tabular.
   - Coaching line ("First time: …", "+1 rep", "Same weight"): `text-[13px] text-muted-foreground` with a
     `TrendingUp` icon in `text-brand-text`.
   - **Set table**: column heads `type-overline text-muted-foreground` (SET / PREVIOUS / KG|LB / REPS / ✓, same text);
     grid `grid-cols-[2.5rem_minmax(0,1fr)_4.5rem_4rem_2.75rem] gap-2 px-4`; rows 52 px (44 px cells + 4 px gaps);
     set number / type marker `text-sm font-semibold` (warm-up "W" in `text-warning-text`, other types keep their
     letters); previous `text-sm text-muted-foreground tabular-nums truncate`; weight/reps cells per 4.10 compact;
     RPE column appears only when switched on (existing preference).
   - Check button: 44 px `rounded-lg`; idle `bg-surface-2 text-muted-foreground`; logged `bg-success
     text-brand-foreground` (ink on green: 5.1:1 light, 8.1:1 dark) with `animate-set-pop`. Keep names "Save {exercise} set N" / "{exercise} set N saved".
   - **Logged row**: `bg-done` (now a soft tint, not a saturated slab), full-bleed, numbers stay `text-foreground`,
     cells become transparent; `animate-row-flash` once.
   - The **next** unlogged set row gets a 3 px `bg-brand` bar at its leading edge (decorative): the eye lands on what
     to do next.
   - "Add set": `Button variant="secondary" size="default"` full width; "Add exercise": `Button variant="tonal"
     size="lg"` full width after the last section (names unchanged).
5. **Rest timer** (`RestTimer`): the dock (4.16, `data-dock`): ring 40 px brand, time `text-xl font-bold tabular-nums`,
   "Next: set 3 · 60 kg × 8" caption (truncate), −15 / +15 / skip as `secondary icon` buttons (existing names). At
   zero: one `animate-set-pop` on the ring; no looping.
6. **Finish / discard**: the existing finish UI keeps its flow: `Button size="xl"` "Finish workout" (same name);
   discard stays the existing in-page confirmation (4.11), entry point as `destructive`.
7. Sheets (`ExercisePicker`, `ExerciseActions`, `PlatesSheet`, `ReorderSheet`): per 4.11. Picker: search `Input`
   sticky at the top (label "Search exercises"), filter groups as chip rows (keep `role="group"` labels), result rows
   56 px with the initials avatar + name + muscle caption + a 24 px selection circle (selected: `bg-brand` with Check),
   sticky footer with the "Add N exercise(s)" primary button. Row accessible names must still start with the initial
   letter then the exercise name (`/^B Barbell Bench Press/`).

**Summary — `/workout/history/[id]`** (and the just-finished state). Primary: the result (what you did).
1. Back "Workout"/"History" (existing target/text).
2. Celebration header (only right after finishing, as today): "Workout complete. Nice work!" as a `StatusMessage
   success` (keep text and role), confetti unchanged.
3. Title block: date overline, workout name `type-title` (wraps), "Edit" as `outline sm` (same name).
4. `StatGrid cols={3}`: Duration, Volume, Sets (`surface="card"`).
5. Records (when present): `Card variant="tint" tone="brand"` with Trophy icon and the existing lines.
6. Exercises: one `Card` per exercise: name `text-[15px] font-semibold` (ink), rows "Set 1 · 60 kg × 8" with the
   target in caption colour, hairline dividers, tabular; PR sets get a `Badge brand` with Trophy.
7. `AfterWorkout` ("Update routine" diff, e.g. "Barbell Bench Press: 3 → 4 sets"): `Card` with the diff lines and
   `default` + `outline` buttons.
8. Actions: "Save as routine" and "Repeat this workout" as a two-column `outline` pair (stack below 360 px);
   "Delete workout" as a centred `ghost` button in `text-danger-text` with generous top margin (`mt-4`).

**Edit workout — `/workout/history/[id]/edit`** (`WorkoutEditor`): same exercise sections as the logger without timers;
date/time fields in a `Card` at the top (4.10); Cancel + Save in a `StickyActionBar`.

**History — `/workout/history`**: back "Workout"; `PageHeader` "History" + streak badge; calendar `Card` (keep
`section[aria-label^="Calendar for"]`, month nav icon buttons with existing labels; day cell 40 px, workout day =
`bg-brand-soft text-brand-text font-semibold`, today = 1.5 px ring in `--border-strong`, selected = ink pill); list:
`ListGroup` rows: name, "Tue 22 Dec · 0:42 · 1,440 kg" caption, trailing record `Badge` when any, chevron.
Empty: `EmptyState` (Dumbbell) with the existing sentence.

**Routines — `/workout/routines/[id]`, `/new`, `/[id]/edit`** (`RoutineEditor`, `RoutineMenu`).
Detail: `PageHeader` (name as `h1`, level 1 stays), meta caption, `Button size="xl"` "Start routine", exercises as
cards with set rows (same table columns as the logger, read-only), menu in header actions.
Editor: fields "Routine name", "Folder" (`NativeSelect`), "Notes" per 4.10; the hint paragraph as caption; each
exercise as a `Card`: name `text-base font-semibold` (ink), move up/down/replace/delete as `ghost icon-sm` buttons
(existing names) in the header; rest as `NativeSelect` `h-10`; set rows on the grid
`grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-2`, type select + two compact cells + remove icon button;
"Add set" `secondary`; "Add exercise" `tonal lg`; Cancel + "Save routine" in a `StickyActionBar` (fixes the bar that
floats over rows today).

**Statistics — `/workout/stats`, `/report`**: `PageHeader` back "Workout", title "Statistics" (h1, level 1); range
segmented (7/30/90 days) with the streak `Badge brand` on the same row (wraps under on narrow screens); totals as the
**first `<dl>` on the page** (`StatGrid`, 2×2: Workouts, Time, Volume, Sets); "Muscle split" `Card`: rows label /
`ProgressBar` (single neutral-blue series: `bg-(--viz-series-1)`) / value, tabular, top muscle label `font-semibold`;
footnote caption; "Sets per muscle each week" `Card` (keep the list named "Sets per muscle"): series chips + line chart
+ "Show as table"; "Each week" `Card`: metric segmented + bar chart + table; "Monthly report" as a one-row `ListGroup`.
Report page: month title, `StatGrid`, records as a brand tint card, comparison lines with up/down arrows in
success/muted text plus the words (never colour alone).

**Exercises — `/workout/exercises`, `/[slug]`** (`ExerciseBrowser`, `ExerciseTabs`, `ExerciseChart`): browser = sticky
search `Input`, chip filters, `ListGroup` rows with initials avatar. Detail: back "Exercises", `PageHeader` (name),
muscle/equipment `Badge`s, tabs (existing `tablist`, segmented helpers), records as `StatGrid` (best weight, est. 1RM,
best volume…), chart `Card`, rep-records table (1–12) with overline heads and tabular cells, history list.

**Session preview — `/workout/session/[sessionId]`**: same layout as routine detail.

Training components (`WeekList`, `DayTypeTargets`, `CardioPlanCard`, `GenerateScheduleForm`): cards + list rows per
section 4; `DayTypeTargets` numbers as `StatGrid`; selected/today day uses the selected recipe.

### 6.4 Progress (+ body, week, achievements) and Activity

**Progress — `/progress`.** Primary: the weight trend toward the goal.

1. `PageHeader` title "Progress".
2. **Goal hero** (`GoalDateCard`, `Card variant="hero"`; also rendered on Today in compact form): overline "Goal date"
   with its icon, the date in `type-stat` (Today) / `type-hero` at `text-4xl` (Progress), status sentence ("On pace with
   your plan.") as `text-[15px] font-medium` with a leading status dot (success / warning / muted by the existing
   state), pace line caption, history (when `showHistory`) as a `ghost sm` disclosure. "This is not medical advice."
   stays as the last caption line.
3. **Hub tiles** (2×2 grid of link tiles, `rounded-2xl bg-card border shadow-card p-4`, icon tile + title + chevron):
   "Weekly check-in" (`/progress/week`), "Measurements & photos" (`/progress/body`), Achievements (the existing
   `AchievementsLink` content, incl. its count), and "Workout statistics" (`/workout/stats`, new link).
4. `AdjustmentCard`: brand tint card (as on Today).
5. **Body weight** (`h2#weight-h`): `SectionHeader` (Scale icon) + `Card`: latest weight as `HeroNumber`-style stat
   with 7-day average caption; `WeightChart`; then `WeighInForm` in an `inset` block: date / weight / body fat fields
   on one 3-column grid (stack to 2+1 under 380 px), primary `lg` button full width, status pill above the button;
   `WeighInList` as hairline rows (date, weight value tabular, delete icon button) collapsed to 5 with the existing
   "show more" control if there is one (do not add one otherwise).
6. **Strength (estimated 1RM)** (`h2#strength-h`): `Card` with `StrengthChart` + legend chips.
7. **Calorie balance** (`h2#balance-h`): `Card` with `BalanceChart` (diverging colours unchanged), summary numbers as a
   `StatGrid cols={3}` above the chart when they already exist, footnotes caption.
8. Quick log button floats bottom-right.

**Weekly check-in — `/progress/week`.** Back "Progress"; header row: prev/next week icon buttons either side of the
title ("This week") and range caption (replace the single round outlined button with two symmetric ghost icon
buttons; next is disabled when it is today); `StatGrid` 2-col `surface="card"` tiles with icon in the label
(Calories, Protein, Workouts, Weight (avg), Active energy, Waist), hints truncate; wins / watch-outs as one `Card`
with rows: icon `CircleCheck` in `text-success-text` or `CircleAlert` in `text-warning-text` + sentence (icons plus
wording carry the meaning); "Weekly check" `Card` (icon tile + title + text; safety flags as `Alert`); `ExplainWeek`
(AI) as a `Card` with a `tonal` button; its output in body text with "This is not medical advice." where it already
appears.

**Body — `/progress/body`** (`Measurements`, `Photos`). Back "Progress"; `PageHeader` title "Body" + the existing intro
as `description`. Measurements `Card`: `SectionHeader` "Measurements" with "Add" as `tonal sm` (same name); values as a
`StatGrid` (selected tile: selected recipe instead of a black outline); chart for the selected measure; form in an
`inset` block; status pill. Progress photos `Card`: title + privacy caption with Lock icon; pose segmented
(Front/Side/Back); date `Input`; "Add front photo" as `Button size="lg"` `default` (orange, was black; keep the label
and `#photo-input`); tip caption; photo grid `grid-cols-3 gap-2`, thumbnails `aspect-[3/4] rounded-xl object-cover
bg-surface-2`, date overline per group; compare view two-up.

**Achievements — `/progress/achievements`** (`AchievementList`). Back "Progress"; title; a summary strip: "Earned (1 of
14)" with a `ProgressBar`; Earned: 2-column grid of tiles (solid brand icon tile 44, title, "Earned 22 Dec 2026"
caption in `text-brand-text`); Up next: `ListGroup` rows (neutral icon tile, title, description caption,
`ProgressBar size="sm"`, "1 of 10" tabular caption). Earned items first, then nearest-to-done order only if that is the
existing order (do not re-sort).

**Activity — `/activity`, `/activity/import`** (`HealthSyncCard`, `AddActivityForm`, `ActivityList`, `HealthImport`).
`PageHeader` title "Activity"; the import link as a one-row `ListGroup` (HeartPulse tile); `HealthSyncCard` (keep
`section[aria-labelledby="health-sync"]`): `Card` with icon tile, status line ("Last synced …") as caption with a
success dot, toggle + "Sync now" (`tonal`); "Add activity": `Card` with activity type as chip row / `NativeSelect`
(keep the control type), duration and date fields, weekday `DayPicker` (labels "Sa", "Su" etc. stay `<label>`s),
kcal estimate as an `inset` stat, primary button; "Last 30 days": `ListGroup` rows (`<li>` stays): type icon tile,
name, "22 Dec · 45 min" caption, kcal value, source `Badge`. Import page: steps as numbered rows, the file drop zone
as `Card variant="outline"` with Upload icon and one `default` button, progress as `ProgressBar` + count text,
result summary as `StatGrid`.

**Coach — `/coach`** (`CoachChat`): messages as bubbles (`rounded-2xl px-3.5 py-2.5 text-sm max-w-[85%]`; user
`bg-brand-soft text-foreground ml-auto`, coach `bg-surface-2`), composer as a sticky bar per 4.16 (`Input` + `icon`
send button `default`), disabled/unconfigured state as `EmptyState` with the existing text, disclaimer caption.

### 6.5 More (+ profile, units, appearance, reminders, shortcuts, watch, data, plan)

**More — `/more`.** Primary: none (a directory). Structure:

1. `PageHeader` title "More".
2. **Account card** (link to `/more/profile`): a `ListGroup` with one tall row: avatar circle (`size-11 rounded-full
   bg-brand-soft text-brand-text font-semibold`, first letter of the email, `aria-hidden`), title "Profile" (existing
   label), subtitle = email (the existing email text moves here), chevron.
3. Groups, each a `ListGroup` with an overline label. Row labels, hrefs and conditions are exactly today's:

| Group label (new text) | Rows (existing labels) |
|---|---|
| Plan | Coach · My plan (value `v{n}`) · Training days · Update my plan / Set up my plan |
| Health & devices | Activity & Apple Health · Apple Watch · iPhone Shortcuts · Reminders |
| Preferences | Units · Appearance |
| Data | Your data |

4. `LogoutButton` (name "Sign out" unchanged): `outline lg` full width, `text-danger-text`.
5. App name + version caption only if already available as a constant; otherwise omit.

**Profile — `/more/profile`** (`ProfileForm`, `ChangePasswordForm`): back "More"; `Card` form: Name, Date of birth, Sex
(segmented; keep "Male"/"Female" text), Height (cm | ft / in segmented + fields with unit suffix inside the field),
hint caption, status pill ("Saved." text unchanged) above "Save profile" (`lg`, full width). Then a `ListGroup` (Units,
Appearance). Then "Change password" `Card` (icon tile neutral Key; fields; `secondary lg` submit). Delete-account entry
stays where it is today (Your data).

**Units — `/more/units`**: two labelled segmented controls (weight kg/lb, distance km/mi) in one `Card`, status pill
(text "Saved. Workout screens now use these units…" unchanged), save `lg`.

**Appearance — `/more/appearance`** (`ThemePicker`): three choice tiles in a row (Light / Dark / System or the existing
options), each a mini preview (page + card + orange bar drawn with divs in that theme's token colours) above the
label; selected recipe with check.

**Reminders — `/more/reminders`** (`RemindersForm`): "This phone" `Card`: permission state as `Alert` (warning when
blocked, success when on) + the enable button (`default`); privacy caption. "When" `Card`: each reminder is a row
`grid grid-cols-[auto_minmax(0,1fr)_7.5rem] items-center gap-3 min-h-16` with hairlines: native checkbox 20 px
(brand accent) inside a 44 px label, title `text-[15px] font-medium` + condition caption, time `Input` `h-11`
(disabled look when unchecked). "Save times" `default lg` (orange, was black); status pill above it.

**iPhone Shortcuts — `/more/shortcuts`** (`TokenManager`, `ShortcutGuides`): tokens as a `ListGroup` (name, created
caption, "Revoke {name}" as `destructive sm`); new-token form in an `inset` block; a freshly created key in a
`Card variant="tint" tone="warning"` with the key in `font-mono text-sm break-all`, copy button `secondary`, and the
shown-once warning; guides as collapsible cards with numbered steps (number in a 24 px `bg-surface-2` circle).

**Apple Watch — `/more/watch`** (`WatchPairing`, `WatchShortcuts`; keep `section[aria-labelledby="pair-h"]` and
`"watch-shortcuts-h"`): pairing `Card`: steps, password field ("Your password"), `default lg` button; the one-time code
as large `font-mono text-3xl font-semibold tracking-[0.2em] tabular-nums` in an `inset` block with a countdown caption;
devices `ListGroup` (Watch icon tile, name, last-seen caption, revoke `destructive sm`); empty text ("No watches paired
or Shortcut keys yet.") in `EmptyState compact`. Shortcuts card: "Show the key" disclosure text unchanged, Add button
`default`.

**Your data — `/more/data`** (`DataControls`): "Export" `Card` (Download tile, one sentence, `secondary lg` button,
progress as `ProgressBar`); "Backups" info when present; **Danger zone** `Card` with `border-destructive/40`: title
`text-danger-text`, consequences as a short list, `destructive` button revealing the existing in-page confirm (the "Type DELETE to confirm" field, `#delete-confirm`,
then the confirm button as `destructive-solid`, disabled until it matches, as today).

**Training days — `/more/schedule`** (`ScheduleForm`, `DayPicker`, `CheckboxChips`): weekday chips (7 equal columns,
44 px, selected = ink chip), gym vs cardio as two labelled rows, summary caption, save in `StickyActionBar`; the
"creates a new plan version" note as `Alert` info.

**My plan — `/plan/[planId]`**: `PageHeader` title "Your plan" + `Badge outline` version; hero `Card`: calorie target
`type-hero` + "kcal" unit, macros as three inset stat tiles; safety flags as `Alert`s directly under the hero
(destructive / warning as today, never hidden or softened); "How we calculated it" as a `Card` of rows (label + note
caption left, value tabular right, the final "Your target" row `font-semibold` with a hairline above); Timeline
`Card`; training week (`WeekList`, `DayTypeTargets`); "This is not medical advice." caption stays.

### 6.6 Onboarding — `/onboarding` (`OnboardingWizard`)

Full-screen, no tab bar (already outside the app shell). Primary: Next.

1. Top: progress (`role="progressbar"`, label "Onboarding progress" unchanged) as a 4 px segmented bar, one segment
   per step, done = brand, current = brand at 50%, rest = surface-3; "Step n of N" overline if that text exists.
2. Step title `type-title` (existing `h1` text) + helper line.
3. Fields per 4.10, one decision per step. Choice sets (goal "Lose fat", level "Intermediate", activity "Moderately
   active", sex "Male"): `ChoiceCards` as full-width tiles 64 px, title + one-line description, selected recipe with
   check (texts and input types unchanged).
4. `RatePreview`: `Card variant="inset"` with the rate as `type-stat` and the projected date; **safety flags as
   `Alert` right here** (never clamp, never hide).
5. Confirm step: summary as `ListGroup` rows with an "Edit" trailing action per group; plan numbers as `StatGrid`.
6. Server error: `Alert destructive` (`role="alert"` stays).
7. Footer: `StickyActionBar` with "Back" (`outline`, ArrowLeft) and "Next" / final submit (`default`, `size="lg"`,
   names unchanged; "Next" must remain an exact-match button name).
8. Each step enters with `animate-fade-up`.

### 6.7 Login / signup — `/login`, `/signup` (`(auth)/layout.tsx`, `AuthForm`), landing `/`, `/goodbye`

Auth: page `bg-background`; centred column `max-w-sm`; logo tile `size-11 rounded-xl bg-brand text-brand-foreground`
(Dumbbell) + app name `text-lg font-semibold`; a `Card` (`p-6`): title `text-xl font-semibold` (existing `CardTitle`
text), description caption, fields (48 px, labels above, `autoComplete` unchanged), error `Alert`, submit
`Button size="lg"` full width, then the switch link (login ↔ signup) as `text-brand-text` centred. "Check your inbox"
state: MailCheck icon tile (brand, 44) above the title; dev inbox hint unchanged. A caption under the card: the
existing privacy line if present.

Landing `/`: keep content; headline in the display face (`type-title` scaled: `text-4xl sm:text-5xl`), primary CTA
`default xl`, secondary `outline xl`, feature blocks as cards with icon tiles (brand), privacy line with ShieldCheck.

Goodbye: centred `EmptyState`-like block: icon tile, the existing `h1`, the existing link as `outline` button.

---

## 7. Implementation split

Order: FOUNDATION merges first; the five AREAS branch from it and run in parallel. A file belongs to exactly one owner.
If you need a change in a file you do not own, ask its owner (or leave a `// TODO(phase-14: <owner>)` and report it):
do not edit it.

### 7.1 FOUNDATION (one engineer, first)

Edit:
- `src/app/globals.css` — tokens (3.2), `@theme` (3.3), type utilities (3.5), motion (3.6), base (3.7), bottom stack (4.16), sheet styles (4.11)
- `src/app/layout.tsx` — Archivo font variable, `themeColor`
- `src/app/manifest.ts` — theme/background colours only
- `src/app/(app)/layout.tsx` — only if needed to mount `QuickLog`
- `src/components/ui/button.tsx`, `card.tsx`, `input.tsx`, `label.tsx`, `badge.tsx`, `alert.tsx`, `skeleton.tsx`
- `src/components/PageSkeleton.tsx`, `src/components/ComingSoon.tsx`
- `src/components/app-shell/AppShell.tsx`, `NavList.tsx`, `ActiveNavList.tsx`, `nav.ts`, `nav.test.ts`
- `src/components/workout/Sheet.tsx` → becomes a re-export
- `src/components/workout/ActiveWorkoutBar.tsx`, `ActiveWorkoutBar.test.tsx` (4.18)
- `src/components/forms/*` (`DayPicker`, `NumberField`, `ChoiceCards`, `CheckboxChips`, `FieldError`): restyle to 4.8–4.10, same props/markup roles
- `src/components/progress/ChartTooltip.tsx` (4.19)
- `src/components/theme/*` only if a token name requires it (it should not)

Create:
- `src/components/ui/sheet.tsx`, `segmented.tsx`, `chip.tsx`, `progress.tsx`, `stat.tsx`, `list.tsx`,
  `empty-state.tsx`, `status.tsx`, `icon-tile.tsx`, `select.tsx`, `textarea.tsx`
- `src/components/layout/PageHeader.tsx`, `SectionHeader.tsx`, `StickyActionBar.tsx`
- `src/components/app-shell/QuickLog.tsx`
- Unit tests next to the new components (render, roles, pass-through of `id`/`aria-*`).

Foundation gate: `npm test`, `npm run lint`, `npm run build` **and `npm run test:e2e`** (it contains the sideways-overflow
check at phone width) are green **before any screen is redesigned**. Screens will look half-migrated (new tokens, old
layouts) and that is expected. The new control sizes (Button 32 → 44, Input 32 → 48), the `--input` colour and the
radius scale land on every unmigrated screen at once, so Foundation walks every route at 360 px in both themes and
fixes what breaks. Because the areas branch only after Foundation merges, Foundation **may** make minimal one-line
pins in area files where the new defaults break a layout or a test (e.g. add `size="sm"` or an explicit `h-8` to a
button in a dense row, add `min-w-0`), and must list each pin in its hand-off so the area owner can replace it with
the proper recipe. Beyond such pins it does not edit files listed under an AREA. Document each new
component's props in its JSDoc (no separate docs file).

### 7.2 AREAS (parallel, after foundation)

| Area | Owns (edit only these) | Uses |
|---|---|---|
| **A. Today** | `src/app/(app)/dashboard/**`; `src/components/today/**`; `src/components/progress/DailyScoreCard.tsx`, `DailyScoreSection.tsx`, `DailyScoreCard.test.tsx`; `src/components/pwa/InstallTip.tsx` | PageHeader, Card (hero), ProgressRing, ProgressBar, HeroNumber, ListGroup/ListRow, Badge, Alert, Button |
| **B. Food** | `src/app/(app)/food/**`; `src/components/food/**`; `src/components/fasting/**` | PageHeader, Card, ProgressRing/Bar, StatGrid, ListGroup, Chip, Segmented helpers, Input, Sheet, StickyActionBar, EmptyState, StatusMessage, IconTile |
| **C. Workout** | `src/app/(app)/workout/**`; `src/components/workout/**` except `Sheet.tsx`, `ActiveWorkoutBar.tsx`, `ActiveWorkoutBar.test.tsx`; `src/components/training/**` | PageHeader, SectionHeader, Card, Button (xl/tonal), set-table recipe, Sheet, Chip, Segmented helpers, StatGrid, ListGroup, StickyActionBar, EmptyState, chart chrome, dock contract |
| **D. Progress + Activity** | `src/app/(app)/progress/**`; `src/app/(app)/activity/**`; `src/app/(app)/coach/**`; `src/components/progress/**` except `DailyScoreCard.tsx`, `DailyScoreSection.tsx`, `DailyScoreCard.test.tsx`, `ChartTooltip.tsx`; `src/components/activity/**`; `src/components/health/**`; `src/components/ai/**` | PageHeader, SectionHeader, Card (hero), StatGrid, ProgressBar, ListGroup, Segmented helpers, Input, StatusMessage, EmptyState, chart chrome |
| **E. More + auth/onboarding** | `src/app/(app)/more/**`; `src/app/(app)/plan/**`; `src/app/(auth)/**`; `src/app/onboarding/**`; `src/app/page.tsx`; `src/app/goodbye/**`; `src/components/pwa/LogoutButton.tsx`, `LogoutButton.test.tsx` | PageHeader, ListGroup/ListRow, Card, Segmented helpers, Input/NativeSelect, Alert, StatusMessage, StickyActionBar, StatGrid, EmptyState |

Cross-area notes
- `GoalDateCard` and `AdjustmentCard` render on Today but are owned by **D**. A places them; D styles them (D should do
  these two first). The `compact` look on Today uses whatever prop already exists (`showHistory` absent); do not add
  data props.
- `components/training/*` renders on Today (`TodayOverview`) and on the plan page (E) but is owned by **C**.
- `components/forms/*` is owned by FOUNDATION; B/D/E use it as delivered.
- The hub link from Progress to `/workout/stats` is a plain link: no cross-area file edit.
- Nobody edits: `src/lib/**`, any `actions.ts`, `*.server.ts`, `src/proxy.ts`, `public/sw.js`, `supabase/**`,
  `tests/e2e/**`, `tests/db/**`, `tests/integration/**`, `watch/**`. Co-located `*.test.tsx` files belong to the owner of
  the component they test.
- Not owned by any area and left untouched: `src/components/pwa/` (other than the two files above), `LocalTime.tsx`,
  `TimeZoneCookie.tsx`. Within D's `src/components/health/**`, `HealthAutoSync.tsx` and `syncStore.ts` have no UI and
  need no change.

---

## 8. Guardrails

### 8.1 Text and accessible names are frozen
Every visible label, heading text, button name, link text, placeholder, `aria-label`, `id`, and `aria-labelledby` stays
exactly as it is, unless listed in 8.2. Restyle around the text; do not reword it, re-case it in the DOM (uppercase is
CSS only), split it across elements in a way that changes its accessible name, or hide it. When an icon replaces visible
text at small widths, the element keeps the same accessible name via `aria-label`.

### 8.2 Renames (old → new)
**None.** This redesign renames nothing.

New text added (does not replace anything): Quick log button `aria-label` "Open quick log"; sheet title "Log" with rows
Food / Water / Weight / Workout / Activity / Measurements & photos and their subtitles (4.17); desktop sidebar button
"Log"; More group labels "Plan", "Health & devices", "Preferences", "Data"; Progress hub tile "Workout statistics". If any of these collides with an
existing test query in your area (strict-mode duplicate), change the **new** text, not the old, and report it.

### 8.3 Structural hooks tests rely on (do not change)
- `section[aria-labelledby=…]` wrappers and their ids: `ex-*`, `meal-{breakfast|morning_snack|lunch|evening_snack|dinner}`,
  `health-sync`, `pair-h`, `watch-shortcuts-h`, `recovery-title`, `daily-score-h`, `gap-ideas-title`, `water-h`;
  heading ids `weight-h`, `strength-h`, `balance-h`, `quick-start`.
- Roles: `dialog` for sheets (only one open at a time), `status` for save feedback (**do not add new
  `role="status"` elements**, and keep exactly one per feedback message), `alert`, `tab`/`tablist`/`tabpanel`,
  `radio`/`radiogroup` with `aria-checked`, `progressbar` "Onboarding progress", the list named "Sets per muscle".
- On `/workout/stats` the totals grid is the **first `<dl>`** on the page, with each label and value sharing a parent.
- Exercise avatar initials are real text and part of the row's accessible name (`/^B Barbell Bench Press/`).
- Set controls: "{exercise} set N weight in kg|lb", "{exercise} set N reps", "Save {exercise} set N",
  "{exercise} set N saved", warm-up "set W".
- `<li>` elements for activity rows, `<label>` elements for weekday pickers, `#photo-input`, the first `<p>` inside each
  gap-idea link being the food name.
- Exact-match button names: "Finish", "Next", "Sign out".
- `PageSkeleton` keeps `aria-busy="true"` and `aria-label="Loading"`.

Before removing, merging or moving any element, grep its text in `src/**/*.test.tsx` and `tests/e2e/*.ts`.

### 8.4 No behaviour changes
Do not touch business logic, data fetching, queries, server actions, zod schemas, calculations, number formatting
functions, units conversion, the offline outbox, the rest-timer store, the service worker, or auth. Do not add props
that carry new data. Do not compute new numbers in components (percent-of-target for a bar from two numbers already
passed in is fine; anything else is not). Do not re-sort lists. Presentation-only refactors (extracting a styled
sub-component in the same file/folder) are fine.

### 8.5 Safety copy
"This is not medical advice." stays on every screen where it appears today, visible without interaction, at caption
size or larger (13 px, `text-muted-foreground`). Safety flags (below minimum calories, aggressive rate, under 18) stay
as `Alert`s with their full text and are never collapsed, softened or hidden behind a disclosure.

### 8.6 Phone width and overflow
- Design at 360–412 px first; nothing may scroll sideways at 320 px.
- The page's top-level grid is a direct child of `<main>` and uses `grid-cols-[minmax(0,1fr)]` (the global rule covers
  plain `.grid`, but write it explicitly on new page grids). Any flex/grid child that holds text gets `min-w-0`; long
  single lines `truncate`; multi-column grids use `minmax(0,1fr)` tracks, never bare `1fr` with long content.
- Edge-bleeding scroll rows (`-mx-4 px-4 overflow-x-auto`) are the only horizontal scrollers; they must not widen the page.
- Fixed/sticky bars follow 4.16; no component invents its own `bottom` offset or spacer.
- Respect safe areas (`env(safe-area-inset-*)`) on fixed bars and sheet footers.

### 8.7 Light and dark
Every screen is checked in both themes. Use tokens only: no hex or raw Tailwind palette colours (`emerald-500`,
`amber-600`, `sky-500`, `red-600`, `black`, `white`) in files you touch, except inside camera/photo viewers
(`bg-black`) and `--viz-*` chart props. No `dark:` colour overrides except where a recipe above specifies one. Never
white text on `bg-brand`; use `text-brand-foreground`.

### 8.8 Accessibility
- Touch targets ≥ 44×44 px (visual size may be 36 px with the `after:-inset-1` hit-area extension).
- Text contrast ≥ 4.5:1 (use the pairs in 3.2); `text-subtle` only for disabled and decorative
  elements (chevrons, separators); placeholders use `text-muted-foreground`.
- Meaning never by colour alone: pair with an icon, a word or a pattern (recovery map hatch, over-target wording,
  wins/watch-outs icons, selected check).
- Visible focus on everything interactive (global outline; do not remove it; on full-bleed rows use
  `outline-offset-[-2px]`).
- Decorative icons `aria-hidden`; icon-only buttons have an accessible name; headings stay in order (one `h1` per page).
- Everything works with a keyboard (sheets trap focus via `<dialog>`; segmented/tab controls keep their existing key
  handling) and with a screen reader (rings have text equivalents; charts keep "Show as table").
- All motion obeys `prefers-reduced-motion` (global rule in 3.6). No autoplaying loops besides the live-workout dot and
  skeleton shimmer.

### 8.9 Dependencies
No new runtime dependencies. Everything here is built with what is installed: Tailwind v4, base-ui, lucide-react,
Recharts, `tw-animate-css`, `class-variance-authority`, native `<dialog>`. The only addition is one more
`next/font/google` face (Archivo), which is self-hosted at build time and needs no package. No toast library, no
animation library, no icon pack, no chart library change. Read `node_modules/next/dist/docs/` before using a Next API
you have not used in this repo.

### 8.10 Privacy and project rules still apply
No health data in logs, analytics or `localStorage` (theme and rest-timer end time only, as today). Charts keep a
legend for 2+ series, a tooltip and "Show as table". Units come from `src/lib/units` (no hard-coded "kg"). Client
modules export no constants used by server code (shared class helpers live in non-client files under
`src/components/ui`). Prettier: `--print-width 160`, only on files you changed.

### 8.11 Definition of done (per worktree)
1. `npm test`, `npm run lint`, `npm run build` pass; `npm run test:e2e` passes where the hosted project is reachable
   (no e2e file edited).
2. Each screen you own checked at 360 px and 412 px, light and dark, plus one desktop width (≥ 1024 px); no sideways
   scroll; nothing hidden behind the tab bar, dock or sticky bars.
3. No raw palette colours, no manual `h-*` overrides on `Button`/`Input` left in files you touched, no `text-primary`
   used as an accent.
4. Report: screens done, anything you could not do without touching a file you do not own, and any new text you had to
   change because of a test collision.
