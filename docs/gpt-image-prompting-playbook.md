# Treat GPT image prompts as specs

**The single most reliable way to prompt GPT image models is to write a spec, not a wish.** State the intended use first (ad, UI mockup, infographic, product shot), then scene, subject, concrete visual details, and finally constraints (exact quoted text, "no extra text", what must not change). OpenAI's own guidance says to organize complex prompts as scene, subject, details and constraints in labeled sections, to quote required text and say how many times it appears, to say what to change and what to preserve in edits, to assign roles to numbered reference images, and to iterate one change at a time ([OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)). The models are strongest where words, layout or "keep everything else identical" matter: text-bearing ads and posters, infographics, UI mockups, and precise photo edits. They are weaker on exact data, long-run character consistency, sprite sheets and small dense text, all of which need a verification loop. "Think like a pro" has two evidence-backed meanings: describe the image in the vocabulary of a photographer or designer (lens, light, materials, hierarchy), and use an LLM as an art-director drafting partner that turns a vague idea into a structured brief. The second has only anecdotal support. Model names, transparency support, `input_fidelity`, image limits and prices conflict across sources, so section 2 flags every conflict. Prompt templates below marked "synthesis" are my assembly of sourced rules, not verbatim vendor text, and none has been tested against live output.

## Model lineage is messy, so pin the model before you tune the prompt

