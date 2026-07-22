export function calculateTax(context) {
  return Math.round((context.subtotalCents * context.taxRateBps) / 10_000);
}
