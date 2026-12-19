# Photos pinned to viewing spots (Photo tab) — short design

Date: Dec 19 2026. Approved idea: "photos pinned to spots" (owner: "That sounds good").

## Intent
Tie the Photo tab to what the person actually shot, not just to planning. Next year at the same track they can see where they stood and what it looked like, and the record grows with each visit.

## Goals
- On a viewing spot, **Add a photo** from the camera roll. The spot shows a small strip of its photos; tap one to see it large, with Remove.
- Each photo shows **when it was taken and in what light** ("Thu 5:41 PM · Evening gold"), worked out from the photo's own capture time and the track's sun times (the same light maths the tab already uses).
- Spots with photos get a **small camera dot** on the map (only while the Photo tab is switched on).
- The Photo tab's viewing-spot rows show a thumbnail count when a spot has photos.
- **Race Log tie-in:** a race page shows "From your viewing spots": photos pinned at that track and taken during that weekend; tap one to make it the card photo.

## Non-goals
- No upload, sync, backup code or account storage (same rule as Race Log: phone only; a lost phone loses them; the phone's own backup covers it).
- No video clips at spots (photos only).
- No editing, cropping or filters.

## Anti-goals
- Never show a light label that is a guess: if the photo carries no capture time, it says "Time not known" and no light.
- Never block the website or Android: everything works with the web file picker, no new native build.

## Constraints
- Works in the iPhone app and Android app as they are (they load the live site), on the website and in the PWA.
- Storage on the phone: photos shrunk to 1600 px JPEG like Race Log (`rlShrink`), kept in the same IndexedDB (`paddock-racelog`, store `photos`), keys `spot|<track id>|<spot key>|<n>`. The list of photos per spot lives in localStorage under a new `K.spotPhotos` key: `{ "<track>": { "<spot key>": [ {id, taken (ms or null), added (ms)} ] } }`. Spot key = `pid(p)` (stable across badge edits).
- Up to 12 photos per spot (the 13th asks to remove one first).
- Any new file must go into `sw.js` SHELL and the validate syntax list; a new `K` key goes in the `K` table.

## Approaches
1. **Web file picker + read the capture time from the photo's EXIF before shrinking (chosen).** Works everywhere today, no native build. iOS's picker hands the page a JPEG copy that normally keeps the EXIF capture time (location may be stripped, which we don't need). If EXIF has no time, the photo is kept with "Time not known".
2. Native picker (`VideoCard.pickMedia`) in the iPhone app: it already returns a shrunk photo but no capture date; adding the date needs a native change and a new build, and Android/web would still need approach 1. Rejected for now: more work for the same result.
3. Ask the person to type when it was taken. Rejected: friction, and the point is that it is automatic.

## Decided
- Where: the spot's map sheet (next to the existing Photo plan row, only while the Photo tab is on) and the viewing-spot rows on the Photo tab.
- What a photo shows: capture day and time in track time (follows the time setting), and the light: Blue hour (morning or evening), Morning gold, Daylight, Evening gold, After dark — from the sun's height at that moment, the same thresholds the tab uses (gold under 6°, dark under -4°).
- Race Log: "From your viewing spots" on a race page lists photos at that track whose capture time falls between the weekend's first and last day (track time); tapping one copies it in as the race's photo (replacing any photo or clip, same as picking a new one).

## Left to the builder
- Exact EXIF parsing (a small JPEG APP1 reader for DateTimeOriginal, read on the original file; no library).
- The large-view sheet's layout, the dot's look on each style, thumbnail sizes.
- Tests: EXIF reader on sample bytes, light label from time and place, storage add/remove/limit, Race Log weekend filter.