OpenAI's current docs describe **GPT-Image-2.6 in two variants: "flare" (faster, smaller) and "sunburst" (base model for complex layouts, dense detail, precise edits)**, with the 2.5 pair still documented and gpt-image-1 and 1.5 cookbook guides archived ([OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)). The generation guide lists 2.5 sunburst and flare and mentions 2.6, so the page is internally inconsistent about which is newest ([OpenAI image generation guide](https://developers.openai.com/api/docs/guides/image-generation)). Third-party coverage calls the 21 April 2026 launch "ChatGPT Images 2.0 / gpt-image-2", adding reasoning, web search and up to eight consistent images per prompt ([The Decoder](https://the-decoder.com/openais-chatgpt-images-2-0-thinks-before-it-generates-adding-reasoning-and-web-search-to-image-creation/)). One note reconstructs the chronology as gpt-image-1 (shut down 2026-10-23), 1.5, gpt-image-2 (snapshot 2026-04-21, now marked deprecated), then 2.5 and 2.6 ([OpenAI model page](https://developers.openai.com/api/docs/models/gpt-image-2)). Treat release dates as unconfirmed, because OpenAI's guides give none. The DALL-E lineage differs in kind: DALL-E 3 used an LLM to rewrite your prompt, visible in `revised_prompt`, and Azure says it cannot be disabled ([Azure prompt transformation](https://learn.microsoft.com/en-us/azure/ai-services/openai/concepts/prompt-transformation)); dall-e-3 was retired on Azure on 4 March 2026. A Berkeley study reported by a secondary source found prompt revision cut DALL-E 3's advantage over DALL-E 2 by about 58% ([The Decoder](https://the-decoder.com/chatgpts-automatic-prompt-rewriting-reduces-dall-e-3s-performance-study-finds/)). GPT Image models are natively multimodal and the GPT Image guides mention no rewriting layer, so specified details are what you get. However, ChatGPT may still rewrite prompts. Community advice is to append "(don't change the prompt, send it as it is)" and ask to see the prompt actually sent ([OpenAI community thread](https://community.openai.com/t/collection-of-gpt-image-generator-2-0-issues-bugs-and-work-around-tips-check-first-post/1379535)).

The parameters that matter for prompting are few. On 2.6, `quality` runs auto/low/medium/high/xhigh/max (use xhigh or max only to fix an unmet quality need, for texture and small lettering), `complexity` runs low/medium/high and defaults to high, and `size` accepts presets (1024x1024, 1536x1024, 1024x1536) or custom sizes in multiples of 16 with aspect ratio between 1:3 and 3:1 ([OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)). OpenAI advises `high` complexity for open-ended designs, with the caveat that it can change layout and text placement and add latency, and `low` for targeted edits so surroundings stay intact. Practical drafting pattern (inference): iterate at quality low, finalize at high, and use Batch for bulk. A consistent output should be a spec of the above, not a lucky roll.

| Topic | What sources say | Conflict or caveat |
|---|---|---|
| Newest model | 2.6 flare/sunburst per prompting guide; 2.5 per generation guide | Same OpenAI docs disagree; no official release dates |
| Transparency | OpenAI documents `background="transparent"` with PNG/WebP and says verify real alpha ([OpenAI guide](https://developers.openai.com/api/docs/guides/image-prompting.md)) | Picsart says GPT Image 2 "doesn't support transparent backgrounds" ([Picsart](https://picsart.com/blog/best-ai-image-models/)); Cloudflare says the same and points to gpt-image-1.5 ([Cloudflare](https://developers.cloudflare.com/ai/models/openai/gpt-image-2/)); OpenAI's gpt-image-2 table calls it "in preview". Treat as model-dependent and test |
| `input_fidelity` | gpt-image-1/1.5 accept "high"/"low" (mini: low only); keeps faces and logos in localized edits ([High input fidelity cookbook](https://developers.openai.com/cookbook/examples/generate_images_with_high_input_fidelity)) | For gpt-image-2 and 2.6, omit it; it is always high fidelity ([OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation)). Older tutorials that set it will mislead on 2.x |
| Input image count | Legacy cookbook: max 10 ([cookbook](https://developers.openai.com/cookbook/examples/generate_images_with_gpt_image)); fal: up to 16 ([fal.ai](https://fal.ai/learn/tools/prompting-gpt-image-2)) | OpenAI's current docs state no maximum; verify per model |
| Output size ceiling | 2.5: each edge at most 3,840 px, 655,360-8,294,400 total pixels, above 2560x1440 experimental ([OpenAI guide](https://developers.openai.com/api/docs/guides/image-prompting.md)); Picsart says reliable to about 2K | Reliability beyond 2K is vendor-reported |
| Pricing | gpt-image-2 about $0.006 / $0.053 / $0.211 per 1024x1024 at low/medium/high ([community calculator](https://community.openai.com/t/gpt-image-2-output-pricing-calculator-online-and-in-your-code/1382699)) | Apidog and Picsart give different low-end and 2.5 figures ($0.005 to $0.011); estimates only. OpenAI says the faster model is not necessarily cheaper |
| Text accuracy | "~99%" circulates in marketing blogs | Could not be traced to a primary benchmark; OpenAI admits text placement "can still be imperfect" ([OpenAI generation guide](https://developers.openai.com/api/docs/guides/image-generation)) |
| Mask precision | Mask applies to first image only and is soft guidance | Markup overlays (circle the target) are the newer alternative on 2.5/2.6 |

## Prompt anatomy: lead with use, use visual facts, match length to decisions

OpenAI's ordering is background/scene, subject, key details, constraints, with the intended use stated up front; it says camera and lighting terms steer realism better than generic quality words such as "8K" ([gpt-image-1.5 cookbook guide](https://raw.githubusercontent.com/openai/openai-cookbook/main/examples/multimodal/image-gen-1.5-prompting_guide.ipynb)). The community converges on the same advice: describe visible facts ("overcast daylight", "brushed aluminum"), not praise ("stunning", "masterpiece"), and avoid stacking style tags, which gives unpredictable results ([fal.ai](https://fal.ai/learn/tools/prompting-gpt-image-2)). Kapwing adds that repeating a descriptor such as "realistic" across several elements produces incoherence ([Kapwing](https://www.kapwing.com/resources/chatgpt-image-prompt-guide-13-tips-from-9-months-of-tests/)), whereas one forum user suggests repetition strengthens an element; this is a small, unresolved conflict, so repeat only constraints that keep drifting.

Prompt length is the most contested topic. OpenAI says short prompts, paragraphs, JSON-like structures and tags "can express the same intent" and that detail matters most when the prompt leaves design decisions open ([OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)). Kapwing favors long, specific prompts but warns that too many characters and interactions cause dropped elements. eWeek favors focused prompts, and Recraft says short prompts give range while long prompts give consistency ([Recraft](https://www.recraft.ai/docs/prompt-engineering-guide/essentials/match-detail-level)). No controlled study exists. The defensible rule is that length should track how many decisions you want to control: explore short, produce with labeled structure, and always put exact text, aspect ratio and constraints in explicitly. Keep one main subject; generate complicated elements separately on clean backgrounds and combine them afterward ([Kapwing](https://www.kapwing.com/resources/chatgpt-image-prompt-guide-13-tips-from-9-months-of-tests/)).

JSON and structured prompts are popular, with fields such as scene, subjects, style, lighting, mood, composition and camera. The one detailed write-up shows single outputs only and no repeated-generation tests, so its consistency claim is unverified ([DEV.to Raphiki](https://dev.to/raphiki/json-style-guides-for-controlled-image-generation-with-gpt-4o-and-gpt-image-1-36p)). Since OpenAI itself calls formats interchangeable, choose JSON when you need to reuse a style across many subjects, not because it is more "powerful". Aspect ratio should be stated explicitly: ChatGPT defaults to 1:1, offers 1024x1024, 1536x1024 and 1024x1536, and sometimes ignores the requested ratio ([PromptingGuide.ai](https://www.promptingguide.ai/guides/4o-image-generation)). Plain negative lines work: "Do not add new elements or text", "no watermarks", "no extra text".

Master skeleton (synthesis of OpenAI and fal templates):

```
Use / artifact: [e.g. 4:5 Instagram product ad, realistic mobile UI mockup, Series A pitch slide]
Scene / background: [place, time of day, environment, props]
Subject: [who/what; framing, scale, pose, gaze, action; "full body visible, feet included"]
Key details: [materials, textures, colors (hex if brand), medium, lighting, lens/camera cue, composition]
Text (exact, verbatim, render once): "[TEXT]" -- [typeface style, case, color, position, approx. size]
Constraints: no extra text, no watermark, no logos, [keep/avoid list]
Output: [aspect ratio / orientation], [transparent background if needed]
```

## Use cases: where GPT Image wins and a copy-ready template for each

Sources agree that GPT Image is best where the image must contain exact text, structured information, or be edited precisely while preserving the rest. Midjourney still wins on mood and aesthetics, Ideogram and Flux on coordinate-level typography and exact hex color, Recraft on native vector, and Nano Banana 2 on multilingual campaigns and many-reference consistency ([Picsart](https://picsart.com/blog/best-ai-image-models/)). Most comparisons are vendor or blog tests: one reports 99% versus 30% ad-text accuracy for GPT Image 2 against Midjourney, and a 13 November 2026 leaderboard report puts GPT Image 2.6 Sunburst first at 1261 Elo against 1176 for Nano Banana 2.1, while Midjourney scores highest on "visual taste" but lower on Elo ([Dreamina aggregator](https://dreamina.capcut.com/ai-model/best-ai-image-generation-models-2026-comparison); [Gradually.ai](https://www.gradually.ai/en/ai-image-model-comparison/gpt-image-2-vs-midjourney-v8.2/)). Elo measures general preference, not artistry, and the aggregator is secondary. Reliability ranking from the sources: edits, text/layout, infographics and UI are best; consistency, dense tiny text, sprite sheets and exact numbers need verification.

**Marketing and social ads.** Strong for headline rendering and negative space; the failure is duplicated or misspelled taglines. OpenAI's example asks to "render the tagline exactly once, clearly and legibly, integrated into the ad layout" ([OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)).

```
4:5 social ad for [BRAND], a [category] for [audience]. Tone: [tone].
Scene: [setting, time of day]. Subject: [product/person, placement on one side], clean negative space on the other side.
Headline (EXACT TEXT, render once): "[HEADLINE]" in bold sans-serif, high contrast, [color], [position].
No other words, no duplicate text, no watermark, no logos except the supplied one.
```

**Product and e-commerce.** Strong for studio shots, cutouts and variants from one reference. Vendor workflow: approve one canonical white-background image, reuse it as the authoritative reference, state which details must not change, one task per generation, human review before listing ([WeShop](https://www.weshop.ai/solutions/e-commerce/10-best-gpt-image-2-prompts-for-shopify-product-photography)).

```
Extract the product from the input image and isolate it on a fully transparent background.
Preserve its geometry and label legibility exactly. Do not add a solid backdrop, checkerboard, scenery, or shadow.
```
Set `background="transparent"` with PNG or WebP and verify the decoded alpha, since a drawn checkerboard is not transparency ([OpenAI guide](https://developers.openai.com/api/docs/guides/image-prompting.md)). Lifestyle variant (synthesis): "Photorealistic 4:5 product shot of [product from image 1, unchanged label] on [surface], [light direction], soft contact shadow, shallow depth of field. Do not alter the logo or label text."

**Packaging and brand mockups.** Structure: product, packaging, style (materials, lighting, print clarity), constraints; quote packaging text and say "include only that text". Good for concepts, not dieline-accurate production files (inference).

**Logos.** Useful for ideation; 2.6 documents SVG output (`output_format="svg"`, `n=1`). OpenAI's prompt: "Create an original, non-infringing logo for a company called Field & Flour, a local bakery," asking for a strong shape, balanced negative space, scalability, and simplicity over detail ([OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)).

```
Original, non-infringing logo for [NAME], a [business]. Brand personality: [3 adjectives]. Flat simple shapes, strong silhouette,
balanced negative space, reads clearly small and large. [Colors/hex]. Text: "[NAME]" only. Transparent background.
```

**Infographics, diagrams, slides.** A headline strength, but relationships and numbers are often wrong. Use quality high, supply the real data, use landscape, and check labels and relationships, not just looks ([OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)).

```
Create one [infographic / pitch-deck slide] titled "[TITLE]" for [audience]. Landscape 16:9.
Information order: [1..n]. Use exactly this data: [paste figures]. Readable typography, clear hierarchy, generous spacing, clear arrows, no decorative clutter, no invented numbers.
```

**UI mockups.** Describe the product as if it exists: layout, hierarchy, spacing, real interface elements, not concept-art language ([OpenAI guide](https://developers.openai.com/api/docs/guides/image-prompting.md)). fal adds exact copy, one concrete state (one checked task), palette, font style, and "perfect legibility"; dropping layout clauses collapses UI into noise ([fal.ai](https://fal.ai/learn/tools/prompting-gpt-image-2)). The output is a picture, not layers; hand to Figma for building.

```
Realistic [iOS/Android/web] UI mockup of a [type] app for [audience], shown in a [device frame]. Screen: [name]. Sections top to bottom: [list].
Exact copy: "[...]". State: [e.g. 2nd item selected]. Palette [hex], font feel [e.g. rounded sans], 8-pt spacing, perfect legibility, no lorem ipsum.
```

**Posters, covers, thumbnails.** Strong; use Ideogram when coordinate-level placement matters. Write exact copy in labeled sections, and state the title once. No sourced book-cover example was found.

**Photoreal portraits and lifestyle.** Strong when you give visual facts. OpenAI's pattern: "photorealistic candid photograph... shot like a 35mm film photograph, medium close-up at eye level, using a 50mm lens... no glamorization, no heavy retouching" ([OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)).

```
Photorealistic candid photograph of [subject: age, hair, clothing, expression], [action], in [location]. 35mm film look, medium close-up at eye level, 50mm lens,
soft [overcast/window] daylight, shallow depth of field. Real skin texture with pores and fine lines, worn materials, everyday detail, honest and unposed.
No glamorization, no heavy retouching, no cinematic color grading.
```
Vendor blogs add amateur cues (on-camera flash, slight motion blur, tilted framing, "slightly imperfect candid framing") and the point that stating what to keep (pores, fine lines) beats only banning "plastic skin"; "flawless skin" produces the plastic look ([Hedra](https://www.hedra.com/blog/make-ai-images-look-like-real-photos-prompting); [Cloudinary](https://cloudinary.com/guides/image-generation/how-to-make-ai-images-look-real)). Treat these as marketing-blog evidence, not controlled tests.

**Illustration, comics and storyboards.** Give one concrete action beat per panel (OpenAI's "short vertical comic-style reel with 4 panels"). Character sheets: front/side/back, neutral pose, clean background (vendor guidance).

**Game and concept art, education visuals, stickers.** Describe the world, lighting, and HUD location with "believable UI spacing"; for diagrams list required components and exclusions; fact-check historical scenes such as OpenAI's Bethel, New York, August 1969 example. Sticker grids work from a single 4x4 prompt with transparent background, but sets from a photo often overlap, and an OpenAI forum poster says gpt-image-2 is "not entirely trained" for sprite sheets, while another reports a one-reference sheet on 2.5 ([Atlas Cloud](https://www.atlascloud.ai/blog/tips/gpt-image-2.5-sticker-pack); [OpenAI forum](https://community.openai.com/t/developing-sprite-sheets-with-gpt-image-2/1379535)). Interior and restoration prompts have no sourced official examples; a restoration prompt here is synthesis: "Restore this scanned photo: remove scratches and creases, keep faces and composition unchanged; do not add elements."

## Editing, text and consistency: change one thing, name what stays

The core edit grammar is "change only X; keep everything else the same", with the preserve list restated every turn. OpenAI's examples: "Remove the flower from man's hand. Do not change anything else"; "Place the dog from the second image into the setting of image 1, right next to the woman. Do not change anything else"; "Turn this drawing into a photorealistic image. Preserve the exact layout, proportions, and perspective. Do not add new elements or text" ([OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)). Masks are soft: they apply to the first image only, the prompt must describe the whole resulting image, and the model may edit inside or outside the region. On 2.5/2.6, markup edits let you circle the target on a transparent PNG of identical dimensions (at most 16,777,216 px and 50 MB), omit `mask`, and prompt, for example, "Recolor the striped vase inside the red circle to solid cobalt blue ceramic" ([OpenAI generation guide](https://developers.openai.com/api/docs/guides/image-generation)). Repeated edits drift: official guidance is to restate constraints, inspect each step, and composite the approved edit back into the original when a region must be pixel-identical ([OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)). Forum reports describe blur and compression artifacts after about two edits in ChatGPT and grain after repeated high-fidelity chains on gpt-image-1 ([bug thread](https://community.openai.com/t/bug-edited-images-significantly-degrade-in-quality/1395704)); these are anecdotes, but they support restarting from the original master with one combined instruction instead of chaining five or more edits (inference).

```
EDIT -- Change ONLY: [X, named precisely].
Keep identical: [face, pose, framing, camera angle, lighting, colors, background, text, labels].
Do not add or remove anything else.
```

```
MULTI-IMAGE -- Image 1 = [identity/scene, do not alter]. Image 2 = [garment/object/style reference].
[Dress the person from Image 1 using the jacket from Image 2.] Match lighting, perspective, scale and shadows.
Do not change her face, facial features, skin tone, body shape, pose, or identity in any way.
```
Put the face or key subject first because the first image receives the richest detail, and combine several people into one composite first (legacy gpt-image-1 advice, [cookbook](https://developers.openai.com/cookbook/examples/generate_images_with_high_input_fidelity)). Try-on and identity edits raise consent and policy issues the sources do not cover.

**Text in image.** The official recipe is to quote required copy, specify position and typography, state the count, ask for no extra text, spell unusual words letter by letter, use medium or high quality for small text, then verify ([OpenAI guide](https://developers.openai.com/api/docs/guides/image-prompting.md)). fal adds "EXACT TEXT"/"verbatim" markers and "no duplicate text" ([fal.ai](https://fal.ai/learn/tools/prompting-gpt-image-2)). Translation is an official edit: "Translate the text in the infographic to Spanish. Do not change any other aspect of the image," then check for leftover source-language words. OpenAI reports significant gains for Japanese, Korean, Chinese, Hindi and Bengali in the gpt-image-2 era ([Engadget](https://engadget.com/ai/chatgpt-images-20-is-better-at-rendering-non-latin-text-190000153.html)), but no independent per-language error rates exist. One Kittl test reports occasional letter swaps in the last lines of 100+ word blocks (search-summary only).

```
Text (exact, verbatim, render once): "SUMMER SALE" -- spelled S-U-M-M-E-R  S-A-L-E.
Font: bold geometric sans-serif, all caps, white on dark navy, centered in the top third, about 15% of image height.
No other text, logos or watermarks. Text 100 percent readable.
```
Inference-based fallbacks: fewer words means fewer errors, and for complex scenes generate the scene first, then run a separate edit ("add the text ... change nothing else"). Verify by eye or OCR.

**Character and brand consistency.** OpenAI concedes recurring characters and brand elements may not stay consistent ([OpenAI generation guide](https://developers.openai.com/api/docs/guides/image-generation)). There is no seed. The documented workaround is a reference character from a first prompt, reused as an input, repeating the defining details with "Do not redesign the character" ([OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)).

```
Image 1 is the canonical character sheet (front/side/back, expressions). Keep the character identical: [face, hair, outfit, palette, proportions].
Scene: [new scene, one action beat]. Same medium, palette and lighting as image 1. Do not redesign the character.
```
For brand kits (synthesis): "Image 1 = logo, use exactly, do not alter. Image 2 = palette swatch. Fonts: [x]. Hex: [x]."

## Making the model think like a pro: persona, vocabulary, and a brief-to-refine loop

No official OpenAI art-director system prompt exists. The inspectable community templates are a DocsBot "Visionary Art Director" prompt (single pass, no clarifying questions, invents missing subject, setting, lighting and camera detail, forbids naming models or aspect ratios, outputs strict JSON keyed subject, style, environment, composition, technical, materials, quality; paraphrase only, [DocsBot](https://docsbot.ai/prompts/creative/visionary-art-director)) and an OpenAI forum three-layer meta-prompt: diagnose why AI images feel unreal, assign each cause to a specialist role, then synthesize one long prompt ([OpenAI Community](https://community.openai.com/t/letting-gpt-design-its-own-prompts-a-practical-use-case/1268417)). The latter is a single informal test. Adobe recommends using an LLM as a drafting partner, organizing prompts into composition, lighting, materials and textures, mood and style, technical details and imperfections, and turning 1-3 reference images into a reusable JSON "context profile"; its key line is that "the model doesn't know what a good image looks like. You do" ([Adobe Design](https://adobe.design/ideas/creative-direction-the-secret-to-great-ai-images)). Kapwing and eWeek endorse the same moves: ask ChatGPT to improve the prompt without changing the subject, study what it added, and reverse-engineer a reference image's lighting, palette and composition ([Kapwing](https://www.kapwing.com/resources/chatgpt-image-prompt-guide-13-tips-from-9-months-of-tests/); [eWeek](https://www.eweek.com/news/8-best-chatgpt-image-prompts/)). Crucially, **no source measured whether persona or LLM-written prompts beat plain ones** for GPT image models, and none validated model self-critique loops, so the human stays the final judge.

Persona meta-prompt (synthesis from the DocsBot, forum and Adobe patterns):

```
You are a senior art director, commercial photographer and graphic designer. Turn my brief into one production-ready image prompt for a GPT image model.
Rules: first state the intended use. Decide missing details like a pro (do not ask questions) [or: ask at most 3 targeted questions first].
Output labeled sections: Use / Scene / Subject / Details (lens and framing, light and direction, materials, palette in hex, medium, imperfections) / Text (exact, quoted, count, typography, position) / Constraints (exclusions, preserve list) / Aspect ratio.
Use concrete visible facts, not praise words; no stacked style tags; one main subject; do not name any image model.
Also give 3 distinct concepts (not rewordings), each in two sentences, before the final prompt.
My brief: [...]
```

Critique prompt (synthesis): "Judge this image against my brief: intended use, composition, text accuracy (list every word seen), lighting, materials, unwanted artifacts. List the 3 highest-impact fixes as single-change edit instructions." Reference reverse-engineering (eWeek wording): "Look at this image and describe the lighting style, color palette, and overall composition in detail," then reuse the description on your subject.

Workflow, assembled from the sources and untested as a whole: brief (use, audience, hex palette, format, must-have text); reasoning model drafts a shot list and structured prompts; render a low-quality draft; critique against the brief; edit one change at a time with a keep list; after about three failed revisions, restart with a fresh, richer prompt, since Kapwing found earlier chat context biases later images and recommends new chats for unrelated work; finally lock the look as a JSON style container ([Kapwing](https://www.kapwing.com/resources/chatgpt-image-prompt-guide-13-tips-from-9-months-of-tests/); [OpenAI guide](https://developers.openai.com/api/docs/guides/image-prompting.md)). ChatGPT Images 2.0 reportedly plans layout, searches the web and checks outputs in a thinking mode on paid tiers; how to trigger it (model picker versus "think through this carefully") differs across third-party summaries and is not confirmed in OpenAI docs ([DEV Community summary](https://dev.to/rentprompts_/master-chatgpt-images-2-with-these-hidden-tricks-4m8m)).

### Pro vocabulary cheat sheet

OpenAI's rule is that camera and film terms are appearance cues, not physical simulation ([OpenAI guide](https://developers.openai.com/api/docs/guides/image-prompting.md)). The photography list below comes from a BFL (FLUX) guide and blog sources, so it is generic vocabulary, not OpenAI-verified; no A/B data shows lens or ISO terms change GPT output measurably. The design rows are professional knowledge not found in the notes' sources (inference): translate them into visible specs.

| Category | Terms to use |
|---|---|
| Framing and angle | medium close-up, full body (feet included), eye level, low angle, high angle, overhead, Dutch angle, macro close-up |
| Lens and depth | 24mm wide, 35mm documentary, 50mm eye-level, 85mm portrait, 135mm telephoto; f/1.4-f/2.8 blurred background, f/8-f/16 sharp scene; shallow depth of field ([BFL](https://docs.bfl.ai/guides/prompting_unified_reference.md)) |
| Light | golden hour, blue hour, overcast, soft window light, Rembrandt (key about 45 degrees, light triangle on shadow cheek), split, chiaroscuro, rim/backlight, softbox, practical, harsh direct flash ([Artlist](https://artlist.io/blog/ai-lighting-prompts/)); name setup, angle, falloff, then a lens line |
| Film and grade | 35mm film, subtle film grain, Kodak Portra 400, polaroid, teal-and-orange, noir; ISO 100 clean versus 1600-3200 grainy |
| Composition | rule of thirds, leading lines, layered foreground/background, symmetry, negative space (state where) |
| Materials and imperfections | brushed aluminum, matte ceramic, worn leather, visible pores, dust, grain, slight motion blur, uneven light |
| Medium | photograph, 3D render, watercolor with visible brush texture, flat design, layered paper-cut, pixel art |
| Graphic design (inference) | headline/subhead/body hierarchy, 12-column grid, 8% safe margin, kerning, all caps, bold geometric sans, contrast ratio, 60-30-10 color split, hex codes for brand colors |
| Avoid | "masterpiece", "8K", "ultra-detailed", "flawless", "stunning", unbounded "premium/cinematic" (cinematic and golden hour can add warm tint) |

## Failure modes and fixes

The recurring problems are text errors, edit drift, warm tint, noise, aspect-ratio drift, plastic faces and consistency loss. Prompt-level fixes help partly; some need post-processing or a fresh session.

| Failure | Fix | Evidence quality |
|---|---|---|
| Misspelled, duplicated or extra text | Quote exact copy, state count and placement, "no extra text", letter-by-letter spelling, quality medium/high, verify; add text in a separate edit pass | Official ([OpenAI guide](https://developers.openai.com/api/docs/guides/image-prompting.md)); separate-pass is inference |
| Yellow/sepia tint | State lighting explicitly ("bright midday light", "neutral white balance, no yellow cast, accurate skin tones", color temperature about 6000-7000K); avoid warm-biasing words; asking "make it less yellow" regenerates the whole image, so color-correct afterward ([PopularAI](https://www.popularai.org/p/chatgpts-piss-filter-why-ai-images)) | 2025 sources, sources disagree on cause, current-model status unknown; one Reddit snippet says "natural colors" can wash images out |
| Edit drift and accumulating blur | Restate preserve list each turn; restart from the original; composite pixel-exact regions | Official guidance plus forum anecdotes |
| Grain/noise on surfaces | "LESS DETAILS"; follow-up "Remove the noise from the image, while keeping all the lines"; new session ([OpenAI forum](https://community.openai.com/t/collection-of-gpt-image-generator-2-0-issues-bugs-and-work-around-tips-check-first-post/1379535)) | Forum anecdote |
| Plastic faces | Specify real skin texture and no retouching; avoid "flawless" ([Cloudinary](https://cloudinary.com/guides/image-generation/how-to-make-ai-images-look-real)); a forum thread reports plastic faces in gpt-image-2 product edits | Vendor plus forum |
| Wrong aspect ratio or crop | State ratio and orientation; resize afterward | Community |
| Numbers wrong in charts/slides | Supply the data, verify every figure, including percentages the model adds; use Figma or code charts when exact | Official |
| False transparency | Use PNG/WebP with `background="transparent"`; check decoded alpha including hair, glass and shadow edges | Official, but support is disputed (see section 2) |
| Character drift | Character sheet reference plus "Do not redesign the character"; full identity block each scene | Official, no metrics |
| Hidden rewriting or context bleed | "Send as is", ask for the sent prompt, new chat for unrelated batches; repeated prompts in one ChatGPT session can return near-identical results | Community |
| Refusals and policy | Real-person political, sexual or compromising depictions are prohibited with filters at prompt and image layers ([OpenAI Images 2.0 safety](https://deploymentsafety.openai.com/chatgpt-images-2-0)); API can refuse what ChatGPT accepts, and one report shows over-refusals with `moderation: low`. Use original characters and licensed likenesses; no jailbreaks | Official for policy; rules for copyrighted characters and commercial rights were not retrieved |

Outputs from ChatGPT, Codex and the API carry C2PA metadata and SynthID watermarks, except models slated for deprecation (gpt-image-1, 1.5); screenshots strip C2PA and heavy compression degrades SynthID ([OpenAI Help](https://help.openai.com/en/articles/8912793-c2pa-and-synthid-in-openai-generated-images)). Hands and anatomy fixes have no credible source in the notes.

## What is solid, what is anecdotal

Strongest evidence (OpenAI documentation): the structure and ordering, the edit and reference-role grammar, one-change iteration, the text recipe, compositing for pixel-exactness, and the verification checklist ("Can you read every word, and does it match the requested text? Did the edit change only what you requested?"). Moderate evidence (consistent across independent blogs, no tests): visual facts over praise words, camera and lighting cues, meta-prompting with an LLM, starting new chats. Weakest: JSON superiority, lens/ISO resolution claims (the DEV.to author explicitly calls the optics claim unverified), "99% text accuracy", UGC-realism cues, persona expert panels, prompt-word-order weighting, and thinking-mode trigger phrases. Reddit and Hacker News content was not retrievable, many example prompts are truncated excerpts, and a few fetched pages were summarized from the first ~100k of ~143k characters, so full OpenAI prompt text should be checked at source. No sourced Stable Diffusion comparison, outpainting recipe, book-cover prompt, or commercial-rights text was found.

## Conclusion

The practical shift from the DALL-E era is that the prompt is now a contract with a model that does what you say, so the winning habit is writing down the things a client brief would contain: use, hierarchy, exact copy, palette, and a "do not change" list. The pro-persona trick is best understood not as magic wording but as a way to force that brief into existence, with an LLM expanding vague intent into labeled sections while you retain judgment; the lack of any controlled test of persona versus plain prompts is the most important open question. Next steps worth testing in your own setup: a short versus structured prompt baseline per use case, whether `background="transparent"` and `input_fidelity` behave as documented on your chosen model, and whether quality or complexity settings change text accuracy more than prompt rewording does.
