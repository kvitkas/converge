const PERCENTAGE_COUPONS = new Map([["SAVE20", 20]]);

export function calculateDiscount(input) {
  const percentage = PERCENTAGE_COUPONS.get(input.couponCode);
  if (percentage === undefined) {
    return 0;
  }

  const discountCents = Math.round((input.subtotalCents * percentage) / 100);
  return Math.min(input.subtotalCents, Math.max(0, discountCents));
}
