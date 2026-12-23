# FlowStory

**用一件具体的事，讲清一个项目怎么运转。** 先跟着例子看结果如何变化，再从全景图点进任意站点，看动画、查源码出处。把讲解、动画和可选配音打包成一个 HTML 文件，双击就能离线播放。

## 为什么做这个

**别再当 AI 写代码的橡皮印章。**

现在普通人也能让 AI 把一个项目做出来。问题是做出来了，普通人（非软件开发工程师）根本看不懂。看不懂的结果，就是所有的事情只能全部交给 AI 定夺，普通人成了橡皮印章，只负责说「好，你做吧」「是的，继续推进」。

市面上讲软件工程、讲结构的现成软件都太专业了，是给软件工程师做的，普通人看不懂。FlowStory 想填补 AI 与普通人之间在软件开发上的认知鸿沟：把复杂代码库变成高中生也能跟上的互动故事，带动画、带旁白，让提需求的人真正能判断，知道哪里不该点头。

[English](./README.md) · **简体中文** · [体验 Orca 中文讲解](https://bjstan1979.github.io/flowstory/demos/orca.html) · [打开 FlowStory Studio](https://bjstan1979.github.io/flowstory/demos/studio.html?lang=zh)

<p>
  <a href="https://bjstan1979.github.io/flowstory/"><img src="https://img.shields.io/badge/在线体验-案例展厅-2563eb?style=for-the-badge" alt="在线体验" /></a>
  <a href="https://github.com/bjstan1979/flowstory/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/bjstan1979/flowstory/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-0d9488?style=for-the-badge" alt="MIT License" /></a>
</p>

[![Orca 动画演示，跟着一张工单看多个助手如何协作](./docs/media/flowstory-demo.gif)](https://bjstan1979.github.io/flowstory/demos/orca.html)

## 选一个问题开始看

| 打开演示 | 跟着这个问题看 | 可编辑的剧本 |
| --- | --- | --- |
| [Orca · 中文](https://bjstan1979.github.io/flowstory/demos/orca.html) | 一个任务要等两份工作都完成才能开始，谁来判断何时放行？ | [故事剧本](./examples/orca.json) |
| [nanoGPT · 英文](https://bjstan1979.github.io/flowstory/demos/nanogpt.html) | 同一句开头，为什么 AI 每次续写的词可能不同？ | [故事剧本](./examples/nanogpt.json) |
| [FlowStory · 中文](https://bjstan1979.github.io/flowstory/demos/flowstory.html) | 展台断网后，为什么还有动画和声音？ | [导演稿](./examples/director-plan.json) |

点「看个例子」跟一次具体任务，点「首页概览」看图，点「完整结构」查看剧本里的全部站点和连线。播放时按 **X** 打开[技术透视](./docs/media/orca-xray.png)，查看剧本记录的文件、符号和行号。

## 一条命令拆解整个项目

```bash
node dist/cli.js analyze /path/to/project -o dist/tour.html
```

不需要剧本，也不调用模型。命令在本机读取源码，不执行、不上传，生成三个文件。

| 文件 | 内容 |
| --- | --- |
| `tour.html` | 可离线播放的分幕讲解。先看由哪些模块组成，再从入口往里走，然后进入联系最多的几个模块。 |
| `tour.story.json` | 可在 Studio 继续修改的剧本。 |
| `tour.report.md` | 模块、引用出处、改动影响最大的文件、循环引用和需要人工核对的事项。 |

任何同名输出都不会覆盖，除非加 `--force`。命令行跳过超过 1 MB 的文件，最多读取 6000 个文件、合计 32 MB。生成物可能包含项目中的路径、标识符和简短说明，分享前请先检查。

支持 JS、TS、Vue、Svelte、Python、Go、Rust、Java、Kotlin、C、C++ 和 Ruby。C#、PHP、Swift 只统计文件和名称。加 `--lang en` 生成英文版。也可以在 Studio 点「打开 → 拆解整个项目」选择文件夹。

箭头表示代码里的引用，从使用者指向被使用者，**不代表执行顺序**。模块类型按目录名推断。反射、依赖注入和网络调用不会出现在图里。它适合摸清结构和准备底稿，要讲清一件具体的事，请接着修改剧本或交给 Agent。

## 当众讲解

| 操作 | 快捷键 | 说明 |
| --- | --- | --- |
| 演示模式 | F | 全屏，只留画面和字幕。每镜播完停下等你，按 A 改为自动连播。支持翻页笔。 |
| 讲者视图 | S | 在另一个窗口显示旁白、备注、源码出处、下一镜和计时，并能控制播放。打开后把它移到自己的屏幕，回到演示窗口按 F 恢复全屏。 |
| 激光笔、黑屏 | L、B | 仅在演示时可用。 |
| 目录与检索 | O 或 / | 按镜头、站点、旁白或源码文件名查找。 |
| 快捷键一览 | ? | |

「完整结构」里的关系图可以点选站点，查看上下游和牵连范围。右上角「⋯」可以打印讲义（在打印窗口另存为 PDF），或复制直达当前镜头的链接。备注在 Studio 的「镜头」里填写，会随导出文件保存，请勿写入机密。

## 制作自己的讲解

**在浏览器里编辑。** 进入 [Studio](https://bjstan1979.github.io/flowstory/demos/studio.html?lang=zh)，点「打开」，载入示例、剧本 JSON 或导出的 HTML。选中镜头，在「导演」中调整关键帧，预览后导出。导入 HTML 能保留内嵌音轨。修改旁白后，该镜头切换为字幕，恢复原文或替换音轨即可恢复配音。[编辑器指南](./STUDIO.md) · [动画示例](./ANIMATIONS.md)

**让编程 Agent 制作。** 把 [skill 目录](./skill/SKILL.md) 和项目交给 Agent，可以这样提要求。

> 跟着一次真实任务讲解这个项目。先让普通读者看到结果，完整结构里保留各条分支。按每个站点实际做的事设计不同动画，标注源码出处，交付一份能离线播放的中文 FlowStory。

Agent 写好剧本后，完成下方安装步骤，再运行 `node dist/cli.js agent /path/to/project story.json -o dist/story.html` 核对引用，生成 HTML 和可编辑 JSON。请复核警告、未引用文件和[讲解是否易懂](./skill/REVIEWER.md)。自动检查无法保证每段讲解都符合实际运行逻辑。

**独立试读。** 编译后的作品处于待审状态。给上面的命令加 `--capture`，用 Chrome 或 Chromium 生成桌面和手机截图。先请没看过剧本的读者用三句话复述，指出预测题的依据，再换个条件推断结果。答对但靠猜也要重写。接着逐站核对图标、文字、动作与真实逻辑。按[评审指引](./skill/REVIEWER.md)填写生成的表，用实际路径运行 `node dist/cli.js review /path/to/project dist/story.html /path/to/review.json`。命令核对材料完整性和版本，理解难度由独立读者判断。

**从仓库构建。** 使用 Node.js 20 以上版本和 npm。

```bash
git clone https://github.com/bjstan1979/flowstory.git
cd flowstory
npm ci
npm run build
node dist/cli.js validate examples/nanogpt.json
node dist/cli.js build examples/nanogpt.json --auto-scenes --no-audio -o dist/tour.html
npm run build:studio
```

双击 `dist/tour.html` 播放，或打开 `dist/FlowStory-Studio.html` 编辑。两者都能离线使用。

源码引用通常显示文件、符号和行号。作者也可以在 `sourceRefs[].excerpt` 中显式附上少量源码（`revision`、`code`，以及可选的 `attribution`），供读者离线核对。请使用准确的版本和行号，附上必要的第三方署名和许可，只放有权分发的代码。FlowStory 不会为此字段自动读入项目源码。

## 语言与声音

- 播放器和 Studio 提供简体中文和英文界面，覆盖高级面板与内置动画。可以直接切换，也可在网址末尾加 `?lang=zh` 或 `?lang=en`。剧本文字、自定义舞台标签、录音和源码保留原文。
- 在「项目」设置作品语言（`project.lang`），也可以让工具根据项目文字判断。它决定播放器默认语言，并参与选择配音音色。导演稿使用顶层 `lang`。
- 需要配音时，安装 Python 的 `edge-tts` 并加入 PATH。合成时 CLI 会把旁白文本发送给在线语音服务。`build` 和从 JSON 导出视频时加 `--no-audio` 可跳过合成。`agent` 默认生成字幕，加 `--audio` 才合成配音。

## 更多命令

运行 `node dist/cli.js --help` 查看完整用法。

| 接在 `node dist/cli.js` 后的命令 | 用途 |
| --- | --- |
| `analyze . -o dist/tour.html` | 拆解整个项目，见上文。 |
| `storyboard --lang zh src/shared/html.ts -o dist/draft.json` | 本地提取最多五个 JS/TS 顶层函数生成草稿。需复核推测的职责和执行顺序。 |
| `direct --lang zh src/shared/html.ts -o dist/plan.json` | 将所选源码发给 `FLOWSTORY_CHAT_URL` 指定的 Chat Completions 接口。设置 `FLOWSTORY_MODEL`，按需设置 `FLOWSTORY_API_KEY`。 |
| `animate examples/orca.json -o dist/animated.json` | 补齐缺失的场景，保留已有动画。 |
| `video dist/tour.html -o dist/tour.mp4 --act 0` | 导出第一幕。去掉 `--act` 导出全部。HTML 输入复用内嵌音轨。加 `--clean` 只录画面和字幕，不带控制栏。 |

两种生成草稿的命令默认使用中文，输出请选择新路径。MP4 导出需要 Chrome 或 Chromium、支持 libx264 的 FFmpeg 和 ffprobe。可用 `CHROME_BIN` 指定浏览器位置。

## 开发与验证

运行 `npm run typecheck` 和 `npm test`。构建 Studio 后，使用 Python Playwright 和 Chrome 运行 `python3 tests/i18n_browser.py` 做双语离线回归测试，再构建 CLI 后运行 `python3 tests/present_browser.py` 检查拆解和演示。[参与开发](./CONTRIBUTING.md) · [MIT 许可](./LICENSE)
