import test from "node:test";
import assert from "node:assert/strict";

import { calculateTax } from "../src/tax.js";

test("calculates tax from a pricing context", () => {
  assert.equal(
    calculateTax({
      subtotalCents: 10_000,
      taxableSubtotalCents: 10_000,
      taxRateBps: 500,
    }),
    500,
  );
});

test("centralizes nearest-cent rounding", () => {
  assert.equal(
    calculateTax({
      subtotalCents: 999,
      taxableSubtotalCents: 999,
      taxRateBps: 725,
    }),
    72,
  );
});
