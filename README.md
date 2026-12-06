# Kerbside

**Which bin goes out tonight? The evening before collection, your BUSY Bar glows in that bin's colour until you press Start to say the bins are out.**

A BUSY Bar app for the kitchen counter or the hallway. Set each bin's colour, how often it goes and one date it was collected; Kerbside works out every collection on the bar, fully offline.

<!-- Demo GIF and screenshots go here after the emulator pass. -->

## What you see

- **On an ordinary day**: the bins of the next collection as little pixel wheelie bins in their own colours, dimmed, and when: "Tomorrow / OUT AT 18:00", "Fri / IN 3 DAYS", "Fri 18 / IN 7 DAYS".
- **On bin night** (from 18:00 the evening before until noon on the day): the whole strip breathes in each bin's colour in turn, the bins rock, and the words take turns: "Tonight / PUT OUT", "PRESS START". A soft two-note chime sounds when bin night starts and every 30 minutes until the bins are out, never from 22:00 to 07:00.
- **After Start**: the bins roll off to the kerb with a little rising "ta-da", and a green tick with "Out / ALL DONE" stays until noon on collection day. Then the next collection shows.
- **Black bins**: black is "off" on an LED, so dark bin colours are lifted to a readable grey.

## The back screen

A status line ("Bins out tonight!", "Next bins in 3 days"), the next five collections with a swatch and the names of the bins, and two lines on what the buttons do right now. A collection moved for a holiday has a `*`.

## Controls

| Button | What it does |
|---|---|
| Start | The bins are out (press again to take it back) |
| Wheel | Look ahead through the next 11 collections (back to today after 20 s) |
| OK | Move the collection on show by a day, for holiday weeks: +1, +2, -1, then back |
| Back | Back to today, then exit |
| Hold OK | Demo only: jump to the next bin night |

## Settings

| Setting | Default |
|---|---|
| Bin 1 to 4: name | Rubbish, Recycling, Garden, Glass |
| Bin 1 to 4: colour | grey, blue, green, purple |
| Bin 1 to 4: collected | every 2 weeks, every 2 weeks, every 4 weeks, not used |
| Bin 1 to 4: date of any one collection | empty (YYYY-MM-DD) |
| Glow from this time, the evening before | 18:00 |
| Chime | on |

A bin is used when it has a repeat and a date. The date can be any collection, past or future: the pattern runs both ways from it. Bins collected on the same day show together. Day-first and month-first dates (11/12/2026) are refused rather than guessed, and the back screen says which setting needs a look.

## Demo mode

With no bin set up, Kerbside runs a demo street, marked DEMO on both screens: rubbish and recycling on alternate weeks and garden every four weeks. Its clock starts three seconds before a two-bin night, so you see the calm view, then the glow and the chime, and can press Start. Hold OK to jump to the next bin night (rubbish alone) and see the alternation. The demo saves nothing.

## How it fits on the bar

- **No network.** Kerbside reads its settings and the bar's clock offset (`GET /api/time`, at launch and every hour, so it follows daylight saving), and draws. Collections are worked out from the rules each time, never stored.
- **Small draws.** The front is at most ten elements: one rectangle for the glow, a 9x13 XPM per bin, and two lines of text with their shadows. Only the elements that changed are sent, one request in flight, and a newer frame replaces a waiting one.
- **Calm by default.** Outside bin night the app redraws once a second, and only when the words change. On bin night the glow steps through ten levels over a 4-second breath at five frames a second, sent only when the level changes.
- **Storage.** `localStorage` holds one small JSON value: the collection marked as out and any holiday moves. It is written only when you press Start or OK.

## Build and test

The app is TypeScript in `src/`, built with `busy-cli`. With [BUSY Bar Emulator](https://github.com/busy-app/busybar-emulator) installed:

```sh
busy-emulator dev --once     # build, install and start it on the emulated BUSY Bar
npm test                     # unit tests, including the whole app on a fake clock (Node 22.6 or later)
npx tsc                      # TypeScript, strict
npm run preview              # draw the front strips to preview.png without a bar (words as boxes)
```

```
src/
  main.ts       entry point: settings, clock offset, input
  api.ts        the BUSY Bar API calls (settings, time, draw, sound)
  app/          app state and controls, the drawer (one request in flight, latest wins)
  core/         pure rules: local days, collection patterns and holiday moves, settings
  views/        front strip, back screen, pixel bins
  sounds/       chime.snd and done.snd, made by tools/make-sounds.py
tests/          node --test
tools/          sound and icon makers, PNG preview
```

## Privacy

Nothing leaves the bar. Kerbside makes no network requests.

## Known limits

- One rule per bin (every 1 to 4 weeks). Seasonal garden bins and irregular council calendars need a holiday move by hand, or a bin turned off for the winter.
- The chime's quiet hours (22:00 to 07:00) are fixed.

## AI usage

<!-- To be written with the author. -->

## License

MIT
