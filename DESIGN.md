---
name: Tanda de Penales CR
description: 2.5D animated Flash penalty shootout arena under night floodlights paired with a warm stadium-concrete clubhouse.
colors:
  trophy-gold: "#facc15"
  trophy-gold-bright: "#fde047"
  trophy-amber: "#b45309"
  turf-bright: "#1ca650"
  turf-deep: "#15843f"
  stadium-royal: "#1d4ed8"
  stadium-sky-top: "#102a6b"
  stadium-booth: "#172554"
  sele-crimson: "#e11d48"
  stadium-navy: "#0f172a"
  stadium-slate: "#1e293b"
  stadium-border: "#334155"
  sky-tint: "#dbeafe"
  chalk-white: "#ffffff"
  concrete-bg: "#f6f2e8"
  concrete-surface: "#efe9da"
  concrete-card: "#fcfaf4"
  concrete-border: "#d6cbb5"
  ink-strong: "#141b29"
  ink-warm: "#4a4133"
typography:
  display:
    fontFamily: "Jockey One, Barlow Condensed, sans-serif"
    fontSize: "clamp(1.45rem, 2.8vw, 2.1rem)"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.03em"
  headline:
    fontFamily: "Jockey One, Barlow Condensed, sans-serif"
    fontSize: "1.62rem"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "0.02em"
  title:
    fontFamily: "Barlow Condensed, Archivo, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "0.02em"
  body:
    fontFamily: "Archivo, system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "Barlow Condensed, Archivo, sans-serif"
    fontSize: "0.86rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "0.03em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "18px"
  pill: "999px"
  full: "50%"
spacing:
  xs: "6px"
  sm: "12px"
  md: "18px"
  lg: "28px"
  xl: "44px"
components:
  button-primary-dock:
    backgroundColor: "{colors.trophy-gold}"
    textColor: "{colors.stadium-navy}"
    typography: "{typography.title}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
    height: "46px"
  button-primary-dock-hover:
    backgroundColor: "{colors.trophy-gold-bright}"
  button-settle-dock:
    backgroundColor: "{colors.turf-bright}"
    textColor: "{colors.chalk-white}"
    typography: "{typography.title}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
    height: "46px"
  button-settle-dock-hover:
    backgroundColor: "{colors.turf-deep}"
  button-wallet-stadium:
    backgroundColor: "{colors.turf-bright}"
    textColor: "{colors.chalk-white}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
    height: "44px"
  button-wallet-stadium-hover:
    backgroundColor: "{colors.turf-deep}"
  button-dock-ghost:
    backgroundColor: "{colors.stadium-slate}"
    textColor: "{colors.sky-tint}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
    height: "44px"
  button-dock-ghost-hover:
    backgroundColor: "{colors.stadium-border}"
  button-concrete-action:
    backgroundColor: "{colors.stadium-royal}"
    textColor: "{colors.chalk-white}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
    height: "44px"
  tab-dock-mode:
    backgroundColor: "{colors.stadium-slate}"
    textColor: "{colors.sky-tint}"
    rounded: "{rounded.md}"
    padding: "6px 14px"
    height: "46px"
  tab-dock-mode-active:
    backgroundColor: "{colors.stadium-royal}"
    textColor: "{colors.chalk-white}"
  chip-pot-broadcast:
    backgroundColor: "{colors.trophy-gold}"
    textColor: "{colors.stadium-navy}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "6px 14px"
    height: "44px"
  card-clubhouse:
    backgroundColor: "{colors.concrete-card}"
    textColor: "{colors.ink-strong}"
    rounded: "{rounded.lg}"
    padding: "28px"
  bar-broadcast:
    backgroundColor: "{colors.stadium-navy}"
    textColor: "{colors.chalk-white}"
    rounded: "{rounded.lg}"
    padding: "8px 16px"
---

# Design System: Tanda de Penales CR

## Overview

