# Routine alerts

Cloud routines add an entry here when they cannot do their job (a tool crashes, a push fails, a source changed shape), and they also send the owner one short phone notification. **At the start of every session in this repo, read this file and fix every OPEN entry** (find the cause, fix it, run `node tools/validate.js`, push), then move the entry to RESOLVED with a line saying what was done. The other routines never edit tool files themselves; they only append here.

A push that changes this file starts the Claude routine "Repair", which works on the OPEN entries (docs/automation-and-games.md, "Repairs without the owner"). What it may not or could not fix it moves to NEEDS OWNER with a line saying why. Look there too, and move those entries to RESOLVED once they are dealt with.

Entry format (newest first, under OPEN):
`- 2026-11-27T12:23Z | <routine name> | <command or step that failed> | <the exact error line> | <what it did instead>`

## OPEN


## NEEDS OWNER

## RESOLVED

- 2026-12-28T15:47Z | Second drill of the Repair routine (set up by a session with the owner; harmless, a different sentence from the first drill, so treat it as a new problem) | reading docs/automation-and-games.md, "Automation that needs no computer" | it still says `race-weekend.yml` runs "every 30 min Thu-Mon" | Fixed by the Repair routine 2026-12-28T15:50Z: the phrase now gives the Cloudflare timer's times, with GitHub's own 30 min schedule as backup (commit c2ac6fc). The gate said ok. https://tracksidepass.com/ answered 200 three minutes after the push (home page only; the change was to a note, so nothing on the site changed). Left alone, outside this entry: "Automatic results and standings for the feed series" may still say every 30 minutes, as the first drill noted.
- 2026-12-28T15:37Z | First drill of the Repair routine (set up by a session with the owner; harmless, nothing on the site is broken) | reading docs/automation-and-games.md, the "GitHub Actions" paragraph | it still says `race-weekend.yml` runs "every 30 min Thu-Mon"; the table in CLAUDE.md has the true times | Fixed by the Repair routine 2026-12-28T15:41Z: the "GitHub Actions" paragraph now gives the Cloudflare timer's times, with GitHub's own 30 min schedule as backup (commit f6b553e). The gate said ok. tracksidepass.com was not checked: this environment may not open it. Left alone, outside this entry: two other sentences in the same doc still say every 30 minutes ("Automation that needs no computer" and "Automatic results and standings for the feed series").
- 2026-11-27T12:23Z | What to watch dispatcher | `node tools/due_updates.js` | `TypeError: Cannot read properties of undefined (reading 'events')` | Fixed the same day: the new `data/news.js` was being read as a track file; `news.js` added to every tool's list of non-track files (commit dad947f).
- 2026-11-28 | What to watch dispatcher | `due_updates.js` flagged sebring 2026-12-02 s:"nascar" (two entries) | the `/NASCAR/i` match hit the HSR session names "... - HSR NASCAR Classic" | Fixed: renamed those HSR sessions in `data/sebring.js` to "HSR Stock Car Classic", like the O'Reilly/Trucks support series avoid the word NASCAR.
