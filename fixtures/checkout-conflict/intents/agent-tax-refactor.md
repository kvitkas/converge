# Task: Move tax calculation behind a pricing context

## Behavioral requirements

- Centralize tax rounding.
- Preserve all observable checkout totals.
- Do not change public checkout behavior.
- Keep tax calculation independently testable.

The pricing context exposes both the original subtotal and the taxable subtotal so
future pricing rules can share one explicit input contract.
