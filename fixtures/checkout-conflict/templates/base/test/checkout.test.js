import test from "node:test";
import assert from "node:assert/strict";

import { calculateCheckout } from "../src/checkout.js";

test("calculates checkout totals without a coupon", () => {
  assert.deepEqual(
    calculateCheckout({ subtotalCents: 10_000, taxRateBps: 500 }),
    {
      subtotalCents: 10_000,
      discountCents: 0,
      taxableSubtotalCents: 10_000,
      taxCents: 500,
      totalCents: 10_500,
    },
  );
});

test("rounds tax to the nearest cent", () => {
  const result = calculateCheckout({ subtotalCents: 999, taxRateBps: 725 });

  assert.equal(result.taxCents, 72);
  assert.equal(result.totalCents, 1_071);
});
