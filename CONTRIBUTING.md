# 为 gstack 做贡献

感谢你想要让 gstack 变得更好。无论你是修复 skill 提示词中的拼写错误，还是构建全新的工作流，本指南都能让你快速上手。

## 快速开始

gstack skills 是 Claude Code 从 `skills/` 目录中发现的 Markdown 文件。它们通常位于 `~/.claude/skills/gstack/`（你的全局安装）。但当你开发 gstack 本身时，你希望 Claude Code 使用你工作树中的 skills——这样编辑就能立即生效，无需复制或部署任何东西。

这就是开发模式的作用。它将你的仓库符号链接到本地的 `.claude/skills/` 目录，这样 Claude Code 就会直接从你的检出中读取 skills。

```bash
git clone <repo> && cd gstack
bun install                    # 安装依赖
bin/dev-setup                  # 激活开发模式
```

现在编辑任何 `SKILL.md`，在 Claude Code 中调用它（例如 `/review`），并实时查看你的更改。开发完成后：

```bash
bin/dev-teardown               # 停用——回到你的全局安装
```

## 开发模式如何工作

`bin/dev-setup` 在仓库内创建一个 `.claude/skills/` 目录（已被 git 忽略），并在其中填充指向你工作树的符号链接。Claude Code 会首先看到本地的 `skills/`，所以你的编辑会覆盖全局安装。

```
gstack/                          <- 你的工作树
├── .claude/skills/              <- 由 dev-setup 创建（已被 git 忽略）
│   ├── gstack -> ../../         <- 符号链接回仓库根目录
│   ├── review -> gstack/review
│   ├── ship -> gstack/ship
│   └── ...                      <- 每个 skill 一个符号链接
├── review/
│   └── SKILL.md                 <- 编辑此文件，用 /review 测试
├── ship/
│   └── SKILL.md
├── browse/
│   ├── src/                     <- TypeScript 源代码
│   └── dist/                    <- 编译后的二进制文件（已被 git 忽略）
└── ...
```

## 日常工作流

```bash
# 1. 进入开发模式
bin/dev-setup

# 2. 编辑一个 skill
vim review/SKILL.md

# 3. 在 Claude Code 中测试它——更改是实时的
#    > /review

# 4. 编辑 browse 源代码？重新构建二进制文件
bun run build

# 5. 今天的工作完成了？拆除开发模式
bin/dev-teardown
```

## 测试与评估

### 设置

```bash
# 1. 复制 .env.example 并添加你的 API 密钥
cp .env.example .env
# 编辑 .env → 设置 ANTHROPIC_API_KEY=sk-ant-...

# 2. 安装依赖（如果你还没有安装的话）
bun install
```

Bun 会自动加载 `.env`——无需额外配置。Conductor 工作区会自动从主工作树继承 `.env`（请参阅下面的“Conductor 工作区”）。

### 测试层级

| 层级 | 命令 | 成本 | 测试内容 |
|------|------|------|----------|
| 1 — 静态 | `bun test` | 免费 | 命令验证、快照标志、SKILL.md 正确性 |
| 2 — E2E | `bun run test:e2e` | ~$0.50 | 通过 Agent SDK 进行完整 skill 执行 |
| 3 — 大语言模型评估 | `bun run test:eval` | ~$0.03 | 通过 LLM-as-judge 进行文档质量评分 |

```bash
bun test                     # 仅第 1 层（每次提交时运行，<5 秒）
bun run test:eval            # 第 3 层：LLM-as-judge（需要 .env 中的 ANTHROPIC_API_KEY）
bun run test:e2e             # 第 2 层：E2E（需要 SKILL_E2E=1，无法在 Claude Code 内运行）
bun run test:all             # 第 1 层 + 第 2 层
```

### 第 1 层：静态验证（免费）

与 `bun test` 一起自动运行。无需 API 密钥。

