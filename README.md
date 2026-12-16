<div align="center">

# FlowStory

**Stop being a rubber stamp for AI-written code.**  
Turn complex codebases into interactive, voice-narrated, single-file HTML stories — with real source code X-Ray one click away.

<p>
  <a href="https://bjstan1979.github.io/flowstory/"><img src="https://img.shields.io/badge/Live_Demo-Showcase_Gallery-2563eb?style=for-the-badge" alt="Live Demo" /></a>
  <a href="https://github.com/bjstan1979/flowstory/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/bjstan1979/flowstory/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-0d9488?style=for-the-badge" alt="MIT License" /></a>
</p>

<p>
  <strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a> · <a href="https://bjstan1979.github.io/flowstory/demos/nanogpt.html">▶ Try nanoGPT Demo (EN)</a> · <a href="https://bjstan1979.github.io/flowstory/demos/orca.html">▶ Orca Demo (ZH)</a> · <a href="https://bjstan1979.github.io/flowstory/demos/studio.html">Open Studio</a>
</p>

<br />

<img src="./docs/media/flowstory-demo.gif" alt="FlowStory Demo — Orca Multi-Agent Orchestrator Explained" width="880" />

</div>

---

## Live Interactive Showcase

Every demo below is a **single offline HTML file** compiled by FlowStory — animations, voice narration, prediction quizzes, and audited source references all bundled inside.

