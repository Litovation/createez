# Brand pack: <Brand name>

Owner: <name> · Updated: <date> · For: CREATEEZ 0.4.1+

Fill the files below, delete what you don't need, zip the whole `<Brand>.createez` folder and use
**CREATEEZ › Brand kit › Import brand pack**. Rename the folder to `<YourBrand>.createez` and set `name` in project.json.

| File / folder | What to put in it | How CREATEEZ uses it |
|---|---|---|
| `project.json` (required) | Colours (hex), fonts, tone, do/don't, pass mark, `defaults.text` (`exact` or `free`), `logo.attach` | Brand kit page; BRAND KIT block of every message |
| `brand/*.md` | Short rule files: production rules, voice, claims, banned words | Sent with **every** message, in file-name order (keep all together under ~6,000 characters) |
| `logo/` | `logo-light.png` (for light backgrounds) and `logo-dark.png` (for dark backgrounds); SVGs too if you have them | Shown in the app; attached as "official logo, use exactly" when *Attach the official logo* is on (PNG only) |
| `characters/<id>/` | `master.png` (the identity sheet) + `character.md` (locked look) | Attached as **Image 1 = CHARACTER MASTER** when a style uses it or you tick *Include character* |
| `styles/<id>/style.md` | One folder per style: rules + frontmatter (below) | A style in Create and Bulk |
| `styles/<id>/benchmarks/` | 1-3 best finished designs in that style | Attached as that style's benchmark (instead of the general ones) |
| `benchmarks/` | General quality bar, used when a style has none | Library › Benchmarks |
| `references/` | Mood boards, props, extra references | Library › References (attach by hand) |
| `research.md` | Pinterest / web research rules | Sent with **Find references** |
| `prompts/*.md` | Optional: your own versions of the app's message templates | Replace the app's default of the same name |
| `bulk/*.md` | Optional sample content plans | Bulk page |
| `fonts/`, `chatgpt/` | Fonts for final layout; ChatGPT project instructions and skill zips | Not sent; for people / for setting up ChatGPT |
