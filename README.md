# FlowStory

把复杂的代码库，变成高中生也能看懂的交互式故事网页。

## 为什么做这个

现在普通人用 AI 做项目，卡住的地方已经变了。

项目做得出来。难的是做出来之后，普通人根本看不懂自己手里这东西是什么。AI 汇报了一堆模块、接口、流水线，听着都对，可这个系统到底在干什么、数据从哪来、经过谁的手、最后到哪去，出了问题会卡在哪一环，一个非软件工程师的人完全没概念。

看不懂的结果，就是所有事情只能全部交给 AI 定夺。AI 说这样设计好，人点头。AI 说下一步推进这个，人点头。人成了橡皮印章，负责说两句话：「好，你做吧。」「是的，继续推进。」项目名义上是人的，判断全是 AI 的。

市面上讲软件工程和系统结构的工具帮不上忙。架构图、调用链、依赖分析，这些东西是做给软件工程师看的，普通人打开只会更糊涂。它们回答的是工程师的问题，普通人问的问题没人回答：我这个东西，到底是怎么运转的？

FlowStory 想填的就是这道认知鸿沟，AI 和普通人之间，在软件开发上的那一道。它把一个项目拆成几幕，每幕有几个站点，每个模块换成生活里的角色，比如安检门、分拣台、录音棚、账本档案室。数据在站点之间流动时，页面用动画把这条路走一遍，旁边配上旁白和字幕。看完一遍，人心里就有了一张地图：东西从哪来，经过谁，变成什么，最后到哪去。到了这一步，人才能真的参与判断，知道该问 AI 什么，知道哪一步不该点头。

想看技术细节的人也有入口。每个站点都带着真实的源码出处，文件、符号、行号都记在剧本里，平时藏着，打开「技术透视」才显示。讲给外行听的故事，和给内行查的依据，用的是同一份材料。

## 它能做什么

- **分幕讲故事**：一个系统拆成 1 到 4 幕，每幕 4 到 8 个站点，从左到右走完一条完整的路。关键站点可以放大，看它内部的几个小步骤。
- **动画和旁白**：镜头跟着数据走，站点亮起，连线上有数据包流动。旁白用 edge-tts 合成语音，字幕跟着声音走。也可以生成纯字幕的无声版。
- **单文件交付**：最后产出的是一个独立的 HTML 文件，播放器、剧本、音频全装在里面。双击就能打开，不用联网，不用起服务，发给谁都能看。
- **从源码起分镜**：给它几个 JS、TS 文件，它能按函数、参数、调用关系先抽出一版分镜草稿，省掉从零搭剧本的功夫。草稿需要人核对，它不能还原跨文件调用链。
- **可视化编辑器 Studio**：一个同样单文件的编辑器，拖拽角色、改旁白、换配色、调运镜，改完导出成片。用法见 [STUDIO.md](STUDIO.md)。
- **给 AI Agent 用的 Skill**：[skill/SKILL.md](skill/SKILL.md) 里写了完整的创作规范。把这个 skill 交给你的 AI，它会自己读目标项目、写剧本、校验，然后停下来问你要不要配音、用什么音色，确认之后再编译成片。

## 快速上手

需要 Node.js。先把播放器模板构建出来，这一步不能省，编译和测试都依赖它。

```bash
git clone https://github.com/bjstan1979/flowstory.git
cd flowstory
npm ci
npm run build:player
```

仓库里带了两个现成的剧本，可以直接拿来试。一个讲 FlowStory 自己，一个讲新闻看板。

```bash
# 校验剧本
npm run flowstory -- validate examples/flowstory-self.json
npm run flowstory -- validate examples/news-dashboard.json

# 生成无声版，纯字幕
npm run flowstory -- build examples/news-dashboard.json --auto-scenes --no-audio -o dist/news-dashboard.html
```

生成的文件双击就能在浏览器里打开。

带配音的版本需要先装 edge-tts：

```bash
pip install -U edge-tts
npm run flowstory -- build examples/news-dashboard.json --auto-scenes --voice zh-CN-XiaoxiaoNeural -o dist/news-dashboard-voiced.html
```

`--voice` 可以换成其他 edge-tts 音色，比如 `zh-CN-YunxiNeural`、`zh-CN-YunyangNeural`。合成过的音频会缓存在本地，同一句旁白不用重复合成。edge-tts 不在 PATH 里时，可以用环境变量 `EDGE_TTS_BIN` 指定它的位置。

## 四个命令

```bash
# 从源码抽分镜草稿，输出路径必须是新文件
npm run flowstory -- storyboard src/cli/compiler.ts src/shared/html.ts -o dist/my-story.json

# 校验剧本的格式和引用关系
npm run flowstory -- validate <input.json>

# 给没写动画的镜头自动配动画，生成一份可编辑的剧本
npm run flowstory -- animate <input.json> -o <animated.json>

# 编译成单文件网页
npm run flowstory -- build <input.json> [-o <output.html>] [--auto-scenes] [--no-audio] [--voice <voiceName>]
```

`--auto-scenes` 只补没有指定动画的镜头，手写好的动画会保留。动画的写法和动作清单在 [ANIMATIONS.md](ANIMATIONS.md)。

## 剧本长什么样

剧本是一份 JSON。顶层有项目介绍、总览和几幕戏。每幕包含站点、连线和讲解镜头，镜头决定镜头看哪里、旁白说什么。

写剧本时有几条规矩，是这个项目最在意的部分：

- 站点卡片上不出现类名和术语缩写，每个模块先翻译成一个生活里的角色。
- 旁白按说话的节奏写，一句二三十个字到七十字，配音和字幕都舒服。
- 每个站点都要有真实的源码出处，读过的文件才能写进剧本，不许编。
- 复杂系统拆成几幕讲，不要一上来就摊一张大网。

具体的字段和写法看 [examples/flowstory-self.json](examples/flowstory-self.json)，它讲的就是 FlowStory 自己的工作流程。给 AI 用的完整规范在 [skill/SKILL.md](skill/SKILL.md)。

## 项目结构

```
src/
  cli/       命令行：校验、编译、配音、分镜抽取的入口
  player/    播放器：舞台、站点、动画、字幕、导演画布
  studio/    可视化编辑器
  schema/    剧本的数据结构和校验规则
  shared/    编译器和编辑器共用的逻辑
examples/    两个现成剧本
skill/       给 AI Agent 的创作规范
tests/       单元测试和浏览器测试
```

## 开发

```bash
npm run build:player   # 构建播放器模板，改了播放器之后要重新构建
npm run build:studio   # 构建编辑器
npm test               # 单元测试
npm run typecheck      # 类型检查
```

技术栈是 React 19、TypeScript、Vite、GSAP，剧本校验用 Zod，站点排版用 Dagre。

## 说明

从源码自动抽的分镜是草稿。它按参数、调用名称和行号生成镜头，图标、旁白、分支条件都需要人核对一遍再分享。剧本里会留下文件名和符号名，分享前请检查有没有不该公开的内容。

这个项目由肖明和 GPT-6.3 Astra 协作完成，2026 年 12 月 16 日上午从零做到能用。
