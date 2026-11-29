# Space Shuttle explorer

An interactive 3D Space Shuttle for Luca, aged four. It opens from a link in a browser on an iPhone, iPad or laptop, and is hosted on Vercel from this repository. A parent reads it with the child, and the page can read itself aloud.

Success means Luca can open it, tap one big button, watch the shuttle launch, then poke around the shuttle on his own without getting stuck, lost or scared.

The full brief is in `docs/space-shuttle-spec.md`. How the builder, tester and reviewer agents work together is in `docs/how-the-agents-work.md`. Read the brief before starting any new feature.

## Project rules

- UK English. Short, concrete sentences a four-year-old can follow when read aloud. One idea per sentence.
- Formal name first, then the nickname: "The Shuttle Remote Manipulator System. Everyone calls it the Canadarm."
- Facts must be true. No invented numbers, dates or people. If a fact can't be checked, leave it out.
- The shuttle flew from 1981 to 2011 and is retired, so use the past tense, and say where each orbiter is now.
- No photographs of real, identifiable people. Astronauts, if shown, are simple figures with a surname and a flag badge. Any generated picture or film of a realistic person is approved by the parent before it ships, then listed under "Approved material" below.
- Credit outside material where it's shown. Use only sources that allow non-commercial reuse.
- Buttons: next is green, read to me is blue, back is red. At least 44 px.
- Keys: Space is the green button, Return is back, V or the Windows key reads the card. Only the first press of a flurry counts (presses under 800 ms apart are ignored, timed with the key event's own timestamp). Ten seconds of mashing shows the red warning.
- Everything degrades gracefully: no network or slow 3G, no WebGL (show a simple message), no speech, no motion sensors, a refused permission, any single picture, film or model missing. Never leave a blank or stuck screen.
- Careful with memory on iPhones: about 32 MB of textures in total, 2048x1024 maps at most, nothing heavy until the film has finished, then one picture at a time. iPads count as phones.
- Nothing overlaps anything else at any of the test sizes.
- Add a test for each new behaviour.
- Work on a branch. Merge to `main` (the live site) only when the parent says so. Never force-push.
- Commit work in progress on the branch so nothing is lost when a session ends.

## Content decisions

These belong to the parent. Don't settle them yourself; ask.

- Our shuttle: Discovery. Use this name consistently. Mike Mullane's first flight, STS-41-D in 1984, was on Discovery; check against NASA before putting it on a card.
- Challenger and Columbia: name them only in a "the five shuttles" list (Columbia, Challenger, Discovery, Atlantis, Endeavour, the five that went to space). Don't describe how they were lost. Enterprise never went to space, so describe it separately, not as a sixth.
- Where the orbiters are now (recheck before shipping): Discovery at the Smithsonian Udvar-Hazy Center, Virginia. Atlantis at the Kennedy Space Center Visitor Complex, Florida. Endeavour at the California Science Center, Los Angeles. Enterprise, a test orbiter that never went to space, at the Intrepid Museum, New York.

## Approved material

Nothing yet.

## How the build works

- No framework. One HTML page (HTML, CSS and one script), plus extra script files inserted at build time.
- three.js r128 for the 3D, copied from `node_modules`.
- `build.mjs` writes the finished site into `public/`: patches the page, copies libraries, downloads and slims the 3D model, fetches and resizes pictures, copies `media/`.
- `patch.mjs` inserts the extra scripts and makes small string edits. Each edit must match exactly once, or the build fails.
- New features go in a new section of an extra script, so the original page stays readable.
- `media/` holds files committed to the repo (the film, its poster, the star map). Big downloads that can be refetched are fetched at build time.
- Don't spoof user agents to get past a refused download; find another source.

## Testing

- `tests/` holds a Playwright suite that opens the built page in headless Chromium and walks it the way the child does.
- `npm test` runs everything; `npm test -- --quick` runs the main paths at phone size; `--only <word>` runs matching tests; `--shots` keeps screenshots.
- Sizes: 390x844, 320x568, 844x390, 667x375, 568x320, 1280x800.
- The suite ends with a table of PASS, FAIL, FLAKY and XFAIL (marked `todo`).
- Playwright stays out of `package.json`, so Vercel's builds stay small.
- The suite can't check real devices, real sound and speech, motion sensors or the iPhone's memory limit. Those are checked by hand on a phone.
