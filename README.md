# FlowStory

**Show how a project works, one real task at a time.** Follow an example, explore the full map, then open a station to see its animation and source references. Share the story as one HTML file that plays offline, with optional narration.

## Why FlowStory exists

**Stop being a rubber stamp for AI-written code.**

AI can now build a whole project for an ordinary person. The problem is that the person often cannot understand what was built. When you cannot follow how the system works, every decision defaults to the AI, and you become a rubber stamp, only able to say "okay, go ahead" and "yes, keep going."

Existing tools for explaining software structure are made for engineers, and non-engineers cannot read them. FlowStory fills that gap: it turns a complex codebase into an interactive, voice-narrated story a high-schooler can follow, so the person who asked for the project can actually judge it, and know where not to nod.

**English** · [简体中文](./README.zh-CN.md) · [Try nanoGPT in English](https://bjstan1979.github.io/flowstory/demos/nanogpt.html) · [Open FlowStory Studio](https://bjstan1979.github.io/flowstory/demos/studio.html?lang=en)

<p>
  <a href="https://bjstan1979.github.io/flowstory/"><img src="https://img.shields.io/badge/Live_Demo-Showcase_Gallery-2563eb?style=for-the-badge" alt="Live Demo" /></a>
  <a href="https://github.com/bjstan1979/flowstory/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/bjstan1979/flowstory/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-0d9488?style=for-the-badge" alt="MIT License" /></a>
</p>

[![Orca walkthrough in Chinese, showing how tasks move between agents](./docs/media/flowstory-demo.gif)](https://bjstan1979.github.io/flowstory/demos/orca.html)

## Explore a story

| Open a demo | Question to follow | Editable source |
| --- | --- | --- |
| [nanoGPT · English](https://bjstan1979.github.io/flowstory/demos/nanogpt.html) | Why can the same prompt lead to different next words? | [Story](./examples/nanogpt.json) |
| [Orca · Chinese](https://bjstan1979.github.io/flowstory/demos/orca.html) | What happens when a task needs two other jobs to finish first? | [Story](./examples/orca.json) |
| [FlowStory · Chinese](https://bjstan1979.github.io/flowstory/demos/flowstory.html) | How can a narrated demo keep playing when the network goes down? | [Director plan](./examples/director-plan.json) |

Choose **Walkthrough** for one example, **Overview** for the illustrated map or **Full Architecture** for all stations and connections in the story. During playback, press **X** to see file paths, symbols and line ranges where supplied. [See the source view](./docs/media/orca-xray.png).

## Break down a whole project with one command

```bash
node dist/cli.js analyze /path/to/project -o dist/tour.html --lang en
```

No script and no model needed. The command reads source files on your computer, never runs or uploads them, and writes three files.

| File | Contents |
| --- | --- |
| `tour.html` | An offline tour: the modules, a walk inward from the entry point, then the best connected modules. |
| `tour.story.json` | The story, ready to edit in Studio. |
| `tour.report.md` | Modules, evidence for each link, files with the widest reach, import cycles and points to check by hand. |

Existing outputs are not overwritten unless you pass `--force`. The CLI skips files over 1 MB and reads up to 6,000 files or 32 MB total. Review the generated files before sharing: they can include paths, identifiers and short descriptions from project files.

It reads JS, TS, Vue, Svelte, Python, Go, Rust, Java, Kotlin, C, C++ and Ruby. For C#, PHP and Swift it only counts files and names. In Studio, choose **Open → Break down a whole project**.

Arrows are references in the code, from the user to what it uses. **They are not execution order.** Module types are guessed from folder names. Reflection, injection and network calls do not appear. Use the result to learn the structure and as a first draft. To explain one concrete event, edit the story or hand it to an agent.

## Present it

| Action | Key | What it does |
| --- | --- | --- |
| Presentation mode | F | Full screen with picture and captions only. Waits after each shot. Press A to play on. Clickers work. |
| Speaker view | S | A second window with narration, notes, sources, the next shot and a timer. It also controls playback. Move it to your own screen, then press F in the presentation for full screen. |
| Laser pointer, black screen | L, B | While presenting. |
| Outline and search | O or / | Find shots, stations, narration or source files. |
| All shortcuts | ? | |

In **Full Architecture**, pick a station on the map to see what feeds it and what it reaches. The **⋯** menu prints a handout, which you can save as PDF, and copies a link to the current shot. Write speaker notes in Studio under **Shot**. Notes are saved in exported files, so leave out secrets.

## Make your own

**In a browser.** [Open Studio](https://bjstan1979.github.io/flowstory/demos/studio.html?lang=en), choose **Open**, then load a demo, a story JSON or an exported HTML. Edit a shot, adjust keyframes in **Director**, preview and export. Import HTML to keep embedded audio. Changing narration switches that shot to captions until you restore the text or replace its audio. [Editor guide](./STUDIO.md) · [Animation examples](./ANIMATIONS.md)

**With a coding agent.** Give the agent the [skill directory](./skill/SKILL.md) and access to your project. A useful first request is

> Follow one real task through this project. Show the outcome first, keep the branches in the map, and give each station a distinct animation. Cite the source and deliver an offline FlowStory in English.

The agent writes the script. Run `node dist/cli.js agent /path/to/project story.json -o dist/story.html` after setup to check source references and generate HTML plus editable JSON. Review warnings, uncovered files and [readability](./skill/REVIEWER.md). The checks cannot establish that every explanation is correct.

**Independent reader review.** Compiled stories start as drafts. Append `--capture` to the agent command to collect desktop and mobile screenshots in Chrome or Chromium. Before sharing the script, ask a new reader to retell the cause and effect, explain a prediction and apply the rule to a different case. A lucky guess calls for a rewrite. Then review every station’s text, icons, movement and source references. Fill in the generated [review form](./skill/REVIEWER.md) and run `node dist/cli.js review /path/to/project dist/story.html /path/to/review.json` with its actual path. The command checks evidence and versions. The reader judges comprehension.

**From a checkout.** Use Node.js 20+ and npm.

```bash
git clone https://github.com/bjstan1979/flowstory.git
cd flowstory
npm ci
npm run build
node dist/cli.js validate examples/nanogpt.json
node dist/cli.js build examples/nanogpt.json --auto-scenes --no-audio -o dist/tour.html
npm run build:studio
```

Open `dist/tour.html` to watch or `dist/FlowStory-Studio.html` to edit. Both work offline.

Source references normally show a file, symbol and line range. Authors can explicitly add a short offline excerpt with `sourceRefs[].excerpt` (`revision`, `code`, optional `attribution`). Use an exact revision and line range, include any third-party notices, and only include code you are allowed to distribute. FlowStory does not read source files automatically for this field.

## Languages and audio

- The player and Studio support English and Simplified Chinese, including advanced panels and built-in animations. Toggle the interface or open with `?lang=en` or `?lang=zh`. Story text, custom stage labels, recordings and source code keep their original language.
- In **Project**, set the story language (`project.lang`) or let FlowStory infer it from project text. This sets the default player language and helps choose the narration voice. Director plans use top-level `lang`.
- For narration, install Python’s `edge-tts` and put it on PATH. The CLI sends narration text to an online speech service. Use `--no-audio` with `build` or JSON video input to skip synthesis. The `agent` command generates captions by default and accepts `--audio` for speech.

## More CLI options

Run `node dist/cli.js --help` for all commands.

| Command after `node dist/cli.js` | Result |
| --- | --- |
| `analyze . -o dist/tour.html` | Break down a whole project, as above. |
| `storyboard --lang en src/shared/html.ts -o dist/draft.json` | Local draft for up to five top-level JS/TS functions. Review inferred roles and execution order. |
| `direct --lang en src/shared/html.ts -o dist/plan.json` | Sends the selected source to the Chat Completions endpoint in `FLOWSTORY_CHAT_URL`. Set `FLOWSTORY_MODEL` and optionally `FLOWSTORY_API_KEY`. |
| `animate examples/orca.json -o dist/animated.json` | Fill in missing scenes while keeping authored animations. |
| `video dist/tour.html -o dist/tour.mp4 --act 0` | Render the first act. Omit `--act` for the full tour. HTML input reuses embedded tracks. Add `--clean` to leave out the player controls. |

Both drafting commands default to Chinese. Choose a new output path. MP4 rendering requires Chrome or Chromium, FFmpeg with libx264 and ffprobe. Set `CHROME_BIN` for a custom browser path.

## Development

Run `npm run typecheck` and `npm test`. After building Studio, run `python3 tests/i18n_browser.py` with Python Playwright and Chrome to check both languages offline. Then build the CLI and run `python3 tests/present_browser.py` for the breakdown and presentation. [Contributing](./CONTRIBUTING.md) · [MIT license](./LICENSE)
