# Space Shuttle explorer: specification

A reusable brief taken from building the Space Station explorer for Luca. Give it to Claude at the start of the new project, along with a CLAUDE.md built from the "Project rules" section.

## 1. What it is

An interactive 3D Space Shuttle for a four-year-old, opened from a link in a browser on an iPhone, iPad or laptop. It's hosted free on Vercel from a GitHub repository. A parent reads it with the child, and the page can read itself aloud.

Success means a four-year-old can open it, tap one big button, watch the shuttle launch, then poke around the shuttle on their own without getting stuck, lost or scared.

## 2. Audience rules

- UK English. Short, concrete sentences a four-year-old can follow when read aloud. One idea per sentence.
- Give the formal name first, then the nickname: "The Shuttle Remote Manipulator System. Everyone calls it the Canadarm."
- Every fact must be true. No invented numbers, dates or people. If a fact can't be checked, leave it out.
- No photographs of real, identifiable people. Astronauts, if shown, are simple figures with a surname and a flag badge.
- Any generated picture or film of a realistic person is checked and approved by the parent before it ships, then noted in CLAUDE.md so it isn't flagged again.
- Credit every outside picture where it's shown, and keep to sources that allow non-commercial reuse.

### Shuttle-specific content decisions (settle these first)

- **Tense.** The shuttle flew from 1981 to 2011 and is retired. Write in the past tense ("The shuttle carried astronauts into space") and say where each orbiter is now.
- **Challenger and Columbia.** Two orbiters and their crews were lost. Decide with the parent before writing anything: leave them out, mention them gently, or name them only in a "the five shuttles" list. Don't let Claude decide this.
- **Which orbiter.** Pick one to be "our shuttle" (for example Discovery, which flew the most missions) and keep the name consistent.
- **Where they are now.** Discovery: Smithsonian Udvar-Hazy Center, Virginia. Atlantis: Kennedy Space Center Visitor Complex, Florida. Endeavour: California Science Center, Los Angeles. Enterprise (a test orbiter that never went to space): Intrepid Museum, New York. Recheck before shipping.

### Parts to label (formal name first)

The orbiter, external tank, solid rocket boosters, main engines, orbital manoeuvring system pods, payload bay and its doors, Canadarm (Shuttle Remote Manipulator System), flight deck, middeck, airlock, heat-shield tiles, wings and tail, landing gear, drag chute.

## 3. Structure of the page

The same shape as the station worked well:

1. **Start screen.** A black screen with one big Start button in the middle. Nothing heavy loads behind it. This exists because iPhones only allow sound after a tap.
2. **Launch film.** Plays with sound after Start. Skip button. If the film can't load (offline, missing file, blocked autoplay), go straight to the welcome sign. Never leave a blank or stuck screen.
3. **Welcome sign.** "Welcome Luca", then the 3D shuttle.
4. **The 3D shuttle.** Turn with a finger or mouse; pinch or scroll to zoom. Names on the parts. Tap a name or dot to open its card.
5. **Card.** Formal name, nickname, two or three short sentences, and buttons: green next, blue read to me, red back. The card can be folded away.
6. **Tour.** The green button steps through the parts in a set order.
7. **Inside view.** Flight deck and middeck, as 3D rooms or real 360° photographs if a free, credited source exists.
8. **Activities** (one at a time, each its own section and tests). Ideas: open the payload bay doors and use the Canadarm to lift out a satellite; finding game ("Can you find the main engines?"); countdown and launch, with the boosters falling away; landing on the runway with the drag chute.
9. **Sticker book.** A sticker for each thing done, with a short "New sticker!" line that wraps on narrow screens.
10. **Earth and sky.** A realistic Earth below and a real star map behind, if the shuttle is shown in orbit.

## 4. Controls