| Showcase | What It Explains | Interactive Demo | Spec |
| :--- | :--- | :--- | :--- |
| **nanoGPT (`karpathy/nanoGPT`)** *(EN)* | High-school-friendly story of how GPT picks the next word: one-way reading wall, creativity dial, and learning from mistakes (with real PyTorch X-Ray) | [▶ Launch nanoGPT Story](https://bjstan1979.github.io/flowstory/demos/nanogpt.html) | [examples/nanogpt.json](./examples/nanogpt.json) |
| **Orca (`stablyai/orca`)** *(ZH)* | Multi-agent dispatch, dependency gates, review-comment routing, and scheduled checks with V8 custom SVG stages | [▶ Launch Orca Story](https://bjstan1979.github.io/flowstory/demos/orca.html) | [examples/orca.json](./examples/orca.json) |
| **FlowStory (Self)** | How FlowStory compiles a repository and director plan into an offline single-file story | [▶ Launch Self-Explainer](https://bjstan1979.github.io/flowstory/demos/flowstory.html) | [examples/director-plan.json](./examples/director-plan.json) |
| **FlowStory Studio** | Zero-install visual editor — drag actors, tweak keyframes, edit stages, preserve audio, and export HTML | [Open Visual Studio](https://bjstan1979.github.io/flowstory/demos/studio.html) | [STUDIO.md](./STUDIO.md) |

---

## Why FlowStory? — The Rubber-Stamp Problem

In the era of AI coding, the bottleneck has shifted.

Shipping working software is no longer the hardest part. **Understanding what you actually built is.** Your AI agent reports modules, pipelines, and hooks that all sound plausible — yet when something breaks or needs a product decision, you have no mental map of how data enters, who transforms it, where it branches, and where it lands.

So you become a **rubber stamp**, reduced to two sentences: *"Looks good, go ahead."* and *"Yes, keep going."* The project is yours in name; every judgment belongs to the AI.

Traditional architecture tools (UML, call graphs, dependency webs) were built for engineers who already speak the jargon. **FlowStory bridges the comprehension gap between AI-built software and humans:**

- **Everyday metaphors first**: Complex systems are broken into 1–4 acts of 4–8 stations, turning opaque modules into intuitive roles (Dispatch Board, Inspection Desk, Packaging Bench).
- **Readability review** follows [the agent review workflow](./skill/REVIEWER.md). The CLI reports potential jargon in `jargonHits`. The host agent arranges independent review of the story and screenshots. Running the CLI alone does not verify reader comprehension.
- **Custom animated mechanisms**: Key rules — like *dependency gates*, *retry fallbacks*, or *parallel workers* — play out on an interactive SVG stage synced with voice narration and subtitles.
- **Source Code X-Ray (`X` key)**: Every station carries audited file paths, symbol names, and line ranges hidden by default. Toggle **X-Ray** anytime to inspect the exact code backing the story. Same artifact for both non-technical stakeholders and engineers.
- **Single-file offline delivery**: Everything compiles into one standalone `.html` file. Double-click it offline, email it, drop it in Slack, or host it on GitHub Pages.

---

## Visual Tour

<table>
  <tr>
    <td width="50%">
      <img src="./docs/media/orca-guide.png" alt="Story Overview" />
      <p align="center"><strong>1. Human-First Overview</strong> — Start with a real scenario and a 4-step mental map.</p>
    </td>
    <td width="50%">
      <img src="./docs/media/orca-stage.png" alt="Custom SVG Stage Animation" />
      <p align="center"><strong>2. Custom SVG Stage</strong> — Scrubbable keyframe animations synced with narration.</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/media/orca-xray.png" alt="Source Code X-Ray" />
      <p align="center"><strong>3. Source Code X-Ray</strong> — Reveal audited file paths, symbols, and line numbers.</p>
    </td>
    <td width="50%">
      <img src="./docs/media/studio-editor.png" alt="FlowStory Studio Editor" />
      <p align="center"><strong>4. FlowStory Studio</strong> — Drag actors, edit keyframes, and re-export offline HTML.</p>
    </td>
  </tr>
</table>

---

## Quick Start

### Option 1: Use with Your AI Coding Agent (Recommended)

FlowStory ships with an Agent Skill at [skill/SKILL.md](./skill/SKILL.md) (compatible with **Claude Code**, **Cursor**, **Codex**, **Antigravity**, and other skill-aware agents).

1. Clone FlowStory and link `skill/` into your agent's skills directory as `flowstory-explainer`.
2. In **any** target repository, ask your agent:
   > *"Use `$flowstory-explainer` to create an interactive FlowStory explainer for this project, keeping full architecture coverage and source references."*
3. Your agent reads the codebase, drafts a verified story spec, runs `flowstory agent` to audit source references & uncovered files, and outputs a standalone `.html` plus `.editable.json`.

### Option 2: Run via CLI

Requires **Node.js 20+**. MP4 export also needs Chrome or Chromium, FFmpeg with libx264, and ffprobe. Set `CHROME_BIN` if the browser is outside the default locations. Use even dimensions and an integer frame rate from 8 to 60. HTML input reuses embedded tracks and renders validated data in the installed player. JSON input uses online narration unless you pass `--no-audio`.

```bash
git clone https://github.com/bjstan1979/flowstory.git
cd flowstory
npm ci
npm run build

# Validate the bundled Orca showcase spec
node dist/cli.js validate examples/orca.json

# Compile a silent (subtitles-only) standalone HTML file
node dist/cli.js build examples/orca.json --auto-scenes --no-audio -o dist/orca-silent.html
```

Double-click `dist/orca-silent.html` in any modern browser.

To include **offline voice narration** (powered by `edge-tts` with local caching):

```bash
pip install -U edge-tts
node dist/cli.js build examples/nanogpt.json --auto-scenes --voice en-US-AriaNeural -o dist/nanogpt-voiced.html
```

> Use `--voice` with any `edge-tts` voice (e.g., `en-US-AriaNeural`, `en-US-GuyNeural`, `zh-CN-XiaoxiaoNeural`). Set `EDGE_TTS_BIN` if `edge-tts` is not on your `PATH`.

### Option 3: Open Visual Studio (Zero Setup)

Launch the hosted [FlowStory Studio](https://bjstan1979.github.io/flowstory/demos/studio.html) or build it locally:

```bash
npm run build:studio
# Opens dist/FlowStory-Studio.html directly in your browser
```

Drop any FlowStory `.html`, `.json`, or JS/TS source files into Studio to edit scenes visually and export a single-file HTML artifact. See [STUDIO.md](./STUDIO.md) for the full guide.

---

## CLI Reference

| Command | Description |
| :--- | :--- |
| `flowstory agent <project-root> <story.json> -o <out.html> [--audio]` | Audit source references & repo coverage, then compile offline HTML + `.editable.json` |
| `flowstory direct <files...> -o <out.json>` | Call any OpenAI-compatible Chat Completions endpoint (`FLOWSTORY_CHAT_URL`, `FLOWSTORY_MODEL`, `FLOWSTORY_API_KEY`) to draft a director plan |
| `flowstory storyboard <files...> -o <out.json>` | Extract a local draft storyboard from JS/TS source files via Babel AST |
| `flowstory validate <input.json>` | Validate spec schema, station/edge references, and stage timelines with Zod |
| `flowstory animate <input.json> -o <out.json>` | Auto-populate default animations for steps without custom scenes |
| `flowstory build <input.json> [-o <out.html>] [--auto-scenes] [--no-audio] [--voice <name>]` | Compile a spec into a standalone single-file HTML explainer |
| `flowstory video <input.html\|input.json> [-o <out.mp4>] [--fps 24] [--width 1280] [--height 720] [--act <index>] [--no-audio]` | Export a narrated 16:9 H.264/AAC **MP4 video** ready for X, YouTube, and Bilibili |

See [ANIMATIONS.md](./ANIMATIONS.md) for the complete list of built-in visual actions and custom stage primitives.

---

## Add a FlowStory Badge to Your Own Repo

Built a FlowStory for your open-source project? Embed a badge in your README so newcomers can understand your architecture in 3 minutes:

```markdown
[![Watch Interactive Story](https://img.shields.io/badge/FlowStory-Interactive_Tour-2563eb?style=flat-square)](YOUR_HOSTED_STORY_URL)
```

Want your project featured in the official **FlowStory Showcase Gallery**? Open an issue or PR — see [CONTRIBUTING.md](./CONTRIBUTING.md).

---

## Project Structure

```text
src/
  cli/       CLI entry, compiler, source auditor, and TTS synthesizer
  player/    Standalone React + GSAP interactive stage, flowchart, X-Ray & subtitles
  studio/    Zero-install visual director canvas, keyframes & stage editor
  schema/    Zod schemas for specs, actions, director plans, and V8 custom stages
  shared/    Shared storyboard extractor, narration planner & single-file HTML packer
examples/    Ready-to-build specs (Orca, FlowStory self, News Dashboard, Director Plan)
skill/       Agent Skill specification & launcher script
site/        GitHub Pages landing page & live showcase gallery
tests/       Vitest unit tests & Playwright browser roundtrip tests
```

## Development

```bash
npm run build         # Build player template + standalone CLI bundle
npm run build:studio  # Build single-file FlowStory Studio
npm run typecheck     # TypeScript strict check
npm test              # Run unit tests
```

## Roadmap

- [x] Multi-act interactive player with Source Code X-Ray & offline voice narration
- [x] V8 custom SVG stage engine with scrubbable keyframes
- [x] Standalone FlowStory Studio visual editor
- [x] Agent Skill + source-reference coverage auditor (`flowstory agent`)
- [x] English and Chinese player controls with language detection and a Studio language switch. Some advanced editor panels and built-in lessons remain in Chinese.
- [x] One-command MP4 video export (`flowstory video`) for X, YouTube, and Bilibili
- [ ] Pure Node.js TTS providers (remove Python `edge-tts` dependency) + OpenAI/ElevenLabs TTS
- [ ] One-command `npx flowstory explain <owner/repo>` for any GitHub repository

## License

[MIT](./LICENSE) © 2026 FlowStory Contributors.
