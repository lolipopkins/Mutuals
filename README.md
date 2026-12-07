# Mutuals

A private, free follower manager for one Instagram account, built as an installable iPhone web app.

It reads the official **Export your information** download from Instagram on your device and shows:

- who you follow that doesn't follow you back
- who follows you that you don't follow back
- mutuals, full followers and following lists, pending follow requests
- changes between imports (gained and lost followers, your own follows and unfollows)
- recommended unfollows, chosen by your own preferences: follow-back, how long ago you followed, and your own interactions with each account (likes, comments, story reactions, saves, profile searches, and message counts for chats that can be matched to a username) if you include those in the export. Message text is never stored

It never asks for your Instagram password and never logs in to Instagram. By default it makes no network requests except to load its own files.

Optional: **Profile photos** (off by default, under More) asks [unavatar.io](https://unavatar.io) for one public photo per username, up to its free limit of 25 a day, and keeps loaded photos on the device. **Describe well-known accounts** (also off by default) asks [Wikidata](https://www.wikidata.org) which usernames you follow are listed there and shows the name and description.

## Using it

1. Open the site in Safari on your iPhone and add it to your Home Screen (Share, then Add to Home Screen). Do this first: the Home Screen app keeps its own data.
2. In Instagram: profile, menu, Accounts Center, Your information and permissions, Export your information, Create export, Export to device. Tick **Followers and following** (add **Likes**, **Comments**, **Story interactions** and **Messages** if you want unfollow recommendations), set **Date range** to **All time** and **Format** to **JSON**.
3. Download the ZIP when Instagram emails you and save it to Files.
4. In Mutuals tap **Import export** and pick the ZIP.

The same steps are built into the app, on the first screen and under More, Guide.

## What Instagram does not allow

- **No live connection.** The official Instagram API serves professional accounts only and has no endpoint that lists followers or following. The personal-account Basic Display API was shut down on 4 December 2024.
- **No follow or unfollow from an app.** Mutuals opens the profile in Instagram; you tap the button there. It then asks what you did and records that as a mark until your next import confirms it.
- **No photos, display names, bios or verified badges.** The export contains usernames and dates only.
- **No confirmed account type and no mutual-follower counts.** Mutuals guesses business, creator or fan page from words in the username and marks every guess with a question mark. It never looks accounts up online.

Tools that offer these features do it with your password or session cookie, which Instagram warns against.

## How it is built

No build step, no dependencies, no backend.

| File | Purpose |
| --- | --- |
| `index.html`, `css/app.css` | Shell and styles, light and dark |
| `js/app.js` | Views, review queue, import flow, history |
| `js/parse.js` | Reads the export's JSON and HTML shapes |
| `js/zip.js` | Reads only the needed entries from the ZIP, including ZIP64 |
| `js/store.js` | IndexedDB storage on the device |
| `js/guess.js` | Account-type guess from the username alone |
| `js/photos.js` | Optional profile photos via unavatar.io, off by default |
| `js/known.js` | Optional names and descriptions for well-known accounts from Wikidata, off by default |
| `js/guide.js` | Built-in help text |
| `sw.js`, `manifest.webmanifest` | Offline use and Home Screen install |

A Content Security Policy restricts the page to its own origin.

Export shapes handled: `followers_N.json` (bare array, username in `value`), `following.json` (`relationships_following`, username in `title` or `value`), `label_values` records, split files, and the HTML export.

## Tests

`tests/` holds Playwright scripts that generate realistic exports and check the app end to end in Chromium at iPhone sizes: list accuracy against ground truth, a 35,000-follower account, change tracking, the review flow, backup and restore, offline use, and layout.

```
python3 tests/make_data.py tests/data
python3 tests/t2_accuracy.py
python3 tests/t3_flows.py
python3 tests/t4_edges.py
python3 tests/t5_guess.py
python3 tests/t6_photos.py
python3 tests/t7_recs.py
python3 tests/t8_known.py
```

They were not run on a physical iPhone or in WebKit. Opening the Instagram app from a link, haptics and the Files picker behave as iOS decides; if the app link doesn't open Instagram, switch **Open profiles in** to Browser under More.

## Hosting

Any static host works. This copy is served by GitHub Pages at no cost.

Mutuals is a personal tool and is not affiliated with Instagram or Meta.
