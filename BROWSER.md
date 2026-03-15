# 浏览器——技术细节

本文档涵盖 gstack 无头浏览器的命令参考和内部实现。

## 命令参考

| 类别 | 命令 | 用途 |
|----------|----------|----------|
| 导航 | `goto`、`back`、`forward`、`reload`、`url` | 访问页面 |
| 读取 | `text`、`html`、`links`、`forms`、`accessibility` | 提取内容 |
| 快照 | `snapshot [-i] [-c] [-d N] [-s sel] [-D] [-a] [-o] [-C]` | 获取引用、差异比较、标注 |
| 交互 | `click`、`fill`、`select`、`hover`、`type`、`press`、`scroll`、`wait`、`viewport`、`upload` | 使用页面 |
| 检查 | `js`、`eval`、`css`、`attrs`、`is`、`console`、`network`、`dialog`、`cookies`、`storage`、`perf` | 调试和验证 |
| 可视化 | `screenshot`、`pdf`、`responsive` | 查看 Claude 看到的内容 |
| 比较 | `diff <url1> <url2>` | 发现环境之间的差异 |
| 对话框 | `dialog-accept [text]`、`dialog-dismiss` | 控制 alert/confirm/prompt 处理 |
| 标签页 | `tabs`、`tab`、`newtab`、`closetab` | 多页面工作流 |
| Cookie | `cookie-import`、`cookie-import-browser` | 从文件或真实浏览器导入 Cookie |
| 多步骤 | `chain`（来自标准输入的 JSON） | 一次调用批量执行命令 |

所有选择器参数都接受 CSS 选择器、`snapshot` 后的 `@e` 引用，或 `snapshot -C` 后的 `@c` 引用。总共 50+ 个命令，外加 Cookie 导入。

## 工作原理

