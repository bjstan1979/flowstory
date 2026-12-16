# FlowStory Launch Kit (10k Stars Playbook)

Ready-to-use copy and checklist for launching FlowStory across developer communities.

## 1. GitHub Repository Settings (Do First)

- **Description**: `Stop being a rubber stamp for AI-written code. Turn complex codebases into interactive, voice-narrated, single-file HTML stories with source-code X-Ray.`
- **Website**: `https://bjstan1979.github.io/flowstory/`
- **Topics**: `ai`, `vibe-coding`, `codebase`, `visualization`, `developer-tools`, `agent-skills`, `claude-code`, `cursor`, `storytelling`, `single-file-html`
- **GitHub Pages**: Settings → Pages → Source: **GitHub Actions** (the workflow `.github/workflows/pages.yml` is already in place).

---

## 2. Hacker News — Show HN

**Title**:
`Show HN: FlowStory – Turn complex codebases into single-file interactive stories`

**Comment (post immediately after submitting)**:
> Hi HN!
>
> In the age of AI coding, the bottleneck has shifted from writing code to understanding what your AI just built. You get a working app and a wall of plausible-sounding module names, but no mental map of how data actually moves — so you end up acting as a rubber stamp ("looks good, keep going").
>
> Traditional architecture diagrams (UML, call graphs) are built for engineers who already know the codebase. FlowStory tries a different angle:
>
> - Breaks a repo into 1–4 acts of everyday metaphors with custom keyframe SVG animations and voice narration.
> - Compiles everything (player, animations, audio, quizzes) into a **single offline HTML file** you can double-click or share anywhere.
> - Press `X` (Source Code X-Ray) at any time to reveal the audited file paths, symbols, and line ranges backing every station.
> - Ships with an Agent Skill (`skill/SKILL.md`) that audits source references and flags uncovered files, plus a standalone visual editor (Studio) in one HTML file.
>
> Here's a live interactive story we generated for `stablyai/orca` (a multi-agent orchestrator):
> https://bjstan1979.github.io/flowstory/demos/orca.html
>
> And the zero-install visual Studio:
> https://bjstan1979.github.io/flowstory/demos/studio.html
>
> Would love feedback on what codebases you'd want to see explained next, and whether you'd use this for onboarding or reviewing AI-generated PRs!

---

## 3. X (Twitter) Thread

**Tweet 1 (Attach `docs/media/flowstory-demo.gif` or a 25s screen recording with audio)**:
> The real bottleneck of vibe coding isn't writing code anymore.
>
> It's becoming a rubber stamp for code you don't understand.
>
> So I built **FlowStory** (open source, MIT):
> Turn any complex codebase into an interactive, voice-narrated story — packed into **1 offline HTML file**, with real source code X-Ray.
>
> Live demo (explaining `stablyai/orca`): https://bjstan1979.github.io/flowstory/demos/orca.html
> Repo: https://github.com/bjstan1979/flowstory

**Tweet 2 (Attach `docs/media/orca-xray.png`)**:
> Non-technical people get everyday metaphors + animated mechanisms + prediction quizzes.
>
> Engineers hit `X` (X-Ray) to reveal the exact audited files, symbols, and line ranges.
>
> Same single HTML file for both audiences. Works completely offline.

**Tweet 3 (Attach `docs/media/studio-editor.png`)**:
> Works natively as an Agent Skill for Claude Code / Cursor / Codex — and even ships with a zero-install visual Studio (also a single HTML file) to drag actors, tweak keyframes, and re-export with audio intact.
>
> Star & try it here: https://github.com/bjstan1979/flowstory

---

## 4. Reddit (`r/ClaudeAI`, `r/cursor`, `r/programming`)

**Title**:
`I built an open-source Agent Skill that turns any codebase into an interactive, voice-narrated single HTML story (with Source Code X-Ray)`

Focus the post on the Claude Code / Cursor workflow: install `skill/SKILL.md`, ask your agent to explain a repo, audit uncovered modules automatically, and share a single offline HTML file with teammates or clients.
