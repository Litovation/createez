# CREATEEZ (prototype v0.2, Windows)

A dark, Midjourney-style creative dashboard with ChatGPT tucked inside. The app **guides, fills and saves**.
You stay in charge: you press Enter in ChatGPT, select the copy you like and click download on the images.
No API: it uses your own ChatGPT plan.

## Use it
Download the Windows zip, extract, run `CREATEEZ.exe` (Windows may warn: More info → Run anyway).

1. **Log in to ChatGPT** in the right drawer once (email works best). It hides itself after login; the **ChatGPT tab on the right edge** brings it back anytime.
2. **Create**, step by step:
   1. **Input:** Scenario/topic, Copy (locked, never rewritten) or Reference image (becomes the benchmark).
   2. **Copy** (scenario only): *Ask ChatGPT for copy* → select the option you like in ChatGPT → *Use selected text* → *Copy approved*.
   3. **References:** style, format, pass mark. *Find references in ChatGPT* searches Pinterest (log in to Pinterest in the same drawer), scores against your benchmark and keeps the best 3.
   4. **Generate:** choose variations, attach sketches/images, *Generate in ChatGPT*.
   5. **Results:** click download on images in ChatGPT; they appear here. Pick, Refine or Paint on them.
3. **Canvas:** sketch with the mouse or paint on any image. Every stroke is a layer (hide, move, reorder, recolour, merge, opacity).
   *Save & attach* sends it with your next ChatGPT message.
4. **Library:** Benchmarks (your quality bar), References, Sketches.

## Project folder (`Documents/CREATEEZ/<name>.createez`)
```
project.json   brand kit, pass mark, skills
presets/       one .md per style (skill: name links your ChatGPT skill)
prompts/       copy.md, refs.md, generate.md, refine.md: the messages each step fills in
benchmarks/    references/    sketches/    outputs/
```
Zip the folder to share a full setup with another team.

## Develop
```bash
npm install
npm start
npm run dist   # Windows zip in dist/
```