**Creative North Star: "Floodlit 2000s Flash Penalty Broadcast"**

Tanda de Penales CR channels the immediate, tactile delight of classic 2000s vector-animated Flash football games framed inside a crisp Costa Rican night-match television broadcast. Above the horizon line, the interface commits fully to a floodlit 2.5D stadium: bold comic ink outlines, perspective-mowed emerald turf, royal night skies, crimson perimeter LED boards, and high-contrast TV scorebugs keep attention locked on the ball, the articulated goalkeeper, and the live trajectory arc.

Below the stadium horizon, the visual temperature shifts deliberately into a daylight stadium-concrete clubhouse. Warm plaster cards, travertine headers, and dark scoreboard typography house permanent player records, Top 5 leaderboards, and on-chain storage telemetry without ever slipping into the cliché dark-mode Web3 dashboard of neon glassmorphism, floating stat tiles, or fragmented form-button grids.

**Key Characteristics:**
- Dual-zone environmental split between the night-lit 2.5D stadium stage and the warm stadium-concrete clubhouse below.
- Bold vector illustration with dark navy comic strokes (`3px`–`4.5px`), chalk-white pitch frames, and expressive exponential-out motion (`cubic-bezier(0.16, 1, 0.3, 1)`).
- Sports-broadcast typographic hierarchy pairing `Jockey One` uppercase display headers with `Barlow Condensed` tabular counters and `Archivo` prose.
- High-contrast semantic match signaling across Championship Gold, Mowed Turf Emerald, and La Sele Crimson.
- Tactile, touch-safe stadium controls (`44px`–`46px` minimum height) framed by crisp structural borders and soft-blurred elevation shadows.

## Colors

A saturated Costa Rican night-match palette of championship gold, mowed emerald turf, floodlight blues, and La Sele crimson grounded by deep scoreboard navy above the fold and warm stadium concrete below.

