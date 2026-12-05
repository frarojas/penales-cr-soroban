import test from "node:test";
import assert from "node:assert/strict";
import * as StellarSdk from "@stellar/stellar-sdk";
import {
  BADGE_CATALOG,
  CONTRACT_ID,
  NATIVE_XLM_SAC_ID,
  NETWORK_PASSPHRASE,
  READ_ONLY_SOURCE,
  STROOPS_PER_XLM,
  countUnlockedBadges,
  makeKeypairSigner,
  shortenAddress,
  stroopsToXlm,
  xlmToStroops,
} from "../src/lib/penalesContract.ts";

test("configured v4 Contract ID, Native XLM SAC ID, and read-only source are valid Stellar StrKeys", () => {
  assert.equal(
    CONTRACT_ID,
    "CBISUZG36NJ6NHC3GNWOS3H2FACFGBHYOWOA3XRANN4YDEAPP5OGZTWE"
  );
  assert.equal(StellarSdk.StrKey.isValidContract(CONTRACT_ID), true);
  assert.equal(StellarSdk.StrKey.isValidContract(NATIVE_XLM_SAC_ID), true);
  assert.equal(StellarSdk.StrKey.isValidEd25519PublicKey(READ_ONLY_SOURCE), true);
  assert.equal(STROOPS_PER_XLM, 10_000_000);
});

test("BADGE_CATALOG defines 6 distinct bitmask flags and countUnlockedBadges tallies them accurately", () => {
  assert.equal(BADGE_CATALOG.length, 6);
  const allBits = BADGE_CATALOG.reduce((acc, b) => acc | b.bit, 0);
  assert.equal(allBits, 0b111111);
  assert.equal(countUnlockedBadges(0), 0);
  assert.equal(countUnlockedBadges(1), 1);
  assert.equal(countUnlockedBadges(0b101010), 3);
  assert.equal(countUnlockedBadges(0b111111), 6);
});

test("stroopsToXlm and xlmToStroops convert accurately including 0 XLM friendly duels", () => {
  assert.equal(stroopsToXlm(0n), 0);
  assert.equal(stroopsToXlm(10_000_000n), 1);
  assert.equal(stroopsToXlm(150_000_000n), 15);
  assert.equal(stroopsToXlm(15_000_000), 1.5);

  assert.equal(xlmToStroops(0), 0n);
  assert.equal(xlmToStroops(1), 10_000_000n);
  assert.equal(xlmToStroops(2.5), 25_000_000n);
});

test("xlmToStroops rejects negative, NaN, and infinite amounts", () => {
  assert.throws(() => xlmToStroops(-1));
  assert.throws(() => xlmToStroops(Number.NaN));
  assert.throws(() => xlmToStroops(Number.POSITIVE_INFINITY));
});

test("shortenAddress truncates standard G/C Stellar keys cleanly without mutating short strings", () => {
  assert.equal(shortenAddress("SHORT", 6, 5), "SHORT");
  const shortened = shortenAddress(CONTRACT_ID, 6, 5);
  assert.equal(shortened.startsWith(CONTRACT_ID.slice(0, 6)), true);
  assert.equal(shortened.endsWith(CONTRACT_ID.slice(-5)), true);
  assert.equal(shortened.includes("…"), true);
});

test("makeKeypairSigner cryptographically signs Stellar Testnet Transaction XDRs", async () => {
  const kp = StellarSdk.Keypair.random();
  const account = new StellarSdk.Account(kp.publicKey(), "100");
  const unsignedTx = new StellarSdk.TransactionBuilder(account, {
    fee: "100",
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(
      StellarSdk.Operation.manageData({
        name: "penales_test",
        value: "pura_vida",
      })
    )
    .setTimeout(30)
    .build();

  const signer = makeKeypairSigner(kp);
  const { signedTxXdr, signerAddress } = await signer(unsignedTx.toXDR());

  assert.equal(signerAddress, kp.publicKey());
  const parsed = StellarSdk.TransactionBuilder.fromXDR(
    signedTxXdr,
    NETWORK_PASSPHRASE
  );
  assert.equal(parsed.signatures.length, 1);
  const sigObj = parsed.signatures[0].signature as unknown as {
    value: Uint8Array;
  };
  assert.equal(
    kp.verify(parsed.hash(), Buffer.from(sigObj.value)),
    true,
    "Signed XDR must carry a valid Ed25519 signature for the ephemeral session keypair"
  );
});
