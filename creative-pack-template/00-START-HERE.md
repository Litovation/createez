# CREATEEZ Creative Pack: blank skeleton

One folder = one brand. Copy `BRAND-NAME.createez/`, rename it (`Acme.createez`), fill the placeholders in [SQUARE BRACKETS], drop in images, zip it.
Same format as the Yuptel pack, but brand-neutral. Nothing here changes the app; it only changes what the app reads.

## Two sizes of pack (pick one)
| Pack | Use when | You provide |
|---|---|---|
| **Lite** (30 min) | A client or brand with only colours, a feel and a logo | `project.json`, `brand/01-brand-kit.md`, logo, 1-3 benchmarks, 1-3 presets |
| **Full** (Yuptel level) | A brand with a mascot/character, strict claims rules and many styles | Everything in the tree below |

Lite is enough to start. Add the rest only when results drift.

## What the app reads (from the Yuptel pack's own integration note, app 0.4.1)
| Path in the project | What CREATEEZ does with it |
|---|---|
| `project.json` | Brand kit: colours (hex), fonts, tone, do/don't, skills, Pinterest pass mark |
| `presets/*.md` | The **Style** list in Create (name + description in the top block, rules below) |
| `prompts/*.md` | The message templates it fills and sends (keep every `{{placeholder}}`) |
| `brand/*.md` (text files) | Guideline files that go into **every** message |
| `benchmarks/*.png` | Quality bar. Create sends up to the 8 latest; **Bulk sends only the latest 3** at the start of a series |
| `references/*.png` | References you can attach (character sheet, logo, mood). Flat folder, no sub-folders |
| `bulk/*.md` | Sample plans for the Bulk tab |
| `kit/` | The full catalogue for humans and ChatGPT Projects (fonts, logos, all images). The app does **not** need it |
| `creative-pack.json`, `AGENTS.md`, `.agents/skills/` | For ChatGPT Projects / Codex, and a future one-click "Import pack" |

Rules that matter:
1. **Flat image folders.** Put the PNGs the app should load directly in `benchmarks/` and `references/`. Full catalogue goes in `kit/`.
2. **Bulk only sees 3 benchmarks.** If the brand has a character master or logo sheet, keep it among the 3 latest benchmarks (by date).
3. **Keep `{{placeholders}}`** in `prompts/` exactly as written. Edit only the words around them.
4. **Generate text-free, add text later** is the default in these templates (best for brand fonts). Delete that line in `prompts/generate.md` if the brand wants text inside the image.
5. Old copy in benchmarks is for look only. Say so in `kit/references/reference-index.md`.

## Folder tree
```
BRAND-NAME.createez/
  project.json                 brand kit (the app's native file)
  creative-pack.json           map: master image, benchmark per style, logos
  PROJECT-INSTRUCTIONS.md      short rulebook for ChatGPT Projects
  AGENTS.md  FIRST-MESSAGE.txt
  brand/    00-production-rules.md  01-brand-kit.md  02-voice-and-claims.md
  presets/  01-style-a.md ... (up to 6)
  prompts/  generate copy edit refs bulk-plan bulk-start bulk-item (.md)
  bulk/     Sample.md
  benchmarks/  (3 to 8 PNG)     references/  (PNG: master, logo, mood)
  kit/      fonts/  references/{logo,character,benchmarks}  START-HERE.md
```

## Checklist before zipping
- [ ] `project.json`: real hex codes, fonts, tone, 3 do and 3 don't
- [ ] Logo (SVG light + dark, PNG) in `kit/references/logo/` and copied into `references/`
- [ ] 1-3 benchmarks in `benchmarks/` named `a1-...png`, `b1-...png`
- [ ] Each preset names its benchmark file on its first line
- [ ] Claims/legal rules written (what must never be said)
- [ ] First run: one sample prompt works end to end in Create
