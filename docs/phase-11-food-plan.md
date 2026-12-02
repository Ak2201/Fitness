# Phase 11: HealthifyMe-style food screens (our own design)

Layout and flows like HealthifyMe; colours (our orange accent), icons, names and wording stay ours.
Branch `phase-11-food-ui`. Works in light and dark.

## Your choices
- 5 meal slots with calorie budgets.
- Built-in Indian food list (~150) with household servings, shown first in search.
- Extras: water tracker, macro rings, week strip, food details sheet.

## Screens
1. **Top of Food**
   - **Week strip:** Mon–Sun with a dot on logged days. Tap a day; arrows move a week; "Today" jumps back.
   - **Rings:** a large calorie ring ("1,240 left · 720 eaten · 320 burned") with protein, carbs and fat rings
     next to it ("92 / 144 g").
   - The day's training or rest label and "This is not medical advice." stay.
2. **Meal cards** (Breakfast, Morning snack, Lunch, Evening snack, Dinner)
   - Each has an icon, "eaten / budget kcal", a thin progress bar and a big + button. Logged foods are
     listed underneath (name, amount, kcal).
   - The ··· menu keeps copy, save as meal, etc.
   - Budget split: Breakfast 25%, Morning snack 10%, Lunch 30%, Evening snack 10%, Dinner 25% of the day's
     target. Worked out in code (`mealBudgets()`), never stored.
3. **Add food** (the same sheet for every meal)
   - Search box with tabs: **Recent · Frequent · My foods · Saved meals**. Typing searches built-in Indian
     foods first, then your foods, USDA and Open Food Facts. Each result shows its source.
   - Results show household servings ("1 roti (40 g) · 120 kcal").
   - Tap a result for the amount screen: a serving dropdown (piece, katori, cup, glass, g), a quantity
     stepper (½ steps), live kcal and macros, then "Add to Lunch".
   - Quick add and barcode stay as buttons.
4. **Food details sheet**
   - Tap a logged food to see full nutrition for the amount eaten: kcal, protein, carbs, fat, plus fibre,
     sugar and sodium when the source has them.
   - Change the amount or meal, or delete it.
5. **Water tracker**
   - A card under the meals: a row of glasses (250 ml each), tap to add or untick, "1.25 / 2.5 L".
   - The goal is set in the card (default 2.5 L). Plans, Recipes and Copy day stay as tiles.

## Data (migrations)
- `food_logs.meal`: allow `morning_snack` and `evening_snack`. Existing `snack` rows move to
  `evening_snack`; `snack` stays accepted by the Shortcuts API as an alias for Evening snack.
- `food_logs`: optional per-unit `unit_fiber_g`, `unit_sugar_g`, `unit_sodium_mg` snapshots (new logs only;
  old logs show "–"). The source list gains `builtin`.
- New `water_logs` (user, date, ml) with RLS, a cross-user isolation test and an export entry.
  `profiles.water_goal_ml` stores the goal.
- Built-in foods: `src/data/indian-foods.json` (name, aliases, servings with grams, per-100 g nutrition,
  source note). No table and no API calls; search reads the file on the server.

## Code
- Pure and tested first:
  - `mealBudgets`
  - built-in food search (aliases, Hindi/Tamil spellings like "chapati/roti", "sambhar/sambar")
  - serving conversions
  - water totals
  - week-strip days
- The server recomputes every number when logging, as now.
- Planner, saved meals, recipes, copy day and the Shortcuts food route move to 5 slots. Snack logic
  covers both snacks.
- Updated unit and component tests, PGlite migration and RLS tests, and the e2e smoke test
  (log a roti to Lunch, add water). Screenshots in light and dark.

## Open points (defaults unless you say otherwise)
- **Nutrition values for the Indian list:** typical published values (IFCT 2017 / USDA), labelled
  "approximate". Home recipes vary, so you can always edit the amount or use My foods.
- **Burned calories in the ring:** only Apple active energy or logged activity (no double counting, as now).
- **Water:** not health data in logs or analytics (same rules as everything else).
- **Size:** about 3 commits per screen group. This is a full phase, so it ends with the usual report and
  waits for your approval.
