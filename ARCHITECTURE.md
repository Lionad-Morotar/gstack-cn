# 架构

本文档解释了 **为什么** gstack 是这样构建的。有关设置和命令，请参阅 CLAUDE.md。有关贡献，请参阅 CONTRIBUTING.md。

## 核心理念

gstack 为 Claude Code 提供了一个持久化浏览器和一组有主见的 workflow skill。浏览器是难点 — 其他所有内容都是 Markdown。

关键洞察：与浏览器交互的 AI 智能体需要 **亚秒级延迟** 和 **持久化状态**。如果每个命令都冷启动浏览器，每次工具调用你都要等待 3-5 秒。如果浏览器在命令之间崩溃，你会丢失 cookie、标签页和登录会话。因此 gstack 运行一个长期存在的 Chromium 守护进程，CLI 通过 localhost HTTP 与之通信。

```
Claude Code                     gstack
─────────                      ──────
                               ┌──────────────────────┐
  工具调用：$B snapshot -i    │ CLI（编译后的二进制文件）│
  ─────────────────────────→   │ • 读取状态文件         │
                               │ • POST /command        │
                               │   到 localhost:PORT     │
                               └──────────┬───────────┘
                                          │ HTTP
                               ┌──────────▼───────────┐
                               │ 服务器（Bun.serve）    │
                               │ • 分发命令             │
                               │ • 与 Chromium 通信      │
                               │ • 返回纯文本           │
                               └──────────┬───────────┘
                                          │ CDP
                               ┌──────────▼───────────┐
                               │ Chromium（无头模式）    │
                               │ • 持久化标签页         │
                               │ • cookie 延续          │
                               │ • 30 分钟空闲超时       │
                               └───────────────────────┘
```

首次调用启动所有内容（~3 秒）。之后的每次调用：~100-200 毫秒。

## 为什么选择 Bun

Node.js 也可以工作。Bun 在这里更好有三个原因：

1. **编译后的二进制文件。** `bun build --compile` 生成单个约 58MB 的可执行文件。运行时无需 `node_modules`，无需 `npx`，无需 PATH 配置。二进制文件直接运行。这很重要，因为 gstack 安装在 `~/.claude/skills/` 中，用户不希望在那里管理 Node.js 项目。

2. **原生 SQLite。** Cookie 解密直接读取 Chromium 的 SQLite cookie 数据库。Bun 内置了 `new Database()` — 无需 `better-sqlite3`，无需原生插件编译，无需 gyp。少了一个在不同机器上出错的环节。

3. **原生 TypeScript。** 开发期间服务器以 `bun run server.ts` 运行。无需编译步骤，无需 `ts-node`，无需调试源映射。编译后的二进制文件用于部署；源文件用于开发。

4. **内置 HTTP 服务器。** `Bun.serve()` 快速、简单，不需要 Express 或 Fastify。服务器总共处理约 10 个路由。框架会是额外开销。

瓶颈始终是 Chromium，而不是 CLI 或服务器。Bun 的启动速度（编译后的二进制文件约 1 毫秒 vs Node 约 100 毫秒）很好，但不是我们选择它的原因。编译后的二进制文件和原生 SQLite 才是。

## 守护进程模型

### 为什么不为每个命令启动一个浏览器？

Playwright 可以在 ~2-3 秒内启动 Chromium。对于单个截图来说，这没问题。对于有 20+ 个命令的 QA 会话，浏览器启动开销会超过 40 秒。更糟的是：你会在命令之间丢失所有状态。Cookie、localStorage、登录会话、打开的标签页 — 全部消失。

守护进程模型意味着：

- **持久化状态。** 登录一次，保持登录状态。打开一个标签页，它保持打开。localStorage 在命令之间持久化。
- **亚秒级命令。** 首次调用后，每个命令只是一个 HTTP POST。包括 Chromium 的工作在内，往返约 100-200 毫秒。
- **自动生命周期。** 服务器在首次使用时自动启动，空闲 30 分钟后自动关闭。无需进程管理。

### 状态文件

服务器写入 `.gstack/browse.json`（通过 tmp + 重命名的原子写入，模式 0o600）：

```json
{ "pid": 12345, "port": 34567, "token": "uuid-v4", "startedAt": "...", "binaryVersion": "abc123" }
```

CLI 读取此文件以找到服务器。如果文件缺失、过期或 PID 已死亡，CLI 会生成一个新服务器。

### 端口选择

10000-60000 之间的随机端口（冲突时最多重试 5 次）。这意味着 10 个 Conductor 工作区可以各自运行自己的 browse 守护进程，零配置且零端口冲突。旧方法（扫描 9400-9409）在多工作区设置中经常出错。

### 版本自动重启

构建将 `git rev-parse HEAD` 写入 `browse/dist/.version`。在每次 CLI 调用时，如果二进制文件的版本与运行中的服务器的 `binaryVersion` 不匹配，CLI 会杀死旧服务器并启动新服务器。这完全防止了“过期二进制文件”类错误 — 重新构建二进制文件，下一个命令会自动使用它。