gstack 的浏览器是一个编译后的 CLI 二进制文件，通过 HTTP 与持久化的本地 Chromium 守护进程通信。CLI 是一个轻量级客户端——它读取状态文件、发送命令并将响应打印到标准输出。服务器通过 [Playwright](https://playwright.dev/) 完成实际工作。

```
┌─────────────────────────────────────────────────────────────────┐
│  Claude Code                                                    │
│                                                                 │
│  "browse goto https://staging.myapp.com"                        │
│       │                                                         │
│       ▼                                                         │
│  ┌──────────┐    HTTP POST     ┌──────────────┐                 │
│  │ browse   │ ──────────────── │ Bun HTTP     │                 │
│  │ CLI      │  localhost:rand  │ server       │                 │
│  │          │  Bearer token    │              │                 │
│  │ compiled │ ◄──────────────  │  Playwright  │──── Chromium    │
│  │ binary   │  plain text      │  API calls   │    (headless)   │
│  └──────────┘                  └──────────────┘                 │
│   ~1ms startup                  persistent daemon               │
│                                 auto-starts on first call       │
│                                 auto-stops after 30 min idle    │
└─────────────────────────────────────────────────────────────────┘
```

### 生命周期

1. **首次调用**：CLI 检查（项目根目录中的）`.gstack/browse.json` 是否有正在运行的服务器。未找到——它在后台启动 `bun run browse/src/server.ts`。服务器通过 Playwright 启动无头 Chromium，选择一个随机端口（10000-60000），生成一个承载令牌，写入状态文件，并开始接受 HTTP 请求。这需要约 3 秒。

2. **后续调用**：CLI 读取状态文件，发送带有承载令牌的 HTTP POST，打印响应。往返时间约 100-200 毫秒。

3. **空闲关闭**：30 分钟没有命令后，服务器关闭并清理状态文件。下次调用会自动重新启动它。

4. **崩溃恢复**：如果 Chromium 崩溃，服务器立即退出（无自我修复——不隐藏失败）。CLI 在下次调用时检测到死亡的服务器并启动一个新的。

### 关键组件

```
browse/
├── src/
│   ├── cli.ts              # 轻量级客户端——读取状态文件、发送 HTTP、打印响应
│   ├── server.ts           # Bun.serve HTTP 服务器——将命令路由到 Playwright
│   ├── browser-manager.ts  # Chromium 生命周期——启动、标签页、引用映射、崩溃处理
│   ├── snapshot.ts         # 无障碍树 → @ref 分配 → 定位器映射 + 差异/标注/-C
│   ├── read-commands.ts    # 非变异命令（text、html、links、js、css、is、dialog 等）
│   ├── write-commands.ts   # 变异命令（click、fill、select、upload、dialog-accept 等）
│   ├── meta-commands.ts    # 服务器管理、链、差异、快照路由
│   ├── cookie-import-browser.ts  # 从真实 Chromium 浏览器解密 + 导入 Cookie
│   ├── cookie-picker-routes.ts   # 交互式 Cookie 选择器 UI 的 HTTP 路由
│   ├── cookie-picker-ui.ts       # Cookie 选择器的自包含 HTML/CSS/JS
│   └── buffers.ts          # CircularBuffer<T> + 控制台/网络/对话框捕获
├── test/                   # 集成测试 + HTML 夹具
└── dist/
    └── browse              # 编译后的二进制文件（~58MB，Bun --compile）
```

### 快照系统

浏览器的关键创新是基于引用的元素选择，构建在 Playwright 的无障碍树 API 之上：

1. `page.locator(scope).ariaSnapshot()` 返回类似 YAML 的无障碍树
2. 快照解析器为每个元素分配引用（`@e1`、`@e2`...）
3. 对于每个引用，它构建一个 Playwright `Locator`（使用 `getByRole` + nth-child）
4. 引用到定位器的映射存储在 `BrowserManager` 上
5. 后续命令如 `click @e3` 查找定位器并调用 `locator.click()`

无 DOM 变异。无注入脚本。仅使用 Playwright 的原生无障碍 API。

**扩展快照功能：**
- `--diff` (`-D`)：将每个快照存储为基线。在下次 `-D` 调用时，返回显示更改内容的统一差异。使用此功能验证某个操作（click、fill 等）是否确实生效。
- `--annotate` (`-a`)：在每个引用的边界框处注入临时覆盖 div，拍摄带有可见引用标签的截图，然后移除覆盖层。使用 `-o <path>` 控制输出路径。
- `--cursor-interactive` (`-C`)：使用 `page.evaluate` 扫描非 ARIA 交互式元素（具有 `cursor:pointer`、`onclick`、`tabindex>=0` 的 div）。使用确定性的 `nth-child` CSS 选择器分配 `@c1`、`@c2`... 引用。这些是 ARIA 树遗漏但用户仍可点击的元素。

### 身份验证

每个服务器会话生成一个随机 UUID 作为承载令牌。令牌以 chmod 600 写入状态文件（`.gstack/browse.json`）。每个 HTTP 请求都必须包含 `Authorization: Bearer <token>`。这可防止机器上的其他进程控制浏览器。

### 控制台、网络和对话框捕获

服务器挂钩到 Playwright 的 `page.on('console')`、`page.on('response')` 和 `page.on('dialog')` 事件。所有条目都保存在 O(1) 循环缓冲区中（每个容量 50,000），并通过 `Bun.write()` 异步刷新到磁盘：

- 控制台：`.gstack/browse-console.log`
- 网络：`.gstack/browse-network.log`
- 对话框：`.gstack/browse-dialog.log`

`console`、`network` 和 `dialog` 命令从内存缓冲区读取，而不是磁盘。

### 对话框处理

对话框（alert、confirm、prompt）默认自动接受以防止浏览器锁定。`dialog-accept` 和 `dialog-dismiss` 命令控制此行为。对于提示框，`dialog-accept <text>` 提供响应文本。所有对话框都记录到对话框缓冲区，包含类型、消息和所采取的操作。

### 多工作区支持

每个工作区都有自己独立的浏览器实例，具有自己的 Chromium 进程、标签页、Cookie 和日志。状态存储在项目根目录内的 `.gstack/` 中（通过 `git rev-parse --show-toplevel` 检测）。

| 工作区 | 状态文件 | 端口 |
|-----------|------------|------|
| `/code/project-a` | `/code/project-a/.gstack/browse.json` | 随机（10000-60000） |
| `/code/project-b` | `/code/project-b/.gstack/browse.json` | 随机（10000-60000） |

无端口冲突。无共享状态。每个项目完全隔离。

### 环境变量

| 变量 | 默认值 | 描述 |
|----------|---------|-------------|
| `BROWSE_PORT` | 0（随机 10000-60000）| HTTP 服务器的固定端口（调试覆盖）|
| `BROWSE_IDLE_TIMEOUT` | 1800000（30 分钟）| 空闲关闭超时（毫秒）|
| `BROWSE_STATE_FILE` | `.gstack/browse.json` | 状态文件路径（CLI 传递给服务器）|
| `BROWSE_SERVER_SCRIPT` | 自动检测 | server.ts 的路径 |

### 性能

| 工具 | 首次调用 | 后续调用 | 每次调用的上下文开销 |
|------|-----------|-----------------|--------------------------|
| Chrome MCP | ~5s | ~2-5s | ~2000 个令牌（模式 + 协议）|
| Playwright MCP | ~3s | ~1-3s | ~1500 个令牌（模式 + 协议）|
| **gstack browse** | **~3s** | **~100-200ms** | **0 个令牌**（纯文本标准输出）|

上下文开销差异迅速累积。在 20 个命令的浏览器会话中，MCP 工具仅在协议帧上就消耗 30,000-40,000 个令牌。gstack 消耗零个。

### 为什么选择 CLI 而不是 MCP？

MCP（模型上下文协议）适用于远程服务，但对于本地浏览器自动化，它只会增加纯粹的开销：

- **上下文膨胀**：每个 MCP 调用都包含完整的 JSON 模式和协议帧。一个简单的“获取页面文本”比它应该消耗的多 10 倍上下文令牌。
- **连接脆弱性**：持久的 WebSocket/stdio 连接会断开并且无法重新连接。
- **不必要的抽象**：Claude Code 已经有一个 Bash 工具。一个打印到标准输出的 CLI 是最简单的接口。

gstack 跳过了所有这些。编译的二进制文件。纯文本输入，纯文本输出。无协议。无模式。无连接管理。

## 致谢

浏览器自动化层构建在 Microsoft 的 [Playwright](https://playwright.dev/) 之上。Playwright 的无障碍树 API、定位器系统和无头 Chromium 管理是使基于引用的交互成为可能的关键。快照系统——将 `@ref` 标签分配给无障碍树节点并将它们映射回 Playwright 定位器——完全构建在 Playwright 的原语之上。感谢 Playwright 团队构建了如此坚实的基础。

## 开发

### 先决条件

- [Bun](https://bun.sh/) v1.0+
- Playwright 的 Chromium（通过 `bun install` 自动安装）

### 快速开始

```bash
bun install              # 安装依赖 + Playwright Chromium
bun test                 # 运行集成测试（~3s）
bun run dev <cmd>        # 从源码运行 CLI（无需编译）
bun run build            # 编译到 browse/dist/browse
```

### 开发模式与编译二进制文件

在开发过程中，使用 `bun run dev` 而不是编译的二进制文件。它直接用 Bun 运行 `browse/src/cli.ts`，因此你无需编译步骤即可获得即时反馈：

```bash
bun run dev goto https://example.com
bun run dev text
bun run dev snapshot -i
bun run dev click @e3
```

编译的二进制文件（`bun run build`）仅用于分发。它使用 Bun 的 `--compile` 标志在 `browse/dist/browse` 生成单个约 58MB 的可执行文件。

### 运行测试

```bash
bun test                         # 运行所有测试
bun test browse/test/commands              # 仅运行命令集成测试
bun test browse/test/snapshot              # 仅运行快照测试
bun test browse/test/cookie-import-browser # 仅运行 Cookie 导入单元测试
```

测试启动一个本地 HTTP 服务器（`browse/test/test-server.ts`），提供来自 `browse/test/fixtures/` 的 HTML 夹具，然后针对这些页面执行 CLI 命令。3 个文件共 203 个测试，总耗时约 15 秒。

### 源码映射

| 文件 | 角色 |
|------|------|
| `browse/src/cli.ts` | 入口点。读取 `.gstack/browse.json`，向服务器发送 HTTP，打印响应。|
| `browse/src/server.ts` | Bun HTTP 服务器。将命令路由到正确的处理程序。管理空闲超时。|
| `browse/src/browser-manager.ts` | Chromium 生命周期——启动、标签页管理、引用映射、崩溃检测。|
| `browse/src/snapshot.ts` | 解析无障碍树，分配 `@e`/`@c` 引用，构建定位器映射。处理 `--diff`、`--annotate`、`-C`。|
| `browse/src/read-commands.ts` | 非变异命令：`text`、`html`、`links`、`js`、`css`、`is`、`dialog`、`forms` 等。导出 `getCleanText()`。|
| `browse/src/write-commands.ts` | 变异命令：`goto`、`click`、`fill`、`upload`、`dialog-accept`、`useragent`（带上下文重建）等。|
| `browse/src/meta-commands.ts` | 服务器管理、链路由、差异（通过 `getCleanText` 实现 DRY）、快照委托。|
| `browse/src/cookie-import-browser.ts` | 通过 macOS Keychain + PBKDF2/AES-128-CBC 解密 Chromium Cookie。自动检测已安装的浏览器。|
| `browse/src/cookie-picker-routes.ts` | `/cookie-picker/*` 的 HTTP 路由——浏览器列表、域搜索、导入、移除。|
| `browse/src/cookie-picker-ui.ts` | 交互式 Cookie 选择器的自包含 HTML 生成器（深色主题，无框架）。|
| `browse/src/buffers.ts` | `CircularBuffer<T>`（O(1) 环形缓冲区）+ 带异步磁盘刷新的控制台/网络/对话框捕获。|

### 部署到活动 skill

活动 skill 位于 `~/.claude/skills/gstack/`。进行更改后：

1. 推送你的分支
2. 在 skill 目录中拉取：`cd ~/.claude/skills/gstack && git pull`
3. 重新构建：`cd ~/.claude/skills/gstack && bun run build`

或直接复制二进制文件：`cp browse/dist/browse ~/.claude/skills/gstack/browse/dist/browse`

### 添加新命令

1. 在 `read-commands.ts`（非变异）或 `write-commands.ts`（变异）中添加处理程序
2. 在 `server.ts` 中注册路由
3. 如果需要，在 `browse/test/commands.test.ts` 中添加测试用例和 HTML 夹具
4. 运行 `bun test` 进行验证
5. 运行 `bun run build` 进行编译