- **Buttons:** next is green, read to me is blue, back is red. Big enough for a small finger (at least 44 px).
- **Keys** (for a laptop, where children mash the keyboard): Space presses the green button, Return goes back, V (or the Windows key) reads the card aloud. Only the first press in a flurry counts (presses less than 800 ms apart are ignored, timed with the key event's own timestamp). Ten seconds of mashing shows a red warning.
- **Taps:** a tap on or near a dot opens the nearest part. A name may partly cover a dot but never hide it completely.

## 5. Layout lessons (the hardest part last time)

- Test at all of these sizes from the start: 390x844 (phone), 320x568 (small phone), 844x390 and 667x375 (phone sideways), 568x320 (small phone sideways), 1280x800 (laptop).
- Nothing may sit on top of anything else: names, dots, the card, the buttons, the header and the credit line.
- The tidiest fix was a layout search: for each screen size and card, try layouts from cheapest to most costly (normal; slightly smaller buttons; on a sideways phone, a compact card at the side; smaller card text; a shorter header; finally hide the header while the card is open) and keep the first where nothing overlaps. Remember the result, and only search again when the size, card or view changes.
- Frame the model in the space left over, not the whole screen.
- Names on the model take turns: show the most important ones that fit, hide the rest, and keep a name in place while it still fits so labels don't jump about while zooming.

## 6. Graceful failure

Every one of these must still give a working page:

- no network, or a slow 3G connection;
- no WebGL (show a simple message, not a blank page);
- no speech;
- no motion sensors, or a refused permission;
- any single picture, film or model missing.

## 7. Memory and speed (the iPhone blank-page problem)

The station page went blank on an iPhone more than once. The likely cause is graphics memory.

- Phones: keep all textures together to about 32 MB of graphics memory. Use 2048x1024 maps, never 4096.
- Big pictures (4096 wide) only for computers with no touch screen, a large screen and, where the browser reports it, at least 8 GB of memory. iPads count as phones.
- Load nothing heavy until the film has finished. Then load one picture at a time.
- Slim the 3D model at build time (prune, dedupe, weld, simplify, Draco compression, textures resized to 1024 and saved as WebP).
- Let go of each picture's ordinary-memory copy once it's on the graphics card. If the 3D context is lost, reload the page.

## 8. How it's built

- No framework. One HTML page (HTML, CSS and one script), plus extra script files inserted into it at build time.
- three.js r128 for the 3D, copied from `node_modules`.
- `build.mjs` writes the finished site into `public/`: it patches the page, copies libraries, downloads the 3D model and slims it, fetches and resizes pictures, and copies `media/`.
- `patch.mjs` inserts the extra scripts and makes small string edits. Each edit must match exactly once, or the build fails.
- New features go in a new section of an extra script, so the original page stays readable.
- `media/` holds files committed to the repo (the film, its poster, star map). Big downloads that can be refetched are fetched at build time instead.

### Sources (check each licence before use)

- 3D model: NASA 3D Resources on GitHub (`nasa/NASA-3D-Resources`). Check which shuttle models exist and their size.
- Earth: NASA Blue Marble and Black Marble (night lights). Pack clouds, sea and city lights into one mask picture to save memory.
- Stars: ESA Gaia sky map, CC BY-SA 3.0 IGO. Credit "ESA/Gaia/DPAC, CC BY-SA 3.0 IGO, changed", link the licence, include a licence file, and share changed versions under the same licence.
- Launch film: made by the parent (for example in Runway), encoded small for phones:

```
ffmpeg -i in.mp4 -map_metadata -1 -c:v libx264 -preset slow -crf 24 -profile:v high -level 4.0 -pix_fmt yuv420p -maxrate 2M -bufsize 4M -g 96 -keyint_min 96 -c:a aac -b:a 112k -ac 2 -movflags +faststart media/launch.mp4
```

### Cloud environment

Claude's sandbox blocks most hosts. Allow the ones the build needs up front (NASA, ESA, GitHub raw, the film host). Don't spoof user agents to get past a refusal; find another source.

## 9. Testing

An automated suite in `tests/` that opens the built page in headless Chromium (Playwright) and walks it the way the child does. Build it at the start, not the end.

- `npm test` runs everything (about 15 minutes); `npm test -- --quick` runs the main paths at phone size in a couple of minutes; `--only <word>` runs matching tests; `--shots` keeps screenshots.
- A small test server serves `public/` and can make any file go missing, hang, stall part way or drop the connection.
- One line is added to a copy of `index.html` as it's served, so tests can read the page's state. The shipped page is never changed.
- Files: `smoke`, `keys`, `film`, `arm` (or each activity), `labels`, `earth`, `degrade`, `sizes`.
- Ends with a table: PASS, FAIL, FLAKY (passed on retry), XFAIL (marked `todo`, still being built).
- Playwright stays out of `package.json`, so Vercel's builds stay small.
- Checks that paid off: nothing overlaps at every size; every dot and name opens the right card; first-tap success in the finding game; the film's failure modes; key flurries and mashing; graphics memory over repeated game rounds.
- It can't check real devices, real sound and speech, motion sensors, or the iPhone's memory limit. Those are checked by hand on a phone.

## 10. Way of working

- Three agents in `.claude/agents/`: a **builder** (makes one change on the branch), a **tester** (runs the suite, then checks the change by hand with screenshots at phone and laptop sizes, and adds tests), and a **reviewer** (reads the diff against the rules: facts, credits, memory, degrading, colours and keys).
- Order: builder, then tester, then reviewer, then fix and repeat until clean.
- Work on a branch. Vercel builds a preview for every push. The parent looks at the preview on a real phone. Merge to `main` (the live site) only when the parent says so.
- Commit work in progress on the branch so nothing is lost when a session ends.
- Set the page `<title>` to the name you want in shared links (for example "Space Shuttle") on day one.

## 11. Project rules (copy into the new CLAUDE.md)

- UK English. Short, concrete sentences a four-year-old can follow when read aloud.
- Formal name first, then the nickname.
- Facts must be true; the shuttle is retired, so use the past tense.
- No photographs of real, identifiable people. Check any new photograph or realistic person before use.
- Credit outside material where it's shown; non-commercial reuse only.
- Buttons: next is green, read to me is blue, back is red.
- Keys: Space is the green button, Return is back, V or the Windows key reads the card. Only the first press of a flurry counts; ten seconds of mashing shows the red warning.
- Everything degrades gracefully: no network, no WebGL, no motion sensors, a refused permission.
- Careful with memory on iPhones: small textures, nothing heavy at start-up.
- Add a test for each new behaviour.
- Merge to `main` only when the parent says so.

## 12. Known gaps to watch from day one

- Test on a real iPhone early and often; the computer tests can't see its memory limit.
- Motion sensors and compass features have never been tried on a real device.
- Long card text breaks small sideways screens first. Write short cards.
