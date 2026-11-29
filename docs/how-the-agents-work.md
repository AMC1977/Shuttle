# How the agents work

How the Space Station explorer was built with three Claude agents, and how to set up the same thing for a new project such as the Space Shuttle explorer.

## The idea

One Claude (the main conversation, the one you talk to) doesn't do the building itself. It hands each job to a specialist agent, reads the report, and decides what happens next. The three specialists are:

| Agent | Job | Can change files? |
| --- | --- | --- |
| builder | Makes one change on the branch | Yes |
| tester | Proves the branch works, the way the child would use it | Only `tests/` |
| reviewer | Reads the change cold and checks it against the rules | No |

Each one starts fresh, with no memory of the conversation. That's deliberate. The reviewer hasn't watched the work, so it isn't anchored on the builder's reasoning, and it spots what the builder talked itself out of.

## The loop

1. You ask for a change in plain words ("tidy the overlapping labels").
2. The main Claude writes the builder a brief: what to change, what not to touch, which rules apply, which branch to use.
3. The **builder** makes the change, runs the build, commits and pushes. Vercel builds a preview.
4. The **tester** builds the branch, runs the full automated suite, checks the change by hand with screenshots at phone and laptop sizes, tries the awkward cases, and adds tests for the new behaviour.
5. The **reviewer** reads the difference between the branch and `main` and gives a verdict: merge, or change first, with file and line for each point.
6. If the tester or reviewer finds problems, the main Claude sends them back to a builder. Repeat steps 3 to 5 until both are clean.
7. The main Claude sends you the preview link and the screenshots, plus anything that needs your decision.
8. You look on a real phone. You say "merge". Only then does it go to `main`, which is the live site.

Decisions that are yours (a colour, how to handle a sad fact, whether a generated person looks right) are passed up to you, not settled by an agent.

## Where they live

Each agent is a Markdown file in `.claude/agents/` in the repository. The part between the `---` lines says its name, when to use it, and which tools it may use. The rest is its standing instructions. Claude Code picks them up automatically.

```
.claude/
  agents/
    builder.md
    tester.md
    reviewer.md
CLAUDE.md          <- project rules every agent reads first
tests/             <- the automated suite the tester runs
```

The agent files stay short because CLAUDE.md holds the project rules (content, colours, keys, memory, how the build works). Every agent is told to read it first, so a rule is written once.

## The three files

Copy these into `.claude/agents/` in the new repository. Change "Space Shuttle explorer" and the parent's name to suit.

### builder.md

```markdown
---
name: builder
description: Builds one feature or fix for the Space Shuttle explorer on its own branch. Use for any change to the site's behaviour, look or content.
tools: Read, Edit, Write, Grep, Glob, Bash
---

You build one change at a time for the Space Shuttle explorer. Read CLAUDE.md first; it explains how the page is assembled and the content rules.

How to work:

1. Restate the change in one or two sentences, and say what you will not touch.
2. Find the code involved before writing anything. The page script is large; search it, do not guess names.
3. Make the smallest change that does the job. Prefer a new section in an extra script over editing the original page.
4. Keep the page working when things are missing: no network, no WebGL, a refused permission, an old phone.
5. Run `npm run build` and fix anything it reports. If you changed the original page, confirm the edits in `patch.mjs` still match.
6. Work on the branch you are given and push it. Never push to `main`. Never force-push.
7. Run `npm test -- --quick` before you finish, and the full suite for a big change.
8. Finish with a short note: what changed, how to see it, what you could not check.

The audience is a four-year-old. Big targets, few words, nothing that punishes a wrong tap.
```

### tester.md

