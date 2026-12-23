# Contributing to FlowStory

Thank you for your interest in contributing to FlowStory! Whether you want to submit an interactive showcase of a popular open-source project, improve the player/studio, or add new language/TTS support, we'd love your help.

## Ways to Contribute

1. **Submit a Showcase Story (Highest Impact!)**
   - Pick a well-known open-source codebase (e.g., Redis, SQLite, React, NanoGPT, Whisper, FastAPI).
   - Use FlowStory (`skill/SKILL.md` or CLI) to generate a verified story spec with real source references.
   - Open a PR adding your spec to `examples/` and linking your hosted demo in `site/index.html`, or open an Issue with the link.
2. **Localization & Accessibility**
   - Help localize Player UI and Studio UI strings (`en`, `zh`, `ja`, etc.).
3. **Pure-Node TTS & Multi-Language Storyboarding**
   - Add zero-Python TTS providers or teach `analyze` to follow links in more languages (C#, PHP, Swift).
4. **Bug Fixes & Visual Polish**
   - Improve responsive layouts, custom SVG stage primitives, or Studio editing workflows.

## Local Setup

```bash
git clone https://github.com/bjstan1979/flowstory.git
cd flowstory
npm ci
npm run build
npm test
npm run typecheck
```

## Pull Request Checklist

- [ ] `npm run typecheck` passes with zero errors
- [ ] `npm test` passes
- [ ] If you modified `src/player/`, run `npm run build:player` to verify the single-file template builds cleanly
- [ ] Any new example spec passes `node dist/cli.js validate <spec.json>`
