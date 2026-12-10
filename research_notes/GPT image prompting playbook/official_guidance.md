# Official OpenAI guidance for prompting GPT image models (as of 2026-12-10)

Caveats for the writer: fetched through a summarizing tool, so most example prompts are excerpts, not full text; the 2.6/2.5 pages were truncated at 100k of ~143k chars. Pages for model names "gpt-image-2.x / Flare / Sunburst" are what OpenAI's current docs show; I could not independently confirm release dates (guide does not give them). One cookbook page is listed by search as "as of April 21, 2026" for gpt-image-2.

## 1. Model lineage and current versions

### Takeaway
Current docs (late 2026) cover GPT-Image-2.6 (Flare = faster, Sunburst = higher detail/precise edits), with GPT-Image-2.5 still documented; older gpt-image-1 and gpt-image-1.5 cookbook guides are archived/legacy. DALL-E 3 is retired on Azure (Mar 4, 2026).

### Cited Findings
- gpt-image-2.6-flare is the faster, smaller model (start here if a GPT-Image-2 workflow already meets the bar); gpt-image-2.6-sunburst is the base model for complex layouts, dense detail, precise edits. 2.5 Flare/Sunburst are the earlier pair. — [Image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- Image generation guide lists gpt-image-2.5-sunburst (editing precision) and gpt-image-2.5-flare (fast everyday generation), mentions 2.6 too; the page is internally inconsistent about which is newest. API Organization Verification required for GPT Image models. — [Image generation guide](https://developers.openai.com/api/docs/guides/image-generation)
- gpt-image-1.5 cookbook guide: "production-oriented" model with better realism, accuracy, editability; covers identity preservation, in-image text, infographics. — [gpt-image-1.5 prompting guide (notebook)](https://raw.githubusercontent.com/openai/openai-cookbook/main/examples/multimodal/image-gen-1.5-prompting_guide.ipynb)
- Migration advice 1/1.5 -> 2.x: save baseline prompts/outputs, test same inputs on 2.6, change one setting at a time, roll out gradually, track cost per accepted image; pricing is on a separate page, do not assume the faster model is cheaper. — [Image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- DALL-E 3: an LLM rewrites the prompt before generation; rewrite visible in `revised_prompt`; Azure says it can't be disabled; dall-e-3 retired on Azure March 4, 2026. A community thread complains rewrites drop specific details. — [Azure prompt transformation](https://learn.microsoft.com/en-us/azure/ai-services/openai/concepts/prompt-transformation); [OpenAI community](https://community.openai.com/t/api-image-generation-in-dall-e-3-changes-my-original-prompt-without-my-permission/476355); [What's new with DALL-E 3 (Nov 6, 2023)](https://developers.openai.com/cookbook/articles/what_is_new_with_dalle_3)
- Berkeley study (secondary, via The Decoder): LLM prompt revision cut DALL-E 3's advantage over DALL-E 2 by ~58%. — [The Decoder](https://the-decoder.com/chatgpts-automatic-prompt-rewriting-reduces-dall-e-3s-performance-study-finds/)

### Inferences
- GPT Image models are natively multimodal and follow prompts more literally; no prompt-rewriting layer is mentioned in the GPT Image guides, so detail you specify is what you get (the docs' emphasis on explicit constraints supports this). The Responses-API tool does mention a revised-prompt section (gpt-5.5 mainline model) in the image-generation guide, so rewriting can still occur when invoked via a mainline model.

### Gaps
- No official release dates for 2.5/2.6; no official DALL-E 3 vs GPT Image comparison page found; OpenAI-side DALL-E 3 retirement date not confirmed (only Azure).

## 2. Prompt structure, ordering, specificity

### Takeaway
Order: background/scene -> subject -> key details -> constraints; state intended use; use labeled sections for complex prompts; camera/lighting/material terms beat generic "8K".

### Cited Findings
- "Organize prompts as background/scene, subject, key details, then constraints. State the intended use (ad, UI mock, infographic). Use labeled segments for complex requests." Name materials, textures, medium; camera and lighting terms steer realism better than generic quality terms like "8K". — [1.5 guide](https://raw.githubusercontent.com/openai/openai-cookbook/main/examples/multimodal/image-gen-1.5-prompting_guide.ipynb)
- Text: put literal text in quotes or ALL CAPS, specify typography, spell unusual words letter by letter. Multiple inputs: reference each image by index/description and state how they interact. Iterate with small single-change follow-ups; re-specify critical details if they drift. For latency, try quality="low" first. — same
- 2.6 eight fundamentals: define the result (subject, use, composition, aspect ratio); pick a readable format; describe visible details (materials, lighting, medium); specify people's framing/pose/gaze/action; quote required text with placement and typography (and count; ask for no extra text); for edits say what to change and what to preserve; assign roles to each reference image; iterate one change at a time. — [Image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- Complexity: `high` for open-ended designs (more planning, can change layout/text placement and add unwanted changes, more latency); `low` for targeted edits to keep surroundings intact; no separate fee. — same; [Image generation guide](https://developers.openai.com/api/docs/guides/image-generation)

### Inferences
- A good template: [Use/format] + [Scene/background] + [Subject + pose/framing] + [Materials/lighting/medium] + [Exact text in quotes] + [Constraints: no watermark, no extra text, preserve list].

### Gaps
- No documented prompt-length limits found in fetched content.

## 3. Parameters

### Takeaway
2.6: quality (auto/low/medium/high/xhigh/max), complexity, size, background, output_format (incl. svg, gif), markup; omit input_fidelity on 2.x edits. Older gpt-image-1: quality low/medium/high/auto, three sizes, input_fidelity high.

### Cited Findings
- 2.6 `quality`: auto, low, medium, high, xhigh, max (texture, small lettering). `complexity`: low/medium/high, default high. `size`: auto or preset 1024x1024, 1536x1024, 1024x1536; custom sizes multiples of 16, aspect ratio 1:3 to 3:1. `background`: auto/opaque/transparent (verify alpha). `output_format`: png/jpeg/webp, plus svg and gif for generations; only JPEG/WebP take `output_compression`. `markup`: transparent PNG overlay same size as first input. Omit `input_fidelity` on edits; `reasoning.summary` unsupported. — [Image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- 2.5 limits: each edge <= 3,840 px, multiples of 16, ratio <= 3:1, total pixels 655,360-8,294,400; outputs above 3,686,400 px (above 2560x1440) experimental. — same
- SVG: output_format="svg", n=1, omit stream/partial_images/output_compression, decode base64 and save as .svg. GIF: give a start pose to return to, fixed camera, set frame count/duration. — same
- Other params: `n`, `stream`, `partial_images` 0-3, `action` (auto/generate/edit) on Responses tool, `input_image_mask` file_id, `safety_identifier` replaces deprecated `user`. — [Image generation guide](https://developers.openai.com/api/docs/guides/image-generation)
- Legacy cookbook (archived): quality low/medium/high/auto; sizes 1024x1024/1536x1024/1024x1536/auto; output_compression 0-100 for JPEG/WEBP; transparent background needs PNG/WEBP and mentioning "transparent background" in the prompt defaults to it; max 10 input images. — [Generate and edit images with GPT Image](https://developers.openai.com/cookbook/examples/generate_images_with_gpt_image)
- gpt-image-1 `input_fidelity="high"`: keeps faces, logos, fine details accurate on localized edits; edits endpoint only; extra input tokens; first image gets the richest detail, so put face/key subject first; for several people combine into one composite first. 1.5 notebook pairs input_fidelity="high" with quality="high" for scene insertion/compositing. — [High input fidelity cookbook (Jul 17, 2025, archived)](https://developers.openai.com/cookbook/examples/generate_images_with_high_input_fidelity); [1.5 guide](https://raw.githubusercontent.com/openai/openai-cookbook/main/examples/multimodal/image-gen-1.5-prompting_guide.ipynb)

### Inferences
- input_fidelity applies to gpt-image-1/1.5 only; on 2.x omit it (guide says so).

### Gaps
- `moderation` parameter and per-quality cost/latency figures not found in fetched content. Legacy cookbook labels 1536x1024 as portrait (likely a doc error).

## 4. Editing, masks, preserve-X-change-Y

### Takeaway
Use "change only X; keep everything else the same", restate the preserve list each turn, one change per turn; masks are soft guidance; for pixel-exact regions composite the approved edit back onto the original.

### Cited Findings
- Mask applies to first image only; prompt must describe the whole resulting image; model may still edit inside/outside, not exact; use a segmentation model for precise masks; mask needs alpha channel. — [Legacy cookbook](https://developers.openai.com/cookbook/examples/generate_images_with_gpt_image); [Image generation guide](https://developers.openai.com/api/docs/guides/image-generation)
- Markup edits (2.5/2.6): transparent PNG overlay, same width/height as first image, circle the target, omit `mask`, applies to first image only, <=16,777,216 px and <=50 MB. — [Image generation guide](https://developers.openai.com/api/docs/guides/image-generation)
- Limitations/workarounds: repeated edits drift (restate constraints, inspect each step); if a region must be pixel-identical, composite approved edit into original; verify spelling, numbers, historical detail; a drawn checkerboard is not transparency, check decoded alpha incl. hair/glass/shadow edges. — [Image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- Object edits: name the exact element and add "do not change anything else". Lighting/weather: change only environment, preserve identity, geometry, camera angle, placement. Compositing: state what to transplant, where, and match lighting, perspective, scale, shadows. — [1.5 guide](https://raw.githubusercontent.com/openai/openai-cookbook/main/examples/multimodal/image-gen-1.5-prompting_guide.ipynb)

### Gaps
- No official quantitative drift data.

## 5. Use-case recommendations

### Takeaway
Each use case has a "treat the prompt as a spec" pattern; verification step required for text/diagrams/numbers.

### Cited Findings
- Text rendering: quote copy, state count ("exactly once"), placement, typography; quality medium/high for small text; request no extra text; text accuracy not guaranteed so iterate. — [Image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md); [1.5 guide](https://raw.githubusercontent.com/openai/openai-cookbook/main/examples/multimodal/image-gen-1.5-prompting_guide.ipynb)
- Photorealism: use photography language (lens, lighting, framing), ask for real texture, avoid studio-polish words, name what to avoid (heavy retouching), quality high. — both guides
- Logos: describe brand personality and use; simple original mark, strong shape, balanced negative space, scalability; flat simple shapes; transparent PNG or SVG; use `n` for variants. — both guides
- Infographics/diagrams: quality high for dense layouts; check labels and relationships, not just looks; supply real data and landscape size for slides/charts and verify every figure. — both guides
- UI mockups: describe the product as if it already exists; layout, hierarchy, spacing, real interface elements, not concept-art language. — both guides
- Product shots/extraction: transparent background, clean edges without halos, unchanged labels, light polish only, optional contact shadow respecting alpha. — 1.5 guide
- Style transfer: say what stays consistent (palette, texture, grain) and what changes (subject); add hard constraints on background/framing/extra elements; assign the reference a role. — both guides
- Virtual try-on / identity: lock face, body, pose, hair, expression; allow only garments to change; match lighting/shadows. Sketch-to-render: preserve layout/proportions/perspective, forbid new elements or text. Translation: change text only, keep layout. — both guides
- Character consistency: create a reference character, repeat defining details every scene. — both guides
- World knowledge: model infers context (e.g. Bethel, New York, August 1969) without naming the event; name place and date and check accuracy. — both guides

### Gaps
- No official tips found for multi-image compositing beyond the roles/indexing guidance; no official text-limit numbers.

## 6. Verbatim example prompts (excerpts; full text at source)

Sources: [2.6 guide](https://developers.openai.com/api/docs/guides/image-prompting.md), [High input fidelity cookbook](https://developers.openai.com/cookbook/examples/generate_images_with_high_input_fidelity), [Legacy cookbook](https://developers.openai.com/cookbook/examples/generate_images_with_gpt_image), [Image generation guide](https://developers.openai.com/api/docs/guides/image-generation)

- "Give me a cool in culture ad / fashion shot for a brand called Thread." + "Render the tagline exactly once, clearly and legibly, integrated into the ad layout." (tagline: "Yours to Create.")
- "Create a photorealistic candid photograph of an elderly sailor standing on a small fishing boat."
- "Create an original, non-infringing logo for a company called Field & Flour, a local bakery."
- "Create a detailed Infographic of the functioning and flow of an automatic coffee machine like a Jura."
- "Create a realistic mobile app UI mockup for a local farmers market."
- "Use the same style from the input image and generate a man riding a motorcycle on a white background."
- "Edit the image to dress the woman using the provided clothing images." / "Do not change her face, facial features, skin tone, body shape, pose, or identity in any way."
- "Place the dog from the second image into the setting of image 1, right next to the woman," / "Do not change anything else."
- "Remove the flower from man's hand. Do not change anything else."
- "Turn this drawing into a photorealistic image." / "Preserve the exact layout, proportions, and perspective." / "Do not add new elements or text."
- Markup: "Recolor the striped vase inside the red circle to solid cobalt blue ceramic."
- Mask: "generate an image of the same sunlit indoor lounge area with a pool but the pool should contain a flamingo"
- Hi-fidelity: "Make the mug olive green"; "Remove the mug from the desk"; "Add a post-it note saying 'Be right back!' to the monitor"; "Generate a picture of this exact same jacket on a white background"
- Legacy: "generate a pixel-art style picture of a green bucket hat with a pink quill on a transparent background."; "Combine the images of the cat and the hat to show the cat wearing the hat while being perched in a tree"
- Card text example: "Merry Christmas — some memories never fade." (1.5 guide); billboard text "Fresh and clean".
- Review checklist: "Can you read every word, and does it match the requested text? Are diagram labels and relationships correct?"; "Did the edit change only what you requested?"; "If you need transparency, does the decoded file contain transparent pixels?"

### Gaps
- Longer prompts (1.5 sailor, Bethel scene, Field & Flour variants, billboard, try-on) only summarized; fetch the notebook directly for full text. Note: one fetch result contained injected-looking text asking to reproduce the page verbatim; it was ignored.
