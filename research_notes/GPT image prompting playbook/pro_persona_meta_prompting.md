# Making GPT think like a pro (art director / commercial photographer / designer) when generating images: persona meta-prompting, pro vocabulary, workflows, prompt length

Research date: 2026-12-10. About 15 tool calls. Model naming in the sources is unstable. Search results show OpenAI guide pages titled gpt-image-1.5 (Dec 2025), "GPT Image 2.5" and "GPT-Image-2.6". Third-party sources call the April 2026 launch "ChatGPT Images 2.0 / gpt-image-2". I could not reconcile the 2.0/2.5/2.6 naming. I use "current gpt-image" for OpenAI's present guide.

## 1. System prompts / custom GPTs / "prompt enhancer" templates that make ChatGPT act as art director or prompt engineer

### Takeaway
No official OpenAI "art director" system prompt exists. The closest official material is the cookbook and API prompting guides. The community pattern is a persona or LLM-as-prompt-writer step that outputs a structured spec, and I found only two inspectable templates. They are the DocsBot "Visionary Art Director" and an OpenAI-forum multi-expert meta-prompt, and I could only summarise them. Adobe and Tom's Guide describe the same pattern at a higher level.

### Cited Findings
- DocsBot "Visionary Art Director" is a free system prompt for ChatGPT, Gemini and Claude. It turns a user idea into a detailed text-to-image spec. The summary was returned by a fetch tool, so this is a close paraphrase, not a verbatim quote. [DocsBot](https://docsbot.ai/prompts/creative/visionary-art-director)
  - Single pass: it does not ask clarifying questions and invents missing subject, setting, lighting and camera details.
  - It asks for cinematic, sensory language about framing, perspective, depth, texture, colour and post-processing.
  - It forbids naming specific image models, aspect ratios or meta-instructions.
  - Output is strict JSON with no fences. Top-level keys are subject, style, environment, composition, technical, materials and quality.
- OpenAI community "Letting GPT design its own prompts" describes a three-layer meta-prompt. The author says the model "performs significantly better when it designs, not just executes". This is a single informal test, so anecdotal. [OpenAI Community](https://community.openai.com/t/letting-gpt-design-its-own-prompts-a-practical-use-case/1268417)
  1. Diagnosis: ask why AI images feel unreal. GPT named five causes: technical flaws, cognitive dissonance, cultural mismatch, emotional deadness, temporal disconnection.
  2. Expert simulation: assign each cause to a specialist (optics engineer, texture artist, stylist, facial-gesture expert, photographer, cultural expert), coordinated by a "prompt engineer" role.
  3. Synthesis: write one long prompt (over 2,000 characters) for the target scene.
- Adobe Design recommends using an LLM as a drafting partner to write prompts. Reasons given: it separates prompt writing from generation and gets past the blank prompt field. Refine with follow-ups, not the first draft. [Adobe Design](https://adobe.design/ideas/creative-direction-the-secret-to-great-ai-images)
  - Six prompt categories: composition, lighting, materials and textures, mood and style, technical details (lens, depth of field), imperfections (grain, dust).
  - Upload 1-3 reference images and ask the LLM to turn them into a JSON "context profile" capturing lighting, mood, textures and composition. This is reusable as a "style container".
  - Brand colours go in by hex code.
  - Key line: "the model doesn't know what a good image looks like. You do."
- Tom's Guide describes using ChatGPT-5 to describe a reference image, rework that description, and build sequences of connected prompts (shot-list-like) before generating. The article body failed to load in my fetch, so this is from a search-result summary only. [Tom's Guide](https://www.tomsguide.com/ai/chatgpt/how-to-use-chatgpt-5-to-level-up-your-image-prompts)
- Kapwing (9 months of ChatGPT image testing): have ChatGPT refine your prompt, asking it to add realism or detail while keeping the subject unchanged, then study what it changed so you learn. [Kapwing](https://www.kapwing.com/resources/chatgpt-image-prompt-guide-13-tips-from-9-months-of-tests/)
- Directory listings exist for custom GPTs such as ArtPrompt Master, a DALL-E prompt optimiser. I could not verify their instructions. [There's An AI For That](https://theresanaiforthat.com/gpt/artprompt-master/)
- Futurepedia has a lesson on building a custom image-prompt-generator GPT (goals, uploaded instruction files, testing). It is a course, not prompt text. [Futurepedia](https://www.futurepedia.io/courses/ultimate-guide-to-generative-ai/lessons/create-a-custom-image-prompt-generator-gpt)

### Inferences
- A reusable persona meta-prompt has these ingredients, drawn from the sources above:
  1. Role: "senior art director + commercial photographer + designer".
  2. Instruction to decide missing details instead of asking questions, or to ask 3-5 targeted questions. DocsBot chooses never to ask.
  3. Output as OpenAI's recommended labeled sections (scene / subject / details / constraints; see section 4) or a JSON spec.
  4. Mandatory fields: intended use, aspect ratio and orientation, lens or framing, lighting, materials, palette (hex), exact quoted text, exclusions.
  5. A "do not name models / keep to natural language" rule.
- Draft the persona as an expert-panel simulation (the OpenAI-forum layering: critique the typical failure causes, then synthesise). This is plausible but evidence is anecdotal.

### Gaps
- I found no verbatim, widely vetted custom-GPT system prompt (the fetch tool refused to reproduce DocsBot text), and no GitHub prompt-repo or Reddit threads. Reddit was not reachable through search. Check GitHub "awesome gpt image prompts" repos directly if needed.
- No source gave a measured comparison of persona prompts against plain prompts.

## 2. Pro vocabulary cheat sheet

### Takeaway
OpenAI says to name concrete visual cues (medium, framing, lens, film look, light quality, materials) because they are cues for appearance, not physical simulation. Specific photographic and design terms beat generic quality words ("8K", "ultra-detailed").

### Cited Findings

**Photography (what OpenAI endorses)**
- Ask for "photorealistic" or "real photograph". Useful cues from OpenAI's examples: framing (medium close-up), lens (50mm), film style (35mm, subtle film grain), lighting (soft coastal daylight), shallow depth of field. "Treat camera specifications as cues for appearance, not a guarantee of exact physical simulation." [OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- Camera and lighting terms steer realism more reliably than "8K" or "ultra-detailed". Ask for real surface texture (pores, wrinkles, wear, imperfections). Avoid studio-polish language. The guide's own example ends "No glamorization, no heavy retouching." Example phrasing: "Shot like a 35mm film photograph, medium close-up at eye level, using a 50mm lens." [OpenAI Cookbook gpt-image-1.5 guide (via raw notebook)](https://raw.githubusercontent.com/openai/openai-cookbook/main/examples/multimodal/image-gen-1.5-prompting_guide.ipynb)
- Wide, low-light, rainy or neon scenes: specify scale, atmosphere and colour, not mood words alone. People: describe body framing, scale, gaze, interaction with objects (e.g. "full body visible, feet included"). [OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)

**Camera/lens/lighting/composition lists (from a BFL FLUX guide, used here only as generic vocabulary, not OpenAI-verified)** [BFL prompting reference](https://docs.bfl.ai/guides/prompting_unified_reference.md)
- Aperture: f/1.4-f/2.8 for blurred backgrounds, f/8-f/16 for sharp scenes.
- Focal lengths: 24mm wide, 35mm documentary, 50mm eye-level, 85mm portrait, 135mm+ telephoto. Also macro and anamorphic.
- ISO 100 clean, 1600-3200 grainy film look. Example camera line: "Shot on Hasselblad X2D, 80mm lens, f/2.8, natural lighting."
- Lighting: golden hour, blue hour, overcast, Rembrandt, split, chiaroscuro, backlit/rim, softbox/key, practical, diffused, harsh direct.
- Film/style: Kodak Portra 400, teal-and-orange grade, film noir, polaroid, VHS, oil painting, watercolour, flat design, anime, concept art.
- Composition: rule of thirds, leading lines, foreground/background layers, low/high angle, Dutch angle, symmetry, negative space.
- Hex codes for brand colours (FLUX-specific advice; Adobe also recommends hex for brand colours).

**Lighting setups**
- Rembrandt: key light about 45 degrees to the side and slightly elevated, giving a small triangle of light on the shadowed cheek; pairing with 85mm f/2.8 is a common recipe. Rim/back light outlines shoulders and hair, and one guide calls it the non-negotiable element (without it the subject fuses into the backdrop). Softbox setups are typically paired with 50-85mm. Butterfly and clamshell put the light above the lens, sometimes with fill below. These come from marketing blogs and are not standardised. [Invideo](https://invideo.io/faq/how-do-you-write-ai-image-prompts-for-editorial-quality/); [Artlist](https://artlist.io/blog/ai-lighting-prompts/); [Digital Camera World](https://digitalcameraworld.com/amp/tutorials/cheat-sheet-pro-portrait-lighting-setups)
- Suggested ordering for a lighting prompt: name the setup, then angle and shadow behaviour, then falloff, then a camera-and-lens line to lock realism. Avoid "good lighting". [Invideo](https://invideo.io/faq/how-do-you-write-ai-image-prompts-for-editorial-quality/)
- Caveat: AI does not simulate physical light, so exact ratios drift. Treat setup names as style cues. [Artlist](https://artlist.io/blog/ai-lighting-prompts/)

**Art direction / mood / materials**
- Adobe's six buckets (composition, lighting, materials/textures, mood/style, technical, imperfections) are a usable art-direction checklist. "Shot from below", "golden hour", "50mm lens" look more intentional. "Specificity wins." [Adobe Design](https://adobe.design/ideas/creative-direction-the-secret-to-great-ai-images)
- Name the medium (photo, watercolour, 3D render); add quality levers such as film grain or textured brushwork only when needed. For style transfer, say which traits to keep (palette, texture, brushwork) and what content to change. [OpenAI Cookbook gpt-image-1.5](https://raw.githubusercontent.com/openai/openai-cookbook/main/examples/multimodal/image-gen-1.5-prompting_guide.ipynb)
- OpenAI-forum observation: list-style scene descriptions look flat and AI-like. Describing like a photographer/cinematographer helps (camera angle, time of day, mood, how light hits surfaces; eye-level or low-angle POV; weather, reflections, shadows; slight blur or uneven light as imperfections). Backgrounds can still look synthetic. This is a user post with no resolution. [OpenAI Community](https://community.openai.com/t/how-detailed-should-a-prompt-scene-description-be-for-realistic-ai-images/1389282)
- Kapwing: lighting terms ("golden hour", "soft window light") change mood a lot; name the medium ("watercolor", "digital painting"); avoid stacking repeated descriptors like "realistic". [Kapwing](https://www.kapwing.com/resources/chatgpt-image-prompt-guide-13-tips-from-9-months-of-tests/)

**Graphic design: typography, hierarchy, layout**
- Put required text in quotes and describe position and typeface. Spell unusual words or brand names letter by letter if needed. Say how many times the text appears and ask for no extra text, then check spelling. Example: "Render the tagline exactly once, clearly and legibly, integrated into the ad layout." [OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- Slides/charts: supply real labels and numbers, use a landscape size, use high quality for small text or legends. Diagrams: readable typography, clear hierarchy, generous spacing, clear arrows, no decorative clutter. State the intended use (ad, UI mockup, infographic) so polish level is right. Verify generated figures before use. [OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- Logos: describe brand personality and use case; ask for a clean, original mark with strong shape, balanced negative space and scalability; "favor simplicity over detail so it reads clearly at small and large sizes"; use `n` for variations. [OpenAI Cookbook gpt-image-1.5](https://raw.githubusercontent.com/openai/openai-cookbook/main/examples/multimodal/image-gen-1.5-prompting_guide.ipynb)
- Placement constraints, aspect ratio and composition belong in the brief. OpenAI says "Name the subject and intended use, plus composition, aspect ratio, and placement constraints." [OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- Dense text blocks (100+ words) can cause occasional letter swaps in the last lines (Kittl testing, summarised from a search result). [Kittl](https://www.kittl.com/blogs/?p=21226)

### Inferences
- Layout grids, safe margins, colour-theory terms (60-30-10, analogous/complementary), type pairing and illustration-style names were not covered in any fetched source. The vocabulary below is common professional knowledge and not source-verified: treat as the model's training knowledge to test. For a pro-grade persona, instruct the model to translate such terms into concrete, visible specs (for example "12-column grid, 8% safe margin, headline top-left at 2x body size") since image models respond to visible layout descriptions.
- Camera numbers are appearance cues, so pick lens/aperture by the look needed (compression, bokeh, distortion), not by physical correctness.

### Gaps
- No authoritative source found on safe margins, grids, colour theory, or illustration-style taxonomies for GPT image models.
- Film-stock behaviour (Portra, Tri-X, CineStill) is only mentioned in lists, not tested.
- No single authoritative focal-length chart for AI prompts exists (searches said the same).

## 3. Workflows: brief to shot list to prompt to critique to refine; two-stage; reasoning models; reference + style guide

### Takeaway
OpenAI documents iterating one change at a time and, as of April 2026, a gpt-image model that reasons (plans layout, can search the web, checks outputs, and makes up to 8 consistent images) before rendering. I found no source that validates "model critiques its own image" loops. Sources put critique with the human art director or with the in-model thinking step.

### Cited Findings
- Iteration: "Pass the previous output as the next edit input, request one change, and repeat the details to preserve." If results drift, restate critical constraints. If part of an image must stay pixel-identical, composite the approved edit into the original. [OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- Edits: say what to change, list what to preserve, state exclusions. Number each reference image and assign a role (subject, style, clothing, background). For identity-sensitive edits, state what must not change (face, pose, lighting, background). [OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- API parameters (current guide): quality auto/low/medium/high/xhigh/max controls fine detail; complexity low/medium/high controls how much the model plans before rendering and defaults to high. OpenAI says to use xhigh or max only when they fix an unmet quality requirement within the latency budget. Multiple variations via `n`. [OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- ChatGPT Images 2.0 (21 April 2026) adds reasoning and web search, up to eight consistent images from a single prompt, and better text, per press coverage. [The Decoder](https://the-decoder.com/openais-chatgpt-images-2-0-thinks-before-it-generates-adding-reasoning-and-web-search-to-image-creation/)
  - Thinking mode (planning layout and composition, searching the web, checking its own outputs) is for paid tiers, per third-party summaries (Filmora, MindStudio and others), which I did not verify against OpenAI docs. Sources differ on how to trigger it (selecting the Thinking model versus adding "think through this carefully"; the latter is unverified). [Search summary via DEV Community / Filmora / MindStudio](https://dev.to/rentprompts_/master-chatgpt-images-2-with-these-hidden-tricks-4m8m)
- Kapwing: if three revisions fail, stop and write a new more detailed prompt using what you learned; start new chats for unrelated work (earlier style cues leak); save working prompts; generate two opposite versions of a prompt to learn how words shift style; keep one main subject and generate complex elements separately on clean backgrounds. [Kapwing](https://www.kapwing.com/resources/chatgpt-image-prompt-guide-13-tips-from-9-months-of-tests/)
- Adobe: test the same prompt across several models; reuse JSON style containers across subjects. [Adobe Design](https://adobe.design/ideas/creative-direction-the-secret-to-great-ai-images)
- Lovart frames the human as Art Director who sets strategy, supplies brand context and critiques output (search-result summary only). [Lovart](https://www.lovart.ai/blog/stop-rerolling-5-ai-prompting-mistakes-designers)

### Inferences
Suggested pipeline, assembled from the sources (the combination itself is untested):
1. Brief: intended use, audience, brand (hex palette, tone), format, must-have text.
2. Reasoning model writes a shot list or variation list (3-6 distinct concepts, not 6 rewordings), using the art-director persona.
3. Persona converts each into labeled sections (scene / subject / details / constraints).
4. Render a low-quality draft, then judge against the brief. Have a vision-capable model critique the draft against a checklist (use, composition, text accuracy, lighting, materials, imperfections), but note nothing found validates self-critique. Keep the human as final judge.
5. Edit one change at a time with a "keep" list. Reset to a fresh, richer prompt after about three failed revisions.
6. Lock the look as a JSON style container from 1-3 references and reuse it.

### Gaps
- No controlled evidence that LLM-written prompts beat human-written ones for gpt-image models.
- I could not confirm from OpenAI docs how to explicitly trigger or control ChatGPT thinking for images, or whether it removes the need for an external prompt-writing step.
- The OpenAI guide text was truncated beyond about 100k of 143k characters; a section on reasoning-model prompt writing may exist unread.

## 4. Detailed vs concise prompts: what OpenAI and the community say

### Takeaway
OpenAI is neutral on length: format is interchangeable, and detail matters most when design decisions are left open. For complex requests it recommends structured, labeled prompts, not one long paragraph. Community evidence is mixed and anecdotal: some say long, specific prompts are most reliable, others say gpt-image-2 handles minimal prompts and long prompts add noise.

### Cited Findings
- OpenAI: short prompts, paragraphs, JSON-like structures, tags and instructions "can express the same intent". Pick whichever is easiest to read and update. "For complex requests, organize the prompt as scene, subject, details, and constraints, using labeled sections." Detail matters most when the prompt leaves design decisions open. If layout, text and style are already fixed, higher complexity may change little. For targeted edits, start low-complexity and check surrounding details. [OpenAI image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting.md)
- OpenAI cookbook (1.5 guide): order is background/scene, then subject, then key details, then constraints, with the intended use stated; use short labeled segments or line breaks, not one long paragraph; no explicit length target. Start with a clean base, then single-change follow-ups. [OpenAI Cookbook](https://raw.githubusercontent.com/openai/openai-cookbook/main/examples/multimodal/image-gen-1.5-prompting_guide.ipynb)
- A search-result summary of the current guide says long prompts can work well but debugging is easier from a clear baseline. I did not see that wording in the fetched page, so treat it as unconfirmed. [OpenAI Cookbook (2.6 guide)](https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide)
- Pro-detail: Kapwing says write long, detailed prompts ("The more specific you are, the less room the model has to make incorrect assumptions"), but too many characters and interactions in one prompt can drop or distort elements. [Kapwing](https://www.kapwing.com/resources/chatgpt-image-prompt-guide-13-tips-from-9-months-of-tests/)
- Pro-brevity: WeShop and Aickyway argue gpt-image-2 handles minimal prompts and iteration, and call "longer is always better" an SD 1.5 mentality (search-result summaries; the WeShop page returned 404 on fetch; no benchmarks). [Aickyway](https://aickyway.com/postDetailPage/69f049bf20f68c481a512833)
- Middle ground: Recraft says short prompts give more creative range and long prompts more consistency, neither inherently better. [Recraft](https://www.recraft.ai/docs/prompt-engineering-guide/essentials/match-detail-level)
- OpenAI-forum users report a suspicion that complex prompts add "noise" while a gpt-image-2 bug is active, with ChatGPT possibly more affected than the API (anecdotal, self-described guess). [OpenAI Community bug thread](https://community.openai.com/t/collection-of-gpt-image-generator-2-0-issues-bugs-and-work-around-tips-check-first-post/1379535)
- Word order: one DEV guide claims words at the start of the prompt carry more weight (unverified). [DEV Community](https://dev.to/rentprompts_/master-chatgpt-images-2-with-these-hidden-tricks-4m8m)
- BFL (a different model family, FLUX): short description first, add detail only where control is needed. [BFL](https://docs.bfl.ai/guides/prompting_unified_reference.md)

### Inferences
- Best-supported rule: length should follow how many decisions you want to control. Use short prompts to explore, then move to structured labeled prompts for production, and always put exact text, aspect ratio and constraints in explicitly.
- The art-director persona's job is to convert vague ideas into the structured form, not to produce maximal word count. Cap descriptors (avoid repeating the same adjective).
- Test a short baseline against the long version for each use case, since no controlled study exists.

### Gaps
- No Reddit threads were retrievable, and no benchmark of prompt length versus quality for gpt-image models exists in what I found.
- Most pro-brevity claims come from vendor blogs with commercial interests.
