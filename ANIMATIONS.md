# FlowStory 通用动画

播放器可以把已有的 FlowStory 1.0 剧本编排成动画。输入为项目介绍、站点、连线和讲解镜头。源码分析和内容核对仍由剧本作者或编写剧本的 Agent 完成。

## 直接生成

在项目目录运行下列命令。修改播放器后先重新构建模板。配音版会将旁白文本交给 edge-tts 合成，命中本地缓存时复用已有音频。使用 `--no-audio` 可只生成字幕。

```bash
npm run build:player
npm run flowstory -- validate examples/news-dashboard.json
npm run flowstory -- build examples/news-dashboard.json --auto-scenes -o dist/news-dashboard.html
npm run flowstory -- build examples/news-dashboard.json --auto-scenes --no-audio -o dist/news-dashboard-silent.html
```

双击 HTML，选择完整导览或单段动画。点击动作图定位并暂停，拖动进度条可倒回。站点详情中可查看源码出处。

## 自动编排

`--auto-scenes` 仅补齐没有设置 scene 的镜头。已有的专用动画和手写 sequence 会保留。省略此开关时按剧本原样编译。

- 全景镜头展示真实站点的自动排版。
- 站点镜头使用来向连线、站点图标和内部步骤、去向连线组成三个环节。
- 连线镜头围绕该连线和目标站点展开。
- 每个环节最多画出三个条目。多条来向、去向默认以汇合、分流示意。互斥分支和异常流程应由作者核对和修订。

如需先审阅自动编排结果，使用下列命令并指定一个新文件。编辑这个文件后可再次校验和构建。

```bash
npm run flowstory -- animate input.json -o animated.json
npm run flowstory -- validate animated.json
npm run flowstory -- build animated.json -o dist/animated.html
```

## 手写动作

在 station、zoom_station 或 edge 镜头中设置 `scene` 和 `animation`。动画标题出现在选集里。三个环节按镜头进度依次展开。每段的 items 列表包含一至三个短标签。

```json
{
  "scene": "sequence",
  "animation": {
    "title": "去重与更新",
    "beats": [
      {"action":"inspect","title":"核对身份","caption":"先看文章标识和网址","items":["文章标识","规范链接"]},
      {"action":"split","title":"分开处理","caption":"旧页面可刷新，近似重复稿跳过","items":["刷新旧稿","跳过重复","保留新稿"]},
      {"action":"store","title":"保存新稿","caption":"只有新稿才需要新增记录","items":["新稿"]}
    ]
  }
}
```

| 动作 | 画面 |
| --- | --- |
| receive | 来件落入收件箱 |
| inspect | 扫描并逐项检查 |
| transform | 齿轮转动，标签切换 |
| split | 从一处分发到多个去向 |
| merge | 多个来源汇入同一对象 |
| rank | 按给定顺序展示相对高低，条形仅为示意 |
| store | 档案写入存储 |
| retrieve | 档案从存储中取出 |
| publish | 在屏幕上逐行显示 |
| retry | 重试箭头旋转 |
| reject | 标出被拦截的条目 |

## 新闻看板示例与回归

示例依据本机 news-dashboard 的提交 82417c5 编写。剧本里的源码引用以该项目根目录为基准。稿件、排名和订阅源均为示意，播放不访问实时新闻或数据库。

如需复现完全自动版，把示例中的 scene 和 animation 去掉，再编译。以下命令只写入 dist。

```bash
node -e 'const s=require("./examples/news-dashboard.json"); for(const a of s.acts) for(const step of a.steps){delete step.scene; delete step.animation} require("fs").writeFileSync("dist/news-plain.json",JSON.stringify(s,null,2))'
npm run flowstory -- build dist/news-plain.json --auto-scenes -o dist/news-auto.html
npm test
python tests/actions_browser.py
```

浏览器测试使用 Python Playwright 和 /usr/bin/google-chrome，依次打开三份新闻演示。
