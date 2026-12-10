# CREATEEZ: what it is

**CREATEEZ is a Windows desktop studio for making on-brand Instagram designs (carousels, posts, stories) with your own ChatGPT Plus plan.**
It looks and works like a calm design dashboard. ChatGPT runs inside it, hidden underneath, and does all the thinking and image making
(GPT image model "Sunburst"). CREATEEZ writes the right message for every step, sends it for you, and brings the finished images back.

No OpenAI API, no paid image APIs, no extra AI model in the app. Your ChatGPT subscription is the only engine.

## The problem it solves
Getting good, consistent brand designs out of ChatGPT means typing long prompts every time: brand colours, fonts, tone,
the exact copy, the style, the size, the rules ("don't print HEADLINE on the design"), then attaching references, then downloading
and renaming images. People skip parts and the results drift. CREATEEZ stores all of that once, in a project, and turns each step into one click.

## How it works (the parts)
| Part | What it does |
|---|---|
| **ChatGPT panel** | The real chatgpt.com, logged in with your account, kept running full-size under the dashboard. Open it from the right edge when you want to look. Two chats: **Work** (normal designs, Work mode) and **Bulk · Codex**. |
| **Project** (`Documents/CREATEEZ/<name>.createez`) | Everything about one brand: brand kit, guidelines, styles (presets), message templates, benchmark designs, references, sketches, outputs, bulk plans. Zip it to share with another team. |
| **Create** | A 5-step guided flow for one design (below). |
| **Bulk** | Many designs from one content plan, one click per carousel / post / story. |
| **Edit studio** | Paint on an image (layers), drop numbered comment pins on exact spots, type or dictate, and send the edit. |
| **Gallery / Library** | Your saved results; benchmarks (your quality bar), references, sketches. |
| **Brand kit** | Colours (hex), fonts, tone, do/don't, skills, plus uploaded guideline files that go into every message. |

## Create, step by step
1. **Input:** a scenario ("Christmas greeting"), finished copy (locked, never rewritten), or a reference image (becomes the benchmark to beat).
2. **Copy:** for a scenario, one click asks ChatGPT for 3 options. You click the copy icon under the one you like; it lands in CREATEEZ.
3. **Style & references:** pick a style and size. Optionally ChatGPT searches Pinterest, scores each find against your benchmark and keeps the best 3 above your pass mark.
4. **Generate:** choose 1-4 variations and send. The message is a full design spec (see below).
5. **Results:** click **Get images**: CREATEEZ reads the images on the ChatGPT page, you tick the ones you want, it saves and names them. Pick favourites or send one to the Edit studio.

## Bulk, step by step
1. Load a plan: a `.md` or `.csv` file, a paste, or ask ChatGPT to write the plan and click the `.md` it gives you.
2. Check and edit the copy in the queue (carousels first, then posts, then stories).
3. **Send next:** one carousel (one separate image per slide) or one post goes to the Bulk chat. Model: GPT-6.2 Sol (recommended); Astra asks first because it uses limits faster.
4. **Get images**, tick, save. Files are named after the item (`plan_carousel-01_slide-03.png`) and appear under it.

## How the messages are written
Each message follows the image-prompting playbook in this folder (`gpt-image-prompting-playbook.md`): a spec, not a wish.
- **USE** first (format, size, how many variations).
- **IMAGE ROLES**: what each attached image is for ("Image 1 = benchmark, match or beat it, don't copy it").
- **TEXT**: every line quoted, verbatim, rendered once, in order; no labels, no extra or duplicate text, no invented facts.
- **STYLE** and **BRAND KIT** with exact hex colours and fonts.
- **DETAILS**: hierarchy, 8% safe margins, neutral white balance (no yellow cast), readable at phone size.
- **Edits**: "Change only … Keep identical: text, layout, fonts, colours, logo… Remove my marks."
- "Use this spec as written", because ChatGPT can otherwise shorten prompts before drawing.
The templates are plain `.md` files in the project's `prompts/` folder, so they can be tuned without touching the app.

## What you do, what the app does
- **You** decide every step and click each button. Nothing runs on a timer and nothing chains on its own.
- **The app**, on your click: types the message into ChatGPT, pastes images, presses send, presses ChatGPT's mic, switches Work mode / Codex / model, and reads the image list on the page when you click Get images.
- **The app never** reads ChatGPT's replies to decide things by itself, and has no AI of its own.

## Limits to know
- It drives ChatGPT's web page, so if ChatGPT changes its buttons, a click can miss. Then the panel opens and the message is on your clipboard.
- Image speed and daily limits are ChatGPT's, not the app's.
- Exact text is very good but not perfect: always read the final design.
- Windows only for now. Figma templates (locked margins/logo areas) are planned, not built.
