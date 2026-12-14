# FoodHunt Web Av Dili Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a working web site at `/` where a user on Istanbul's Anatolian side plays swipe (ending in a liked list) or a 16/32 bracket over live, open, well-rated Google restaurants, in the approved "Av dili" visual language.

**Architecture:** Backend keeps `/api/nearby` (Express) and `services/places.js` (Places API New), adds an Anatolian-side gate, a rating score, a daily Google budget guard and ToS fixes (no stored/cached Google content). Frontend adds a self-contained `features/hunt/` (pure game logic + screens + scoped CSS) mounted at `/`; old `pages/App.tsx` stays in the repo, unrouted.

**Tech Stack:** Node 18 / Express 4 / Jest 29 (backend); React 18 / Vite 5 / TypeScript 5 / Vitest (new devDependency) (frontend).

**Spec:** `docs/superpowers/specs/2026-12-14-web-av-dili-design.md` (+ product spec `2026-12-08-foodhunt-product-design.md`, visual reference https://claude.ai/artifact/J74L8MAcRTVefexDo3XLWG, local source `scratchpad/gen/main.tpl.html` + `gen/map.html`).

## Global Constraints
- Only `place_id` may be persisted from Google. No Google field (name, rating, photo, phone) is written to the DB or to any cache other than the existing in-memory 6 h cell cache in `places.js`.
- Photo proxy responds with `Cache-Control: no-store`.
- Every card showing Google data shows the text `Google Maps`; a photo shows its first `authorAttributions[].displayName` when present.
- Out-of-area message copy (exact): `Şimdilik yalnızca İstanbul Anadolu yakasındayız.`
- Never send or store raw lat/lng in analytics events.
- Visual tokens: bg `#0a0a0a`, accent `#C6F432`, font `Inter Tight`, name 700–800 + distance weight 200, chips radius 999px, cards 22–28px, glass `backdrop-filter: blur(16px)`.
- Hunt styles are scoped under `.hunt` and must not change `main.css` (Admin/Auth/Legal keep their look).
- 32 and full swipe are open to everyone on web, shown with a `Premium` badge.
- Work happens in the worktree `foodhunt-web-av-dili` on branch `claude/web-av-dili` (created from HEAD; identical code). Commit there normally; never push, never touch the main checkout`s index.

## Review Focus
1. Location permission denied or desktop without GPS → user must still be able to play by picking an Anatolian district (district picker). Test in Task 6.
2. Fewer restaurants than the chosen bracket size (e.g. 11 open places, 16 chosen) → bracket uses the largest power of two ≤ count (min 4) and says so; below 4 → empty state. Test in Task 4.
3. Google key missing or budget exhausted → game still works with seed data / category visuals, no broken images. Test in Task 2 and Task 6.
4. Coordinates on the European shore a few hundred meters from the Bosphorus (Beşiktaş pier, Bebek) → rejected; Üsküdar/Kuzguncuk shore → accepted. Test in Task 1.
5. Swipe deck runs out with zero likes → end screen offers "Tekrar" instead of an empty list. Test in Task 4.

---

### Task 1: Anatolian-side gate

**Files:**
- Modify: `backend/config/istanbul.js` (add `side: 'avrupa' | 'anadolu'` to all 39 entries; the file already groups them under `// ── Avrupa yakası` / `// ── Anadolu yakası`)
- Create: `backend/utils/side.js`
- Test: `backend/tests/side.test.js`

**Interfaces:**
- Produces: `sideOf(lat: number, lng: number) -> { side: 'anadolu'|'avrupa'|null, ilce: string|null }` and `isAnatolian(lat, lng) -> boolean`.

- [ ] **Step 1: Write failing tests** `backend/tests/side.test.js` (pure unit, no server):
```js
const { isAnatolian, sideOf } = require('../utils/side');
test.each([
  ['Moda', 40.9840, 29.0260, true], ['Üsküdar iskele', 41.0260, 29.0150, true],
  ['Kuzguncuk', 41.0360, 29.0300, true], ['Ataşehir', 40.9920, 29.1240, true],
  ['Tuzla', 40.8160, 29.3010, true],
  ['Beşiktaş iskele', 41.0420, 29.0070, false], ['Bebek', 41.0770, 29.0430, false],
  ['Taksim', 41.0370, 28.9850, false], ['Ankara', 39.9334, 32.8597, false],
])('%s', (_n, lat, lng, want) => expect(isAnatolian(lat, lng)).toBe(want));
test('sideOf names district', () => expect(sideOf(40.9840, 29.0260).ilce).toBe('Kadıköy'));
```
- [ ] **Step 2:** `cd backend && npx jest tests/side.test.js` → FAIL (module not found).
- [ ] **Step 3: Implement.** Nearest district by `distanceKm` among all 39; accept only if that district is within `cover + 2` km; `side` comes from the district. If the shore cases fail with pure nearest-center, add a Bosphorus guard: a point is European if it lies west of the polyline `[(40.995,28.985),(41.025,29.005),(41.045,29.020),(41.085,29.055),(41.120,29.075),(41.200,29.120)]` (interpolate lng at the point's lat); apply the guard only for lat 40.99–41.20.
- [ ] **Step 4:** run test → PASS.

### Task 2: Places service — score, budget guard, attribution, ToS

**Files:**
- Create: `backend/services/budget.js`
- Modify: `backend/services/places.js`, `backend/routes/nearby.js` (photo route + save route), `backend/.env.example`
- Test: `backend/tests/places.test.js`

**Interfaces:**
- Produces:
  - `rankScore(rating: number, count: number) -> number` in `places.js`: Bayesian `(v/(v+m))*R + (m/(v+m))*C`, `m = 50`, `C = 4.0`; `rating` 0 or `count` 0 → `0`.
  - `budget.take(kind: 'nearby'|'photo') -> boolean` (false when the day's cap is reached; counters reset at Europe/Istanbul midnight), `budget.status() -> { nearby: {used,max}, photo: {used,max} }`. Caps from env `PLACES_DAILY_MAX_CALLS` (default 300) and `PLACES_DAILY_MAX_PHOTOS` (default 3000).
  - `transformPlace` output adds `score: number`, `photo_attribution: string` ('' if none); `image_url` stays `/api/places/photo/<name>`.
  - `searchNearby(lat, lng, radius, maxResults, opts)` returns `[]` without calling Google when `budget.take('nearby')` is false. New `searchNearbyMany(lat, lng, radius, want: number, opts) -> Promise<Array>`: one call with `rankPreference: 'POPULARITY'`; if fewer than `want` unique results, a second call with `'DISTANCE'`; dedupe by `google_place_id`.
- [ ] **Step 1: Failing tests** in `backend/tests/places.test.js`:
  - `rankScore(4.9, 3) < rankScore(4.5, 800)`; `rankScore(0, 0) === 0`; `rankScore(4.0, 50) ≈ 4.0`.
  - `transformPlace({ id:'x', displayName:{text:'A'}, rating:4.6, userRatingCount:120, photos:[{ name:'places/x/photos/y', authorAttributions:[{displayName:'Ayşe K.'}] }] }).photo_attribution === 'Ayşe K.'` and `.score > 4`.
  - budget: with `PLACES_DAILY_MAX_CALLS=2` (set before `require`, use `jest.isolateModules`), `take('nearby')` returns true, true, false.
  - `searchNearby` with budget exhausted resolves `[]` and `global.fetch` (jest mock) is not called.
- [ ] **Step 2:** `npx jest tests/places.test.js` → FAIL.
- [ ] **Step 3: Implement** the interfaces above. Field mask: replace `places.photos` stays (it includes `authorAttributions`). Photo route in `nearby.js`: call `budget.take('photo')` first, 429 when false; set `Cache-Control: no-store` (replaces the 7-day header). `POST /nearby/save` and `GET /nearby/lookup/:id`: add `requireAdmin` from `middleware/auth.js`. Document both env caps in `.env.example`.
- [ ] **Step 4:** run → PASS. Also `npx jest tests/side.test.js tests/places.test.js` both PASS.

### Task 3: `/api/nearby` for the hunt

**Files:**
- Modify: `backend/routes/nearby.js`, `backend/routes/public.js` (events)
- Test: `backend/tests/nearby.test.js` (supertest-free: start `server.js` app on an ephemeral port inside the test, `DB_TYPE=nedb`, no Google key)

**Interfaces:**
- Consumes: `isAnatolian`, `sideOf` (Task 1); `searchNearbyMany`, `rankScore` (Task 2).
- Produces: `GET /api/nearby?lat&lng&radius&limit&category` →
  - outside Anatolian side: `422 { error: 'OUT_OF_AREA', message: 'Şimdilik yalnızca İstanbul Anadolu yakasındayız.' }`
  - else `200 { restaurants: Restaurant[], meta: { source: 'google'|'seed', ilce: string|null, open_count: number, budget_exhausted: boolean } }`, `limit` max 32, restaurants filtered to `is_open !== false` and `is_active`, sorted by `score` desc (seed rows get `score = rankScore(rating, 50)`), **not** shuffled.
  - When Google returns ≥ 4 results, seed rows are not merged (seed images are stock photos). When Google returns < 4 (no key/budget), fall back to seed rows for the detected district (`sideOf().ilce`), `source: 'seed'`.
  - `POST /api/events`: `extra` is stored without keys matching `/^(lat|lng|latitude|longitude|coords?)$/i`.
- Check how `server.js` exports/listens; if it only calls `listen`, export `app` behind `if (require.main === module)` so tests can mount it.
- [ ] **Step 1: Failing tests:** Taksim coords → 422 with the exact message; Moda coords → 200, `meta.source === 'seed'`, every row `is_open !== false`, scores non-increasing; `limit=40` → at most 32 rows; POST `/api/events` with `extra: { lat: 40.98, note: 'x' }` then read the stored event via `dbHelpers` → `extra` has no `lat`.
- [ ] **Step 2:** `npx jest tests/nearby.test.js` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx jest tests/side.test.js tests/places.test.js tests/nearby.test.js` → PASS. (The legacy `api.test.js` needs a running server; run it once against `npm start` and note any pre-existing failures without fixing unrelated ones.)

### Task 4: Game logic (pure TS)

**Files:**
- Modify: `frontend/package.json` (devDependency `vitest`, script `"test": "vitest run"`)
- Create: `frontend/src/features/hunt/types.ts`, `bracket.ts`, `swipe.ts`
- Test: `frontend/src/features/hunt/bracket.test.ts`, `swipe.test.ts`

**Interfaces:**
- Produces (`types.ts`): `HuntPlace = { id: string; name: string; cuisine: string; rating: number; rating_count: number; score: number; distance_km: number|null; image_url: string; photo_attribution: string; phone: string; address: string; lat: number|null; lng: number|null; google_place_id?: string; source: 'google'|'seed' }`; `Mode = 'swipe'|'b16'|'b32'`.
- `bracket.ts`: `bracketSize(count: number, wanted: 16|32) -> 0|4|8|16|32` (largest power of two ≤ min(count, wanted), 0 if < 4); `createBracket(places: HuntPlace[], size) -> BracketState` with seeding 1 vs size, 2 vs size-1… by `score`; `pick(state, winnerId) -> BracketState`; `currentMatch(state) -> [HuntPlace, HuntPlace] | null`; `champion(state) -> HuntPlace | null`; `roundLabel(state) -> string` (`'Son 32' | 'Son 16' | 'Çeyrek final' | 'Yarı final' | 'Final'`).
- `swipe.ts`: `SwipeState = { deck: HuntPlace[]; index: number; liked: HuntPlace[]; history: ('like'|'skip')[] }`; `swipeInit(deck)`, `swipe(state, 'like'|'skip')`, `undo(state)`, `isDone(state) -> boolean`.
- [ ] **Step 1: Failing tests:** `bracketSize(11,16) === 8`, `bracketSize(3,16) === 0`, `bracketSize(40,32) === 32`; 16-bracket: first match is seed 1 vs seed 16; picking every first card 15 times yields `champion` = top-score place and `roundLabel` passes through `'Son 16'→'Çeyrek final'→'Yarı final'→'Final'`; `pick` with an id not in the current match throws. Swipe: like/skip/like on 3 cards → `isDone`, `liked.length === 2`; `undo` after a like removes it from `liked`; all skips → `liked.length === 0` and `isDone`.
- [ ] **Step 2:** `cd frontend && npm install && npx vitest run src/features/hunt` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** run → PASS; `npx tsc --noEmit` clean.

### Task 5: Av dili screens

**Files:**
- Create in `frontend/src/features/hunt/`: `hunt.css` (scoped `.hunt`, `@import` Inter Tight 200/400/700/800 from Google Fonts), `assets/city-map.svg` (the `<svg>` extracted from `scratchpad/gen/map.html`, route path and pins kept), `Hunt.tsx` (screen state machine), `screens/Welcome.tsx`, `screens/Ground.tsx`, `screens/Swipe.tsx`, `screens/Liked.tsx`, `screens/Bracket.tsx`, `screens/Winner.tsx`, `components/PlaceCard.tsx`, `components/Attribution.tsx`, `components/DistrictPicker.tsx`, `categoryVisual.ts`
- Modify: `frontend/src/main.tsx` (route `/` → `Hunt`; remove the `App` lazy import), `frontend/src/api.ts` (add `getHunt(lat, lng, opts: { radius?: number; limit?: number; category?: string }) -> Promise<{ restaurants: HuntPlace[]; meta: {...} }>` that surfaces the 422 `OUT_OF_AREA` as a typed error)

**Interfaces:**
- Consumes: Task 3 endpoint, Task 4 logic and types; `useGeolocation` hook (existing); `/api/categories` (existing).
- Screen flow (exact copy from the approved canvas): Welcome headline `Ne [pill] yesem? Bir [pill] dakika, tek [pill] kazanan.`, buttons `Ava başla` / `Grup odası` (latter disabled with `Yakında`). Ground: city map, glass card `<open_count> mekan açık`, category chips, segmented `Kaydır | 16'lı | 32'li` (32 with `Premium` badge), start button. Swipe: full-bleed photo, name bold + km weight 200, chips (cuisine, `★ 4,6 (812)`, `Doğrulandı` only for seed rows with `verified`), buttons ✕ / ♥ (accent) / route; ends at Liked (`Beğendiklerin`, CTA `Bu <n>'sını turnuvaya sok` when n ≥ 4, `Tekrar` when 0). Bracket: `roundLabel` + `<size>'li`, contender dots, two cards, accent VS badge. Winner: name, distance, `Yol tarifi` (`https://www.google.com/maps/dir/?api=1&destination=<lat,lng>&destination_place_id=<id>`), `Ara` (`tel:`), `İsmi kopyala` + Yemeksepeti/Getir/Trendyol buttons (open the app/web home after copy; no logos, text buttons).
- Photo: `PlaceCard` renders `<img loading="lazy">`; on error or 429 swaps to `categoryVisual(cuisine)` (a CSS gradient + large cuisine word on `#0a0a0a`, no stock photo). Swipe preloads only current + next; bracket only the current match.
- `Attribution` renders `Google Maps` (+ `Foto: <name>`) whenever `source === 'google'`.
- Location: try geolocation; on denial/timeout show `DistrictPicker` with the 14 Anatolian districts from a static list mirroring `istanbul.js` (name, lat, lng). On `OUT_OF_AREA` show the exact message plus the picker.
- Analytics: `api.trackEvent('game_start', { mode, area: meta.ilce, total_count })` and `game_complete` — never lat/lng.
- [ ] **Step 1:** Implement screens; `npx tsc --noEmit` clean, `npx vitest run` still PASS, `npm run build` succeeds.

### Task 6: End-to-end in the browser

**Files:**
- Create: `.claude/launch.json` with `backend` (`npm --prefix backend start`, port 3001) and `frontend` (`npm --prefix frontend run dev`, port 5173).

- [ ] **Step 1:** `npm install` in `backend`; start both servers via preview tools; open `http://localhost:5173`.
- [ ] **Step 2:** Verify with screenshots at mobile size (375×812):
  - Welcome → Ava başla → geolocation unavailable → DistrictPicker → Kadıköy → Ground shows a count > 0.
  - Kaydır: swipe through to the end; Liked list shows the likes; zero-like path shows `Tekrar`.
  - 16'lı and 32'li: play to the champion; with fewer places than chosen, the reduced size is announced.
  - Winner: directions URL contains `destination_place_id` for Google rows; `tel:` link present.
  - Out-of-area: call `/api/nearby` with Taksim coords → exact message rendered via picker flow (simulate by temporarily choosing a European point in devtools/JS).
  - No broken images (stock seed images allowed only as seed fallback; category visual on error).
  - Console free of errors.
- [ ] **Step 3:** If `GOOGLE_PLACES_API_KEY` is set in `backend/.env`, repeat Ground → Swipe with Google data and confirm `Google Maps` attribution and photo author line; otherwise report that live Google was not verified.
- [ ] **Step 4:** Run all tests: `cd backend && npx jest tests/side.test.js tests/places.test.js tests/nearby.test.js` and `cd frontend && npx vitest run` → all PASS. Report results.
