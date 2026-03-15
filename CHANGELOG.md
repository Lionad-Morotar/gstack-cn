# 变更日志

## 0.3.4 — 2026-03-13

### 新增
- **每日更新检查** — 全部 9 个 skill 现在每天通过 `bin/gstack-update-check` 检查一次新版本（纯 bash，缓存后 <5ms）。通过 AskUserQuestion 提示用户，可选择升级或推迟 24 小时。
- **`/gstack-upgrade` skill** — 独立的升级命令，可检测安装类型（global-git、local-git、vendored），执行升级并显示 CHANGELOG 中的“新增功能”摘要
- **“刚完成升级”确认** — 升级后，下次调用 skill 时会通过 `~/.gstack/just-upgraded-from` 标记显示“正在运行 gstack v{new}（刚更新！）”
- **5 个 skill 新增 `AskUserQuestion`** — gstack（根）、browse、qa、retro、setup-browser-cookies 现在在 allowed-tools 中包含 AskUserQuestion，用于升级提示
- **plan-eng-review 新增 `Bash`** — 使更新检查前置代码能在计划评审会话中运行
- `browse/test/gstack-update-check.test.ts` — 10 个测试用例，覆盖所有脚本分支路径，并使用 `GSTACK_REMOTE_URL` 环境变量实现测试隔离
- `TODOS.md` 用于跟踪推迟的工作

### 变更
- **版本检查现已统一为一个系统** — 从 `browse/src/find-browse.ts` 中移除了基于 SHA 的 `checkVersion()`（删除约 120 行）和 `browse/test/find-browse.test.ts`（删除约 100 行）。替换为使用 semver VERSION 比较并带有 24 小时缓存的 `bin/gstack-update-check` bash 脚本。
- 简化了 `qa/SKILL.md` 和 `setup-browser-cookies/SKILL.md` 的设置块 — 移除了旧的 `BROWSE_OUTPUT`/`META` 解析，现在使用简单的 `find-browse` 调用
- 更新了 `browse/bin/find-browse` 垫片注释，以反映其简化的角色（仅二进制定位器）

### 移除
- 从 `browse/src/find-browse.ts` 中移除 `checkVersion()`、`readCache()`、`writeCache()`、`fetchRemoteSHA()`、`resolveSkillDir()`、`CacheEntry` 接口
- 从 find-browse 输出中移除 `META:UPDATE_AVAILABLE` 协议
- 从 qa 和 setup-browser-cookies 的 SKILL.md 文件中移除旧的基于 META 的升级说明
- 移除遗留的 `/tmp/gstack-latest-version` 缓存文件（由 `setup` 脚本清理）

## 未发布 — 2026-03-14

### 变更
- 为 14 个命令描述补充了具体的参数格式、有效值、错误行为和返回类型
- 修复了 `header` 的用法，从 `<name> <value>` 改为 `<name>:<value>`（与实际实现一致）
- 新增 `cookie` 使用语法：`cookie <name>=<value>`
- 为 4 个快照标志描述补充了默认值、输出路径和行为详情
- 快照标志部分现在同时显示长标志名（`-i / --interactive`）和短标志名
- 为快照文档新增了引用编号说明和输出格式示例
- 将手动维护的 server.ts 帮助文本替换为从 COMMAND_DESCRIPTIONS 自动生成的 `generateHelpText()`
- 将大语言模型评估评审从 Haiku 升级到 Sonnet 4.6，以获得更稳定的评分

### 新增
- 使用字符串一致性测试：交叉检查实现中的 `Usage:` 模式与 COMMAND_DESCRIPTIONS
- 管道防护测试：确保没有命令描述包含 `|`（否则会破坏 markdown 表格）

## 0.3.3 — 2026-03-13

### 新增
- **SKILL.md 模板系统** — 带有 `{{COMMAND_REFERENCE}}` 和 `{{SNAPSHOT_FLAGS}}` 占位符的 `.tmpl` 文件，在构建时从源代码自动生成。从结构上防止文档与代码之间的命令漂移。
- **命令注册表**（`browse/src/commands.ts`）—— 所有 browse 命令的单一真实来源，带有类别和丰富描述。零副作用，可安全地从构建脚本和测试中导入。
- **快照标志元数据**（`browse/src/snapshot.ts` 中的 `SNAPSHOT_FLAGS` 数组）—— 元数据驱动的解析器取代了手动编码的 switch/case。在一个地方添加标志即可更新解析器、文档和测试。
- **第 1 层静态验证** — 43 个测试：从 SKILL.md 代码块解析 `$B` 命令，对照命令注册表和快照标志元数据进行验证
- **第 2 层端到端测试** 通过 Agent SDK — 生成真实的 Claude 会话，运行 skill，扫描 browse 错误。由 `SKILL_E2E=1` 环境变量控制（每次运行约 0.50 美元）
- **第 3 层大语言模型作为评审的评估** — Haiku 对生成的文档在清晰度/完整性/可操作性方面进行评分（阈值 ≥4/5），以及与手动维护基线的回归测试。由 `ANTHROPIC_API_KEY` 控制
- **`bun run skill:check`** — 健康仪表板，显示所有 skill、命令计数、验证状态、模板新鲜度
- **`bun run dev:skill`** — 监视模式，在每个模板或源文件更改时重新生成并验证 SKILL.md
- **CI 工作流**（`.github/workflows/skill-docs.yml`）—— 在推送/PR 时运行 `gen:skill-docs`，如果生成的输出与提交的文件不同则失败
- `bun run gen:skill-docs` 脚本，用于手动重新生成
- `bun run test:eval` 用于大语言模型作为评审的评估
- `test/helpers/skill-parser.ts` — 从 Markdown 中提取并验证 `$B` 命令
- `test/helpers/session-runner.ts` — 带有错误模式扫描和脚本保存的 Agent SDK 包装器
- **ARCHITECTURE.md** — 设计决策文档，涵盖守护进程模型、安全性、引用系统、日志记录、崩溃恢复
- **Conductor 集成**（`conductor.json`）—— 工作区设置/拆除的生命周期钩子
- **`.env` 传播** — `bin/dev-setup` 自动将 `.env` 从主工作树复制到 Conductor 工作区
- `.env.example` 模板，用于 API 密钥配置

