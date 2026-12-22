---
name: "QA Companion — Editorial Precision"
description: "A crisp, flat-tonal light-mode design system with deep crimson accents, geometric-humanist typography, and sharp editorial geometry for QA engineering workspaces."
---

## Overview

**QA Companion — Editorial Precision** transforms a utilitarian quality-assurance workspace into a calm, authoritative desktop instrument. Designed for QA engineers and test leads who switch rapidly between defect triage, test-case authoring, and continuous learning, the system pairs crisp chalk-white surfaces with deep crimson brand anchors and charcoal-slate structure. The aesthetic follows a **Sharp Editorial** philosophy: flat tonal layering, hairline dividers, generous breathing room, and tabular monospace metadata rather than heavy drop shadows or decorative clutter.

## Colors

The palette anchors on a deep rose-crimson primary (`#95002A` / `#BE123C`) paired with cool slate-charcoal secondary tones (`#545F73`) and pine-teal tertiary accents (`#00524B`). Light mode uses a crisp chalk canvas (`#F8F9FF`) with pure white elevated cards (`#FFFFFF`) and subtle tonal containers (`#EFF4FF`) so dense technical metadata remains effortless to scan. Semantic status colors (`success`, `warning`, `error`) are reserved strictly for system health, defect severity, and review states.

```yaml
colors:
  light:
    primary: "#95002A"
    on-primary: "#FFFFFF"
    primary-container: "#BE123C"
    on-primary-container: "#FFD0D2"
    secondary: "#545F73"
    on-secondary: "#FFFFFF"
    secondary-container: "#D5E0F8"
    on-secondary-container: "#586377"
    tertiary: "#00524B"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#006C63"
    on-tertiary-container: "#97EADE"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F8F9FF"
    on-background: "#0B1C30"
    surface: "#F8F9FF"
    surface-dim: "#CBDBF5"
    surface-bright: "#F8F9FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#EFF4FF"
    surface-container: "#E5EEFF"
    surface-container-high: "#DCE9FF"
    surface-container-highest: "#D3E4FE"
    on-surface: "#0B1C30"
    surface-variant: "#FFDADB"
    on-surface-variant: "#5B4041"
    outline: "#8F6F70"
    outline-variant: "#E3BDBF"
    inverse-surface: "#213145"
    inverse-on-surface: "#EAF1FF"
    inverse-primary: "#FFB2B7"
    shadow: "#000000"
    scrim: "#000000"
    success: "#006C4E"
    on-success: "#FFFFFF"
    success-container: "#87F8C9"
    on-success-container: "#002115"
    warning: "#9B4500"
    on-warning: "#FFFFFF"
    warning-container: "#FFDBCA"
    on-warning-container: "#331200"
  dark:
    primary: "#FFB2B7"
    on-primary: "#67001B"
    primary-container: "#BE123C"
    on-primary-container: "#FFD0D2"
    secondary: "#BCC7DE"
    on-secondary: "#263143"
    secondary-container: "#3E495D"
    on-secondary-container: "#AEB9D0"
    tertiary: "#82D5CA"
    on-tertiary: "#003732"
    tertiary-container: "#006C63"
    on-tertiary-container: "#97EADE"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#031427"
    on-background: "#D3E4FE"
    surface: "#031427"
    surface-dim: "#031427"
    surface-bright: "#2A3A4F"
    surface-container-lowest: "#000F21"
    surface-container-low: "#0B1C30"
    surface-container: "#102034"
    surface-container-high: "#1B2B3F"
    surface-container-highest: "#26364A"
    on-surface: "#D3E4FE"
    surface-variant: "#5B4041"
    on-surface-variant: "#E3BDBF"
    outline: "#AA888A"
    outline-variant: "#5B4041"
    inverse-surface: "#D3E4FE"
    inverse-on-surface: "#213145"
    inverse-primary: "#BB0F3A"
    shadow: "#000000"
    scrim: "#000000"
    success: "#6ADBAE"
    on-success: "#003827"
    success-container: "#00513A"
    on-success-container: "#87F8C9"
    warning: "#FFB68E"
    on-warning: "#532200"
    warning-container: "#763300"
    on-warning-container: "#FFDBCA"
```

## Typography

