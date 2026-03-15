# gstack

**gstack 将 Claude Code 从一个通用助手转变为你可以按需召唤的专家团队。**

为 [Claude Code](https://docs.anthropic.com/en/docs/claude-code) 打造的八个高度定制化的 workflow skill。计划评审、代码审查、一键发布、浏览器自动化、QA 测试以及工程回顾 — 一切尽在斜杠命令。

### 没有 gstack

- 智能体只会字面理解你的请求 — 它从不问你是否在构建正确的东西
- 它会严格执行你说的，哪怕真正的产品远不止于此
- “审查我的 PR”每次的深度都不一致
- “发布这个”变成了关于该做什么的漫长来回讨论
- 智能体可以编写代码但看不到你的应用 — 它是半盲的
- 你仍需手动 QA：打开浏览器，点击各处，检查页面，眯着眼睛看布局

### 使用 gstack

| Skill | 模式 | 功能 |
|-------|------|------|
| `/plan-ceo-review` | 创始人 / CEO | 重新思考问题。挖掘请求背后的 10 星产品。 |
| `/plan-eng-review` | 工程经理 / 技术主管 | 锁定架构、数据流、图表、边界情况和测试。 |
| `/review` | 多疑的资深工程师 | 发现那些通过 CI 但会在生产环境崩溃的 bug。对 Greptile 审查评论进行分类。 |
| `/ship` | 发布工程师 | 同步 main、运行测试、解决 Greptile 审查、推送、打开 PR。用于准备好的分支，而非决定构建什么。 |
| `/browse` | QA 工程师 | 给智能体一双眼睛。它登录、点击你的应用、截图、捕捉问题。60 秒完成完整 QA 流程。 |
| `/qa` | QA 主管 | 系统化 QA 测试。在功能分支上，自动分析你的差异，识别受影响的页面，并对其进行测试。还有：全面探索、快速冒烟测试、回归模式。 |
| `/setup-browser-cookies` | 会话管理器 | 从你的真实浏览器（Comet、Chrome、Arc、Brave、Edge）导入 Cookie 到无头会话。无需手动登录即可测试认证页面。 |
| `/retro` | 工程经理 | 团队感知回顾：你的深度分析 + 每位贡献者的个人表扬和成长机会。 |

## 演示：一个功能，五种模式

我几乎每个功能都从计划模式开始。我描述想构建什么，然后使用 `/plan-ceo-review` 来压力测试我是否在构建正确的东西。只有在产品方向锁定后，我才会转向工程、审查、发布和测试。

```
你：   [进入计划模式，描述功能]
       我想在列表应用中添加卖家照片上传功能。卖家
       应该能够上传他们物品的照片，然后我们据此创建
       列表。

你：   /plan-ceo-review

Claude：“照片上传”不是功能。真正的任务是帮助卖家
        创建真正能卖出去的列表。10 星版本是这样的：
        从照片中自动识别产品，从网上获取规格和
        定价比较，草拟标题和描述，建议
        最佳主图...

你：   /plan-eng-review

Claude：[架构图、上传 → 分类 → 丰富 → 草拟流程的状态机、
        异步作业边界、失败模式、测试矩阵]

你：   [退出计划模式，实施计划]

你：   /review

Claude：竞态条件：两个标签页可能会覆盖封面照片选择。
        信任边界：将网络数据拉入草稿生成会创建
        提示词注入漏洞。缺失：失败上传的孤立文件清理。

你：   (修复问题)

你：   /ship

Claude：[同步 main、运行测试、推送分支、打开 PR — 6 个工具调用，完成]

你：   /qa

Claude：分析分支差异... 8 个文件变更，3 条路由受影响。
        [在 localhost:3000 上测试 /listings/new、/listings/:id、/api/listings]
        所有 3 条路由正常工作。上传 + 丰富流程端到端通过。

你：   /setup-browser-cookies staging.myapp.com

Claude：从 Chrome 导入了 staging.myapp.com 的 8 个 Cookie。

你：   /qa https://staging.myapp.com --quick

Claude：[冒烟测试：首页 + 5 个页面，30 秒]
        健康评分：91/100。无严重问题。1 个中等：移动端导航重叠。
```

## 目标用户

你已经在大量使用 Claude Code，希望获得一致、高严谨性的工作流，而不是一个模糊的通用模式。你想告诉模型现在该用哪种思维模式 — 创始人品味、工程严谨、多疑审查或快速执行。

这不是给初学者的提示词包。这是为交付者准备的操作系统。

## 如何发挥最大威力：同时 10 个会话

gstack 在一个 Claude Code 会话中已经很强大。在十个会话中则具有变革性。

[Conductor](https://conductor.build) 可并行运行多个 Claude Code 会话 — 每个都在自己独立的工作空间中。这意味着你可以让一个会话在暂存环境上运行 `/qa`，另一个对 PR 进行 `/review`，第三个实现功能，还有七个在其他分支上工作。所有这一切同时进行。

每个工作空间会自动获得自己独立的浏览器实例 — 独立的 Chromium 进程、Cookie、标签页和日志存储在每个项目根目录下的 `.gstack/` 中。无端口冲突、无共享状态、无需配置。`/browse` 和 `/qa` 会话永远不会互相干扰，即使在十个并行工作空间中也是如此。

这就是我使用的设置。一个人，十个并行智能体，每个都有适合其任务的认知模式。这不是渐进式改进。这是一种不同的构建软件方式。

## 安装

**要求：** [Claude Code](https://docs.anthropic.com/en/docs/claude-code)、[Git](https://git-scm.com/)、[Bun](https://bun.sh/) v1.0+。`/browse` 会编译一个原生二进制文件 — 适用于 macOS 和 Linux（x64 和 arm64）。

### 第一步：在你的机器上安装

打开 Claude Code 并粘贴这个。Claude 会完成其余工作。

> 安装 gstack：运行 `git clone https://github.com/garrytan/gstack.git ~/.claude/skills/gstack && cd ~/.claude/skills/gstack && ./setup`，然后在 CLAUDE.md 中添加一个“gstack”部分，说明所有网页浏览都使用 gstack 的 /browse skill，永远不要使用 mcp__claude-in-chrome__* 工具，并列出可用的 skill：/plan-ceo-review、/plan-eng-review、/review、/ship、/browse、/qa、/setup-browser-cookies、/retro。然后询问用户是否还想将 gstack 添加到当前项目，以便队友也能使用。

### 第二步：添加到你的仓库以便队友获得（可选）

> 将 gstack 添加到此项目：运行 `cp -Rf ~/.claude/skills/gstack .claude/skills/gstack && rm -rf .claude/skills/gstack/.git && cd .claude/skills/gstack && ./setup`，然后在此项目的 CLAUDE.md 中添加一个“gstack”部分，说明所有网页浏览都使用 gstack 的 /browse skill，永远不要使用 mcp__claude-in-chrome__* 工具，列出可用的 skill：/plan-ceo-review、/plan-eng-review、/review、/ship、/browse、/qa、/setup-browser-cookies、/retro，并告诉 Claude 如果 gstack skill 不工作，运行 `cd .claude/skills/gstack && ./setup` 来构建二进制文件并注册 skill。

真实文件会被提交到你的仓库（不是子模块），所以 `git clone` 就能正常工作。二进制文件和 node_modules 被 git 忽略 — 队友只需运行一次 `cd .claude/skills/gstack && ./setup` 来构建（或者 `/browse` 在首次使用时会自动处理）。

### 安装内容

- Skill 文件（Markdown 提示词）位于 `~/.claude/skills/gstack/`（或项目安装的 `.claude/skills/gstack/`）
- `~/.claude/skills/browse`、`~/.claude/skills/qa`、`~/.claude/skills/review` 等处的符号链接指向 gstack 目录
- 浏览器二进制文件位于 `browse/dist/browse`（约 58MB，git 忽略）
- `node_modules/`（git 忽略）
- `/retro` 将 JSON 快照保存到项目中的 `.context/retros/` 用于趋势跟踪

所有内容都在 `.claude/` 内部。不会触及你的 PATH 或在后台运行。

---

```
+----------------------------------------------------------------------------+
|                                                                            |
|   你是一位热爱每天写 10K 行代码并像 Garry 一样每天合并 10 个 PR 的出色软件工程师吗？        |
|                                                                            |
|   来 YC 工作吧：ycombinator.com/software                                |
|                                                                            |
|   极具竞争力的薪资和股权。                                                 |
|   正在旧金山 Dogpatch 区招聘。                                            |
|   来加入这场革命吧。                                                      |
|                                                                            |
+----------------------------------------------------------------------------+
```

---

## 我如何使用这些 skill

由 [Garry Tan](https://x.com/garrytan) 创建，[Y Combinator](https://www.ycombinator.com/) 总裁兼 CEO。

我构建 gstack 是因为我不希望 AI 编程工具被困在一个模糊的模式中。

计划不是审查。审查不是发布。创始人品味不是工程严谨。如果你把所有这些混在一起，通常会得到一个四者的平庸混合体。

我想要明确的档位。

这些 skill 让我告诉模型我现在想要哪种思维模式。我可以按需切换认知模式 — 创始人、工程经理、多疑的审查者、发布机器。这就是关键。

---

## `/plan-ceo-review`

这是我的**创始人模式**。

这是我希望模型带着品味、野心、用户同理心和长远眼光思考的地方。我不希望它字面理解请求。我希望它先问一个更重要的问题：

**这个产品到底是为了什么？**

我把这看作**Brian Chesky 模式**。

重点不是实现明显的工单。重点是从用户的角度重新思考问题，找到那个感觉不可避免、令人愉悦，甚至有点神奇的版本。

### 示例

假设我正在构建一个 Craigslist 风格的列表应用，我说：

> “让卖家上传他们物品的照片。”

一个弱助手会添加一个文件选择器并保存图片。

那不是真正的产品。

在 `/plan-ceo-review` 中，我希望模型质疑“照片上传”是否就是功能。也许真正的功能是帮助别人创建真正能卖出去的列表。

如果那是真正的任务，整个计划就变了。

现在模型应该问：

* 我们能从照片中识别产品吗？
* 我们能推断 SKU 或型号吗？
* 我们能搜索网络并自动草拟标题和描述吗？
* 我们能获取规格、类别和定价比较吗？
* 我们能建议哪张照片作为主图转化率最高吗？
* 我们能检测上传的照片何时丑陋、昏暗、杂乱或低信任度吗？
* 我们能让体验感觉高级，而不是像 2007 年的死板表单吗？

这就是 `/plan-ceo-review` 为我做的。

它不只是问，“我如何添加这个功能？”
它问，**“隐藏在这个请求背后的 10 星产品是什么？”**

那是一种非常不同的力量。

---

## `/plan-eng-review`

这是我的**工程经理模式**。

一旦产品方向正确，我想要一种完全不同的智能。我不想要更多漫无边际的构思。我不想要更多“如果这样不是很酷吗”。我想要模型成为我最好的技术主管。

这个模式应该搞定：

* 架构
* 系统边界
* 数据流
* 状态转换
* 失败模式
* 边界情况
* 信任边界
* 测试覆盖

以及对我来说一个令人惊讶的大关键：**图表**。

当你强迫大语言模型绘制系统时，它们会变得更加完整。时序图、状态图、组件图、数据流图，甚至测试矩阵。图表迫使隐藏的假设浮出水面。它们让空泛的计划变得困难得多。

所以 `/plan-eng-review` 是我希望模型构建能够承载产品愿景的技术支柱的地方。

### 示例

以同样的列表应用为例。

假设 `/plan-ceo-review` 已经完成了它的工作。我们决定真正的功能不只是照片上传。它是一个智能列表流程，能够：

* 上传照片
* 识别产品
* 从网络丰富列表信息
* 草拟一个强有力的标题和描述
* 建议最佳主图

现在 `/plan-eng-review` 接管。

现在我希望模型回答这样的问题：

* 上传、分类、丰富和草稿生成的架构是什么？
* 哪些步骤同步发生，哪些进入后台作业？
* 应用服务器、对象存储、视觉模型、搜索/丰富 API 和列表数据库之间的边界在哪里？
* 如果上传成功但丰富失败会发生什么？
* 如果产品识别是低置信度会发生什么？
* 重试如何工作？
* 我们如何防止重复作业？
* 什么在何时被持久化，什么可以安全地重新计算？

这就是我想要图表的地方 — 架构图、状态模型、数据流图、测试矩阵。图表迫使隐藏的假设浮出水面。它们让空泛的计划变得困难得多。

那就是 `/plan-eng-review`。

不是“让想法变小”。
**让想法可构建。**

---

## `/review`

这是我的**多疑的资深工程师模式**。

通过测试不意味着分支是安全的。

`/review` 存在是因为有一整类 bug 可以在 CI 中存活，但仍会在生产环境中给你重击。这个模式不是关于梦想更大。不是关于让计划更漂亮。它是关于问：

**还有什么可能会出问题？**

这是一个结构审计，不是风格挑剔。我希望模型寻找这样的东西：

* N+1 查询
* 过时读取
* 竞态条件
* 糟糕的信任边界
* 缺失索引
* 转义 bug
* 破坏的不变量
* 糟糕的重试逻辑
* 测试通过但缺失真正失败模式

### 示例

假设智能列表流程已实现且测试通过。

`/review` 仍应该问：

* 我在渲染列表照片或草稿建议时是否引入了 N+1 查询？
* 我是否信任客户端提供的文件元数据而不是验证实际文件？
* 两个标签页能否竞争并覆盖封面照片选择或物品详情？
* 失败的上传是否会在存储中永远留下孤立文件？
* “恰好一张主图”规则能否在并发下被打破？
* 如果丰富 API 部分失败，我是优雅降级还是保存垃圾数据？
* 我是否通过将网络数据拉入草稿生成意外创建了提示词注入或信任边界问题？

这就是 `/review` 的重点。

我在这里不想要奉承。
我想要模型在生产事故发生之前想象它。

---

## `/ship`

这是我的**发布机器模式**。

一旦我决定了构建什么，搞定了技术计划，并进行了认真的审查，我就不想要更多谈话。我想要执行。

`/ship` 用于最后一英里。它用于准备好的分支，而非决定构建什么。

这是模型应该停止表现得像头脑风暴伙伴，开始表现得像守纪律的发布工程师的地方：与 main 同步，运行正确的测试，确保分支状态正常，如果仓库期望则更新变更日志或版本控制，推送，并创建或更新 PR。

这里势头很重要。

很多分支在有趣的工作完成后，只剩下无聊的发布工作时就夭折了。人类会拖延那部分。AI 不应该。

### 示例

假设智能列表流程已完成。

产品思考完成。
架构完成。
审查完成。
现在分支只需要被合并。

那就是 `/ship` 所做的。

它处理重复性的发布卫生，这样我就不会在这些事情上消耗精力：

* 与 main 同步
* 重新运行测试
* 检查奇怪的分支状态
* 更新变更日志/版本元数据
* 推送分支
* 打开或更新 PR

在这一点上，我不想要更多构思。
我想要飞机降落。

---

## Greptile 集成

[Greptile](https://greptile.com) 是一家 YC 公司，可自动审查你的 PR。它能发现真正的 bug — 竞态条件、安全问题、那些通过 CI 但在生产环境崩溃的东西。它真的不止一次救了我的命。我爱这些家伙。

**设置：** 在 [greptile.com](https://greptile.com) 上为你的 GitHub 仓库安装 Greptile — 大约需要 30 秒。一旦它开始审查你的 PR，gstack 会自动获取它的评论。无需额外配置。

任何自动审查者的问题都是分类。Greptile 很好，但不是每条评论都是真正的问题。有些是误报。有些标记了你在三次提交前已经修复的东西。没有分类层，评论堆积如山，你开始忽略它们 — 这就违背了目的。

gstack 解决了这个问题。`/review` 和 `/ship` 现在是 Greptile 感知的。它们读取 Greptile 的评论，对每条进行分类，并采取行动：

- **有效问题** 被添加到关键发现中并在发布前修复
- **已修复问题** 获得自动回复确认发现
- **误报** 被推回 — 你确认，然后发出回复解释为什么它是错的

结果是一个双层审查：Greptile 在 PR 上异步捕获问题，然后 `/review` 和 `/ship` 作为正常工作流的一部分对这些发现进行分类。没有东西会漏掉。

它还会学习。你确认的每个误报都会保存到 `~/.gstack/greptile-history.md`。未来的运行会自动跳过你代码库的已知 FP 模式。而 `/retro` 会随着时间推移跟踪 Greptile 的击球率 — 所以你可以看到信噪比是否在改善。

### 示例

```
你：   /ship

Claude：[同步 main、运行测试、预合并审查...]

        Greptile 在此 PR 上发现了 3 条评论：

        [有效] app/services/payment_service.rb:47 — 竞态条件：
        并发扣款可能导致双重扣款。建议在扣款块周围使用
        数据库级咨询锁。
        → https://github.com/you/app/pull/42#discussion_r123

        [已修复] app/models/user.rb:12 — 在 downcase 之前缺少
        邮箱的 null 检查。
        → 已在提交 abc1234 中修复。自动回复中。

        [误报] lib/auth.rb:88 — “令牌比较应该
        使用恒定时间比较。” 我们在这里已经使用了
        ActiveSupport::SecurityUtils.secure_compare。
        → https://github.com/you/app/pull/42#discussion_r125

        修复 payment_service.rb 中的竞态条件...
        应用了咨询锁。已提交：fix：解决 Greptile
        审查 — 并发扣款的咨询锁

        认证令牌评论是误报 — 我们已经
        在使用 secure_compare。

        误报的选项：
          A) 向 Greptile 回复解释（推荐）
          B) 还是修复它
          C) 忽略

你：    A

Claude：已回复 Greptile。修复后重新运行测试...
        所有测试通过。继续版本升级。

        [在正文中创建带有 Greptile 审查部分的 PR]
        PR：https://github.com/you/app/pull/42
```

三条 Greptile 评论。一个真正的修复。一个自动确认。一个误报带着回复被推回。总额外时间：约 30 秒。并且 PR 正文有完整的审计跟踪。

---

## `/browse`

这是我的**QA 工程师模式**。

`/browse` 是闭环的 skill。在此之前，智能体可以思考和编码，但仍然是半盲的。它不得不猜测 UI 状态、认证流程、重定向、控制台错误、空状态和破坏的布局。现在它可以直接去看。

那是一个真正的阶梯式变化。完整周期变成：计划、编码、运行应用、检查 UI、重现 bug、验证修复、发布。QA 不再是“去手动点击”，而是成为同一个智能体循环的一部分。它给智能体一双眼睛。现在它可以自己做无聊的、高上下文的 QA 工作：点击应用、捕捉问题、验证修复，并继续前进。这感觉就像机器里有一个真正的操作员。

它是一个与持久化 Chromium 守护进程通信的编译二进制文件 — 基于微软的 [Playwright](https://playwright.dev/) 构建。首次调用启动浏览器（约 3 秒）。之后每次调用：约 100-200 毫秒。浏览器在命令之间保持运行，所以 Cookie、标签页和 localStorage 会延续。

在我推送分支后，我告诉 Claude 去检查暂存环境。它为我完成整个 QA 流程：

```
你：   /browse staging.myapp.com — 登录、测试注册流程，并检查
       我在此分支中更改的每个页面

Claude：[18 个工具调用，约 60 秒]

        > browse goto https://staging.myapp.com/signup
        > browse snapshot -i
        > browse fill @e2 "test@example.com"
        > browse fill @e3 "password123"
        > browse click @e5                    (提交)
        > browse screenshot /tmp/signup.png
        > Read /tmp/signup.png

        注册正常。重定向到入门引导。现在检查更改的页面。

        > browse goto https://staging.myapp.com/dashboard
        > browse screenshot /tmp/dashboard.png
        > Read /tmp/dashboard.png
        > browse console

        仪表板加载。无控制台错误。图表使用示例数据渲染。

        > browse goto https://staging.myapp.com/settings/billing
        > browse screenshot /tmp/billing.png
        > Read /tmp/billing.png

        账单页面加载。计划选择器显示免费/专业/企业版。
        Stripe 元素渲染正确。

        > browse goto https://staging.myapp.com/api/health
        > browse text

        API 健康端点返回 {"status":"ok","version":"2.4.1"}。

        所有 4 个页面正确加载。无控制台错误。无破坏的布局。
        注册 → 入门引导 → 仪表板流程端到端工作。
```

18 个工具调用，约一分钟。它注册了一个测试用户，导航了我更改的每个页面，截图，读取它们，检查控制台错误，并验证了 API。那是一个完整的 QA 流程。我没有打开浏览器。

它适用于阅读文档、验证部署、填写表单、截图、跨环境比较页面，以及任何 Claude 需要在实时 URL 上看到的东西。

**安全说明：** `/browse` 运行一个持久化的 Chromium 会话。Cookie、localStorage 和会话状态在命令之间延续。除非你打算，否则不要在敏感的生产环境中使用它 — 它是一个具有真实状态的真实浏览器。会话在 30 分钟空闲时间后自动关闭。

有关完整命令参考、技术内部和架构详细信息，请参阅 [BROWSER.md](BROWSER.md)。

---

## `/qa`

这是我的**QA 主管模式**。

`/browse` 给智能体一双眼睛。`/qa` 给它一个测试方法论。

最常见的用例：你在一个功能分支上，你刚完成编码，你想验证一切正常。只需说 `/qa` — 它读取你的 git 差异，识别你的更改影响哪些页面和路由，启动浏览器，并对每个进行测试。无需 URL。无需手动测试计划。它从你更改的代码中弄清楚要测试什么。

```
你：   /qa

Claude：分析与 main 的分支差异...
        12 个文件变更：3 个控制器、2 个视图、4 个服务、3 个测试

        受影响的路由：/listings/new、/listings/:id、/api/listings
        检测到应用在 localhost:3000 上运行。

        [测试每个受影响的页面 — 导航、填写表单、点击按钮、
        截图、检查控制台错误]

        QA 报告：3 条路由测试，全部正常。
        - /listings/new：上传 + 丰富流程端到端工作
        - /listings/:id：详情页正确渲染
        - /api/listings：返回 200 且符合预期形状
        无控制台错误。相邻页面无回归。
```

四种模式：

- **差异感知**（功能分支上自动）— 读取 `git diff main`，识别受影响的页面，专门测试它们。从“我刚写了代码”到“它工作了”的最快路径。
- **全面** — 整个应用的系统化探索。根据应用大小需要 5-15 分钟。记录 5-10 个有充分证据的问题。
- **快速** (`--quick`) — 30 秒冒烟测试。首页 + 前 5 个导航目标。加载了吗？控制台错误？坏链接？
- **回归** (`--regression baseline.json`) — 运行全面模式，然后与之前的基线进行比较。哪些问题已修复？哪些是新的？分数增量是多少？

```
你：   /qa https://staging.myapp.com

Claude：[探索 12 个页面、填写 3 个表单、测试 2 个流程]

        QA 报告：staging.myapp.com — 健康评分：72/100

        前 3 个问题：
        1. 严重：结账表单在必填字段为空时提交
        2. 高：选择项目后移动端导航菜单未关闭
        3. 中：1024px 以下仪表板图表与侧边栏重叠

        [带截图的完整报告保存到 .gstack/qa-reports/]
```

报告和截图累积在 `.gstack/qa-reports/` 中，这样你可以随着时间推移跟踪质量并比较运行。

**测试认证页面：** 首先使用 `/setup-browser-cookies` 导入你真实的浏览器会话，然后 `/qa` 可以测试登录后的页面。

---

## `/setup-browser-cookies`

这是我的**会话管理器模式**。

在 `/qa` 或 `/browse` 可以测试认证页面之前，它们需要 Cookie。与其每次都通过无头浏览器手动登录，`/setup-browser-cookies` 直接从你日常使用的浏览器导入你真实的会话。

它自动检测已安装的 Chromium 浏览器（Comet、Chrome、Arc、Brave、Edge），通过 macOS Keychain 解密 Cookie，并将它们加载到 Playwright 会话中。一个交互式选择器 UI 让你精确选择要导入哪些域 — 永远不会显示 Cookie 值。

```
你：   /setup-browser-cookies

Claude：Cookie 选择器已打开 — 在你的浏览器中选择要导入的域，
        然后告诉我完成。

        [你在浏览器 UI 中选择 github.com、myapp.com]

你：    done

Claude：已导入 2 个域（47 个 Cookie）。会话就绪。
```

或者完全跳过 UI：

```
你：   /setup-browser-cookies github.com

Claude：从 Comet 导入了 github.com 的 12 个 Cookie。
```

每个浏览器的首次导入会触发 macOS Keychain 提示 — 点击“允许”或“始终允许”。

---

## `/retro`

这是我的**工程经理模式**。

在一周结束时，我想知道实际发生了什么。不是感觉 — 数据。`/retro` 分析提交历史、工作模式和交付速度，并撰写一份坦率的回顾。

它是团队感知的。它识别谁在运行命令，对你自己的工作给予最深入的处理，然后用具体的表扬和成长机会分解每位贡献者 — 那种你在一对一会议中实际会给出的反馈。它计算提交数、代码行数、测试比率、PR 大小和修复比率等指标。它从提交时间戳检测编码会话，找到热点文件，跟踪交付连续天数，并识别本周最大的交付。

```
你：   /retro

Claude：3 月 1 日那一周：47 次提交（3 位贡献者），3.2k 代码行数，38% 测试，12 个 PR，峰值：晚上 10 点 | 连续天数：47 天

        ## 你的一周
        32 次提交，+2.4k 代码行数，41% 测试。峰值时间：晚上 9-11 点。
        最大交付：Cookie 导入系统（浏览器解密 + 选择器 UI）。
        你做得好的地方：在一次专注的推送中交付了一个带有加密、UI 和
        18 个单元测试的完整功能...

        ## 团队细分

        ### Alice
        12 次提交专注于 app/services/。每个 PR 都在 200 代码行以下 — 守纪律。
        机会：测试比率为 12% — 在支付变得更复杂之前值得投资。

        ### Bob
        3 次提交 — 修复了仪表板上的 N+1 查询。小但高影响力。
        机会：本周只有 1 个活跃日 — 检查是否在什么事情上受阻。

        [前 3 个团队胜利，3 个改进点，下周的 3 个习惯]
```

它将 JSON 快照保存到 `.context/retros/`，这样下次运行可以显示趋势。运行 `/retro compare` 可以并排查看本周与上周。

---

## 故障排除

**Skill 在 Claude Code 中不显示？**
运行 `cd ~/.claude/skills/gstack && ./setup`（或项目安装的 `cd .claude/skills/gstack && ./setup`）。这会重建符号链接，以便 Claude 可以发现 skill。

**`/browse` 失败或找不到二进制文件？**
运行 `cd ~/.claude/skills/gstack && bun install && bun run build`。这会编译浏览器二进制文件。需要 Bun v1.0+。

**项目副本过时？**
从全局重新复制：`for s in browse plan-ceo-review plan-eng-review review ship retro qa setup-browser-cookies; do rm -f .claude/skills/$s; done && rm -rf .claude/skills/gstack && cp -Rf ~/.claude/skills/gstack .claude/skills/gstack && rm -rf .claude/skills/gstack/.git && cd .claude/skills/gstack && ./setup`

**`bun` 未安装？**
安装它：`curl -fsSL https://bun.sh/install | bash`

## 升级

将其粘贴到 Claude Code 中：

> 更新 gstack：运行 `cd ~/.claude/skills/gstack && git fetch origin && git reset --hard origin/main && ./setup`。如果此项目在 .claude/skills/gstack 也有 gstack，也更新它：运行 `for s in browse plan-ceo-review plan-eng-review review ship retro qa setup-browser-cookies; do rm -f .claude/skills/$s; done && rm -rf .claude/skills/gstack && cp -Rf ~/.claude/skills/gstack .claude/skills/gstack && rm -rf .claude/skills/gstack/.git && cd .claude/skills/gstack && ./setup`

`setup` 脚本重建浏览器二进制文件并重新链接 skill。需要几秒钟。

## 卸载

将其粘贴到 Claude Code 中：

> 卸载 gstack：通过运行 `for s in browse plan-ceo-review plan-eng-review review ship retro qa setup-browser-cookies; do rm -f ~/.claude/skills/$s; done` 移除 skill 符号链接，然后运行 `rm -rf ~/.claude/skills/gstack` 并从 CLAUDE.md 中移除 gstack 部分。如果此项目在 .claude/skills/gstack 也有 gstack，通过运行 `for s in browse plan-ceo-review plan-eng-review review ship retro qa setup-browser-cookies; do rm -f .claude/skills/$s; done && rm -rf .claude/skills/gstack` 移除它，并也从项目 CLAUDE.md 中移除 gstack 部分。

## 开发

有关完整开发指南、架构和命令参考，请参阅 [BROWSER.md](BROWSER.md)。

## 许可证

MIT
