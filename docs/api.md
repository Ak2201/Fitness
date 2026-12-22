# Read API

Fetch your own FitPlan data as JSON with a personal key: for a spreadsheet, a script or another app. The API is
read-only and only ever returns the data of the key's owner.

## 1. Make a read key

1. Open **More → Shortcuts**.
2. Under **Your keys**, type a name (for example "Laptop script"), switch on **Can read my data**, and tap **Make a key**.
3. Copy the key (`fp_…`). It is shown once; only a hash of it is stored.

Keys made without **Can read my data** (including every key made before this feature) are write-only: they work for
the logging Shortcuts and get `403` from this API. A key's read permission can't be changed later. To give a key
read access, or take it away, make a new key and revoke the old one. The key list marks each key **Can read** or
**Write only**.

## 2. Endpoints

All requests are `GET` with the header `Authorization: Bearer <your key>`.

| Endpoint | Returns |
| --- | --- |
| `/api/v1/workouts` | Finished workouts, each with its sets |
| `/api/v1/body-weight` | Weigh-ins |
| `/api/v1/nutrition` | Daily food totals |
| `/api/v1/activity` | Activities and imported workouts |

### Choosing the days

`?from=YYYY-MM-DD&to=YYYY-MM-DD`, both days included.

- Neither given: the last 30 days up to today (UTC).
- Only `to`: the 30 days up to and including `to`.
- Only `from`: from `from` up to today (UTC).
- `from` must be on or before `to`, and one request covers at most **366 days**. Ask for longer periods in pieces.
- Dates must be real calendar dates written `YYYY-MM-DD` (`2026-02-30` is refused).
- "Today" is the UTC date, so early in the morning east of Greenwich the default ends yesterday. Pass `to` to be exact.

### Response

Every successful response has the same envelope:

```json
{
  "kind": "body-weight",
  "from": "2026-01-01",
  "to": "2026-01-31",
  "units": { "weight": "kg", "distance": "metres", "duration": "seconds", "energy": "kcal" },
  "count": 2,
  "data": [
    { "date": "2026-01-03", "weightKg": 81.4, "bodyFatPct": null },
    { "date": "2026-01-10", "weightKg": 80.9, "bodyFatPct": 18.2 }
  ]
}
```

Values are exactly as stored: weight in **kilograms** and distance in **metres**, whatever units you've chosen in the
app. The unit is part of each field name.

| Kind | Fields in each item |
| --- | --- |
| workouts | `id`, `name`, `date`, `startedAt`, `finishedAt`, `place`, `sets[]` with `exercise` (slug), `position`, `set`, `type` (normal / warmup / …), `weightKg`, `reps`, `rpe`, `seconds`, `metres` |
| body-weight | `date`, `weightKg`, `bodyFatPct` |
| nutrition | `date`, `kcal`, `proteinG`, `carbsG`, `fatG` (sums of everything logged that day) |
| activity | `date`, `type`, `name`, `minutes`, `kcal`, `estimated`, `source` |

Fields that don't apply are `null` (for example `weightKg` on a timed set).

### Errors

Errors are JSON `{ "error": "<short message>" }`.

| Status | Meaning |
| --- | --- |
| 400 | The dates are malformed, reversed or cover more than 366 days |
| 401 | The Authorization header is missing or malformed, or the key is unknown or revoked |
| 403 | The key is write-only (made without **Can read my data**) |
| 429 | The key has used its 120 requests for this hour |
| 500 | Something went wrong on our side; try again |

## 3. Examples

Replace `fp_YOUR_KEY` with your key and `https://your-fitplan-address` with the app's address (the Shortcuts page shows
the example with the real address filled in).

```sh
# Last 30 days of weigh-ins
curl -H "Authorization: Bearer fp_YOUR_KEY" \
  "https://your-fitplan-address/api/v1/body-weight"

# Workouts in January 2026
curl -H "Authorization: Bearer fp_YOUR_KEY" \
  "https://your-fitplan-address/api/v1/workouts?from=2026-01-01&to=2026-01-31"

# A year of daily food totals
curl -H "Authorization: Bearer fp_YOUR_KEY" \
  "https://your-fitplan-address/api/v1/nutrition?from=2026-01-01&to=2026-12-31"
```

Keep the key out of scripts you share: read it from an environment variable instead, for example
`-H "Authorization: Bearer $FITPLAN_KEY"`.

## 4. Rate limit

Each key can make **120 requests an hour**. The limit is shared with any Shortcuts using the same key (logging weight,
food or Health sync), so give scripts their own key. Successful requests count; requests refused before any data is
read (a malformed header, bad dates, a write-only key) don't.

## 5. Privacy

- A key that can read sees your **health data**: workouts, body weight, food and activity. Treat it like a password.
- Keep it secret. Don't paste it into websites or apps you don't trust, and don't commit it to a code repository.
- To revoke access, delete the key under **More → Shortcuts**. It stops working immediately.
- Responses are sent with `Cache-Control: no-store`, and the API sends no CORS headers, so other websites can't read it
  from your browser.
- The server never logs keys, request bodies or the data returned.

## How it works (for developers)

- Routes: `src/app/api/v1/{workouts,body-weight,nutrition,activity}/route.ts` → `handleApiRead`
  (`src/lib/api/handler.server.ts`). Range parsing, error mapping and response shapes are pure in `src/lib/api/read.ts`.
- The handler hashes the Bearer key (SHA-256) and calls `api_read(token_hash, kind, from, to)` through an anon client.
  That SECURITY DEFINER function resolves the user with `private.token_user` (rate limit and `last_used_at`), checks
  `access_tokens.can_read`, and returns only that user's rows. No service-role key is involved.
- Error codes from the database decide the status: `28000` → 401, `42501` → 403, `53400` → 429, `22023` → 400.
- Keys are made in `createAccessToken` (`src/app/(app)/more/shortcuts/actions.ts`, schema in
  `src/lib/shortcuts/createToken.ts`), which writes `can_read`. There is no update policy on `access_tokens`.