**Plus Jakarta Sans** drives display and section headings with tight geometric tracking, **Instrument Sans** handles UI body copy and navigation labels for crisp legibility at compact desktop sizes, and **Red Hat Mono** renders model identifiers, version numbers, keyboard shortcuts, and timestamps with `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.25px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.4px
  mono-sm:
    fontFamily: "Red Hat Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

The desktop shell uses a persistent `240px` left navigation rail paired with a fluid main workspace (`1280px`+ target) and a `56px` top utility bar. Content inside the main workspace aligns to a 12-column CSS Grid with `20px`–`24px` gutters and `32px` outer page padding. On narrower viewports (`<1024px`), the sidebar collapses behind the header menu toggle and multi-column grids stack cleanly to a single column.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 20px
  gutter-xl: 24px
  section: 32px
  page-margin: 32px
```

## Elevation & Depth

Depth is communicated through **Sharp Editorial** tonal layering rather than drop shadows. The app background (`surface`, `#F8F9FF`) frames crisp white content cards (`surface-container-lowest`, `#FFFFFF`) and subtle recessed utility panels (`surface-container-low`, `#EFF4FF`). Structural separation relies on `1px` low-contrast hairline borders (`outline-variant` or `secondary-container`) and generous negative space, with zero heavy box shadows.

## Shapes

Corners are crisp and architectural: `6px` (`DEFAULT`) for cards and panels, `4px` (`sm`) for buttons, inputs, and keyboard shortcut badges, `8px` (`md`) for larger containers, and `9999px` (`full`) exclusively for status indicator dots and compact status pills.

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and immediate. Interactive hover and focus transitions complete within `120ms` using `ease-out`, affecting only `background-color`, `border-color`, `color`, `opacity`, and subtle `transform` shifts on action arrows. Nothing loops, pulses decoratively, or animates layout geometry.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, technical, and calm—like a seasoned QA lead's personal notebook. Avoid marketing fluff ("Elevate", "Supercharge", "Seamlessly").
- **Capitalisation:** Sentence case for all headings, card titles, buttons, and descriptions (`New ticket`, `Due for review`, `Check again`); uppercase `label-sm` only for sidebar group headers (`WORK`, `LEARN`).
- **Terminology:** Keep exact domain nouns (`tickets`, `test cases`, `lessons`, `toolbox`, `backups`, `Local AI`).
- **Button and action labels:** Action-oriented verb phrases (`Check again`, `Manage backups in Settings`).
- **Numbers, dates, and units:** Use `tabular-nums` for dates, timestamps (`Dec 20, 2026, 2:25 PM`), version numbers (`0.15.0`), and model tags (`qwen3:4b-instruct-2507-q4_K_M`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`

## Implementation notes (how the app applies this)

- **Tokens:** `frontend/src/index.css`. The Tailwind `slate-*` scale is replaced with the cool surfaces and navy ink above, so every existing `slate-*` class follows; status colours are `success`, `warning` and `error` tokens with their `-container` and `on-…-container` pairs, switched for dark mode on `html.dark`.
- **Accent:** crimson (`#95002A` / dark `#FFB2B7`) is the default `accent-*` scale. Settings → Appearance can switch it to plum, indigo, petrol, graphite or green, because crimson is close to the error red (`#BA1A1A`) and some people will want links that never read as failures.
- **Fonts:** bundled from `@fontsource-variable` packages (OFL-1.1); never inlined as `data:` URLs, because the CSP allows fonts from the app only.
- **Corners:** `rounded-md` = 4px (buttons, inputs), `rounded-lg` = 6px (cards), `rounded-xl` = 8px.
- **Motion:** 120 ms colour/border/opacity changes, 200 ms surface fade-in. The only repeating animations are functional (spinner, the loading bar under the header); loading placeholders are static. All of it is off when the system asks for reduced motion.

**Where the app differs from this document, and why:**

- **Hairlines** use a cool grey (`#DCE5F5`) instead of `outline-variant` `#E3BDBF`, which is pink and clashed with the slate structure; the mockup shows cool grey lines.
- **Input borders** use `#7E8BA1` so the boundary of a field reaches 3:1 against white (WCAG 1.4.11); the hairline colour alone is about 1.3:1.
- **Muted text** (`slate-500`) is `#647086`, darkened from the spec's implied value, to reach 4.5:1 on the chalk background.
- **Primary buttons** are navy ink, as in the mockup, not crimson: crimson stays for links, focus and the selected item.
- **Root size** stays 15px: Tailwind's `text-sm` then lands at about 13px, matching `body-sm`.
- **Component sticker sheets** (`components/*.html`) named above were not supplied; components were built from the mockup and this document.
