export function calculateTax(taxableSubtotalCents, taxRateBps) {
  return Math.round((taxableSubtotalCents * taxRateBps) / 10_000);
}
