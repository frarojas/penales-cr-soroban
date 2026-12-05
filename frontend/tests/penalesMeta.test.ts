import test from "node:test";
import assert from "node:assert/strict";
import {
  buildKeeperDuelPreimage,
  buildNicknameMap,
  bytesToHex,
  computeKeeperDuelCommitHash,
  encodeKeeperDuelBackupCode,
  formatPlayerLabel,
  formatPosterFilename,
  hexToBytes,
  parseKeeperDuelBackupCode,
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

test("buildKeeperDuelPreimage and computeKeeperDuelCommitHash produce exact 26-byte SHA-256 commitments", async () => {
  const aims = [0, 2, 3, 1, 4];
  const powers = [0, 1, 0, 1, 0];
  const salt = new Uint8Array(16).fill(7);

  const preimage = buildKeeperDuelPreimage(aims, powers, salt);
  assert.equal(preimage.length, 26);
  assert.deepEqual(Array.from(preimage.slice(0, 10)), [0, 0, 2, 1, 3, 0, 1, 1, 4, 0]);
  assert.deepEqual(Array.from(preimage.slice(10)), Array(16).fill(7));

  const hashA = await computeKeeperDuelCommitHash(aims, powers, salt);
  const hashB = await computeKeeperDuelCommitHash(aims, powers, salt);
  const hashTampered = await computeKeeperDuelCommitHash([4, 2, 3, 1, 4], powers, salt);

  assert.equal(hashA.length, 32);
  assert.equal(bytesToHex(hashA), bytesToHex(hashB));
  assert.notEqual(bytesToHex(hashA), bytesToHex(hashTampered));
  assert.deepEqual(hexToBytes(bytesToHex(salt)), salt);

  assert.throws(() => buildKeeperDuelPreimage([0, 1], powers, salt));
  assert.throws(() => buildKeeperDuelPreimage(aims, powers, new Uint8Array(8)));
});

test("encodeKeeperDuelBackupCode and parseKeeperDuelBackupCode round-trip safely and reject malformed strings", () => {
  const secret = {
    aims: [0, 3, 2, 1, 4] as Array<0 | 1 | 2 | 3 | 4>,
    powers: [0, 1, 0, 0, 1] as Array<0 | 1>,
    saltHex: "0a1b2c3d4e5f60718293a4b5c6d7e8f9",
  };
  const code = encodeKeeperDuelBackupCode(secret);
  assert.equal(code, "PCR5-03214-01001-0a1b2c3d4e5f60718293a4b5c6d7e8f9");
  assert.deepEqual(parseKeeperDuelBackupCode(`  ${code.toUpperCase()}  `), secret);

  assert.equal(parseKeeperDuelBackupCode("PCR5-03219-01001-0a1b2c3d4e5f60718293a4b5c6d7e8f9"), null);
  assert.equal(parseKeeperDuelBackupCode("PCR5-03214-01002-0a1b2c3d4e5f60718293a4b5c6d7e8f9"), null);
  assert.equal(parseKeeperDuelBackupCode("INVALID-CODE"), null);
});
