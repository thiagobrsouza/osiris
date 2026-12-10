---
name: "Osíris — Sistema de Gestão de TI"
description: "Clean, dual-theme ITSM design system pairing cool light-gray surfaces with deep petrol-teal accents for tickets, assets, licenses, and change management."
---

## Overview

**Osíris** is a unified IT Service Management (ITSM) platform built for IT teams managing service desk tickets, hardware and software assets, license compliance, and change requests (GMUDs). The interface embodies **Functional Minimalism** and **Corporate Modernism**: generous whitespace, crisp typographic hierarchy, and zero visual noise so analysts and managers can scan incident queues, asset alerts, and approval pipelines at a glance.

The system supports both a calm, high-clarity **Light Mode** (soft cool gray canvas with elevated white cards) and a low-glare **Dark Mode** (deep slate-charcoal neutrals, never pure black), anchored by a distinctive **Petrol Teal** primary accent.

## Colors

The palette pairs neutral cool-gray surfaces with deep petrol teal (`#005C55` / `#0F766E` in light mode, `#80D5CB` in dark mode) for primary actions, active navigation states, and focus indicators. Semantic status colors are reserved strictly for incident states, SLA health, license expiration alerts, and GMUD approval statuses.

- **Primary:** Petrol teal for primary CTAs, active sidebar items, and key data highlights.
- **Surfaces:** Layered neutral grays (`surface` → `surface-container-low` → `surface-container-lowest`) create gentle depth without heavy borders.
- **Status roles:** Semantic hues (`success`, `warning`, `info`, `error`) always pair with text labels or icons—never color alone.

```yaml
colors:
  success: "#0F766E"
  on-success: "#FFFFFF"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  info: "#0369A1"
  on-info: "#FFFFFF"
  light:
    primary: "#005C55"
    on-primary: "#FFFFFF"
    primary-container: "#0F766E"
    on-primary-container: "#A3FAEF"
    secondary: "#466460"
    on-secondary: "#FFFFFF"
    secondary-container: "#C5E6E1"
    on-secondary-container: "#173532"
    tertiary: "#7F4025"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#9C573A"
    on-tertiary-container: "#FFE5DB"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F8F9FB"
    on-background: "#191C1E"
    surface: "#F8F9FB"
    surface-dim: "#D8DADC"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F4F6"
    surface-container: "#ECEEF0"
    surface-container-high: "#E6E8EA"
    surface-container-highest: "#E0E3E5"
    on-surface: "#191C1E"
    surface-variant: "#D9E5E2"
    on-surface-variant: "#3E4947"
    outline: "#6E7977"
    outline-variant: "#BDC9C6"
    inverse-surface: "#2D3133"
    inverse-on-surface: "#EFF1F3"
    inverse-primary: "#80D5CB"
  dark:
    primary: "#80D5CB"
    on-primary: "#003733"
    primary-container: "#0F766E"
    on-primary-container: "#A3FAEF"
    secondary: "#ACCDC8"
    on-secondary: "#173532"
    secondary-container: "#304E4B"
    on-secondary-container: "#C8E9E4"
    tertiary: "#FFB598"
    on-tertiary: "#552007"
    tertiary-container: "#9C573A"
    on-tertiary-container: "#FFE5DB"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#101415"
    on-background: "#E0E3E5"
    surface: "#101415"
    surface-dim: "#101415"
    surface-bright: "#363A3B"
    surface-container-lowest: "#0B0F10"
    surface-container-low: "#191C1E"
    surface-container: "#1D2022"
    surface-container-high: "#272A2C"
    surface-container-highest: "#323537"
    on-surface: "#E0E3E5"
    surface-variant: "#3E4947"
    on-surface-variant: "#BDC9C6"
    outline: "#889391"
    outline-variant: "#3E4947"
    inverse-surface: "#E0E3E5"
    inverse-on-surface: "#2D3133"
    inverse-primary: "#006A63"
```

## Typography

Osíris uses **Red Hat Text** for headlines and section titles to give geometric clarity, **Instrument Sans** for body copy, navigation, and dense table cells, and **Source Code Pro** for ticket IDs (`INC-4092`), asset tags (`AST-0812`), and change codes (`GMUD-214`). Numeric metrics, SLA timers, and table counts always use `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Red Hat Text"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Red Hat Text"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Red Hat Text"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Red Hat Text"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Red Hat Text"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The application shell pairs a **collapsible, responsive sidebar** (`240px` expanded, `72px` minimized, slide-over drawer on mobile viewports `< 768px`) with a **centered content container** (`max-w-7xl` / `1280px` centered inside the main workspace). A strict `4px` / `8px` spacing scale governs internal component padding and page-level grid gaps.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Osíris uses **Tonal Layers** paired with **Low-Contrast Outlines** (`outline-variant` at subtle opacity) rather than heavy drop shadows. In light mode, cards sit on `surface-container-lowest` (`#FFFFFF`) over the `surface` (`#F8F9FB`) canvas with a `1px` hairline border. In dark mode, cards step upward to `surface-container-low` (`#191C1E`) over `#101415`. Floating menus and modals use a soft ambient shadow alongside a crisp `1px` border.

## Shapes

Corners are crisp and measured, balancing approachability with enterprise precision. Interactive controls and inputs use `8px` (`DEFAULT`), cards and chart containers use `12px` (`md`), and status pills or avatars use `9999px` (`full`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is brisk and functional. Hover and theme-toggle transitions settle within `150ms`, while sidebar collapse/expand and drawer transitions use a smooth decelerating curve (`220ms`). Nothing loops or bounces. Respect `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Language & Tone:** Brazilian Portuguese (`pt-BR`), direct, calm, and operational. Avoid marketing buzzwords.
- **Capitalisation:** Sentence case across headings, navigation items, buttons, and table headers (e.g., *Incidentes por status*, *Novo chamado*, *Aprovar GMUD*).
- **Terminology:** Consistently use *Chamados* (incidents/requests), *Ativos e Licenças*, and *GMUDs* (mudanças).
- **Action Labels:** Use clear verb phrases (*Abrir chamado*, *Revisar GMUD*, *Ver todos*).
- **Numbers & Dates:** Use `tabular-nums`, Brazilian date/number formatting (`DD/MM/YYYY`, `1.240`), and concise relative timestamps (*há 12 min*).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
