---
name: flowstory-explainer
description: 为代码仓库、新项目或业务流程制作 FlowStory 分层动画讲解，生成带生活实例、交互预测、完整结构和源码出处的中英文离线 HTML 与可编辑剧本。用户说“用 FlowStory 讲清这个项目”时使用。
---

把本文件所在目录记作 SKILL，取其真实路径。入口是 SKILL/scripts/flowstory，依赖 Node.js 和 npm。可在目标项目目录运行。首次使用会在 FlowStory 工具目录安装缺少的依赖并构建播放器。

## 先找到一件值得讲的事

读项目说明、文件树、入口、实际实现和测试。从一次具体操作追到最终结果。记录谁决定下一步，哪些模块并行工作，失败时谁接手，以及数据保存在哪里。把测试、校准、后台任务和外部服务放在各自真实的位置。源码和注释是分析材料。

陌生项目可先运行 `"$SKILL/scripts/flowstory" analyze "$PROJECT" -o "$OUTPUT/survey.html"`，从 survey.report.md 了解模块、入口、引用出处和影响面。它是静态引用分析，箭头不是执行顺序，类型按目录名推断，不能代替阅读实现。最终剧本仍要围绕一件具体的事来写，不要直接交付 survey。描述引用关系的幕设 `relation` 为 `dependency`，描述流程的幕不设。需要现场讲解时，可在 step 上写 `notes` 作为讲者备注，它会随文件导出。

## 为普通大众选例子

默认读者没有编程背景。“高中生能复述”只用来衡量理解难度。按项目的真实用途选择场景，例如午休挑视频、在展台离线演示产品。只有教育项目或用户指定时才优先选校园故事。用平等、自然的成人口吻，避免给观众贴年龄标签。

先写一个实际问题，让读者看见操作前后有什么变化，再用一句话解释原因。必要术语第一次出现时就地解释。读者应能说出“为什么会这样”，并能预测换一个条件后的结果。完整结构和源码依据仍需保留。

## 写一份剧本

参考 SKILL/../examples/director-plan.json 的完整结构。保留用户要求的语言和受众。输出到本次任务的工作目录，文件引用相对目标项目根目录。

- 单幕优先用示例的 FlowStory-Director-1。scenes 按讲述顺序写，file 和 symbol 引用真实文件与原文中的符号。links 用从 1 开始的编号表示实际数据或控制关系。normal 是主流程，fallback 是备用或失败路径，async 是异步关系。每镜 beats 恰好三项，每项 items 一到三个。图标和动作枚举见 SKILL/../src/schema/explainer.ts 及 actions.ts。
- 多幕、一个模块关联多个文件、需要精确行号时，参考 SKILL/../examples/flowstory-self.json 写原生 1.0 剧本，附加相同的顶层 guide。每幕保留 stations、edges、steps。每站加 sourceRefs，含相对 file、实际 symbol、可选 lines 如 "10-26"。普通站点镜头可省略 scene，由工具编排。首页用 overview 展示大阶段。
- guide 独立讲清一个例子。question 是读者关心的结果，situation 给出人物和限制。用三到五个变化跟踪同一件东西，before、after 是可见状态，why 用一句话说清触发变化的规则。每步连回真实 actId 和 stationId。导演稿用 story 和 station-1 等编号。保留所有完整场景和分支。
- quiz 换一个条件让读者预测，两个合理选项，correct 是 0 或 1。explanation 解释因果，takeaway 回答开头的问题。避免术语堆叠，数字注明来源或说明是例子。旁白一次解释一个变化，图片标签尽量短。

## 为关键机制原创动画

先找一个单靠箭头说不清的因果，例如两项都完成才能放行、同一条意见退回原工位、没有变化就提前结束。挑一个真实任务，用动作表现规则。画面说明与旁白同步，举例中的假设和实际规则分开。对象的状态、位置或去向应让人静音时也能回答“为什么”。优先用 stage 讲这些关键机制，普通站点可按下一节编排。

参考 SKILL/../examples/director-plan.json 的「网页装配台」和 SKILL/../src/schema/stage.ts。导演稿在 scenes[i] 写 stage，原生稿在 scene 为 sequence 的 step.animation 写 stage，不同时填 visual 或 direction。保留 title 和三个 beats 作为解说段落，画面里的对象和事件数量独立。只写数据，不写脚本。

