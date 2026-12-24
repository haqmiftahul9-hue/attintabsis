---
name: "Tabungan Siswa — Swiss SaaS Minimalist"
description: "Ultra-clean, high-density desktop portal design system built on Shadcn UI and Tweakcn neutral tokens with crisp 1px borders and tabular financial typography."
---

## Overview

**Tabungan Siswa — Swiss SaaS Minimalist** is a precision financial administration design system tailored for school administrative staff (*Tata Usaha*) managing student savings, daily cash reconciliation, and audit trails. Inspired by Linear, Vercel, and Stripe, it pairs high-contrast monochrome surfaces with strict 1px structural borders, compact information density, and disciplined semantic color accents so financial figures scan effortlessly without visual noise.

## Colors

The palette uses a Tweakcn neutral Zinc scale for structure and surfaces, reserving saturated color strictly for financial semantics: Emerald for deposits (*Setoran*), Rose for withdrawals (*Penarikan*), and Amber for edited transaction audit badges.

- **Primary (`#09090B`):** Zinc-950 for primary buttons, active indicators, and high-emphasis headings.
- **Surfaces (`#FFFFFF` / `#FAFAFA`):** Pure white cards set against a subtle `#FAFAFA` workspace canvas, separated by crisp `#E4E4E7` 1px hairline borders.
- **Financial Semantics:** Emerald (`#059669`) for inflows, Rose (`#E11D48`) for outflows, and Amber (`#D97706`) for audit modifications and pending verification states.

```yaml
colors:
  primary: "#09090B"
  on-primary: "#FFFFFF"
  secondary: "#F4F4F5"
  on-secondary: "#18181B"
  surface: "#FAFAFA"
  on-surface: "#09090B"
  surface-card: "#FFFFFF"
  on-surface-card: "#09090B"
  surface-muted: "#F4F4F5"
  on-surface-muted: "#52525B"
  outline: "#E4E4E7"
  outline-strong: "#D4D4D8"
  muted: "#71717A"
  deposit: "#059669"
  on-deposit: "#1C1C1C"
  deposit-subtle: "#ECFDF5"
  on-deposit-subtle: "#065F46"
  withdrawal: "#E11D48"
  on-withdrawal: "#FFFFFF"
  withdrawal-subtle: "#FFF1F2"
  on-withdrawal-subtle: "#9F1239"
  audit: "#D97706"
  on-audit: "#2A2A2A"
  audit-subtle: "#FFFBEB"
  on-audit-subtle: "#92400E"
```

## Typography

**Plus Jakarta Sans** serves as the unified sans-serif typeface for both headings and body text, delivering crisp geometric legibility at compact SaaS densities. **JetBrains Mono** supports keyboard shortcuts (`⌘K`), student IDs (NIS), and technical metadata. All currency figures, percentages, timestamps, and table columns enforce `tabular-nums` (`font-variant-numeric: tabular-nums`) for strict vertical alignment.

```yaml
typography:
  kpi-value:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.25px
  title-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: -0.1px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
  label-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0px
```

## Layout & Spacing

The desktop portal targets a **1440×900px** viewport structured as a fixed **240px** left sidebar, a **56px** top utility bar, and a fluid main workspace with **24px** outer padding and **16px** Bento grid gutters. A 4px base grid governs all internal component padding and gaps to maximize information density without crowding.

```yaml
spacing:
  unit-1: 4px
  unit-2: 8px
  unit-3: 12px
  unit-4: 16px
  unit-5: 20px
  unit-6: 24px
  sidebar-width: 240px
  topbar-height: 56px
```

## Elevation & Depth

Hierarchy is established through **crisp 1px hairline borders (`#E4E4E7`)** and subtle tonal contrast between `#FAFAFA` workspace backgrounds and `#FFFFFF` card surfaces. Heavy drop shadows, blurred glassmorphism, and decorative gradients are strictly forbidden. Interactive overlays (dropdowns, popovers) may use only a minimal 1px border and a whisper-light `0 1px 2px rgba(9, 9, 11, 0.04)` shadow.

## Shapes

A restrained, precision-engineered radius scale keeps cards, buttons, and inputs sharp and structured, matching Shadcn UI defaults.

```yaml
rounded:
  xs: 4px
  sm: 6px
  DEFAULT: 8px
  md: 8px
  lg: 10px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel instantaneous and mechanical. State transitions (hover highlights, tab switches, row focus) complete within 120ms using `ease-out`, with zero decorative looping animations.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of Voice:** Concise, authoritative, and operational in Indonesian (*Bahasa Indonesia* administrative terminology: *Setoran*, *Penarikan*, *Rekonsiliasi Kas*, *Wali Kelas*).
- **Capitalisation:** Sentence case for table headers, buttons, and descriptions; uppercase tracking for sidebar group headers (`UTAMA`, `PENGAWASAN`, `MASTER DATA`).
- **Numbers & Currency:** Indonesian Rupiah formatted with period thousand separators (`Rp 184.620.000`, `+Rp 3.450.000`, `-Rp 800.000`) and `tabular-nums` alignment.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
