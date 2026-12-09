# Feline havoc

**Live:** https://luxipux.github.io/advent-of-slop-09-feline-havoc/

My [Advent of AI Slop](https://advent-of-slop.quesma.com) entry for day 9, "Feline havoc": you're the cat, the humans
are out, and the Christmas tree is right there.

- **Tap anywhere to pounce there.** Land on the tree and you cling to it (sliding slowly down). Anything shiny within
  paw's reach gets swatted, one ornament per swipe. Tap again mid-air to swipe where you tapped.
- **Everything is physics.** Ornaments hang on strings as pendulums, swing when you brush past, and fall as balls:
  glass ones shatter into shards that stay on the floor, plastic ones bounce and roll, and a falling bauble
  sometimes knocks loose another on the way down. Swat the fairy lights and the whole string comes down.
- **Rock the tree.** Every pounce into the tree pushes it, and the harder you land, the looser the pot gets. Lean
  it far enough and it goes over: *TIMBER!*, and everything still on it comes off.
- **The humans are coming.** 60 seconds: headlights sweep across the wall at 0:30, the car door slams at 0:15,
  keys jingle at 0:07, then the door opens and the cat sits there with a halo.
- **The damage report** is a receipt: glass €8, plastic €3, the heirloom star €25, the lights €15, the tree €40,
  plus a "chaos surcharge" for combos (things breaking less than a second apart). Your worst so far is kept in
  `localStorage`.
- Hand-drawn look: every line is drawn twice with a seeded wobble, fills are pencil hatching, and the whole room is
  redrawn with a new wobble eight times a second so it "boils" like a flip-book. All of it is canvas code, no images.
- Works with a finger on a phone or a mouse; on a keyboard, arrows/WASD hop and Space jumps or swipes.
- For screenshots: `?demo` pounces by itself, `?round=20` makes a round 20 seconds long.

## Sources

- Font: [Comic Relief](https://github.com/loudifier/Comic-Relief) (SIL Open Font License, see `src/fonts/OFL.txt`),
  bundled with the page.
- No other assets: the room, the tree, the ornaments and the cat are drawn by code in `src/render.ts`, and every
  sound (swats, shattering glass, the car, the keys, the meows) is synthesized with the Web Audio API in
  `src/audio.ts`. The physics in `src/world.ts` is hand-written too (no physics library).

## How it was made

Built in one session by **Claude Opus 5.5** (`claude-opus-5-5`) working as an agent in the Claude app (a cloud
workspace with Claude Code tools: shell, file editing, GitHub), from a short brainstorm with me on my phone: of three
directions (physics swat-fest, one-thumb arcade, stealthy top-down chaos) I picked the physics one, in a hand-drawn
style because no earlier day used one. The workspace could not install packages, so it wrote its own physics and
sketchy renderer, typechecked with TypeScript, tuned the difficulty by simulating hundreds of rounds of random and
scripted tapping headlessly in Node, played it in headless Chrome at desktop and phone sizes, took the preview
screenshot there, and pushed.

Tokens used, as measured for the session (read just before the push, so a hair short):

| | Total (66 requests) |
| --- | ---: |
| Input (uncached) | 138 |
| Cache writes | 209,785 |
| Cache reads | 15,673,579 |
| Output | 125,190 |

A little over half of the weighted usage was re-reading the instructions and context each turn, about a sixth
writing the code files, and most of the rest shell commands (simulations, builds, headless Chrome) and screenshots.
