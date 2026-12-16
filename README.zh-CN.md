<div align="center">

# FlowStory

**把复杂的代码库，变成普通人也能看懂的交互式有声故事网页。**  
生活化隐喻讲清运转逻辑，一键开启「技术透视」直达真实源码出处，单文件离线交付。

<p>
  <a href="https://bjstan1979.github.io/flowstory/"><img src="https://img.shields.io/badge/在线体验-案例展厅-2563eb?style=for-the-badge" alt="在线体验" /></a>
  <a href="https://github.com/bjstan1979/flowstory/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/bjstan1979/flowstory/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-0d9488?style=for-the-badge" alt="MIT License" /></a>
</p>

<p>
  <a href="./README.md">English</a> · <strong>简体中文</strong> · <a href="https://bjstan1979.github.io/flowstory/demos/orca.html">▶ 体验 Orca 案例</a> · <a href="https://bjstan1979.github.io/flowstory/demos/studio.html">打开 Studio 编辑器</a>
</p>

<br />

<img src="./docs/media/flowstory-demo.gif" alt="FlowStory 演示 — Orca 多 Agent 调度原理" width="880" />

</div>

---

## 在线案例展厅

以下每个演示都是 FlowStory 编译出来的**单个离线 HTML 文件**——动画、离线配音、互动预测题、源码出处全装在里面，打开即看。