## 安全模型

### 仅本地主机

HTTP 服务器绑定到 `localhost`，而不是 `0.0.0.0`。它无法从网络访问。

### Bearer 令牌认证

每个服务器会话生成一个随机 UUID 令牌，以模式 0o600（仅所有者可读）写入状态文件。每个 HTTP 请求必须包含 `Authorization: Bearer <token>`。如果令牌不匹配，服务器返回 401。

这可以防止同一台机器上的其他进程与你的 browse 服务器通信。Cookie 选择器 UI (`/cookie-picker`) 和健康检查 (`/health`) 是豁免的 — 它们仅本地主机且不执行命令。

### Cookie 安全性

Cookie 是 gstack 处理的最敏感数据。设计：

1. **钥匙串访问需要用户批准。** 每个浏览器的首次 cookie 导入会触发 macOS 钥匙串对话框。用户必须点击“允许”或“始终允许”。gstack 永远不会静默访问凭据。

2. **解密在进程内进行。** Cookie 值在内存中解密（PBKDF2 + AES-128-CBC），加载到 Playwright 上下文中，并且永远不会以明文形式写入磁盘。Cookie 选择器 UI 永远不会显示 cookie 值 — 仅显示域名和数量。

3. **数据库是只读的。** gstack 将 Chromium cookie 数据库复制到临时文件（以避免与运行中的浏览器发生 SQLite 锁冲突）并以只读方式打开它。它永远不会修改你真实浏览器的 cookie 数据库。

4. **密钥缓存是按会话的。** 钥匙串密码 + 派生的 AES 密钥在服务器生命周期内缓存在内存中。当服务器关闭时（空闲超时或显式停止），缓存就消失了。

5. **日志中没有 cookie 值。** 控制台、网络和对话框日志永远不会包含 cookie 值。`cookies` 命令输出 cookie 元数据（域名、名称、过期时间），但值会被截断。

### Shell 注入防护

浏览器注册表（Comet、Chrome、Arc、Brave、Edge）是硬编码的。数据库路径由已知常量构建，永远不会来自用户输入。钥匙串访问使用带有显式参数数组的 `Bun.spawn()`，而不是 shell 字符串插值。

## Ref 系统

Refs (`@e1`, `@e2`, `@c1`) 是智能体在不编写 CSS 选择器或 XPath 的情况下寻址页面元素的方式。

### 工作原理

```
1. 智能体运行：$B snapshot -i
2. 服务器调用 Playwright 的 page.accessibility.snapshot()
3. 解析器遍历 ARIA 树，分配连续引用：@e1, @e2, @e3...
4. 对于每个引用，构建 Playwright 定位器：getByRole(role, { name }).nth(index)
5. 在 BrowserManager 实例上存储 Map<string, Locator>
6. 返回带标注的树作为纯文本

后续：
7. 智能体运行：$B click @e3
8. 服务器解析 @e3 → 定位器 → locator.click()
```

### 为什么是定位器，而不是 DOM 突变

显而易见的方法是将 `data-ref="@e1"` 属性注入 DOM。这在以下情况下会出错：

- **CSP（内容安全策略）。** 许多生产站点阻止脚本修改 DOM。
- **React/Vue/Svelte 水合。** 框架协调会剥离注入的属性。
- **Shadow DOM。** 无法从外部触及 shadow 根内部。

Playwright 定位器在 DOM 外部。它们使用可访问性树（Chromium 内部维护）和 `getByRole()` 查询。没有 DOM 突变，没有 CSP 问题，没有框架冲突。

### Ref 生命周期

Refs 在导航时被清除（主框架上的 `framenavigated` 事件）。这是正确的 — 导航后，所有定位器都过期了。智能体必须再次运行 `snapshot` 以获取新的 refs。这是设计使然：过期的 refs 应该大声失败，而不是点击错误的元素。

### 光标交互式 refs (@c)

`-C` 标志查找可点击但不在 ARIA 树中的元素 — 用 `cursor: pointer` 样式化的事物、带有 `onclick` 属性的元素或自定义 `tabindex`。这些在单独的命名空间中获得 `@c1`、`@c2` refs。这捕获了框架渲染为 `<div>` 但实际上是按钮的自定义组件。

## 日志架构

三个环形缓冲区（每个 50,000 条记录，O(1) 推送）：

```
浏览器事件 → 环形缓冲区（内存中）→ 异步刷新到 .gstack/*.log
```

控制台消息、网络请求和对话框事件各有自己的缓冲区。刷新每 1 秒发生一次 — 服务器仅追加自上次刷新以来的新记录。这意味着：

- HTTP 请求处理永远不会被磁盘 I/O 阻塞
- 日志在服务器崩溃后仍然存在（最多 1 秒的数据丢失）
- 内存是有界的（50K 条记录 × 3 个缓冲区）
- 磁盘文件是仅追加的，可由外部工具读取

