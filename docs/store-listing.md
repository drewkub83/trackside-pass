# Store listing text (App Store and Google Play; rewritten Dec 7 2026 for the public launch)

Both stores: **Name** Trackside Pass. **Category** Sports. **Support URL** https://tracksidepass.com/support/ (no beta or Android wording: App Review reads it)  **Marketing site** leave empty until /welcome/ drops its beta buttons  **Privacy policy** https://tracksidepass.com/privacy.html  **Support email** privacy@tracksidepass.com (a Cloudflare Email Routing address; test it).

## App Store (Apple)
- **Subtitle (30):** Race day maps and live card
- **Promotional text (170, editable any time):** Your race weekend in your pocket: maps and walking directions for 100+ tracks, every session in your time, a live lock screen card, and Pick your podium.
- **Keywords (100, comma separated, no spaces; no series names: Apple rejects other owners' trademarks here):** race,racing,motorsport,track map,schedule,paddock,grandstand,circuit,raceway,speedway,podium
- **Proposed for 1.1 (Dec 20 2026, owner to approve and paste into App Store Connect):** Subtitle (28) `Race weekend maps & schedule`. Keywords (98) `racing,motorsport,track,circuit,speedway,raceway,grandstand,paddock,walking,directions,pit,lap,fan`. Reasons: Apple indexes the name and subtitle already, so race/weekend/map/schedule are left out of the keyword field (no repeats, singular forms only, no spaces); "track" stays because Apple reads "Trackside" as one word; podium/picks dropped (the game is a reason to stay, not what a new user searches for); still no series or track names (trademarks, rejected before). Check in App Store Connect > Analytics > Sources after 2-3 weeks which search terms bring installs, and swap the weakest words.
- **What's new (first release):** First public release. Maps and walking directions for 100+ tracks, a Race Day hub, the Watch screen, Pick your podium, your Passport and Race Log, and a lock screen card that appears by itself at the track.
- **App Review notes:** "Trackside Pass is a race-weekend companion. No login is needed to review it. 'Always' location is used only to notice arrival at a race track (a circle round each track, checked by iOS on the phone) and show the session Live Activity on the lock screen; the phone's position is not sent to our server, only the name of the track and a push token. The app shows our website in a native shell and adds native features: Live Activities and push updates, geofenced arrival, the native photo/video picker and video export for the Race Log cards, notifications, share sheet and the broadcaster-app launcher."
- **Age rating:** answer the questionnaire honestly: no objectionable content, no gambling (Pick your podium is free, no prizes, no money). **Price:** free.
- **App Privacy answers (match `ios/App/App/PrivacyInfo.xcprivacy`):** Contact info (email, name), Identifiers (user ID, device ID), User content (photos or videos: profile picture; gameplay content; other user content), Usage data (product interaction), **Coarse location (the track a phone is at; linked to the account when signed in, because check-ins sync; app functionality)**, as the manifest already says. No tracking.

## Full description (App Store max 4000, Google Play max 4000)
Trackside Pass is the race-weekend companion for fans who go to the track. Open it at the circuit and see what is on next, find your way around, and keep playing between races.

RACE DAY HUB
One page for the whole weekend: the session on track now, what is next, the weather and whether rain is on the way, results as they are published, what to watch, and quick buttons to the nearest restroom or food stand. Off the track, the hub counts down to the next event.

LOCK SCREEN CARD (iPhone)
Arrive at the circuit and the session on track appears on your lock screen by itself, with a countdown to the next one, and disappears when the racing is over. No need to open the app. Choose "Always" location to let your phone notice the arrival, or mark a weekend "I'm going".

MAPS AND WALKING DIRECTIONS
Maps of more than 100 tracks with gates, grandstands, parking, restrooms, food, first aid and best viewing spots. Ask for directions and the route follows real paths and crosses the circuit only at bridges and tunnels, with a walking time and notes on steep hills.

WORKS WITH POOR SIGNAL
The app and every track map are saved on your phone, so it keeps working when the network does not.

EVERY SESSION, IN YOUR TIME
Practice, qualifying and races for each weekend, including the support series, in track time or your own. Star the sessions you care about and get an alert before each one.

WATCH
Not at the track? The Watch screen lists what you can really watch in the next week: free YouTube streams and, in the US, the TV broadcaster that carries each session.

PICK YOUR PODIUM
A free prediction game: call the top three before each race and score points against the official result, with more for long shots and for picking early. Add friends and compete on a leaderboard. No prizes, no money.

PASSPORT AND RACE LOG
Collect a stamp for every track you visit and badges for what you have seen. Keep a log of the races you went to with photos and video, and make a share card for each one. At the end of the year, make a season story card set and a season video.

SERIES
IMSA, IndyCar, Formula 1, MotoGP, NASCAR, the FIA World Endurance Championship, GT World Challenge in Europe, America, Asia and Australia, and the support series that race alongside them, with more added each season.

PRIVACY
No account is needed to use the app. An account only adds friends, leaderboards and syncing, and you can delete it in Settings. Your exact position stays on your phone. Anonymous usage counts help improve the app and can be switched off in Settings.

Trackside Pass is an independent fan project. It is not affiliated with or endorsed by any racing series, team or track. Series and track names belong to their owners.

## Google Play extras
- **Short description (80):** Race-day maps, walking directions, schedules and a Race Day hub for fans.
- **Full description for Google Play (Dec 20 2026):** the text above without the iPhone-only LOCK SCREEN CARD section, ready to paste:

```
Trackside Pass is the race-weekend companion for fans who go to the track. Open it at the circuit and see what is on next, find your way around, and keep playing between races.

RACE DAY HUB
One page for the whole weekend: the session on track now, what is next, the weather and whether rain is on the way, results as they are published, what to watch, and quick buttons to the nearest restroom or food stand. Off the track, the hub counts down to the next event.

MAPS AND WALKING DIRECTIONS
Maps of more than 100 tracks with gates, grandstands, parking, restrooms, food, first aid and best viewing spots. Ask for directions and the route follows real paths and crosses the circuit only at bridges and tunnels, with a walking time and notes on steep hills.

WORKS WITH POOR SIGNAL
The app and every track map are saved on your phone, so it keeps working when the network does not.

EVERY SESSION, IN YOUR TIME
Practice, qualifying and races for each weekend, including the support series, in track time or your own. Star the sessions you care about and get an alert before each one.

WATCH
Not at the track? The Watch screen lists what you can really watch in the next week: free YouTube streams and, in the US, the TV broadcaster that carries each session.

PICK YOUR PODIUM
A free prediction game: call the top three before each race and score points against the official result, with more for long shots and for picking early. Add friends and compete on a leaderboard. No prizes, no money.

PASSPORT AND RACE LOG
Collect a stamp for every track you visit and badges for what you have seen. Keep a log of the races you went to with photos and video, and make a share card for each one. At the end of the year, make a season story card set and a season video.

SERIES
IMSA, IndyCar, Formula 1, MotoGP, NASCAR, the FIA World Endurance Championship, GT World Challenge in Europe, America, Asia and Australia, and the support series that race alongside them, with more added each season.

PRIVACY
No account is needed to use the app. An account only adds friends, leaderboards and syncing, and you can delete it in Settings. Your exact position stays on your phone. Anonymous usage counts help improve the app and can be switched off in Settings.

Trackside Pass is an independent fan project. It is not affiliated with or endorsed by any racing series, team or track. Series and track names belong to their owners.
```
- **Graphics:** in ~/Downloads/play-store-assets/ (app icon 512, feature graphic 1024x500, phone screenshots 1080x2160). Screenshots re-made Dec 7 2026 from docs/store-screenshots (padded at the sides to Google Play's 2:1 limit; the old set is in play-store-assets/old).

## Screenshots (1.1 set, Dec 23 2026, the new look)
In `docs/store-screenshots` (6.9 inch, 1320x2868) and `docs/store-screenshots-6.3` (1206x2622); the owner's copies, with a Google Play set (1296x2592), are in ~/Downloads/store-screenshots-1.1. Made with `tools/store_shots.mjs` (how to run it: its header) in a desktop browser, not on a phone.
1 Home, 2 Race Day hub, 3 Walking directions, 4 Pick your podium, 5 Watch, 6 Photo tab, 7 Passport. Night: 1, 3, 5. Day: 2, 4, 6, 7. Still missing: the lock screen card (needs a real phone screenshot).
**Which set goes where** (Apple's size page, read Dec 24 2026): the required iPhone slot is "iPhone with Dynamic Island (medium display)", 1206x2622, so upload `iPhone 6.3`. `iPhone 6.9` (1320x2868) only fits the optional "large display" slot; the medium one refuses it.
iPhone Duo set (Dec 24 2026, optional until April 2027): `iPhone Duo outer` (1398x2034) and `iPhone Duo inner` (2853x2007) in the same Downloads folder, seven each, taken in the iPhone Duo simulator with the app's own screens; the inner set has the full map as 3 instead of directions.

## What's new in 1.1 (App Store, ready to paste)
```
A new look, by day and by night. Every screen now takes its color from the series and shows the track you are heading to. The map follows the sun, and glows after dark.

Also new:
- See how far you walk at the track, from Apple Health. The numbers stay on your phone.
- Sign in with Apple.
- Season videos now keep the sound of your clips.
- Been to a race already? Check in with a photo or video you took there.
- Weekend recaps once the racing is over.
- A Photo tab with golden hour and the best spots for the light. Turn it on in Settings.
```

## What's new in 1.2 (App Store, DRAFT, do not paste yet)
On hold (owner, Dec 31 2026): 1.2 goes out when the garage opens to everyone. Rewrite this then, with the garage first, and submit after it is open so the reviewer can see it.
```
Inviting a friend or sharing a weekend recap now looks the way it should, with the Trackside Pass icon at the top.

Also better:
- Race and season videos: once your video is made, Share is the one button for it.
- Our Instagram and Facebook pages are at the bottom of Settings.
```
Only the icon needs the new build; the other two reached every version through the website. Screenshots, description, keywords, privacy answers and review notes stay as they are.

## Build 15 (walking at the track): extra text for App Store Connect
Add to the description: "See how far you walk at the track. Turn it on and the app reads your steps, distance and floors from Apple Health (Apple Watch included), only for the time you are at a race track. The numbers stay on your phone."
Add to the review notes: "Apple Health (read only: steps, walking distance, flights climbed) is used for the optional Walking at the track feature: Profile/Passport > My races > 'Turn on'. It counts only time at a race track, detected with region monitoring, or hours the user types. Nothing is written to Health, and Health data never leaves the device. To try it without being at a track: Passport > My races, turn it on, 'Add a race I went to', open it and enter hours under 'Add or fix hours'."