- **Skill 解析器测试** (`test/skill-parser.test.ts`)——从 SKILL.md bash 代码块中提取每个 `$B` 命令，并根据 `browse/src/commands.ts` 中的命令注册表进行验证。捕获拼写错误、已删除的命令和无效的快照标志。
- **Skill 验证测试** (`test/skill-validation.test.ts`)——验证 SKILL.md 文件仅引用真实的命令和标志，并且命令描述符合质量阈值。
- **生成器测试** (`test/gen-skill-docs.test.ts`)——测试模板系统：验证占位符解析正确，输出包含标志的值提示（例如 `-d <N>` 而不仅仅是 `-d`），关键命令的丰富描述（例如 `is` 列出有效状态，`press` 列出关键示例）。

### 第 2 层：通过 Agent SDK 进行 E2E（每次运行约 0.50 美元）

生成一个真实的 Claude Code 会话，调用 `/qa` 或 `/browse`，并扫描工具结果中的错误。这是最接近“这个 skill 真的能端到端工作吗？”的测试。

```bash
# 必须从普通终端运行——不能嵌套在 Claude Code 或 Conductor 中
SKILL_E2E=1 bun test test/skill-e2e.test.ts
```

- 由 `SKILL_E2E=1` 环境变量控制（防止意外的昂贵运行）
- 如果检测到它在 Claude Code 内运行，则自动跳过（Agent SDK 无法嵌套）
- 失败时保存完整的对话记录以供调试
- 测试位于 `test/skill-e2e.test.ts`，运行器逻辑位于 `test/helpers/session-runner.ts`

### 第 3 层：LLM-as-judge（每次运行约 0.03 美元）

使用 Claude Haiku 在三个维度上对生成的 SKILL.md 文档进行评分：

- **清晰度**——AI 智能体能否毫无歧义地理解指令？
- **完整性**——所有命令、标志和使用模式都有记录吗？
- **可操作性**——智能体能否仅使用文档中的信息执行任务？

每个维度的评分范围为 1-5。阈值：每个维度的评分必须 **≥ 4**。还有一个回归测试，将生成的文档与 `origin/main` 中手动维护的基线进行比较——生成的文档评分必须等于或更高。

```bash
# 需要 .env 中的 ANTHROPIC_API_KEY
bun run test:eval
```

- 使用 `claude-haiku-4-5` 以提高成本效率
- 测试位于 `test/skill-llm-eval.test.ts`
- 直接调用 Anthropic API（不是 Agent SDK），因此可以在任何地方工作，包括在 Claude Code 内部

### CI

GitHub Action (`.github/workflows/skill-docs.yml`) 在每次推送和 PR 上运行 `bun run gen:skill-docs --dry-run`。如果生成的 SKILL.md 文件与提交的文件不同，CI 将失败。这会在合并前捕获过时的文档。

测试直接针对 browse 二进制文件运行——它们不需要开发模式。

## 编辑 SKILL.md 文件

SKILL.md 文件是从 `.tmpl` 模板**生成**的。不要直接编辑 `.md`——你的更改将在下一次构建时被覆盖。

```bash
# 1. 编辑模板
vim SKILL.md.tmpl              # 或 browse/SKILL.md.tmpl

# 2. 重新生成
bun run gen:skill-docs

# 3. 检查健康状况
bun run skill:check

# 或使用观察模式——保存时自动重新生成
bun run dev:skill
```

要添加 browse 命令，请将其添加到 `browse/src/commands.ts`。要添加快照标志，请将其添加到 `browse/src/snapshot.ts` 中的 `SNAPSHOT_FLAGS`。然后重新构建。

## Conductor 工作区

