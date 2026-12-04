# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Judges, mentors, and fellow builders of the Pura Vida Stellar Soroban Bootcamp evaluating Week 3's minigame with a Stellar Testnet wallet, alongside casual visitors testing the live GitHub Pages build on desktop or mobile. Their primary job is to step onto the pitch, connect a Testnet wallet (or explore the live arena first), shoot a 5-penalty series intuitively from start to settlement, and verify how the smart contract manages Soroban storage TTL across tiers.

## Product Purpose

**Tanda de Penales CR** is an on-chain 5-penalty shootout game on Stellar Soroban where players pick aim (`Izquierda`, `Centro / Panenka`, `Derecha`) and shot style (`Colocado` or `Fierrazo`) against an on-chain goalkeeper to score goals, earn permanent `5/5 Oro` trophies, climb the Top 5 leaderboard, and compete for a community Testnet XLM prize pot. Success means any player immediately grasps what to click next, experiences genuine football tension on every kick, and can inspect the live 3-tier TTL architecture without technical jargon getting in the way of the game.

## Positioning

Unlike single-click coin-flip contracts or off-chain web games that only post a final score, every kick, goalkeeper dive (`env.prng()`), streak bonus, prize payout, and storage lifetime policy executes directly inside `PenalesCrContract` on Stellar Testnet—pairing deterministic transaction footprints (`start_series` → 5× `kick` → `settle_series`) with real-time RPC telemetry across `temporary()`, `persistent()`, and `instance()` storage.

## Operating Context

Used in desktop and mobile browsers via GitHub Pages (`https://frarojas.github.io/penales-cr-soroban/`), connected live to Stellar Testnet (`https://soroban-testnet.stellar.org` and `https://horizon-testnet.stellar.org`). Players sign transactions via Stellar Wallets Kit (`Freighter`, `xBull`, `Albedo`, `Rabet`), fund fresh Testnet accounts in one click with Friendbot (`+10,000 XLM`), and inspect on-chain state on Stellar Lab and Stellar Expert.

## Capabilities and Constraints

- **Live Testnet v3 contract with Session Keys, Auto-Settle, Difficulty & 1v1 PvP Duels:** Deployed `PenalesCrContract` (`CD23FE7UY4IPCTZCW3NBCAEZZX3UOCBZIFHSHUEUX73EXLLWB7DKNAOU`) and Testnet Native XLM SAC (`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`). `start_series(player, with_pot, difficulty, session_key)` and `create_duel` / `accept_duel` require one player wallet signature and delegate popup-free `kick()` execution with explicit `session_expires_ledger` enforcement and deterministic auto-settlement on kick #5 (inline for 0-XLM matches, silent session-key `settle_series()` chain for XLM matches).
- **Multi-mode economy & tactical keeper:** `Práctica Libre` (zero wallet JS until connect), `Modo Libre` (`0 XLM`), `Modo Pozo` (`1 XLM` entry paying `1.0x`/`1.5x`/`50%` pot), and `Duelo 1v1` (shareable `?duel=<id>` PvP matches with escrowed XLM), across `Mejenga` and `Modo Keylor (1.5x pts)` tactical keeper difficulties.
- **Deterministic 3-stage match lifecycle:** Open a 5-kick series (`start_series`), take each of the 5 penalties (`kick` with `aim` `0|1|2` and `power` `0|1`), and settle the completed series (`settle_series`), plus optional `forfeit_series` and `seed_pot` (`+5 XLM`).
- **Secondary live TTL inspector:** Real `liveUntilLedgerSeq` countdowns for `Temporary::Series` (~48h), `Temporary::Recap` (~24h), `Persistent::Career` (~120d), and `Instance` (~30d) must remain available and verifiable for Bootcamp evaluation, positioned below the fold or in an expandable inspector so the pitch stays center stage.
- **Deployment & language:** Spanish with natural Costa Rican football phrasing (*pateá, elegí, atajada, travesaño, fierrazo*); static SPA built from `frontend/` and published to GitHub Pages from branch `main`.

## Brand Commitments

- **Name:** `Tanda de Penales CR`.
- **Voice:** Energetic, clear Costa Rican football broadcast and pitch language—sporty and self-explanatory on primary game actions, saving Soroban storage identifiers for the dedicated TTL inspector and technical footnotes.

## Evidence on Hand

- Live Stellar Testnet v3 contract `CD23FE7UY4IPCTZCW3NBCAEZZX3UOCBZIFHSHUEUX73EXLLWB7DKNAOU` (deploy tx `7c55f0df0fb3d0522a88830112ffafe9bc720278c207976ca3a4d10c06e3f4a7`), seeded 15.00 XLM prize pot (`seed_pot` tx `ab4c72419ba18bdad03c8f228a6399811969316dfdc011696331cc39bff82a7a`), and 7/7 passing Rust Soroban unit tests including deterministic kick #5 footprint separation, pot+escrow accounting invariants, explicit session-key expiry, Modo Keylor, and 1v1 PvP duels.
- Live Soroban RPC ledger queries in `frontend/src/lib/ttlInspector.ts` and typed contract transactions in `frontend/src/lib/penalesContract.ts`.
- All XLM figures are Stellar Testnet assets; no real-money wagering, commercial endorsements, or fabricated player testimonials exist or may be claimed.

## Product Principles

1. **La cancha es el protagonista:** The penalty shootout pitch and current match step own the first viewport—one unmistakable primary action at every moment from kickoff to trophy celebration.
2. **Apuntar y patear en un solo gesto:** Target selection on the goalmouth, shot style (`Colocado` vs. `Fierrazo`), and the kick trigger live together spatially on the pitch rather than split across separate cards.
3. **Lenguaje de fútbol arriba, prueba on-chain abajo:** Players read football cues during the shootout while judges find live, uncompromised Soroban TTL ledger proof and explorer links cleanly organized right beneath or on demand.
4. **Tensión real en cada cobro:** Anticipation during wallet signing/RPC confirmation, keeper dive reveal, ball trajectory, and scoreboard progression turn a 4-second blockchain round-trip into stadium suspense.