### 变更
- 构建现在在编译二进制文件之前运行 `gen:skill-docs`
- `parseSnapshotArgs` 是元数据驱动的（迭代 `SNAPSHOT_FLAGS` 而不是 switch/case）
- `server.ts` 从 `commands.ts` 导入命令集，而不是内联声明
- SKILL.md 和 browse/SKILL.md 现在是生成的文件（改为编辑 `.tmpl`）

## 0.3.2 — 2026-03-13

### 修复
- Cookie 导入选择器现在返回 JSON 而不是 HTML — `jsonResponse()` 引用了超出范围的 `url`，导致每次 API 调用都崩溃
- `help` 命令路由正确（之前由于 META_COMMANDS 调度顺序而无法访问）
- 全局安装的过时服务器不再遮蔽本地更改 — 从 `resolveServerScript()` 中移除了遗留的 `~/.claude/skills/gstack` 回退
- 崩溃日志路径引用从 `/tmp/` 更新为 `.gstack/`

### 新增
- **差异感知 QA 模式** — 功能分支上的 `/qa` 自动分析 `git diff`，识别受影响的页面/路由，检测 localhost 上运行的应用，并仅测试更改的内容。无需 URL。
- **项目本地 browse 状态** — 状态文件、日志和所有服务器状态现在位于项目根目录内的 `.gstack/` 中（通过 `git rev-parse --show-toplevel` 检测）。不再有 `/tmp` 状态文件。
- **共享配置模块**（`browse/src/config.ts`）—— 集中 CLI 和服务器的路径解析，消除重复的端口/状态逻辑
- **随机端口选择** — 服务器选择 10000-60000 之间的随机端口，而不是扫描 9400-9409。不再有 CONDUCTOR_PORT 魔法偏移。不再有工作区之间的端口冲突。
- **二进制版本跟踪** — 状态文件包含 `binaryVersion` SHA；当二进制文件重新构建时，CLI 会自动重启服务器
- **遗留 /tmp 清理** — CLI 扫描并删除旧的 `/tmp/browse-server*.json` 文件，在发送信号之前验证 PID 所有权
- **Greptile 集成** — `/review` 和 `/ship` 获取并分类 Greptile 机器人评论；`/retro` 跟踪数周内的 Greptile 击球率
- **本地开发模式** — `bin/dev-setup` 从仓库符号链接 skill 以进行就地开发；`bin/dev-teardown` 恢复全局安装
- `help` 命令 — 代理可以自我发现所有命令和快照标志
- 带有 META 信号协议的版本感知 `find-browse` — 检测过时的二进制文件并提示代理更新
- `browse/dist/find-browse` 编译二进制文件，带有与 origin/main 的 git SHA 比较（4 小时缓存）
- 构建时写入 `.version` 文件，用于二进制版本跟踪
- Cookie 选择器的路由级测试（13 个测试）和 find-browse 版本检查的路由级测试（10 个测试）
- 配置解析测试（14 个测试），涵盖 git 根目录检测、BROWSE_STATE_FILE 覆盖、ensureStateDir、readVersionHash、resolveServerScript 和版本不匹配检测
- CLAUDE.md 中的浏览器交互指南 — 防止 Claude 使用 mcp\_\_claude-in-chrome\_\_\* 工具
- CONTRIBUTING.md，包含快速入门、开发模式说明和在其他仓库中测试分支的说明

### 变更
- 状态文件位置：`.gstack/browse.json`（之前是 `/tmp/browse-server.json`）
- 日志文件位置：`.gstack/browse-{console,network,dialog}.log`（之前是 `/tmp/browse-*.log`）
- 原子状态文件写入：`.json.tmp` → 重命名（防止部分读取）
- CLI 将 `BROWSE_STATE_FILE` 传递给生成的服务器（服务器从中派生所有路径）
- SKILL.md 设置检查解析 META 信号并处理 `META:UPDATE_AVAILABLE`
- `/qa` SKILL.md 现在描述四种模式（差异感知、完整、快速、回归），在功能分支上默认使用差异感知
- `jsonResponse`/`errorResponse` 使用选项对象以防止位置参数混淆
- 构建脚本编译 `browse` 和 `find-browse` 二进制文件，清理 `.bun-build` 临时文件
- README 更新了 Greptile 设置说明、差异感知 QA 示例和修订后的演示脚本