如果你使用 [Conductor](https://conductor.build) 并行运行多个 Claude Code 会话，`conductor.json` 会自动连接工作区生命周期：

| 钩子 | 脚本 | 作用 |
|------|------|------|
| `setup` | `bin/dev-setup` | 从主工作树复制 `.env`，安装依赖，符号链接 skills |
| `archive` | `bin/dev-teardown` | 移除 skill 符号链接，清理 `.claude/` 目录 |

当 Conductor 创建一个新的工作区时，`bin/dev-setup` 会自动运行。它会检测主工作树（通过 `git worktree list`），复制你的 `.env`，以便 API 密钥随之传递，并设置开发模式——无需手动步骤。

**首次设置：** 将你的 `ANTHROPIC_API_KEY` 放在主仓库的 `.env` 中（请参阅 `.env.example`）。每个 Conductor 工作区都会自动继承它。

## 需要了解的事项

- **SKILL.md 文件是生成的。** 编辑 `.tmpl` 模板，而不是 `.md`。运行 `bun run gen:skill-docs` 重新生成。
- **Browse 源代码更改需要重新构建。** 如果你修改了 `browse/src/*.ts`，请运行 `bun run build`。
- **开发模式会覆盖你的全局安装。** 项目本地 skills 优先于 `~/.claude/skills/gstack`。`bin/dev-teardown` 会恢复全局安装。
- **Conductor 工作区是独立的。** 每个工作区都是自己的 git worktree。`bin/dev-setup` 通过 `conductor.json` 自动运行。
- **`.env` 会在工作树之间传播。** 在主仓库中设置一次，所有 Conductor 工作区都会获取它。
- **`.claude/skills/` 已被 git 忽略。** 符号链接永远不会被提交。

## 在另一个仓库中测试分支

当你在一个工作区中开发 gstack 并想在另一个项目中测试你的分支时（例如，针对你的真实应用测试 browse 更改），根据 gstack 在该项目中的安装方式，有两种情况。

### 仅全局安装（项目中没有 `.claude/skills/gstack/`）

将你的全局安装指向该分支：

```bash
cd ~/.claude/skills/gstack
git fetch origin
git checkout origin/<branch>        # 例如 origin/v0.3.2
bun install                         # 以防依赖项发生变化
bun run build                       # 重新构建二进制文件
```

现在在另一个项目中打开 Claude Code——它会自动从 `~/.claude/skills/` 中获取 skills。完成后回到 main：

```bash
cd ~/.claude/skills/gstack
git checkout main && git pull
bun run build
```

###  vendored 项目副本（`.claude/skills/gstack/` 已签入项目）

有些项目通过将 gstack 复制到仓库中来 vendor 它（副本内没有 `.git`）。项目本地 skills 优先于全局 skills，因此你也需要更新 vendored 副本。这是一个三步过程：

1. **将你的全局安装更新到该分支**（这样你就有了源代码）：
   ```bash
   cd ~/.claude/skills/gstack
   git fetch origin
   git checkout origin/<branch>      # 例如 origin/v0.3.2
   bun install && bun run build
   ```

2. **替换另一个项目中的 vendored 副本**：
   ```bash
   cd /path/to/other-project

   # 移除旧的 skill 符号链接和 vendored 副本
   for s in browse plan-ceo-review plan-eng-review review ship retro qa setup-browser-cookies; do
     rm -f .claude/skills/$s
   done
   rm -rf .claude/skills/gstack

   # 从全局安装复制（剥离 .git 以便保持 vendored）
   cp -Rf ~/.claude/skills/gstack .claude/skills/gstack
   rm -rf .claude/skills/gstack/.git

   # 重新构建二进制文件并重新创建 skill 符号链接
   cd .claude/skills/gstack && ./setup
   ```

3. **测试你的更改**——在该项目中打开 Claude Code 并使用 skills。

稍后要恢复到 main，请使用 `git checkout main && git pull` 代替 `git checkout origin/<branch>` 重复步骤 1-2。

## 提交你的更改

当你对你的 skill 编辑感到满意时：

```bash
/ship
```

这会运行测试、审查差异、提升版本并打开 PR。请参阅 `ship/SKILL.md` 了解完整工作流。