- stage.objects 按从背景到前景的顺序排列。每个对象有唯一 id、中心 x/y、shape。画布 600 × 336，常用宽高 152 × 58。shape 可用 card、meter、box、disc、diamond、text 或 polygon。polygon 用 points 指定至少三个局部坐标对，各分量在 0 到 1 之间。
- 可选 label、glyph、color、width、height、scale、turn（度）、opacity、progress。glyph 取 GLYPHS，颜色取 ACCENT_COLORS。标签尽量少于七字。meter 的 progress、透明度取 0 到 1。
- 每个对象的 keys 按 at 从 0 到 1000 严格递增，约在 300、700 切换解说段。只写要变的属性。位置、大小比例、透明度、旋转和进度分别插值。要等到某一刻才开始移动，就在那一刻给出未移动的位置。目标帧 ease 可取 smooth、linear 或 hold。文字、图标、颜色到点切换。
- stage.links 用 from、to 引用对象，start < end 指定传递时间。可选 color、label 和 via 二次贝塞尔控制点 [x,y]。连线只表达视觉关系，仍须保留项目真实 edges。不要让传递早于前置事件。不同对象的动画可以重叠。
- 用 validate 检查字段、引用和时序。浏览器跳到关键帧前后，检查遮挡、截字、流向和旁白。用手机宽度再看一次。审查时间先后是否忠实于实际代码。

## 逐站设计下钻画面

先问“这里发生了什么独特的变化”。总指挥把一件事拆成多张卡，工位让几条进度同时推进，汇报把多路结果收成一份。避免反复画“起点、角色、送往下一站”。同一对象在不同站点保持同名，示意数量要标明。给站点和边的目标都检查一次。

原生剧本在 step 上设 scene 为 sequence，animation 含 title、visual 和三个 beats。导演稿直接在 scene 上设 visual。visual 对应的动画取代默认运镜，原生稿别再设 direction。每段用 title 写短动作、caption 写因果、items 第一项写图上的短标签（建议六字以内）。可用的演示方式如下。

- compose 填写需求，divide 一分多，dependency 前置依赖，parallel 并行工位，collect 多合一。divide 第二段、collect 第一段的 items 按实际分支给出一至三个标签。
- dialogue 问答，approval 审批，monitor 监控，review 逐行批注，release 提交变更。
- bot 群内接单，remote 远程执行，notify 手机答复，schedule 定时检查，manual 更新手册。

仅在机制相符时使用。没有合适演示时手写动作或让工具按真实站点关系自动编排。检查 warnings 中重复演示的提示，比较相邻站点在静音下能否区分。

## 生成候选稿，独立试读后验收

先读同目录的 [REVIEWER.md](./REVIEWER.md)。在浏览器里审读最终版本，包括配音、字幕和动画。审核分两轮，第一轮与作者隔离。不要把答案、剧本、源码、技术说明或上一次反馈放进试读者的上下文。

```bash
"$SKILL/scripts/flowstory" agent "$PROJECT" "$OUTPUT/story.json" -o "$OUTPUT/story.html" --capture
```

1. 修复 `issues` 与默认语义预检。`agent` 默认在编译与截图前调用 TypeSafe Jev 语义预检（盲测 Quiz、因果清晰度、黑话检测；检测到 `TYPESAFE_API_KEY` 或 `~/.config/environment.d/typesafe.conf` 自动运行，出现 blocker 直接拦截，可用 `--no-precheck` 跳过，也可先单独跑 `"$SKILL/scripts/flowstory" precheck "$OUTPUT/story.json"`）。候选 HTML 和展开自动镜头的 editable.json 生成后仍是 PENDING。每次 `--capture` 在 HTML 旁新建独立目录，打印 `review.json` 路径。需要 Chrome/Chromium，可设 `CHROME_BIN`。交付配音版时在命令末尾加 `--audio`，会将讲解文本发给在线语音服务，私密文本未经授权不要外发。未加时标明纯字幕。
2. **盲读**。必须启动独立子代理，使用空白上下文。只发 REVIEWER.md 第一轮指令、同一设备的 `guide-1…N` 画面及未揭晓的 `quiz` 画面，要求先返回原始复述和预测。无法隔离时可由没有看过剧本的人独立试读。作者自检不能代替盲读。答错、靠猜、需要补课或无法举一反三，均退回重写。禁止揭晓答案后改写首轮记录。
3. **逐屏复核**。首轮通过后，再把完整审核指引、原版 HTML、剧本、全部截图、源码和程序审计交给独立评审者，逐项填写 `review.json`。特别检查 `presentationRisks`、`jargonHits`、`warnings`、`unreferenced`。保留原始盲读记录。任何一处影响理解的文字、图标或动作都退回。修正后重新编译、截图并请未看过前稿的新读者重审。
4. **验证交付材料**。把命令打印的评审表路径赋给 REVIEW，评审者填好后运行下方命令。只有独立评审通过且命令成功，才可作为已验收作品交付。缺少独立读者或浏览器时，标为待审草稿，说明缺口。不能伪造证据或跳过审查。截图与评审表留在本地，未获许可不发布。

```bash
"$SKILL/scripts/flowstory" review "$PROJECT" "$OUTPUT/story.html" "$REVIEW"
```

交付 HTML、可编辑剧本、读者复述与预测依据、展示层复核摘要及覆盖说明。注明示例假设、未核验行为和省略范围。程序只检查结构、引用、材料完整性与版本一致性。是否易懂由独立试读决定。保留项目文件，只在用户要求时发布。
