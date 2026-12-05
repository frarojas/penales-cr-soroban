# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Judges, mentors, and fellow builders of the Pura Vida Stellar Soroban Bootcamp evaluating Week 3's minigame with a Stellar Testnet wallet, alongside casual visitors testing the live GitHub Pages build on desktop or mobile. Their primary job is to step onto the pitch, connect a Testnet wallet (or explore the live arena first), shoot a 5-penalty series intuitively from start to settlement, and verify how the smart contract manages Soroban storage TTL across tiers.

## Product Purpose

**Tanda de Penales CR** is an on-chain 5-penalty shootout game on Stellar Soroban where players pick among 5 real goalmouth zones (`Ángulo Izq`, `Raso Izq`, `Panenka`, `Ángulo Der`, `Raso Der`) and shot style (`Colocado` or `Fierrazo`) against an on-chain goalkeeper to score goals, unlock 6 persistent achievement badges, register a custom nickname, climb the Top 5 leaderboard, challenge friends via an Open 1v1 PvP Duels Lobby, and compete for a community Testnet XLM prize pot. Success means any player immediately grasps what to click next, experiences genuine football tension on every kick, and can inspect the live 3-tier TTL architecture without technical jargon getting in the way of the game.

## Positioning

Unlike single-click coin-flip contracts or off-chain web games that only post a final score, every kick, goalkeeper dive (`env.prng()`), streak bonus, prize payout, and storage lifetime policy executes directly inside `PenalesCrContract` on Stellar Testnet—pairing deterministic transaction footprints (`start_series` → 5× `kick` → `settle_series`) with real-time RPC telemetry across `temporary()`, `persistent()`, and `instance()` storage.

## Operating Context

Used in desktop and mobile browsers via GitHub Pages (`https://frarojas.github.io/penales-cr-soroban/`), connected live to Stellar Testnet (`https://soroban-testnet.stellar.org` and `https://horizon-testnet.stellar.org`). Players sign transactions via Stellar Wallets Kit (`Freighter`, `xBull`, `Albedo`, `Rabet`), fund fresh Testnet accounts in one click with Friendbot (`+10,000 XLM`), and inspect on-chain state on Stellar Lab and Stellar Expert.

## Capabilities and Constraints

- **Live Testnet v5 contract with Commit-Reveal 1v1 Keeper Duels, Sudden Death, Seasons/Hall of Fame, 5-Zone Engine, Open Lobby, Aliases & 6 Badges:** Deployed `PenalesCrContract` (`CCXRGKMPKECXIE7RUJNW4QKREBGNDHKOMAU6Q23IIH7RBCLADCI26NUT`) and Testnet Native XLM SAC (`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`). Supports 1-signature popup-free `kick()` execution, deterministic `sha256` Sudden Death on exact 1v1 ties, cryptographic `SHA-256` Commit-Reveal human goalkeeper duels (`create_keeper_duel` → `accept_keeper_duel` → `reveal_keeper_duel` + 24h anti-griefing timeout), and 7-day Copa Pura Vida seasons with Hall of Fame payouts.
- **Multi-mode economy, Lobby & tactical keeper:** `Práctica Libre` (zero wallet JS until connect), `Modo Libre` (`0 XLM`), `Modo Pozo` (`1 XLM` entry paying `1.0x`/`1.5x`/`50%` pot), and `Duelo 1v1` (shareable `?duel=<id>` PvP matches + `Instance::OpenDuels` bounded live lobby), across `Mejenga` and `Modo Keylor (1.5x pts)` tactical keeper difficulties.
- **Persistent identity & live RPC telemetry:** `set_nickname(player, nickname)` (`2..=16` bytes) and 6 on-chain achievement badges (`badges: u32`) stored in `Persistent::Career`, paired with a live `server.getEvents()` activity feed and OpenGraph/PWA sharing metadata.
- **Secondary live TTL inspector:** Real `liveUntilLedgerSeq` countdowns for `Temporary::Series` (~48h), `Temporary::Recap` (~24h), `Persistent::Career` (~120d), and `Instance` (~30d) must remain available and verifiable for Bootcamp evaluation, positioned below the fold or in an expandable inspector so the pitch stays center stage.
- **Deployment & language:** Spanish with natural Costa Rican football phrasing (*pateá, elegí, atajada, travesaño, fierrazo*); static SPA built from `frontend/` and published to GitHub Pages from branch `main`.

## Brand Commitments

- **Name:** `Tanda de Penales CR`.
- **Voice:** Energetic, clear Costa Rican football broadcast and pitch language—sporty and self-explanatory on primary game actions, saving Soroban storage identifiers for the dedicated TTL inspector and technical footnotes.

## Evidence on Hand

- Live Stellar Testnet v5 contract `CCXRGKMPKECXIE7RUJNW4QKREBGNDHKOMAU6Q23IIH7RBCLADCI26NUT` (deploy tx `7c6033d9cafaabdd82524e68094815244da25359af5f286d7e90b600d9d567a0`), seeded 15.00 XLM prize pot (`seed_pot` tx `73031366227f2f78b2be15c33497526b4035e8da3846bb1b3cb82f736a6288a9`), 31 passing Rust Soroban unit tests, frontend unit tests, and Playwright Chromium E2E CI suite.
- Live Soroban RPC ledger queries in `frontend/src/lib/ttlInspector.ts` and typed contract transactions in `frontend/src/lib/penalesContract.ts`.
- All XLM figures are Stellar Testnet assets; no real-money wagering, commercial endorsements, or fabricated player testimonials exist or may be claimed.

## Product Principles

1. **La cancha es el protagonista:** The penalty shootout pitch and current match step own the first viewport—one unmistakable primary action at every moment from kickoff to trophy celebration.
2. **Apuntar y patear en un solo gesto:** Target selection on the goalmouth, shot style (`Colocado` vs. `Fierrazo`), and the kick trigger live together spatially on the pitch rather than split across separate cards.
3. **Lenguaje de fútbol arriba, prueba on-chain abajo:** Players read football cues during the shootout while judges find live, uncompromised Soroban TTL ledger proof and explorer links cleanly organized right beneath or on demand.
4. **Tensión real en cada cobro:** Anticipation during wallet signing/RPC confirmation, keeper dive reveal, ball trajectory, and scoreboard progression turn a 4-second blockchain round-trip into stadium suspense.
