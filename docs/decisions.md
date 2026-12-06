# Decisions

Calls made during the build, newest last. Add a line for every call (next free D number).

## Concept (2026-12-06)

- **D1. Kerbside** is the gap panel's second pick (Smart Home category): which bin goes out tonight, with the bar glowing in that bin's colour the evening before collection. App id `io.github.shjmy.kerbside`, `api_version` 27.14.0 (firmware 1.3.1 and up), MIT license. Fully offline: no network calls beyond the bar's own API.
- **D2. One rule per bin: a repeat and one known date.** Four slots, each with a name, a colour, "every 1 to 4 weeks" (or not used) and the date of any one collection, typed as YYYY-MM-DD (the settings page has no date picker). The pattern runs both ways from that date, so last week's or next week's date both work. Day-first and month-first dates are refused rather than guessed. This covers weekly, fortnightly alternating and 4-weekly collections, which is most councils; seasonal garden bins and odd calendars are out of scope.
- **D3. Bin night** runs from the reminder time (default 18:00) the evening before until noon on collection day. After noon the next collection counts. On the morning itself the words say "Today" instead of "Tonight".
- **D4. Local time** is the bar's clock plus the UTC offset from `GET /api/time`, read at launch and every hour (daylight saving). Days are whole local days since 1970, so the rules are integer arithmetic and easy to test.
- **D5. Holiday weeks**: OK moves the collection on show by +1, +2, -1 days or back (in turn). The move is kept per original date in `localStorage` and moves every bin of that day together; moves more than a week old are dropped on the next save.

## Screens and controls

- **D6. Front**: the bins of the next collection as pixel wheelie bins in their own colours on the left, two lines of words on the right (when, and a second line). Calm days are dimmed. On bin night the whole strip breathes (4 s) in each bin's colour in turn, the bins rock, and line 2 takes turns between "PUT OUT" and "PRESS START". White words get a 1 px dark shadow over the glow.
- **D7. Black bins**: black is "off" on an LED, so dark colours are lifted towards a mid grey (`ledColor`). The back's swatches use each colour's brightness.
- **D8. START** says the bins are out: they roll off to the right, a short "ta-da" plays, and a green tick with "Out / ALL DONE" stays until noon. START again takes it back ("NOT OUT"). Before bin night START only says "NOT YET".
- **D9. Wheel** looks ahead through the next 11 collections; it returns to now after 20 s or with BACK. BACK on the now view exits.
- **D10. Back screen**: a status line, the next five collections (date, a swatch per bin, names; a moved one has a `*`), and two hint lines that follow the state.

## Sound

- **D11. Our own synthesis** (`tools/make-sounds.py`): a soft falling two-note bell for bin time, a rising pair for "out". Raw 16-bit mono PCM at 44100 Hz. The chime sounds when bin night starts and every 30 minutes until the bins are out, never from 22:00 to 07:00 (the glow still shows). A setting turns sound off.

## Demo

- **D12. Demo street with zero setup**: with no bin set up (and no mistakes in the settings), the app runs a street with rubbish and recycling on alternate weeks and garden every 4 weeks. Its clock starts 3 s before a two-bin bin night (recycling and garden), so a judge sees the calm view, then the glow and the chime, and can press START. Hold OK jumps to the next bin night (rubbish alone), which shows the alternation. The demo saves nothing, and "DEMO" takes turns on line 2 and heads the back's hints.
