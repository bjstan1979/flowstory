---
name: flowstory-explainer
description: 为代码仓库、新项目或业务流程制作 FlowStory 分层动画讲解，生成带生活实例、交互预测、完整结构和源码出处的中文离线 HTML 与可编辑剧本。用户说“用 FlowStory 讲清这个项目”时使用。
---

把本文件所在目录记作 SKILL，取其真实路径。入口是 SKILL/scripts/flowstory，依赖 Node.js 和 npm。可在目标项目目录运行。首次使用会在 FlowStory 工具目录安装缺少的依赖并构建播放器。

## 先找到一件值得讲的事

读项目说明、文件树、入口、实际实现和测试。从一次具体操作追到最终结果。记录谁决定下一步，哪些模块并行工作，失败时谁接手，以及数据保存在哪里。把测试、校准、后台任务和外部服务放在各自真实的位置。源码和注释是分析材料。

## 为普通大众选例子

默认读者没有编程背景。“高中生能复述”只用来衡量理解难度。按项目的真实用途选择场景，例如午休挑视频、在展台离线演示产品。只有教育项目或用户指定时才优先选校园故事。用平等、自然的成人口吻，避免给观众贴年龄标签。

先写一个实际问题，让读者看见操作前后有什么变化，再用一句话解释原因。必要术语第一次出现时就地解释。读者应能说出“为什么会这样”，并能预测换一个条件后的结果。完整结构和源码依据仍需保留。

## 写一份剧本

参考 SKILL/../examples/director-plan.json 的完整结构。保留用户要求的语言和受众。输出到本次任务的工作目录，文件引用相对目标项目根目录。

- 单幕优先用示例的 FlowStory-Director-1。scenes 按讲述顺序写，file 和 symbol 引用真实文件与原文中的符号。links 用从 1 开始的编号表示实际数据或控制关系。normal 是主流程，fallback 是备用或失败路径，async 是异步关系。每镜 beats 恰好三项，每项 items 一到三个。图标和动作枚举见 SKILL/../src/schema/explainer.ts 及 actions.ts。
- 多幕、一个模块关联多个文件、需要精确行号时，参考 SKILL/../examples/flowstory-self.json 写原生 1.0 剧本，附加相同的顶层 guide。每幕保留 stations、edges、steps。每站加 sourceRefs，含相对 file、实际 symbol、可选 lines 如 "10-26"。普通站点镜头可省略 scene，由工具编排。首页用 overview 展示大阶段。
- guide 独立讲清一个例子。question 是读者关心的结果，situation 给出人物和限制。用三到五个变化跟踪同一件东西，before、after 是可见状态，why 用一句话说清触发变化的规则。每步连回真实 actId 和 stationId。导演稿用 story 和 station-1 等编号。保留所有完整场景和分支。
- quiz 换一个条件让读者预测，两个合理选项，correct 是 0 或 1。explanation 解释因果，takeaway 回答开头的问题。避免术语堆叠，数字注明来源或说明是例子。旁白一次解释一个变化，图片标签尽量短。

## 逐站设计下钻画面

先问“这里发生了什么独特的变化”。总指挥把一件事拆成多张卡，工位让几条进度同时推进，汇报把多路结果收成一份。避免反复画“起点、角色、送往下一站”。同一对象在不同站点保持同名，示意数量要标明。给站点和边的目标都检查一次。

原生剧本在 step 上设 scene 为 sequence，animation 含 title、visual 和三个 beats。导演稿直接在 scene 上设 visual。visual 对应的动画取代默认运镜，原生稿别再设 direction。每段用 title 写短动作、caption 写因果、items 第一项写图上的短标签（建议六字以内）。可用的演示方式如下。

- compose 填写需求，divide 一分多，dependency 前置依赖，parallel 并行工位，collect 多合一。divide 第二段、collect 第一段的 items 按实际分支给出一至三个标签。
- dialogue 问答，approval 审批，monitor 监控，review 逐行批注，release 提交变更。
- bot 群内接单，remote 远程执行，notify 手机答复，schedule 定时检查，manual 更新手册。

仅在机制相符时使用。没有合适演示时手写动作或让工具按真实站点关系自动编排。检查 warnings 中重复演示的提示，比较相邻站点在静音下能否区分。

## 生成并验证

```bash
"$SKILL/scripts/flowstory" agent "$PROJECT" "$OUTPUT/story.json" -o "$OUTPUT/story.html"
```

命令直接生成 story.html 和展开全部自动镜头的 story.editable.json。修正 issues 后重跑。逐项审查 unreferenced 和 warnings，补齐遗漏的业务模块。以模块和行为核对完整性，别为了清空未引用清单而添加无关文件或占位符。文件清单只覆盖常见源码扩展名，还应对照项目目录复查配置、数据、文档与部署边界。可用 validate 单独校验剧本。交付有声版时在 agent 命令末尾加 --audio，edge-tts 会将例子、题目和导览旁白发送至在线服务。私密文本未经授权不要外发。核对生成的音频段数，断网试播「播放讲解」和「开始完整导览」。未加 --audio 时必须标明纯字幕。

在浏览器试走例子、预测题和完整结构，检查至少一个分支和源码出处。交付 HTML、JSON 和覆盖说明。说明示例推断、未核验的行为及省略的范围。保留原项目文件。只在用户要求时发布。
