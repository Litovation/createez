# CREATEEZ Portal (prototype v0.1)

A light desktop app: **ChatGPT on the right** (your own ChatGPT login, saved), **project panel on the left**.
No API, no extra cost: you use your own ChatGPT plan.

## Run it

Needs [Node.js](https://nodejs.org) 18+.

```bash
npm install
npm start
```

1. Log in to ChatGPT in the right pane once (email/password is the most reliable; Google sign-in may be blocked inside apps).
2. Left panel → **Brief**: choose *Copy text* or *Reference image* → pick a style preset → format + variations → **Build brief** → **Copy brief**.
3. Paste into ChatGPT (Ctrl/Cmd+V). If you chose *Reference image*, paste or attach the image too.
   ChatGPT audits the input, searches Pinterest using its skills, shows a creative brief card, waits for your OK, then generates.
4. Download images in ChatGPT: they are saved automatically into the project's `outputs/` folder (see the **Outputs** tab).

## Project files (`*.createez` folders)

```
projects/Litovation.createez/
  project.json     brand kit (colours, fonts, tone, do/don't), Pinterest note, skills
  workflow.md      the master brief template ({{placeholders}} get filled in)
  presets/*.md     one file per style: name/description + style rules
  references/      reference images (drag & drop in the app)
  outputs/         finished designs (ChatGPT downloads land here)
```

To share a setup with another company: zip the `.createez` folder and send it. They use **Open project…** and log in with their own ChatGPT.
To add a style, copy a preset `.md` file and edit it.

## Build installers (later)

`npx electron-builder --win` / `--mac`: run each on its own OS.