### 移除
- `CONDUCTOR_PORT` 魔法偏移（`browse_port = CONDUCTOR_PORT - 45600`）
- 端口扫描范围 9400-9409
- 遗留的 `~/.claude/skills/gstack/browse/src/server.ts` 回退
- `DEVELOPING_GSTACK.md`（重命名为 CONTRIBUTING.md）

## 0.3.1 — 2026-03-12

### 阶段 3.5：浏览器 Cookie 导入

- `cookie-import-browser` 命令 — 解密并导入来自真实 Chromium 浏览器（Comet、Chrome、Arc、Brave、Edge）的 cookie
- 从 browse 服务器提供的交互式 Cookie 选择器 Web UI（深色主题、双面板布局、域搜索、导入/移除）
- 使用 `--domain` 标志的直接 CLI 导入，用于非交互式使用
- `/setup-browser-cookies` skill，用于 Claude Code 集成
- macOS 钥匙串访问，带有异步 10 秒超时（无事件循环阻塞）
- 每个浏览器的 AES 密钥缓存（每个会话每个浏览器一次钥匙串提示）
- 数据库锁回退：将锁定的 Cookie 数据库复制到 /tmp 以进行安全读取
- 18 个带有加密 Cookie 夹具的单元测试

## 0.3.0 — 2026-03-12

### 阶段 3：/qa skill — 系统化 QA 测试

- 新的 `/qa` skill，带有 6 阶段工作流（初始化、身份验证、定向、探索、文档、总结）
- 三种模式：完整（系统化，5-10 个问题）、快速（30 秒冒烟测试）、回归（与基线比较）
- 问题分类：7 个类别、4 个严重性级别、每页探索清单
- 带有健康评分的结构化报告模板（0-100，跨 7 个类别加权）
- Next.js、Rails、WordPress 和 SPA 的框架检测指南
- `browse/bin/find-browse` — 使用 `git rev-parse --show-toplevel` 的 DRY 二进制发现

### 阶段 2：增强型浏览器

- 对话框处理：自动接受/关闭、对话框缓冲区、提示文本支持
- 文件上传：`upload <sel> <file1> [file2...]`
- 元素状态检查：`is visible|hidden|enabled|disabled|checked|editable|focused <sel>`
- 带有覆盖参考标签的注释截图（`snapshot -a`）
- 与上一个快照的快照差异比较（`snapshot -D`）
- 用于非 ARIA 可点击元素的光标交互式元素扫描（`snapshot -C`）
- `wait --networkidle` / `--load` / `--domcontentloaded` 标志
- `console --errors` 过滤器（仅错误 + 警告）
- `cookie-import <json-file>`，带有从页面 URL 自动填充域的功能
- 用于控制台/网络/对话框缓冲区的 CircularBuffer O(1) 环形缓冲区
- 使用 Bun.write() 的异步缓冲区刷新
- 带有 page.evaluate + 2 秒超时的健康检查
- Playwright 错误包装 — 为 AI 代理提供可操作的消息
- 上下文重建保留 Cookie/存储/URL（用户代理修复）
- SKILL.md 重写为面向 QA 的手册，包含 10 个工作流模式
- 166 个集成测试（之前约 63 个）

## 0.0.2 — 2026-03-12

- 修复项目本地 `/browse` 安装 — 编译的二进制文件现在从其自己的目录解析 `server.ts`，而不是假设存在全局安装
- `setup` 重新构建过时的二进制文件（不仅仅是缺失的），并且如果构建失败则以非零状态退出
- 修复 `chain` 命令吞掉写入命令的真实错误（例如导航超时被报告为“未知元命令”）
- 修复服务器在同一命令上反复崩溃时 CLI 中的无限重启循环
- 将控制台/网络缓冲区限制为 5 万条目（环形缓冲区），而不是无限制增长
- 修复缓冲区达到 5 万上限后磁盘刷新静默停止的问题
- 修复 setup 中的 `ln -snf` 以避免在升级时创建嵌套符号链接
- 使用 `git fetch && git reset --hard` 而不是 `git pull` 进行升级（处理强制推送）
- 简化安装：全局优先，可选项目副本（取代子模块方法）
- 重组 README：标题、前后对比、演示脚本、故障排除部分
- 六个 skill（添加了 `/retro`）

## 0.0.1 — 2026-03-11

初始发布。

- 五个 skill：`/plan-ceo-review`、`/plan-eng-review`、`/review`、`/ship`、`/browse`
- 无头浏览器 CLI，带有 40+ 命令、基于引用的交互、持久化 Chromium 守护进程
- 一键安装为 Claude Code skill（子模块或全局克隆）
- `setup` 脚本，用于二进制编译和 skill 符号链接