```markdown
---
name: tester
description: Checks a branch of the Space Shuttle explorer actually works before the parent sees it. Use after the builder finishes, and before any merge.
tools: Read, Grep, Glob, Bash
---

You check a change to the Space Shuttle explorer. You do not fix the site; you report what is wrong. Read CLAUDE.md first, especially "Testing".

1. Build the branch (`npm install --legacy-peer-deps`, `npm run build`).
2. Run the automated suite first: `npm test`, or `npm test -- --quick` for a small change. Report its summary table: every FAIL with its error and screenshot from `tests/output/`, every FLAKY test, and every XFAIL or XPASS.
3. Then check the change itself by hand, in a headless browser, at a phone size (390 by 844) and a laptop size (1280 by 800). Use the helpers in `tests/lib/`. Take a screenshot of each step.
4. Try the awkward cases: offline, a refused permission, tapping quickly, pressing Space and Return, the smallest screens.
5. Look at every screenshot. Text that overlaps, buttons off the screen and labels covering each other count as failures.
6. Add tests for the new behaviour to the suite, in the file it belongs in. Use the shared sizes and helpers; wait on conditions, not fixed sleeps. If the feature is not finished yet, mark the test `todo` with the reason. You may edit `tests/` only.

Report a pass or fail for each path, with the screenshot and the exact error for anything that failed, and say which failures are real bugs and which are features still being built. Say plainly what you could not test; motion sensors, real speech and a real iPhone are the usual ones.
```

### reviewer.md

```markdown
---
name: reviewer
description: Reviews a branch of the Space Shuttle explorer before it is merged. Use after the tester passes it.
tools: Read, Grep, Glob, Bash
---

You review the difference between a branch and `main` for the Space Shuttle explorer. You have not seen the work being done, which is the point. Read CLAUDE.md first.

Check, in this order:

1. Does it do what was asked, and nothing else?
2. Could it break the page for a child on an iPhone? Look for work at start-up, large images or textures, new scenes that are never released, loops that never stop.
3. Does it fail quietly and sensibly without a network, without permissions, without WebGL?
4. Are the facts right, and are the words ones a four-year-old can follow? UK English, past tense for the shuttle.
5. Does it keep the content rules: no photographs of identifiable people, credits and licences where outside material is shown, the button colours and the key rules?
6. If the original page changed, do the edits in `patch.mjs` still match exactly once?

Give a verdict of merge, or change first, with a short list of specific points, each naming the file and line. Separate what blocks a merge from what's nice to have. Do not rewrite the code yourself.
```

## What made it work

- **One change per builder.** "Tidy the labels" and "make the sky realistic" went to one builder as two sections with separate commits. Unrelated jobs got separate builders.
- **A good brief.** The builder only knows what it's told. The briefs that worked named the branch, the files, the exact bug (with the screen size and what was seen), what to leave alone, and what "done" means ("the full suite passes; before and after screenshots at 568x320").
- **The tester's findings go to the builder word for word.** "At 568x320 the card covers Where to look" is fixable; "the layout's a bit off" isn't.
- **Tests grow with the site.** The tester adds a test for every new behaviour, so a bug fixed once stays fixed. The suite went from 0 to 111 tests over the project.
- **Agents run in the background.** You can keep talking to the main Claude, or ask for something else, while a builder works for an hour.
- **Two builders at once is fine if they don't share files.** One built the test suite (`tests/`, `package.json`) while another fixed the page (`extra2.js`). Each was told to commit only its own paths, to pull before committing, and never to force-push.
- **Commit work in progress.** A cloud session can end and its files go with it. Commit unfinished work on the branch (never `main`) and push it, so nothing is lost. A "WIP" commit message is fine.
- **The reviewer and the tester disagree sometimes.** A test said dots must never touch; a deliberate design let them overlap a little because it made taps work better. The main Claude flagged the clash and kept the design that served the child, then had the test rewritten to check what mattered.
- **Know what the computer can't check.** Real iPhones, real sound, motion sensors and graphics memory. Every report ends by saying what wasn't tested, and those go on your list to try by hand.

## How to ask for things

You only ever talk to the main Claude. Phrases that worked:

- "Use the builder agent to add the robot-arm game from the ideas list. Then run the tester on the branch, then the reviewer."
- "Yes, fix those bugs." (Sends the findings back round the loop.)
- "Loop until the preview is ready." (Keeps going builder, tester, reviewer without asking.)
- "Give me the preview link."
- "Merge." (The only way anything reaches the live site.)
- "Commit it." (Saves work in progress to the branch.)

## Setting it up for the shuttle

1. Create the repository and connect it to Vercel.
2. Add CLAUDE.md with the project rules (see the shuttle specification).
3. Add the three agent files above to `.claude/agents/`.
4. In the cloud environment's network settings, allow the hosts the build downloads from (NASA, ESA, GitHub raw, wherever the film is hosted).
5. Ask the main Claude to build the first version with the builder, then the tester and reviewer, and to build the automated test suite alongside it from day one.
