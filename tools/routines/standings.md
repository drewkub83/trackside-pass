# Standings refresh
Instructions of the Claude cloud routine "Trackside Pass: Sunday standings refresh". Its own prompt only runs the check below and opens this file when something is due. Read `tools/routines/common.md` first.

`node tools/due_standings.js` lists the series no script writes that finished a race since their table was last looked at: {s, name, races, asOf}. Work on those only; every other table is written by a script. Read the header comment of data/standings.js for the shape, and print only the entry you change.

1. For each due series use motorsport.com (standings pages such as motorsport.com/imsa/standings/, and race reports) and the series' own site (f1academy.com/Racing-Series/Standings/Driver, gt4-america.com/standings, tcamerica.us/standings, porschecarreracup.us), then search results that quote imsa.com, racer.com or sportscar365.com. Cross-check the leader's and top-3 points between two sources, never use Wikipedia for standings, never use live timing (IMSA/Alkamel carries a no-redistribution notice). If a table cannot be verified, leave that series unchanged and say so. Set `asOf` to the race it is current after (follow the shape of the existing entries).
2. In data/champs.js set DATA_UPDATED to today (YYYY-MM-DD).
3. Run `node tools/due_standings.js --done <id> ...` for every series you refreshed or found already current. A table that is not published or cannot be verified is NOT marked: leave it unchanged, the next run tries again.
4. Commit data/standings.js, data/champs.js and tools/standings_checks.json: "Standings: <series> after <event> (recurring routine)".

Final answer: one line per series: refreshed (after which race) / already current / could not verify (why).
