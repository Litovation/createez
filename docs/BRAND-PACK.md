# CREATEEZ brand pack (format 1)

A **brand pack** is one zip that holds everything CREATEEZ needs for one brand, and that you can hand to another team.
It is simply a CREATEEZ project folder (`<Brand>.createez`) zipped. **Brand kit › Import brand pack** unzips it into
`Documents/CREATEEZ/<Brand>.createez` and opens it. **Export as .zip** does the reverse (outputs are left out).
**Get the template** saves the empty skeleton below.

## Structure
```
<Brand>.createez/
  project.json            REQUIRED  name, colours (hex), fonts, tone, do/don't, pass mark, defaults.text, logo.attach
  README.md               for people: owner, date, what's inside
  brand/*.md              rule files sent with EVERY message (file-name order, keep them short)
  logo/                   logo-light.png, logo-dark.png (+ .svg)
  characters/<id>/        master.png (identity sheet) + character.md (locked look, frontmatter name:)
  styles/<id>/style.md    one folder per style (frontmatter below) …
  styles/<id>/benchmarks/ … with its own 1-3 benchmark images
  benchmarks/             general quality bar (used when a style has none)
  references/             mood boards, props, extra references (attach by hand)
  research.md             Pinterest / web research rules (sent with Find references)
  prompts/*.md            optional overrides of the app's message templates
  bulk/*.md               optional content plans
  chatgpt/skills/*.zip    ChatGPT skills (Setup step 4 shows them)
  chatgpt/FIRST-MESSAGE.txt  optional own setup message
  fonts/                  not sent: fonts for final layout
```
Everything except `project.json` is optional. Folders are found by name: no extra config.
Older projects with `presets/*.md` still work.

## style.md
```
---
name: Everyday                      shown in the app
description: Relatable daily moments
character: mascot                   folder name in characters/, or none
text: free                          free = no text in the artwork (space left), exact = render the copy exactly
role: composition and finish only; do not copy its people or text      how to use this style's benchmark
skill: warm-editorial-characters-v03   optional ChatGPT skill, sent as $skill
format: 4:5                         optional note
---
Rules in short lines: scene, subject, layout, camera and light, never-do's.
```

## How the app reads it and builds each message
1. **Brand kit block** = `project.json` brand + every text file in `brand/` + (when used) the character's `character.md`.
2. **Images, in this order, each with its role written in the message** (playbook rule: name every image):
   1. Character master (if the style uses one, or *Include character* is ticked)
   2. The style's benchmarks (or the reference image you uploaded, or general benchmarks)
   3. The official logo PNGs (only if *Attach the official logo* is on)
   4. Your sketches / attachments
3. **Text**: `exact` quotes every line, render once, no extra text. `free` asks for no lettering and clean space for the quoted lines.
4. **Find references** adds `research.md`.
5. Bulk uses the same pieces for its first message, then "next item" messages.

## Mapping your existing packs (no need to redo them)
- **Yuptel Creative Pack**: already opens as a project (it has `project.json`, `presets/`, `prompts/`). To get per-style benchmarks and the
  pinned Happy Singh master, move `benchmarks/00-MASTER…png` to `characters/happy-singh/master.png` with `kit/03-happy-singh.md` as
  `character.md`, turn each `presets/0N-*.md` into `styles/0N-*/style.md` (add `character: happy-singh`, `text: free`) and copy its benchmark
  folder from `kit/references/benchmarks/` into `styles/0N-*/benchmarks/`. Put the logos in `logo/`. Keep `brand/` as is.
- **A style that works across projects** (like *warm-editorial-characters-v03*): make it one style folder:
  `styles/warm-editorial/style.md` with `skill: warm-editorial-characters-v03`,
  `role: STYLE only: colours, characters, line, detail and shaded finish; do not copy its scenes, people, food or diagrams`,
  `text: free`, and copy `assets/approved-palette-and-style.png` plus 1-2 matching scenes into `styles/warm-editorial/benchmarks/`.
  Copy the same folder into any brand pack that should use the style. Upload the skill zip to ChatGPT once (it lives in ChatGPT, not in the app).

## Setup (first launch, or Setup bottom-left)
1. Log in to ChatGPT. 2. Choose the brand pack zip (imports it). 3. Send: new chat, zip attached, setup message sent.
4. Install the pack's ChatGPT skills (ChatGPT: Plugins > Skills > Add > Upload). ChatGPT does not install skills from a chat by itself.

## Reusable parts
Brand kit › **Add style / skill** takes a zip with a `style.md` (style folder), a `SKILL.md` (ChatGPT skill: becomes a style that calls it,
its images become benchmarks, the zip is kept in chatgpt/skills) or a `character.md` (character folder).

## Text, logo and copy skills (0.4.2)
- **Exact** text: the quoted copy is rendered once; the logo is attached if "Attach the official logo" is on.
- **No text**: no text and no logo in the image (both are added later in layout). Create and Bulk each have this toggle; it starts from the style's `text:` value.
- `project.json` → `"skills": [...]` lists the ChatGPT skills used for copy. Prompts get them as `{{copy_skills}}`; the copy and plan prompts also get `{{brand}}`.
- Put the skill zips in `chatgpt/skills/`; Setup asks ChatGPT to install them. A pack's `prompts/copy.md` and `prompts/bulk-plan.md` override the app's.