`console`、`network` 和 `dialog` 命令从内存中的缓冲区读取，而不是磁盘。磁盘文件用于事后调试。

## SKILL.md 模板系统

### 问题

SKILL.md 文件告诉 Claude 如何使用 browse 命令。如果文档列出了一个不存在的标志，或者遗漏了一个已添加的命令，智能体会遇到错误。手动维护的文档总是会与代码脱节。

### 解决方案

```
SKILL.md.tmpl         （人工编写的散文 + 占位符）
       ↓
gen-skill-docs.ts     （读取源代码元数据）
       ↓
SKILL.md              （已提交，自动生成的章节）
```

模板包含需要人工判断的 workflow、提示和示例。`{{COMMAND_REFERENCE}}` 和 `{{SNAPSHOT_FLAGS}}` 占位符在构建时从 `commands.ts` 和 `snapshot.ts` 填充。这在结构上是可靠的 — 如果代码中存在某个命令，它就会出现在文档中。如果它不存在，它就无法出现。

### 为什么提交，而不是在运行时生成？

三个原因：

1. **Claude 在 skill 加载时读取 SKILL.md。** 用户调用 `/browse` 时没有构建步骤。文件必须已经存在且正确。
2. **CI 可以验证新鲜度。** `gen:skill-docs --dry-run` + `git diff --exit-code` 在合并前捕获过期文档。
3. **Git blame 有效。** 你可以看到命令何时添加以及在哪个提交中。

### 测试层级

| 层级 | 内容 | 成本 | 速度 |
|------|------|------|-------|
| 1 — 静态验证 | 解析 SKILL.md 中的每个 `$B` 命令，对照注册表验证 | 免费 | <2 秒 |
| 2 — 通过 Agent SDK 的 E2E | 生成真实的 Claude 会话，运行 `/qa`，检查错误 | ~$0.50 | ~60 秒 |
| 3 — 大语言模型作为评判者 | Haiku 对文档的清晰度/完整性/可操作性进行评分 | ~$0.03 | ~10 秒 |

层级 1 在每次 `bun test` 时运行。层级 2 和 3 由环境变量控制。理念是：免费捕获 95% 的问题，仅在需要判断时使用大语言模型。

## 命令分发

命令按副作用分类：

- **READ**（text、html、links、console、cookies、...）：无突变。可安全重试。返回页面状态。
- **WRITE**（goto、click、fill、press、...）：突变页面状态。不幂等。
- **META**（snapshot、screenshot、tabs、chain、...）：不完全适合读/写的服务器级操作。

这不仅仅是组织性的。服务器用它来分发：

```typescript
if (READ_COMMANDS.has(cmd))  → handleReadCommand(cmd, args, bm)
if (WRITE_COMMANDS.has(cmd)) → handleWriteCommand(cmd, args, bm)
if (META_COMMANDS.has(cmd))  → handleMetaCommand(cmd, args, bm, shutdown)
```

`help` 命令返回所有三个集合，以便智能体可以自我发现可用的命令。

## 错误哲学

错误是为 AI 智能体准备的，而不是人类。每条错误消息都必须是可操作的：

- “元素未找到” → “元素未找到或不可交互。运行 `snapshot -i` 查看可用元素。”
- “选择器匹配了多个元素” → “选择器匹配了多个元素。改用 `snapshot` 中的 @refs。”
- 超时 → “导航在 30 秒后超时。页面可能很慢或 URL 可能错误。”

Playwright 的原生错误通过 `wrapError()` 重写，以剥离内部堆栈跟踪并添加指导。智能体应该能够读取错误并知道下一步做什么，而无需人工干预。

### 崩溃恢复

服务器不尝试自我修复。如果 Chromium 崩溃 (`browser.on('disconnected')`)，服务器立即退出。CLI 在下一个命令中检测到死亡服务器并自动重启。这比尝试重新连接到半死的浏览器进程更简单、更可靠。

## 故意不在这里的内容

- **没有 WebSocket 流式传输。** HTTP 请求/响应更简单，可用 curl 调试，并且足够快。流式传输会为边际收益增加复杂性。
- **没有 MCP 协议。** MCP 为每个请求添加 JSON 模式开销，并需要持久连接。纯 HTTP + 纯文本输出在 token 上更轻，更易于调试。
- **没有多用户支持。** 每个工作区一个服务器，一个用户。令牌认证是深度防御，而不是多租户。
- **没有 Windows/Linux cookie 解密。** macOS 钥匙串是唯一支持的凭据存储。Linux（GNOME 钥匙环/kwallet）和 Windows（DPAPI）在架构上是可能的，但未实现。
- **没有 iframe 支持。** Playwright 可以处理 iframe，但 ref 系统尚未跨越框架边界。这是最受请求的缺失功能。
