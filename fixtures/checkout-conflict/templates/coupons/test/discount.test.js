import test from "node:test";
import assert from "node:assert/strict";

import { calculateDiscount } from "../src/discount.js";

test("SAVE20 discounts the subtotal by twenty percent", () => {
  assert.equal(
    calculateDiscount({ subtotalCents: 10_000, couponCode: "SAVE20" }),
    2_000,
  );
});

test("unknown coupons do not discount the subtotal", () => {
  assert.equal(
    calculateDiscount({ subtotalCents: 10_000, couponCode: "NOTREAL" }),
    0,
  );
});

test("a discount cannot exceed the subtotal", () => {
  assert.equal(
    calculateDiscount({ subtotalCents: 0, couponCode: "SAVE20" }),
    0,
  );
});
