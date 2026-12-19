# Spot Photos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a person pin their own photos to a track's viewing spots, labelled with when they were taken and the light, shown on the spot's sheet, the Photo tab, the map and the Race Log.

**Architecture:** One new file `js/spotphotos.js` holds the pure parts (EXIF capture-time reader, light label, per-spot list in localStorage, weekend filter) and the UI glue. Photo bytes go in the Race Log's IndexedDB store through `rlPutPhoto/rlGetPhoto/rlDelPhoto` (js/racelog.js), shrunk with `rlShrink`. Hooks into `photoSheet` and `renderPhoto` (js/photo.js), the badge drawing (js/app.js) and `rlOpen` (js/racelog.js).

**Tech Stack:** plain JS, no libraries; tests in Node `vm` sandboxes like `tools/test_account_apple.mjs`.

**Spec:** docs/superpowers/specs/2026-12-19-spot-photos-design.md

## Global Constraints
- Phone only: nothing uploaded or synced; photos 1600 px JPEG via `rlShrink`; IndexedDB `paddock-racelog` store `photos`, keys `spot|<track id>|<spot key>|<photo id>`.
- List in localStorage `K.spotPhotos` = `{ "<track>": { "<spot key>": [ {id, taken (ms|null), added (ms)} ] } }`; spot key = `pid(p)`.
- Up to 12 photos per spot; the 13th is refused with a toast.
- No capture time → "Time not known", no light label. Never guess.
- Light from the sun's height at the capture moment at the track: under -4° "After dark", under -0.8° "Blue hour", under 6° "Morning gold"/"Evening gold" (before/after solar noon), else "Daylight". Uses `sunPos` and `photoGeo` (js/photo.js).
- Everything appears only while the Photo tab is switched on (`photoOn()`), and only for kind `view` spots.
- New file goes in `index.html` (after js/photo.js), `sw.js` SHELL and the `tools/validate.js` syntax list; new key in the `K` table.
- Works with the web file picker everywhere (website, PWA, iPhone and Android apps); no native build needed for Tasks 1-4.

## Review Focus
1. A photo with EXIF time but no offset tag: the camera clock was local where it was taken, so read it in the TRACK's time zone, not the phone's current one (person reviewing at home in another zone). Test in Task 1.
2. HEIC/PNG/screenshot without EXIF, or a corrupt JPEG: kept with "Time not known", no throw. Test in Task 1.
3. A badge renamed by the person (layout overrides): photos stay with the spot because the key is `pid(p)`. Test in Task 1 (key uses pid).
4. Removing the last photo deletes the spot's entry and its bytes; the camera dot goes away. Test in Task 1 (storage) and checked in Task 2.
5. Race Log weekend filter uses track-time days inclusive of the last day, and ignores photos with no time. Test in Task 3.

---

### Task 1: Core: capture time, light label, storage

**Files:**
- Create: `js/spotphotos.js`, `tools/test_spot_photos.mjs`
- Modify: `js/app.js` (K table: `spotPhotos:"paddock:spotPhotos"`), `index.html` (script tag after js/photo.js), `sw.js` (SHELL), `tools/validate.js` (syntax list)

**Interfaces:**
- Produces:
  - `spExifTime(buf: ArrayBuffer, tz: string) -> number|null` — ms since epoch from DateTimeOriginal (0x9003, else DateTime 0x0132); uses OffsetTimeOriginal (0x9011) when present, else reads the wall time in `tz`.
  - `spLight(ms: number, lat: number, lon: number) -> "After dark"|"Blue hour"|"Morning gold"|"Evening gold"|"Daylight"`
  - `spLoad() -> object`, `spList(tid: string, key: string) -> Array<{id,taken,added}>`
  - `spAdd(tid, key, file: File) -> Promise<{id,taken}|null>` (null when the spot has 12; reads EXIF from the ORIGINAL file before `rlShrink`)
  - `spRemove(tid, key, id) -> Promise<void>`
  - `spBlob(tid, key, id) -> Promise<Blob|null>`

- [ ] **Step 1: Write failing tests** in `tools/test_spot_photos.mjs` (sandbox loads js/spotphotos.js with stand-in localStorage, `K`, `rlPutPhoto/rlGetPhoto/rlDelPhoto` backed by a Map, `rlShrink` returning the file):
  - `spExifTime` on a hand-built JPEG (SOI + APP1 "Exif" little-endian TIFF with 0x8769 → 0x9003 "2026:10:03 19:02:00") with tz `America/New_York` → `Date.parse("2026-10-03T23:02:00Z")`.
  - same bytes big-endian ("MM") → same value.
  - with OffsetTimeOriginal "-04:00" and tz `Europe/London` → still `Date.parse("2026-10-03T23:02:00Z")`.
  - PNG bytes, empty buffer, truncated APP1 → `null` (no throw).
  - `spLight(Date.parse("2026-10-03T23:02:00Z"), 34.15, -83.81)` → "Evening gold"; `…"2026-10-01T16:00:00Z"` → "Daylight"; `…"2026-10-04T01:30:00Z"` → "After dark".
  - `spAdd` ×12 then a 13th → 13th returns null, list length 12; `spRemove` of all → `spLoad()[tid]` has no entry for the key and the Map has no `spot|…` keys.
