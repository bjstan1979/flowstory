---
name: flowstory-explainer
description: Analyze a complex codebase or file collection and generate a FlowStory JSON script + interactive voice-narrated single-file HTML explainer tailored for a high-school-level reader.
---

# FlowStory Agent Skill

Use this skill when the user wants to turn a complex project (codebase, scripts, pipelines, or architecture) into a visual, animated, voice-narrated explainer web page that a high-school student can understand intuitively.

## Core Principles

1. **Audience First (High-School Level)**:
   - Never dump class names, protocol acronyms, or jargon onto the main diagram cards.
   - Translate every module into an everyday **role metaphor** (e.g., `安检门`, `分拣台`, `录音棚`, `账本档案室`, `快递货车`).
   - Keep `narration` conversational, vivid, and spoken-word friendly (each step ideally 25–70 Chinese characters so it pairs cleanly with TTS voiceover and cinema subtitles).
2. **Ground Truth in `sourceRefs`**:
   - Every `station` (and important `edge`) must carry real `sourceRefs` (`file`, `symbol`, optional `lines`, `note`) verified from files you actually read.
   - These remain hidden by default for high-school readers, and appear only when the user toggles **技术透视 (Tech X-Ray)**.
3. **1 to 4 Acts, Not One Giant Hairball**:
   - Split complex systems into 1–4 narrative **Acts** (`第1幕`, `第2幕`...), each containing 4–8 stations with clear left-to-right flow.
   - Use `zoom_station` steps selectively for the 1–2 most important stations in an act so the camera zooms in and shows the internal micro-steps.

## Workflow

1. **Explore the Target Project**:
   - Locate entrypoints, data pipelines, config files, and error/fallback paths.
   - Trace 1–2 concrete end-to-end scenarios (e.g., "happy path" in Act 1, "error/offline/edge-case path" in Act 2).
2. **Design the Storyboard (`explainer.json`)**:
   - `version`: `"1.0"`
   - `project`: `{ title, tagline, audience, summary, voice? }`
   - Write an `overview` alongside `project` and `acts`. Use a short `headline` stating the project's purpose, one plain-language `description` explaining who benefits, and 3–4 illustrated `stages` (1–5 supported). Each stage needs `{ actId, stationId, title, caption }`. Choose a real station in the referenced act for each illustration and detail link. Show the input, essential transformation and actual outcome in order. Keep titles under 8 Chinese characters and captions around 20. See `examples/flowstory-self.json`. Older specs without this field show a chapter overview.
   - Allowed `icon` values:
     `security-gate`, `sorting-desk`, `warehouse`, `brain`, `mailroom`, `filter`, `assembly-line`, `clock`, `bell`, `megaphone`, `book`, `shield`, `key`, `truck`, `switchboard`, `compass`
   - Allowed `color` values:
     `orange`, `teal`, `blue`, `purple`, `amber`, `rose`
   - For a real single-file HTML packaging pipeline, set `scene: "pack_html"` on a `zoom_station` step at the packager, then `scene: "open_html"` on the immediately following `edge` step leaving it. These two steps share a scrubbable animation and add a homepage preview. Narrate the three inputs (script, voice track and player), merging them, then offline viewing in the second step. This preset depicts HTML packaging only. For other steps choose an optional preset only when it describes the actual operation. An `overview` step can use `arrange` for graph layout or `routes` to highlight normal, fallback and async paths by edge kind. The FlowStory teaching presets include `translate` (edge, example source-to-story mappings), `validate` (edge, script checks), `narrate` (station, MP3 caching), `sync` (edge, audio progress), `timing` (edge, fallback reading time), and `trace` (zoom_station, source references). For other content omit `scene`. The player builds the animation picker automatically.
   - For general projects, use `--auto-scenes` when compiling. It fills unassigned shots using actual station descriptions, edge labels and icons. Existing presets are preserved. To inspect and edit this inference, run `npm run flowstory -- animate input.json -o animated.json` (new file). See `examples/news-dashboard.json` for a cross-project example.
   - For precise control, set `scene: "sequence"` on a station, zoom_station or edge shot and supply `animation: {title, beats}`. Write three ordered beats with `{action, title, caption, items}` each. Use 1–3 short item labels. The available actions are `receive`, `inspect`, `transform`, `split`, `merge`, `rank`, `store`, `retrieve`, `publish`, `retry` and `reject`. Match actions to verified behavior and the narration. Keep headings short and avoid invented scores or measurements.
   - Allowed `focus.type` values:
     - `overview`: zooms out to show the whole act map
     - `station`: focuses on a single `stationId`
     - `edge`: animates a glowing data packet moving along `edgeId` (set `packetText` to a short 2–8 word label!)
     - `zoom_station`: zooms closely onto `stationId` and opens the docked "内部原理" card
3. **Validate the Script (End of Stage 1)**:
   Run from the FlowStory directory:
   ```bash
   npm --prefix /home/stan/projects/flowstory run flowstory -- validate <path/to/explainer.json>
   ```
   Fix every schema or cross-reference issue reported until validation passes with exit code 0.
4. **Pause & Confirm Before Compiling (Mandatory Checkpoint)**:
   Do **NOT** automatically run `build` unless the user explicitly asked for a one-shot build upfront. Instead, after `validate` passes:
   - Summarize the storyboard concisely: number of acts, station metaphors per act, and the generated `explainer.json` file path.
   - Proactively ask the user (using `ask_question` with two questions if available, or a direct question):
     1. **是否继续生成带真人配音的单文件网页？**
        - **要，生成带真人配音的单文件网页**（默认推荐）
        - **生成纯字幕无声版（`--no-audio`）**
        - **先不生成，先审阅或调整剧本**
     2. **如果生成真人配音，希望用哪个配音音色？**（可附常见 `edge-tts` 中文音色供挑选，也支持用户指定其他音色）
        - `zh-CN-XiaoxiaoNeural` — 晓晓（女声，温暖清晰，推荐默认）
        - `zh-CN-YunxiNeural` — 云希（男声，阳光生动）
        - `zh-CN-YunyangNeural` — 云扬（男声，专业播音腔）
        - `zh-CN-XiaoyiNeural` — 晓伊（女声，活泼明快）
        - 其他音色（如 `zh-CN-YunjianNeural` 或英文/方言音色，用户可自行指定；若选无声版可忽略此项）
   - Wait for the user's answer before proceeding to Step 5.
5. **Compile to Standalone HTML (Stage 2, After User Confirms)**:
   - If user chooses **要** (voiced build), pass the selected `--voice`:
     ```bash
     npm --prefix /home/stan/projects/flowstory run flowstory -- build <path/to/explainer.json> -o <output.html> --auto-scenes --voice <selectedVoice>
     ```
   - If user chooses silent build (`--no-audio`):
     ```bash
     npm --prefix /home/stan/projects/flowstory run flowstory -- build <path/to/explainer.json> -o <output.html> --auto-scenes --no-audio
     ```
6. **Deliver**:
   - Give the user the generated standalone `.html` file path (works directly via `file://` in any modern browser; on WSL also include the `\\wsl$\Ubuntu\...` path hint when helpful).
