import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const registryUrl = new URL(
  "../supabase/functions/_shared/payment-providers/registry.ts",
  import.meta.url,
);
const typesUrl = new URL(
  "../supabase/functions/_shared/payment-providers/types.ts",
  import.meta.url,
);

test("payment provider adapters remain fail-closed before merchant approval", async () => {
  const [registry, types] = await Promise.all([
    readFile(registryUrl, "utf8"),
    readFile(typesUrl, "utf8"),
  ]);

  for (const provider of ["orange_money", "wave", "mtn_momo"]) {
    assert.match(registry, new RegExp(provider));
  }

  assert.match(registry, /readonly enabled = false/);
  assert.match(registry, /PAYMENT_PROVIDER_NOT_CONFIGURED/);
  assert.match(registry, /if \(!provider \|\| !provider\.enabled\)/);
  assert.match(types, /createPayment/);
  assert.match(types, /verifyWebhook/);
  assert.match(types, /queryTransaction/);
  assert.match(types, /currency: "XOF"/);
});

test("provider contract does not embed merchant credentials or guessed endpoints", async () => {
  const registry = await readFile(registryUrl, "utf8");
  assert.doesNotMatch(registry, /https?:\/\/[^\s"']+/i);
  assert.doesNotMatch(registry, /API_KEY|SECRET_KEY|BEARER_TOKEN|PASSWORD/i);
});
