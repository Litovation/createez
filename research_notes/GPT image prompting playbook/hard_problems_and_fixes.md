# GPT Image Generation: Hard Problems and Proven Fixes (as of Dec 2026)

Model-name caveat: sources use a moving set of names. Chronology reconstructed from sources: gpt-image-1 (shut down 2026-10-23) -> gpt-image-1.5 -> gpt-image-2 (snapshot 2026-04-21; now marked Deprecated on its model page) -> gpt-image-2.5 and 2.6, each in "flare" (fast) and "sunburst" (detail/precise edits) variants. Claims below are tagged with the model named by the source. Several fetches were summarized by a small model over truncated pages (first ~100k of ~143k chars), so verify exact numbers on the live docs.

## 1. Text-in-image (typography accuracy, multilingual, failures)

### Takeaway
Quote the exact copy, state where/how often it appears and its typography, ask for "no extra text", spell odd words letter by letter, and raise quality for small text. Official docs still admit text placement/clarity "can still be imperfect"; non-Latin support improved sharply in gpt-image-2 but independent failure data is thin.

### Cited Findings
- Official recipe (GPT-Image-2.6 guide): quote required copy, give position and typography, spell unusual words/brand names letter by letter if needed, then check output. Example wording: render the tagline "exactly once, clearly and legibly, integrated into the ad layout"; billboard: "bold sans-serif, high contrast, centered, clean kerning" (model gpt-image-2.6-sunburst/flare, 1024x1536, quality medium). — [OpenAI prompting cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)
- Billboard example wording: exact headline in quotes ("Fresh and clean") plus "Ensure text appears once and is perfectly legible." Holiday card: text given verbatim; packaging: "include only that text." — [OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)
- For small lettering, dense info, or multiple fonts, compare medium vs high quality; use quality="high" for diagrams/slides with labels; ask to avoid tiny text and clutter. — [OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting)
- fal's gpt-image-2 guide: mark copy as "EXACT TEXT"/"verbatim", wrap in quotes or ALL CAPS, add "no extra words" and "no duplicate text", spell hard words letter by letter, finish clause "100 percent readable and physically believable". — [fal.ai](https://fal.ai/learn/tools/prompting-gpt-image-2)
- Official limitation list: "Text placement and clarity can still be imperfect"; precise placement in layout-sensitive designs is difficult; complex prompts may take up to 2 minutes. — [OpenAI image generation guide](https://developers.openai.com/api/docs/guides/image-generation)
- Translating text inside an image is an official edit example ("Translate the text in the infographic to Spanish. Do not change any other aspect of the image."); check for words left in the original language. — [OpenAI prompting guide](https://developers.openai.com/api/docs/guides/image-prompting)
- Multilingual: OpenAI reports "significant gains" for Japanese, Korean, Chinese, Hindi, Bengali (ChatGPT Images 2.0 / gpt-image-2 era). — [Engadget](https://engadget.com/ai/chatgpt-images-20-is-better-at-rendering-non-latin-text-190000153.html), [Scenario](https://www.scenario.com/blog/gpt-image-2-on-scenario)
- Blog advice (vendor-grade, unverified): state script and direction ("Arabic text reading right-to-left"); check Arabic letter joining/ligatures; error probability rises with longer phrases. The "~99% text accuracy" figure circulates in marketing blogs and I could not trace it to a primary benchmark. — [Framia guide](https://framia.converge.ai/page/de-DE/news/gpt-image-2-mehrsprachiges-text-rendering), [DEV Community](https://dev.to/_46ea277e677b888e0cd13/gpt-image-20-is-here-99-text-accuracy-48-languages-8-sequential-images-per-prompt-4l00)
- Community "issues and workarounds" thread for gpt-image-2 lists persistent noise on structured surfaces/clouds; "LESS DETAILS" reduces it (at cost of variety). Cleanup follow-up reportedly helps: "Remove the noise from the image, while keeping all the lines." — [OpenAI community collection](https://community.openai.com/t/collection-of-gpt-image-generator-2-0-issues-bugs-and-work-around-tips-check-first-post/1379535)

### Inferences
- Copy-paste text template: `Text (exact, verbatim, render once): "SUMMER SALE". Font: bold geometric sans-serif, all caps, white on dark navy, centered in the top third, ~15% of image height. No other text, logos or watermarks.`
- Fewer words = fewer errors; put text in a separate edit pass if the scene is complex (generate scene, then edit "add the text ... change nothing else"), and verify by eye or OCR.
- Use quality high/xhigh for any text under roughly caption size.

### Gaps
- No systematic per-language error rates or Reddit/forum reports on non-Latin failures found.
- Exact max safe word count not published.

## 2. Editing / inpainting / multi-image / transparency / drift

### Takeaway
Use short "change only X; keep everything else identical" prompts with a separate preserve list, one change per turn, labeled multi-image roles, and composite for pixel-exact regions. Repeated edit chains degrade; restart from the original when possible.

### Cited Findings
- Separate change from constraints; examples: "replace ONLY the white chairs with chairs made of wood" (preserve camera angle, lighting, floor shadows, surrounding objects); "Remove the flower from man's hand. Do not change anything else." — [OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)
- Multi-image: number inputs and assign roles: "Place the dog from the second image into the setting of image 1, right next to the woman. Do not change anything else." — [OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)
- Edits accept up to 16 reference images (file IDs or URLs) per fal's guide; OpenAI's own docs I read do not state a maximum (example uses four). — [fal.ai](https://fal.ai/learn/tools/prompting-gpt-image-2); [OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation)
- Masks: prompt-based, may not follow exact mask shape; mask applies to the first input image. — [OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation)
- New "markup" edits (2.5/2.6 models, Image API): draw a circle/annotation on a transparent PNG with same pixel dimensions as first image, send as `markup`; cannot be combined with `mask`; 50 MB / 16,777,216 px limits. — [OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation)
- input_fidelity: gpt-image-1 / 1.5 supported "high"/"low" (gpt-image-1-mini low only); for gpt-image-2 omit it (always high fidelity; more input tokens); for 2.6 the guide says omit it. High fidelity cost ~4096 extra input tokens on square images (gpt-image-1 community report). — [OpenAI API reference](https://developers.openai.com/api/reference/resources/images/methods/edit), [OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation), [community](https://community.openai.com/t/gpt-image-1-input-fidelity/1317640)
- Style transfer: "Use the same style from the input image and generate a man riding a motorcycle on a white background." — [OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)
- Transparent cutout: "Extract the product from the input image and isolate it on a fully transparent background"; set background="transparent" with png/webp; a drawn checkerboard is not transparency; add "Do not add a solid backdrop, checkerboard, scenery, or shadow" and check the alpha channel. — [OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide), [OpenAI prompting guide](https://developers.openai.com/api/docs/guides/image-prompting)
- Transparency conflict: OpenAI's gpt-image-2 table calls transparent backgrounds "in preview"; Cloudflare says gpt-image-2 does not support it and points to gpt-image-1.5. — [Cloudflare](https://developers.cloudflare.com/ai/models/openai/gpt-image-2/)
- Drift: official guidance says repeated edits can still change preserved details; restate constraints, inspect each result, and for regions that must stay identical composite the approved edit back into the original. — [OpenAI prompting guide](https://developers.openai.com/api/docs/guides/image-prompting)
- Community: edited images blur/gain compression artifacts after ~2 edits (reported mainly in ChatGPT; one user saw less via API); gpt-image-1.5 API degraded after a few passes; high-fidelity chains on gpt-image-1 got grainy. — [Bug thread](https://community.openai.com/t/bug-edited-images-significantly-degrade-in-quality/1395704), [gpt-image-1 grain thread](https://community.openai.com/t/multiple-gpt-image-1-high-fidelity-edits-lead-to-grainy-result/1320474)
- Community: gpt-image-2 plastic-looking faces in product edits. — [thread](https://community.openai.com/t/gpt-image-2-produces-plastic-looking-faces-in-product-edit/1394653)
- Outpainting: no official dedicated recipe found; see inference.

### Inferences
- Edit template: `Change ONLY: [X]. Keep identical: [face, pose, framing, lighting, colors, background, text]. Do not add or remove anything else.` Repeat the preserve list each turn.
- Outpainting workaround (untested here): place image on a larger transparent/neutral canvas, pass as image (optionally with mask over the new area), prompt "extend the scene to fill the canvas; keep the original region unchanged"; then composite the original on top.
- Always edit from the original master with a fresh combined instruction rather than chaining 5+ edits.

### Gaps
- Official max input-image count unverified; no cited source for outpainting; no quantified drift rates.

## 3. Character and brand consistency

### Takeaway
Generate an anchor/character sheet first, feed it back as a labeled reference, and restate identity details plus "Do not redesign the character" each time. Official docs concede recurring characters/brand elements may not stay consistent.

### Cited Findings
- Official limitation: recurring characters or brand elements may not stay visually consistent across generations. — [OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation)
- Identity-preserving wording: "Do not change her face, facial features, skin tone, body shape, pose, or identity in any way" (clothing-change edit). — [OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)
- Build a reusable character reference, then repeat defining details (outfit, colors, personality) and "Do not redesign the character"; "same style as before" is not enough, restate critical constraints. Children's-book flow: "Continue the children's book story using the same character." — [OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)
- Reference sheets with front/back/side views and expressions work as anchors; label each input by role. — [fal.ai](https://fal.ai/learn/tools/prompting-gpt-image-2)
- In ChatGPT sessions, outputs can reuse earlier-image data and repeated prompts give near-identical results; start a new session for variants (community report, gpt-image-2). — [community collection](https://community.openai.com/t/collection-of-gpt-image-generator-2-0-issues-bugs-and-work-around-tips-check-first-post/1379535)

### Inferences
- Brand style guide as prompt: pass logo + palette swatch images, name them ("image 1 = logo, do not alter; image 2 = palette"), give hex codes and fonts in text, and require "logo exactly as in image 1".
- Storyboard: one prompt per panel, each with the full identity block + the anchor image, not "same character as before."

### Gaps
- No quantitative consistency benchmarks; no verified guidance on LoRA-like persistence (none exists in API).

## 4. Photorealism / avoiding the "AI look"

### Takeaway
Describe a real photograph (lens, light, surface wear, ordinary background), ask for real skin texture and no retouching, and avoid praise tags ("masterpiece", "8K", "flawless"). Treat camera terms as appearance cues only.

### Cited Findings
- Say "photorealistic"/"real photograph"; example: "35mm film photograph, medium close-up at eye level, using a 50mm lens", "soft coastal daylight", "shallow depth of field"; exclusions: "No glamorization, no heavy retouching", "Avoid cinematic lighting, dramatic color grading, or stylized composition"; "real skin texture, worn materials, and everyday detail"; "honest and unposed". "Treat camera specifications as cues for appearance, not a guarantee of exact physical simulation." — [OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide), [OpenAI prompting guide](https://developers.openai.com/api/docs/guides/image-prompting)
- Insert-person edit: "The image should look like a real photograph someone could have taken." — [OpenAI cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)
- Use concrete facts ("overcast daylight", "brushed aluminum", "50mm documentary feel"), not "stunning"/"8K"; avoid stacked style tags. — [fal.ai](https://fal.ai/learn/tools/prompting-gpt-image-2)
- Amateur/UGC cues (vendor blogs, gpt-image-2/2.5): amateur flash snapshot, harsh on-camera flash, hotspot on faces, dark background falloff, slight motion blur, slightly tilted framing; "natural smartphone photography aesthetic, slightly imperfect candid framing, realistic skin pores"; iPhone traits (slight computational softness, edge falloff, ordinary white-balance imperfection); relaxed not posed expressions. — [Hedra](https://www.hedra.com/blog/make-ai-images-look-like-real-photos-prompting), [GoEnhance](https://www.goenhance.ai/prompts/image-prompts/avoid-artificial-skin-smoothing-exaggerated-facial-features), [Atlas Cloud](https://www.atlascloud.ai/blog/tips/gpt-image-2.5-json-prompts-ugc-selfies)
- Stating what to keep (pores, fine lines) works better than only banning "plastic skin"; "flawless skin, perfect face" produces the plastic look. Edits may shift skin tone (orange/ashy). — [Cloudinary](https://cloudinary.com/guides/image-generation/how-to-make-ai-images-look-real), [eWeek](https://www.eweek.com/news/ai-photo-editing-prompts-realistic-images/)

### Inferences
- UGC template: `Candid iPhone photo, slightly off-center, natural window light, unposed relaxed expression, visible skin pores and fine lines, no retouching, mild noise, ordinary cluttered background. Not cinematic, no color grading.`

### Gaps
- UGC sources are marketing blogs, not controlled tests; no OpenAI-official UGC section.

## 5. Safety / policy limits, provenance, commercial rights

### Takeaway
Real-person political/sexual/sensitive or compromising depictions are prohibited and filtered at prompt and image layers; API can refuse things ChatGPT accepts. Outputs carry C2PA + SynthID. I found no authoritative current text on copyrighted characters or on commercial rights.

### Cited Findings
- OpenAI's safety documents for ChatGPT Images 2.0/2.5: images of real people, places or events that are political, sexual or otherwise sensitive violate usage policies; safeguards at prompt (text) and image layers; long-tail categories include fabricated/compromising depictions of real people, religious figures/satire, jailbreak attempts. — [Images 2.0 safety doc](https://deploymentsafety.openai.com/chatgpt-images-2-0), [Images 2.5](https://deploymentsafety.openai.com/chatgpt-images-2-5)
- API moderation param: auto (default) or low (less restrictive); blocked requests return a 400 moderation_blocked (third-party description). Community report of over-refusals on gpt-image-2 with moderation:low where ChatGPT succeeded. — [OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation), [community thread](https://community.openai.com/t/api-issue-moderation-over-refusals-on-gpt-image-2-with-moderation-low-where-chatgpt-always-succeeds/1388964), [apiyi](https://help.apiyi.com/en/fix-gpt-image-2-moderation-blocked-400-error-en.html)
- Org verification may be required for GPT Image models; use `safety_identifier` (<=128 chars; `user` deprecated). — [OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation)
- March 2025 (4o image gen): OpenAI loosened policy to allow public-figure images with opt-out; reports of copyrighted-style (Ghibli) reproduction. Dated; current rules not confirmed. — [TechCrunch](https://www.techcrunch.com/2025/03/28/openai-peels-back-chatgpts-safeguards-around-image-creation), [Decoder](https://the-decoder.com/openai-outlines-new-image-generation-rules-for-chatgpt/)
- Provenance: images from ChatGPT, Codex and API carry C2PA metadata and SynthID watermarks (API except models slated for deprecation: gpt-image-1, 1.5). C2PA is lost via screenshots/conversion; SynthID survives light edits/cropping but not heavy cropping/compression. Do not intentionally strip. — [OpenAI Help](https://help.openai.com/en/articles/8912793-c2pa-and-synthid-in-openai-generated-images)

### Inferences
- Legit workarounds: use original characters/archetypes ("a generic detective in a trench coat") rather than named IP; use fictional or stylized people rather than named real individuals; supply your own licensed photos/likenesses you have rights to; do not attempt jailbreaks (policy violation).
- Commercial rights: OpenAI terms generally assign output to the user, but I did not retrieve the text; confirm in OpenAI Terms of Use/Service Terms.

### Gaps
- No current OpenAI text on copyrighted-character refusals for gpt-image-2.x; no retrieved commercial-use/ownership terms; third-party "get around the policy" guides intentionally not relied on.

## 6. API tips (tiers, sizes, cost, latency, formats, streaming)

### Takeaway
Pick model by need (flare = fast, sunburst = precise edits), use quality tiers deliberately, jpeg for speed, partial_images for streaming; budget ~$0.006/$0.053/$0.211 per 1024x1024 image (gpt-image-2 low/med/high).

### Cited Findings
- Models: gpt-image-2 (snapshot gpt-image-2-2026-04-21, listed Deprecated; endpoints /v1/images/generations, /v1/images/edits, Batch; rate limits Build 250k TPM/20 IPM, Launch 3M/150, Grow 8M/250). — [model page](https://developers.openai.com/api/docs/models/gpt-image-2)
- 2.5/2.6 flare/sunburst quality: low, medium, high, xhigh, max, auto (default auto); earlier models up to high. gpt-image-1 shut down 2026-10-23; migrate to gpt-image-2.5 flare/sunburst. — [OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation), [cookbook](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)
- Sizes: recommended 1024x1024, 1536x1024, 1024x1536; custom WxH multiples of 16, ratio <=3:1, max edge 3840, total pixels 655,360-8,294,400; >2560x1440 experimental. — [OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation)
- Pricing: image output $30/1M tokens; input image $8/1M, text $5/1M. gpt-image-2 estimates at 1024x1024: ~$0.006 low, $0.053 medium, $0.211 high; 1024x1536/1536x1024 ~$0.005/$0.041/$0.165; Batch reportedly $15/1M output (50% off). Each streaming partial image adds 100 output tokens. Check `usage` in responses. — [OpenAI community calculator thread](https://community.openai.com/t/gpt-image-2-output-pricing-calculator-online-and-in-your-code/1382699), [guide](https://developers.openai.com/api/docs/guides/image-generation), [Apidog](https://apidog.com/blog/gpt-image-2-5-flare-vs-sunburst-vs-gpt-image-2/)
- Note conflict: Apidog lists 2.5 flare/sunburst high at ~$0.053 vs gpt-image-2 high ~$0.211; the same Apidog page's low-quality figures differ across sources (Tech Insider $0.011 vs calculator $0.006). Treat as estimates.
- Latency: complex prompts up to ~2 min; one user: flare ~35-40s vs gpt-image-2 ~104s (single anecdote); jpeg faster than png. Arena scores: sunburst 1421 t2i / 1520 edit; flare 1399 / 1491; gpt-image-2 1381 / 1461. — [OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation), [Apidog](https://apidog.com/blog/gpt-image-2-5-flare-vs-sunburst-vs-gpt-image-2/)
- Output: png default, jpeg, webp; output_compression 0-100 for jpeg/webp; background="transparent" needs png/webp. Streaming: partial_images 0-3. Responses API tool `action`: auto/generate/edit. n variations supported via `n` (not verified in fetched text). — [OpenAI guide](https://developers.openai.com/api/docs/guides/image-generation)
- gpt-image-1 returns base64 only (no response_format). — [community](https://community.openai.com/t/gpt-image-1-input-fidelity/1317640)

### Inferences
- Draft with low/flare at small size, finalize with high on sunburst; use Batch for bulk.

### Gaps
- Official per-image table not retrieved; 2.5/2.6 per-image prices unverified; `n` max not confirmed.