| 案例 | 讲清了什么 | 在线体验 | 剧本源码 |
| :--- | :--- | :--- | :--- |
| **nanoGPT (`karpathy/nanoGPT`)** *(英文)* | 高中生也能一遍听懂的 GPT 运转故事：只看前文不偷看、创意旋钮挑下一词、靠纠错微调旋钮（按技术透视直达真实源码） | [▶ 打开 nanoGPT 英文故事](https://bjstan1979.github.io/flowstory/demos/nanogpt.html) | [examples/nanogpt.json](./examples/nanogpt.json) |
| **Orca (`stablyai/orca`)** *(中文)* | 拆解热门开源项目：30+ AI 助手派工、前置依赖放行、批注回流原工位、定时巡检（含 3 段 V8 自定义舞台动画） | [▶ 打开 Orca 交互故事](https://bjstan1979.github.io/flowstory/demos/orca.html) | [examples/orca.json](./examples/orca.json) |
| **FlowStory（自举演示）** | 用 FlowStory 讲清自己如何从导演稿编译成离线交互网页 | [▶ 打开 FlowStory 自述](https://bjstan1979.github.io/flowstory/demos/flowstory.html) | [examples/director-plan.json](./examples/director-plan.json) |
| **FlowStory Studio** | 零安装单文件可视化编辑器：拖拽角色、关键帧、自定义舞台、保留音轨并重新导出 | [打开可视化编辑器](https://bjstan1979.github.io/flowstory/demos/studio.html) | [STUDIO.md](./STUDIO.md) |

---

## 为什么做这个

现在普通人用 AI 做项目，卡住的地方已经变了。

项目做得出来。难的是做出来之后，普通人根本看不懂自己手里这东西是什么。AI 汇报了一堆模块、接口、流水线，听着都对，可这个系统到底在干什么、数据从哪来、经过谁的手、最后到哪去，出了问题会卡在哪一环，一个非软件工程师的人完全没概念。

看不懂的结果，就是所有事情只能全部交给 AI 定夺。AI 说这样设计好，人点头。AI 说下一步推进这个，人点头。人成了**橡皮印章**，负责说两句话：「好，你做吧。」「是的，继续推进。」项目名义上是人的，判断全是 AI 的。

市面上讲软件工程和系统结构的工具帮不上忙。架构图、调用链、依赖分析，这些东西是做给软件工程师看的，普通人打开只会更糊涂。它们回答的是工程师的问题，普通人问的问题没人回答：**我这个东西，到底是怎么运转的？**

FlowStory 想填的就是这道认知鸿沟，AI 和普通人之间，在软件开发上的那一道：

- **分幕讲故事**：把系统拆成 1 到 4 幕、每幕 4 到 8 个站点，把抽象模块翻译成生活里的角色（排班表、验收桌、网页装配台）。
- **大众可读性审核**由宿主 Agent 按[评审指引](./skill/REVIEWER.md)安排独立复核。CLI 在 `jargonHits` 中列出潜在术语，单独运行命令无法判断读者能否理解。
- **自定义动画与旁白**：不仅有数据流动画，还能为关键机制编排可拖动时间轴的 V8 自定义 SVG 舞台动画，同步离线语音旁白与字幕。
- **一键「技术透视」（X-Ray）**：每个站点都绑定经审计的真实源码文件、符号和行号，平时藏着，按 `X` 或点击「技术透视」立即显示。讲给外行听的故事，和给内行查的依据，用的是同一份材料。
- **单文件离线交付**：最终产出单个独立 HTML 文件，双击即看，不用联网，不用起服务，发给谁都能直接打开。

---

## 界面一览

<table>
  <tr>
    <td width="50%">
      <img src="./docs/media/orca-guide.png" alt="首页总览" />
      <p align="center"><strong>1. 生活化引导总览</strong> — 先用一个真实场景建立全局心智地图</p>
    </td>
    <td width="50%">
      <img src="./docs/media/orca-stage.png" alt="V8 自定义舞台" />
      <p align="center"><strong>2. V8 自定义 SVG 舞台</strong> — 关键因果机制逐帧动画与旁白同步</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/media/orca-xray.png" alt="技术透视" />
      <p align="center"><strong>3. 技术透视（X-Ray）</strong> — 一键叠出真实源码路径、符号与行号</p>
    </td>
    <td width="50%">
      <img src="./docs/media/studio-editor.png" alt="Studio 可视化编辑器" />
      <p align="center"><strong>4. FlowStory Studio</strong> — 拖拽角色、调运镜与关键帧，保留配音导出</p>
    </td>
  </tr>
</table>

---

## 快速上手

### 方式一：交给你的 AI 编程助手（推荐）

仓库内置完整的 Agent Skill：[skill/SKILL.md](./skill/SKILL.md)（支持 Claude Code、Cursor、Codex、Antigravity 等）。

把 `skill/` 目录以 `flowstory-explainer` 为名链接进你的技能目录，然后在任意项目中对 AI 说：
> 「用 `$flowstory-explainer` 给这个项目做一份普通人也能看懂的离线交互讲解，保留完整结构和源码出处。」

AI 会自动读源码、写剧本、调用 `flowstory agent` 审计源码出处和覆盖范围，并编译出单文件 HTML 与 `.editable.json`。

### 方式二：命令行本地运行

需要 Node.js 20+。导出 MP4 还需 Chrome 或 Chromium、含 libx264 的 FFmpeg 和 ffprobe。可用 `CHROME_BIN` 指定浏览器路径。宽高使用正偶数，帧率取 8 到 60 之间的整数。HTML 输入复用内嵌音轨，由本地播放器渲染校验后的剧本。JSON 输入默认联网合成配音，加 `--no-audio` 可关闭。

```bash
git clone https://github.com/bjstan1979/flowstory.git
cd flowstory
npm ci
npm run build

# 校验剧本（仓库内置 Orca、FlowStory 自述、新闻看板等剧本）
node dist/cli.js validate examples/orca.json

# 生成无声版（纯字幕）单文件网页
node dist/cli.js build examples/orca.json --auto-scenes --no-audio -o dist/orca-silent.html
```

生成的 HTML 双击即可在浏览器打开。如需离线语音旁白，先安装 `edge-tts`：

```bash
pip install -U edge-tts
node dist/cli.js build examples/news-dashboard.json --auto-scenes --voice zh-CN-XiaoxiaoNeural -o dist/news-dashboard-voiced.html
```

可用 `--voice` 切换音色（如 `zh-CN-YunxiNeural`、`zh-CN-YunyangNeural`、`en-US-AriaNeural`），本地自动缓存。`edge-tts` 不在 PATH 时可通过 `EDGE_TTS_BIN` 指定。

### 方式三：可视化编辑器 Studio

直接打开在线版 [FlowStory Studio](https://bjstan1979.github.io/flowstory/demos/studio.html)，或本地构建 `npm run build:studio` 生成 `dist/FlowStory-Studio.html`。用法见 [STUDIO.md](./STUDIO.md)。

---

## 全部 CLI 命令

```bash
# Agent 全流程：审计源码出处与项目覆盖范围，输出离线 HTML 和可编辑剧本
node dist/cli.js agent <project-root> <story.json> -o <output.html> [--audio]

# AI 导演：调用任意 OpenAI 兼容接口（FLOWSTORY_CHAT_URL / FLOWSTORY_MODEL / FLOWSTORY_API_KEY）直接生成导演稿
node dist/cli.js direct <files...> -o <output.json>

# 从 JS/TS 源码本地抽取分镜草稿
node dist/cli.js storyboard src/cli/compiler.ts src/shared/html.ts -o dist/my-story.json

# 校验剧本格式、引用关系与舞台时序
node dist/cli.js validate <input.json>

# 为未指定动画的镜头自动配图和动作
node dist/cli.js animate <input.json> -o <animated.json>

# 编译成单文件交互网页
node dist/cli.js build <input.json> [-o <output.html>] [--auto-scenes] [--no-audio] [--voice <voiceName>]

# 一键导出带配音的高清 MP4 视频（适配 X / YouTube / B站）
node dist/cli.js video <input.html|input.json> [-o <output.mp4>] [--fps 24] [--width 1280] [--height 720] [--act <0-based>] [--no-audio]
```

动画动作清单与自定义舞台写法见 [ANIMATIONS.md](./ANIMATIONS.md)。

---

## 开发与测试

```bash
npm run build         # 构建播放器模板 + 独立 CLI
npm run build:studio  # 构建可视化编辑器
npm run typecheck     # TypeScript 类型检查
npm test              # 运行单元测试
```

技术栈：React 19、TypeScript、Vite、GSAP、Zod、Dagre、Babel Parser。

## 开源协议

[MIT](./LICENSE) © 2026 FlowStory Contributors.