### Primary
- **Championship Gold** (#facc15): Primary dock action buttons, prize pot broadcast pills, `Colocado` curved trajectory arcs, goal callout banners, active scorebug point readouts, and `:focus-visible` rings inside the dark stadium shell.
- **Floodlight Gold Hover** (#fde047): Brightened hover fill for Championship Gold primary dock buttons and pot sponsorship pills.
- **Medal Amber** (#b45309): High-contrast warm gold counterpart for light concrete surfaces, highlighting XLM prize totals, first-place leaderboard medals, and `Instance` storage progress bars.

### Secondary
- **Mowed Turf Emerald** (#1ca650): Primary pitch grass fill (shifted brighter than standard forest green for crisp chalk-line and gold-reticle legibility), wallet connection pills, series-settlement CTAs, `Gol` scorebug bulbs, and `Persistent` TTL progress fills.
- **Striped Turf Deep** (#15843f): Alternating perspective-mowed turf stripes, lower stadium shell gradient anchor, copy confirmation feedback, and hover fill for emerald primary buttons.
- **Floodlight Royal Blue** (#1d4ed8): Mid-sky stadium backdrop, active mode-switcher tabs, clubhouse primary action buttons, hyperlinks, scrollbar thumbs, `Temporary` TTL progress bars, and clubhouse `:focus-visible` outlines.
- **Night Sky Zenith** (#102a6b): Upper stadium sky gradient stop and fallback canvas behind the 2.5D SVG pitch frame.
- **Broadcast Booth Blue** (#172554): Deep blue pill fill for auxiliary Testnet faucet actions in the top broadcast bar.

### Tertiary
- **La Sele Crimson** (#e11d48): Costa Rican stadium identity accent driving perimeter LED ad-boards, the goalkeeper's jersey, `Fierrazo` high-power (`>=70%`) trajectory gauges, saved-shot bulbs and callouts, and global text `caret-color`.

### Neutral
- **Scoreboard Navy** (#0f172a): Primary dark container surface for the broadcast bar, pitch dock, instruction strips, rank badges, SVG character outlines, and high-contrast dark ink on Championship Gold fills.
- **Dugout Slate** (#1e293b): Secondary dark surface for the inline 5-kick scorebug, inactive mode tabs, ghost/subtle dock buttons, circular audio toggles, and `<kbd>` shortcut caps.
- **Floodlight Steel Border** (#334155): Structural `1.5px`–`2px` border stroke on dark stadium bars and tabs, doubling as the hover background for slate utility buttons.
- **Floodlight Ice Tint** (#dbeafe): Cool light-blue ink for scorebug labels, inactive tab subtitles, gesture legends, and `Temporary` storage badges.
- **Chalk Line White** (#ffffff): Goalposts, `3px` arena stage border, `2px` primary CTA rims, stadium wordmark, and primary text on emerald, royal, and crimson fills.
- **Stadium Concrete** (#f6f2e8): Default `body` background canvas below the stadium stage and recessed surface for individual TTL ledger cards.
- **Tunnel Travertine** (#efe9da): Warm mid-tone surface for collapsible drawer headers, leaderboard table headers, footer bands, code badges, and concrete utility buttons.
- **Clubhouse Plaster** (#fcfaf4): Elevated light card surface for the player trophy showcase, Top 5 leaderboard, and Soroban TTL inspector container.
- **Mortar Line** (#d6cbb5): Warm `1px`–`2px` structural border and horizontal row divider across all clubhouse cards, tables, and ledger panels.
- **Scoreboard Ink** (#141b29): Primary dark text, section titles, condensed stat numerals, and `2px` button borders throughout the concrete clubhouse.
- **Weather-Worn Umber** (#4a4133): Secondary warm neutral text for section descriptions, ledger labels, table column headers, TTL policy explanations, and footer copy.

### Named Rules
**The Floodlight-Over-Concrete Split Rule.** Night-stadium dark surfaces (`#0f172a`, `#1e293b`, `#102a6b`) belong exclusively to the live match stage, broadcast bar, and pitch control dock; below-the-fold records, leaderboards, and technical inspectors sit on warm stadium concrete (`#f6f2e8`, `#fcfaf4`, `#efe9da`) with dark scoreboard ink (`#141b29`). Never bleed dark dashboard cards below the pitch or float warm beige cards inside the floodlit arena.

**The Signal-Color Outcome Rule.** Mowed Turf Emerald (`#1ca650`), Championship Gold (`#facc15`), and La Sele Crimson (`#e11d48`) carry strict match semantics across scorebugs, callouts, and recap chips: emerald marks a scored goal or completed settlement, gold marks prize stakes, `Colocado` finesse, or woodwork contact, and crimson marks goalkeeper danger, `Fierrazo` blast power (`>=70%`), or a saved shot.

**The Zone-Matched Focus Ring Rule.** Keyboard `:focus-visible` indicators always render a `3px solid` outline with a `2px` offset, using Championship Gold (`#facc15`) inside the dark stadium shell and Floodlight Royal Blue (`#1d4ed8`) across the warm concrete clubhouse so focus states stay unmistakable in both environments.

## Typography

**Display Font:** Jockey One (with Barlow Condensed, sans-serif fallback)
**Body Font:** Archivo (with system-ui, -apple-system, sans-serif fallback)
**Label/Mono Font:** Barlow Condensed (with Archivo, sans-serif fallback) for broadcast labels, counters, and CTA titles; system monospace inside warm travertine `<code>` pills for shortened on-chain addresses

**Character:** Punchy, stadium-signage `Jockey One` headlines give match moments arcade weight, `Barlow Condensed` keeps scorebugs and ledger counters taut like a live TV chyron, and `Archivo` grounds instructions and technical notes in clear humanist prose.

### Hierarchy
- **Display** (`400`, `clamp(1.45rem, 2.8vw, 2.1rem)`, line-height `1`, letter-spacing `0.03em`): Uppercase match-outcome callouts (`¡GOOOOL!`, `¡ATAJADÓN!`, `¡AL TRAVESAÑO!`) and the top broadcast wordmark (`clamp(1.38rem, 2.2vw, 2rem)`).
- **Headline** (`400`, `1.62rem`, line-height `1.1`, letter-spacing `0.02em`): Uppercase `Jockey One` clubhouse section titles, scorebug numeral readouts (`1.48rem`), and collapsible inspector headers (`1.32rem`).
- **Title** (`700`, `1.25rem`, line-height `1.15`, letter-spacing `0.02em`): `Barlow Condensed` career stat values, TTL storage key headings (`1.12rem`), recap subheadings (`1.08rem`), and uppercase primary dock CTA text (`1.08rem`).
- **Body** (`400`, `1rem`, line-height `1.5`): Default `Archivo` interface copy, table cells (`0.92rem`), and explanatory descriptions (`0.92rem`–`0.94rem`), constrained to `65ch`–`68ch` max line length for comfortable scanning.
- **Label** (`700`, `0.86rem`, line-height `1.1`, letter-spacing `0.03em`, uppercase): `Barlow Condensed` live mode pills, rank badges, scorebug captions (`0.84rem`), and leaderboard column headers (`0.9rem`).

### Named Rules
**The Tabular Scoreboard Rule.** Enforce `font-variant-numeric: tabular-nums` globally on `body` so live ledger countdowns, XLM pot balances, power-gauge percentages, and `0/5` scorebugs never shift horizontally when digits change.

**The Direct Scoreboard Heading Rule.** Lead every section header directly with a `20px`–`22px` stroke icon and an uppercase `Jockey One` title followed by a plain `Archivo` sentence—never stack decorative uppercase eyebrow kickers above headings.

## Layout

The page is organized as a vertical two-environment stack sharing a centered `1280px` maximum content width (`margin-inline: auto`). The first viewport belongs to `.stadium-hero-shell` (`min-height: min(94vh, 868px)`, `12px 20px 14px` padding, `10px` vertical flex gap), anchoring a compact top broadcast bar, a flexible `1fr` 2.5D SVG pitch frame (`clamp(410px, 64vh, 610px)` height), and an integrated bottom pitch dock above a `4px solid #0f172a` horizon border.

Below the fold, `.clubhouse-main` (`44px 20px 28px` padding) uses an asymmetric two-column CSS Grid (`grid-template-columns: minmax(300px, 0.92fr) minmax(360px, 1.28fr)`, `28px` gap) pairing the narrower player career ledger with the wider Top 5 leaderboard, followed (`28px` top margin) by a full-width collapsible TTL drawer whose internal storage cards sit in an equal two-column grid (`repeat(2, minmax(0, 1fr))`, `16px` gap). Spacing follows a five-step rhythm: `xs` (`6px`), `sm` (`12px`), `md` (`18px`), `lg` (`28px`), and `xl` (`44px`), with interactive controls holding a `44px`–`46px` minimum tap height.

Two responsive breakpoints govern layout adaptation:
- **Tablet (`<= 980px`):** The pitch dock stacks vertically with its mode tabs expanding into an equal 3-column grid (`repeat(3, minmax(0, 1fr))`), while both `.clubhouse-grid` and `.ttl-ledger-rows` collapse cleanly to a single `1fr` column.
- **Mobile (`<= 640px`):** The stadium shell tightens padding (`8px 10px 12px`), reorganizes `.broadcast-bar` into a two-row CSS Grid (brand + wallet/audio actions on row 1, full-width 5-ball scorebug on row 2), zooms the SVG pitch `viewBox` (`284 116 552 448` at `clamp(296px, 42vh, 360px)` height) directly onto the goalmouth and penalty spot, stretches the primary dock CTA to `100%` width, and reflows leaderboard rows into stacked `flex` key-value pairs labeled via `td::before { content: attr(data-label) }` so columns never clip or force awkward horizontal scrolling.

## Elevation & Depth

Depth combines soft, negative-spread ambient drop shadows with crisp `1.5px`–`3px` structural borders—never frosted-glass `backdrop-filter` panels or hard zero-blur offset shadows. Inside the 2.5D stadium canvas, spatial depth is drawn directly through perspective-mowed turf polygons, floodlight cones, a four-plane trapezoidal goal net, and synchronized ground-contact shadow ellipses (`rgba(15, 23, 42, 0.38)`–`0.42`) that translate and scale beneath the diving goalkeeper and flying soccer ball.

### Shadow Vocabulary
- **Stage Lift** (`box-shadow: 0 18px 40px -12px rgba(15, 23, 42, 0.38)`): Elevates the `3px` chalk-framed 2.5D pitch stage and pop-in match outcome callout banners above the stadium backdrop.
- **Broadcast Float** (`box-shadow: 0 12px 26px -8px rgba(15, 23, 42, 0.28)`): Lifts the top `.broadcast-bar` and bottom `.pitch-dock` clear of the hero gradient, echoed by tighter button shadows on primary dock CTAs (`0 10px 22px -6px rgba(15, 23, 42, 0.45)`) and wallet pills (`0 6px 16px -4px rgba(15, 23, 42, 0.35)`).
- **Concrete Rest** (`box-shadow: 0 10px 24px -10px rgba(20, 27, 41, 0.12)`): Provides a gentle daylight shadow beneath `.clubhouse-ledger`, `.clubhouse-board`, and `.ttl-drawer` plaster cards on the warm concrete canvas.

### Named Rules
**The Crisp-Frame Soft-Shadow Rule.** Pair every elevated bar, stage, and card with both a solid structural border (`3px solid #ffffff` on the pitch frame, `2px solid #334155` on dark broadcast bars, `2px solid #d6cbb5` on clubhouse cards) and a soft negative-spread shadow. Never rely on borderless floating cards, `backdrop-filter` blur, or brutalist hard-edge offset shadows.

## Shapes

The form language balances approachable arcade roundness with sturdy stadium framing. Corners step deliberately across four radii:
- **Small (`8px`):** Secondary ghost buttons, toast dismiss controls, rank number badges, copy buttons, and inline `<code>` contract chips.
- **Medium (`12px`):** Primary dock CTAs, 3-mode dock tabs, clubhouse action buttons, toast alerts, leaderboard table wrappers, and individual TTL storage cards.
- **Large (`18px`):** Major structural containers—the broadcast bar, the `3px` white-bordered 2.5D pitch stage, the pitch dock, clubhouse cards, and the collapsible TTL inspector.
- **Pill (`999px`) & Circle (`50%`):** Broadcast scorebugs, live mode tags, wallet and Friendbot pills, pot badges, outcome recap chips, and `9px`-tall TTL progress bars use `999px` capsules; the five `26px` penalty indicator bulbs and `44px` audio mute button are true `50%` circles.

Inside the 2.5D arena, vector geometry pairs trapezoidal perspective lines (mowed turf lanes, chalk penalty box, deep goal netting) with rounded `stroke-linecap: round` goalposts and `4.5px` `#0f172a` cartoon outlines on the ball and goalkeeper.

## Components

Every interactive component feels like a tactile broadcast control or physical clubhouse plaque—generously sized (`>=44px` tall), clearly bordered, and snappy under pointer or keyboard input.

### Buttons
- **Shape:** Medium rounded rectangles (`12px`) for primary dock and clubhouse CTAs; full pills (`999px`) for broadcast-bar wallet, Friendbot, and pot-sponsor actions; small rounded rectangles (`8px`) for secondary ghost and refresh utilities; circles (`50%`) for `44px` icon toggles.
- **Primary:** `.btn-primary-dock` pairs Championship Gold (`#facc15`) with Scoreboard Navy text (`#0f172a`), a `2px solid #ffffff` rim, `46px` min-height, `10px 20px` padding, and uppercase `Barlow Condensed` (`1.08rem`, `700`). When a 5-kick series is ready to settle, `.btn-primary-dock--settle` swaps the fill to Mowed Turf Emerald (`#1ca650`) with Chalk Line White text (`#ffffff`).
- **Hover / Focus:** Primary buttons brighten (`#fde047` on gold, `#15843f` on emerald) and lift `translateY(-1px)` over `0.2s cubic-bezier(0.16, 1, 0.3, 1)`. Disabled buttons drop to `0.56` opacity with `cursor: not-allowed`.
- **Secondary / Ghost / Concrete Variants:** `.btn-wallet-stadium` uses an emerald pill (`#1ca650`) with a `2px solid #ffffff` border; `.btn-dock-ghost` and `.btn-icon-stadium` use Dugout Slate (`#1e293b`) bordered in `#475569` and brighten to `#334155` on hover; below the fold, `.btn-concrete-action` (`#1d4ed8` fill) and `.btn-sponsor-pot` (`#facc15` fill) trade white rims for crisp `2px solid #141b29` Scoreboard Ink borders.

### Chips
- **Style:** Pill-shaped (`999px`) status badges in `Barlow Condensed` (`700`) or `Archivo` (`700`), paired with semantic `1px`–`2px` borders.
- **State:** `.mode-live-tag` shifts between blue (`Calentamiento`), green (`Oficial Libre`), and solid Championship Gold (`Pozo en Juego`). In the scorebug, five `26px` circular `.ball-bulb` lights start in Scoreboard Navy (`#0f172a`) and light up in Mowed Turf Emerald (`#1ca650`, `scale(1.06)`) for a goal, La Sele Crimson (`#e11d48`) for a save, or Championship Gold (`#facc15`) for woodwork. Clubhouse `.recap-chip` and `.ttl-tier-tag` pills use high-contrast tinted fills (`#dcfce7`/`#14532d` for Goals & Persistent, `#ffe4e6`/`#881337` for Saves, `#fef3c7`/`#78350f` for Post & Instance, `#dbeafe`/`#1e3a8a` for Temporary).

### Cards / Containers
- **Corner Style:** Large `18px` outer radius on primary shells and cards; `12px` inner radius on nested tables and TTL ledger rows.
- **Background:** Scoreboard Navy (`#0f172a`) on `.broadcast-bar` and `.pitch-dock`; Clubhouse Plaster (`#fcfaf4`) on `.clubhouse-ledger`, `.clubhouse-board`, and `.ttl-drawer`, with Stadium Concrete (`#f6f2e8`) inside nested `.ttl-row` items.
- **Shadow Strategy:** `Broadcast Float` on dark stadium bars; `Concrete Rest` on light clubhouse cards (see Elevation & Depth).
- **Border:** `2px solid #334155` in the stadium; `2px solid #d6cbb5` across clubhouse cards (`1.5px` on inner tables and rows).
- **Internal Padding:** Compact `8px 14px`–`8px 16px` on stadium bars to maximize pitch height; generous `28px` (`18px` on `<=640px` mobile) inside clubhouse cards.

### Navigation
- **Pitch Mode Switcher:** `.dock-mode-tabs` renders a `role="tablist"` of three two-line `.dock-tab` controls (`46px` min-height, `12px` radius, `6px 14px` padding) with a bold mode title above a `0.76rem` `#dbeafe` subtitle (hidden at `<=640px`). Default tabs sit in `#1e293b` with `#334155` borders; `.dock-tab--active` illuminates in Floodlight Royal Blue (`#1d4ed8`) with `#93c5fd` border, while an active Pot tab shifts to warm bronze (`#78350f`) framed in Championship Gold (`#facc15`).
- **Clubhouse Footer Links:** Horizontal flex row (`18px` gap, wrapping cleanly on mobile) on `#efe9da` travertine with bold `#141b29` text links (`text-underline-offset: 3px`) paired with `13px` external-link SVG icons.

### 2.5D Penalty Stage & Trajectory Reticle
The centerpiece `.flash-stage-wrap` frames the interactive SVG pitch in `18px` corners, a `3px solid #ffffff` chalk border, and `Stage Lift` shadow, sandwiched between a top `.pitch-instruction-pill` and a quiet bottom `.pitch-gesture-legend` (`#0f172a` bars with `1.5px solid #334155` dividers). Dragging from the foreground ball (`cursor: grab`, `touch-action: none`) stretches a live quadratic Bezier path (`#facc15` curved dashed arc below `70%` power for `Colocado`; taut `#fb7185`/`#e11d48` line at `>=70%` for `Fierrazo`) alongside an inline dark-navy SVG power gauge and target-zone lock rings, while releasing triggers `0.52s` 3D ball flight, `0.42s` articulated goalkeeper dive, directional net skew, and a pop-in `.flash-callout` banner. Under `prefers-reduced-motion: reduce`, all keyframe and transition durations collapse to `0.01ms`.

### Soroban TTL Ledger Drawer
Positioned beneath the clubhouse grid so technical telemetry never crowds gameplay, `<details class="ttl-drawer">` pairs a full-width `#efe9da` summary bar (`18px 24px` padding, `Jockey One` uppercase title, live ledger summary, and a `#fcfaf4` pill button whose chevron rotates `180deg` when `[open]`) with a `#fcfaf4` body. Inside, a proof toolbar displays the shortened contract ID in a `#efe9da` `<code>` chip with a `36px` copy-to-clipboard button and explorer links above a 2-column grid of `#f6f2e8` `.ttl-row` cards—each rendering a tier pill, remaining-time clock, `9px` rounded progress bar (`#1d4ed8` Temporary, `#1ca650` Persistent, `#b45309` Instance), and plain-language rent policy note.

## Do's and Don'ts

### Do:
- **Do** preserve the environmental boundary between the floodlit dark stadium hero (`#0f172a` / `#102a6b` / `#1ca650`) and the warm concrete clubhouse (`#f6f2e8` / `#fcfaf4` / `#141b29`).
- **Do** keep `2px solid #ffffff` borders on primary stadium CTAs and `2px solid #141b29` borders on concrete clubhouse CTAs so actions read with crisp broadcast authority.
- **Do** maintain at least `44px` height on all interactive buttons, mode tabs, wallet pills, and icon toggles across desktop and mobile viewports.
- **Do** pair pointer/touch drag interactions on the 2.5D canvas with synchronized keyboard equivalents and `prefers-reduced-motion: reduce` instant transitions.
- **Do** enforce `font-variant-numeric: tabular-nums` on all scorebugs, XLM amounts, leaderboard columns, and ledger countdowns.

### Don't:
- **Don't** split aim selection, shot power, and the kick trigger into detached form cards or button grids outside the 2.5D pitch canvas.
- **Don't** introduce dark-mode Web3 glassmorphism (`backdrop-filter: blur(...)`, neon cyan/purple glows, or translucent dark stat cards) into the concrete clubhouse.
- **Don't** place uppercase eyebrow kickers above `Jockey One` section titles or wrap inline SVG icons inside tinted circular background badges on cards.
- **Don't** use Championship Gold (`#facc15`) as text directly on Clubhouse Plaster (`#fcfaf4`) or Stadium Concrete (`#f6f2e8`)—switch to Medal Amber (`#b45309`) or Scoreboard Ink (`#141b29`) for legible contrast.
- **Don't** let data tables clip mid-word or force tiny horizontal scrollbars on `<=640px` screens; reflow rows into `data-label` key-value pairs.
