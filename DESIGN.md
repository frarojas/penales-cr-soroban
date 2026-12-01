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

<!-- impeccable:design-map -->
Name: Tanda de Penales CR
Colors: primary: trophy-gold #facc15; secondary: turf-bright #1ca650; tertiary: sele-crimson #e11d48; neutral: stadium-navy #0f172a; primary: trophy-gold-bright #fde047; primary: trophy-amber #b45309 (+14 more in the sidecar)
Fonts: Jockey One (display, headline); Barlow Condensed (title, label); Archivo (body)
Spacing: xs 6px, sm 12px, md 18px, lg 28px, xl 44px
Radius: sm 8px, md 12px, lg 18px, pill 999px, full 50%
North Star: "Floodlit 2000s Flash Penalty Broadcast"
Rules:
- The Floodlight-Over-Concrete Split Rule. Night-stadium dark surfaces (`#0f172a`, `#1e293b`, `#102a6b`) belong exclusively to the live match stage, broadcast bar, and pitch control dock; below-the-fold records, leaderboards, and technical inspectors sit on warm stadium concre...
- The Signal-Color Outcome Rule. Mowed Turf Emerald (`#1ca650`), Championship Gold (`#facc15`), and La Sele Crimson (`#e11d48`) carry strict match semantics across scorebugs, callouts, and recap chips: emerald marks a scored goal or completed settlement, gold marks prize stake...
- (+4 more)
Elevation:
- Stage Lift: 0 18px 40px -12px rgba(15, 23, 42, 0.38)
- Broadcast Float: 0 12px 26px -8px rgba(15, 23, 42, 0.28)
- Concrete Rest: 0 10px 24px -10px rgba(20, 27, 41, 0.12)
Don't:
- Don't split aim selection, shot power, and the kick trigger into detached form cards or button grids outside the 2.5D pitch canvas.
- Don't introduce dark-mode Web3 glassmorphism (`backdrop-filter: blur(...)`, neon cyan/purple glows, or translucent dark stat cards) into the concrete clubhouse.
- Don't place uppercase eyebrow kickers above `Jockey One` section titles or wrap inline SVG icons inside tinted circular background badges on cards.
- Don't use Championship Gold (`#facc15`) as text directly on Clubhouse Plaster (`#fcfaf4`) or Stadium Concrete (`#f6f2e8`)—switch to Medal Amber (`#b45309`) or Scoreboard Ink (`#141b29`) for legible contrast.
- Don't let data tables clip mid-word or force tiny horizontal scrollbars on `<=640px` screens; reflow rows into `data-label` key-value pairs.
Full: .impeccable/design-full.md (read a section when you need its detail)
