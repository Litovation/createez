# CREATEEZ (prototype v0.4.1, Windows)

A calm dark creative dashboard with ChatGPT tucked inside. **One click on a CREATEEZ button = one message filled and sent in ChatGPT.**
You select the copy you like and click download on the images; they show up in the dashboard.
No API: it uses your own ChatGPT plan.

## Use it
Download the Windows zip, extract, run `CREATEEZ.exe` (Windows may warn: More info → Run anyway).

1. **Log in to ChatGPT** in the right drawer once (email works best). It hides itself after login; the **ChatGPT tab on the right edge** brings it back anytime.
   ChatGPT is an overlay: it keeps running full-size under the dashboard and only shows when you open it (or a send needs you).
   Two chats live there: **Work** (normal designs, ChatGPT's Work mode) and **Bulk · Codex**.
2. **Create**, step by step:
   1. **Input:** Scenario/topic, Copy (locked, never rewritten) or Reference image (becomes the benchmark).
   2. **Copy** (scenario only): *Ask ChatGPT for copy* → select the option you like in ChatGPT → *Use selected text* → *Copy approved*.
   3. **References:** style, format, pass mark. *Find references in ChatGPT* searches Pinterest (log in to Pinterest in the same drawer), scores against your benchmark and keeps the best 3.
   4. **Generate:** choose variations, attach sketches/images, *Generate in ChatGPT*.
   5. **Results:** click **Get images**, tick the ones you want, save. Pick them, or click **Edit**.

   Each step card lists what to do in numbered lines; the **Getting started** list on the right ticks off login, brand kit, benchmarks and the first design.
3. **Edit studio** (separate from the steps): open any image, paint on it (every stroke is a layer), drop **numbered comment pins**
   on exact spots, type or dictate (mic = ChatGPT's own dictation) a note, then **Send edit** or press Enter.
   *Use in new design* attaches a sketch to your next Create › Generate.
4. **Bulk** (carousels → posts → stories, in the Codex chat):
   - Content: drop/browse a `.md` or `.csv` (columns `type, title, slide, copy`), paste it, or *Ask ChatGPT for the plan* and click the `.md` file it gives you; it loads here.
   - Each item shows its copy (editable). **Send** / **Send next** = one message for one carousel (separate images, one per slide) or one post/story.
   - Model: **GPT-6.2 Sol** (recommended). Astra asks first because it uses limits faster; the choice is applied in the Codex chat.
5. **Get images** (drawer or Bulk page): the app reads the images in the chat, you tick the ones you want, it saves them named after
   what was sent (e.g. `december-plan_carousel-01_slide-03.png`), so they show under the right item.
6. **Library:** Benchmarks (your quality bar), References, Sketches.
7. **Brand pack** (Brand kit page): *Import brand pack (.zip)* opens a whole brand (rules, logo, characters, styles with their own benchmarks, Pinterest rules) as a project; *Export as .zip* shares yours; *Get the template* gives the empty structure. See [docs/BRAND-PACK.md](docs/BRAND-PACK.md).
8. **Brand kit:** edit colours, fonts, tone, do/don't and skills, then Save. Upload any file under Documents;
   text files (.md, .txt) can be edited there and are added to every prompt.

## Project folder (`Documents/CREATEEZ/<name>.createez`)
```
project.json   brand kit, pass mark, skills
brand/         brand documents (guidelines etc.)
presets/       one .md per style (skill: name links your ChatGPT skill)
prompts/       copy.md, refs.md, generate.md, edit.md, bulk-*.md: the messages each button sends
bulk/          content plans (.md / .csv)
benchmarks/    references/    sketches/    outputs/
```
Zip the folder to share a full setup with another team.

## More
- What the product is and how it works: [docs/PRODUCT.md](docs/PRODUCT.md)
- Brand pack format: [docs/BRAND-PACK.md](docs/BRAND-PACK.md)
- How the messages are written: [docs/gpt-image-prompting-playbook.md](docs/gpt-image-prompting-playbook.md)

## Develop
```bash
npm install
npm start
npm run dist   # Windows zip in dist/
```
