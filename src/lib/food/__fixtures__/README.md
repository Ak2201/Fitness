Trimmed real API responses used by the converter tests (captured 2026-12-01).

- `usda-*.json`: USDA FoodData Central (public domain).
- `off-*.json`: Open Food Facts (Open Database License, © Open Food Facts contributors).

Added by hand for the fibre/sugar/sodium tests (2026-12-22), in the exact shapes of the captured responses,
with values taken from the public USDA records but not captured from the API:
- `usda-search-nutrients.json` (cheddar SR Legacy, Fuji apple Foundation with sugar id 1063; the peanuts product is made up),
- `usda-food-sr-egg.json` (detail shape),
- `off-product-salt-only.json` (made-up product that lists salt but not sodium).
