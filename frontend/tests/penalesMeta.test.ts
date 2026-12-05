import test from "node:test";
import assert from "node:assert/strict";
import {
  buildNicknameMap,
  formatPlayerLabel,
  formatPosterFilename,
  resolveActivityHeadline,
  shortenAddress,
  type OnChainActivityItem,
} from "../src/lib/penalesMeta.ts";

const ALICE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const BOB = "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB3X2";

test("buildNicknameMap indexes non-empty trimmed aliases and ignores blank entries", () => {
  const map = buildNicknameMap([
    { player: ALICE, nickname: "  KeylorCR  " },
    { player: BOB, nickname: "   " },
    { player: null, nickname: "Ghost" },
  ]);
  assert.deepEqual(map, { [ALICE]: "KeylorCR" });
});

test("formatPlayerLabel prefers resolved nickname and falls back cleanly to shortened StrKey", () => {
  const map = { [ALICE]: "Saprissa10" };
  assert.equal(formatPlayerLabel(ALICE, map, 5, 4), "Saprissa10");
  assert.equal(formatPlayerLabel(BOB, map, 5, 4), shortenAddress(BOB, 5, 4));
  assert.equal(formatPlayerLabel(null, map), "—");
});

test("resolveActivityHeadline substitutes actor nicknames while leaving nickname_updated events intact", () => {
  const shortAlice = shortenAddress(ALICE, 4, 4);
  const map = { [ALICE]: "TicoPro" };

  const settledItem: OnChainActivityItem = {
    id: "ev-1",
    ledger: 123456,
    kind: "settled",
    actorAddress: ALICE,
    actorShort: shortAlice,
    headline: `${shortAlice} cerró 5/5 (750 pts · Modo Keylor)`,
    detail: "¡Trofeo 5/5 Oro desbloqueado!",
  };
  assert.equal(
    resolveActivityHeadline(settledItem, map),
    "TicoPro cerró 5/5 (750 pts · Modo Keylor)"
  );

  const duelItem: OnChainActivityItem = {
    id: "ev-2",
    ledger: 123457,
    kind: "duel_ready",
    actorAddress: ALICE,
    actorShort: shortAlice,
    headline: `Duelo #4 abierto por ${shortAlice} (4/5)`,
    detail: "Apuesta: 1.00 XLM · Esperando retador",
  };
  assert.equal(
    resolveActivityHeadline(duelItem, map),
    "Duelo #4 abierto por TicoPro (4/5)"
  );

  const nickItem: OnChainActivityItem = {
    id: "ev-3",
    ledger: 123458,
    kind: "nickname",
    actorAddress: ALICE,
    actorShort: shortAlice,
    headline: `${shortAlice} estrenó alias "TicoPro"`,
    detail: "Perfil actualizado en Persistent::Career",
  };
  assert.equal(resolveActivityHeadline(nickItem, map), nickItem.headline);
});

test("formatPosterFilename clamps goal and score values into clean PNG filenames", () => {
  assert.equal(formatPosterFilename(5, 920), "penales-cr-5de5-920pts.png");
  assert.equal(formatPosterFilename(3, 355.8), "penales-cr-3de5-355pts.png");
  assert.equal(formatPosterFilename(-2, -10), "penales-cr-0de5-0pts.png");
  assert.equal(formatPosterFilename(9, 1200), "penales-cr-5de5-1200pts.png");
});
