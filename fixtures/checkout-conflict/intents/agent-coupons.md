# Task: Add percentage coupon codes

## Behavioral requirements

- `SAVE20` reduces the subtotal by 20%.
- Discounts are applied before tax.
- Invalid coupon codes do not change the total.
- Discounts cannot reduce the taxable subtotal below zero.

The change should remain focused on discount behavior and preserve checkout totals
when a valid coupon is not supplied.