- [ ] **Step 2: Run** `node tools/test_spot_photos.mjs` → FAIL (file missing).
- [ ] **Step 3: Implement** `js/spotphotos.js` core functions above; tz wall-time to ms by iterating the offset with `Intl.DateTimeFormat` (two passes). Add K key, script tag, SHELL entry, validate entry.
- [ ] **Step 4: Run** `node tools/test_spot_photos.mjs && node tools/validate.js` → all ok.
- [ ] **Step 5: Commit** "Spot photos: capture time, light and storage".

### Task 2: UI: sheet strip, large view, Photo tab thumbnails, map dot

**Files:** Modify `js/spotphotos.js`, `js/photo.js` (`photoSheet`, `renderPhoto` spot rows), `js/app.js` (badge drawing: add class `hasPh` to a view badge with photos), `index.html` (after `#pcPlan`: `<div id="spPh" hidden></div>` and `<input type="file" id="spFile" accept="image/*" hidden onchange="spPicked(this)">`), `css/styles.css`.

**Interfaces:**
- Consumes Task 1 functions.
- Produces: `spSheet(p, i)` (fills `#spPh`: heading "Your photos", up to 12 thumbnails newest first, "Add a photo" tile, one line under it with the newest photo's "Sat 7:02 PM · Evening gold" or "Time not known"); `spPick(i)`; `spPicked(input)`; `spOpen(tid,key,id)` (info popup: large photo, "<day time> · <light>", spot name, Remove, Done); `spThumbsHtml(tid,key) -> string` for the Photo tab row; `spHas(tid,key) -> boolean` for the map dot.
- Copy: heading "Your photos"; empty line "Pin your shots from this spot. They stay on this phone."; limit toast "This spot has 12 photos. Remove one to add another."; added toast "Photo pinned to <spot>".

- [ ] **Step 1: Failing test** (same file): `spThumbsHtml` returns "" for a spot with no photos and contains 2 `<img` for two; `spHas` true/false accordingly.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**; thumbnails use object URLs revoked when the sheet re-renders. Map dot: CSS `.poi.hasPh::after` small dark camera disc, redrawn after add/remove (call the existing map re-render). Day/time with `fmtTime` + weekday in track tz.
- [ ] **Step 4: Run** tests + validate; then in the preview at 375×812: Road Atlanta, Photo tab on, open "Turn 6 to 7 fence line (photo spot)", add a JPEG with EXIF (make one with the Task 1 builder), see strip + label, open large, Remove; dot appears and disappears; Photo tab row shows thumbs. Check Classic, Pit Board, Race Control, Editorial, and dark.
- [ ] **Step 5: Commit** "Spot photos: sheet, large view, Photo tab and map dot".

### Task 3: Race Log "From your viewing spots"

**Files:** Modify `js/spotphotos.js`, `js/racelog.js` (`rlOpen`: after `.rlPhoto` block insert `spFromHtml(r)`), `css/styles.css`.

**Interfaces:**
- Produces: `spWeekend(tid, d0: "YYYY-MM-DD", d1: "YYYY-MM-DD", tz) -> Array<{key,id,taken}>` (track-time day of `taken` within d0..d1 inclusive, newest first, no-time photos excluded); `spFromHtml(r) -> string`; `spUseForRace(raceKey, tid, key, id)` (copies the blob to `raceKey` with `rlPutPhoto`, deletes `raceKey+"#v"` and any native clip like `rlPickMedia` does, clears `pos`, reopens with `rlOpen`).
- [ ] **Step 1: Failing test:** photos at 2026-09-29 23:30 ET, 2026-10-03 23:50 ET (still Oct 3 track time), 2026-10-04 12:00 ET, and one null → `spWeekend("road-atlanta","2026-09-30","2026-10-03","America/New_York")` returns only the Oct 3 one.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**; section heading "From your viewing spots", hidden when empty.
- [ ] **Step 4: Run** tests + validate; preview: Petit Le Mans in the Race Log shows the strip, tap sets the card photo, Share photo card uses it.
- [ ] **Step 5: Commit** "Spot photos: Race Log tie-in".

### Task 4: Does the iPhone keep the capture time?

- [ ] **Step 1:** Simulator (iPhone app build already installed, or Safari on the simulator against the live site after Task 5's push): add a photo from the Photos library to a spot; read the label.
- [ ] **Step 2:** If the label shows the right time → done, note it in CLAUDE.md. If "Time not known" for a camera photo → add `taken` (PHAsset creationDate, ms) to `VideoCard.pickMedia`'s image result for build 16 (iOS only; needs `PHPickerConfiguration(photoLibrary: .shared())`), and in `spPick` use the plugin when `rlNative()` exists and fall back to the web input; Android and web stay web. Report to the owner before changing the native plugin.

### Task 5: Ship

- [ ] **Step 1:** CLAUDE.md note (what it does, keys, files, what is not checked on a phone).
- [ ] **Step 2:** `node tools/test_spot_photos.mjs && node tools/validate.js`, commit, pull --rebase, push; confirm live.
