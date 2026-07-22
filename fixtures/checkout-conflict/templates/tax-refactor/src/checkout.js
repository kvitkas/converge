import { calculateDiscount } from "./discount.js";
import { calculateTax } from "./tax.js";

export function calculateCheckout(input) {
  const discountCents = calculateDiscount(input);
  const taxableSubtotalCents = Math.max(
    0,
    input.subtotalCents - discountCents,
  );
  const taxCents = calculateTax({
    subtotalCents: input.subtotalCents,
    taxableSubtotalCents,
    taxRateBps: input.taxRateBps,
  });

  return {
    subtotalCents: input.subtotalCents,
    discountCents,
    taxableSubtotalCents,
    taxCents,
    totalCents: taxableSubtotalCents + taxCents,
  };
}
