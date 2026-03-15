# gstack 开发

## 命令

```bash
bun install          # 安装依赖
bun test             # 运行测试（browse + snapshot + skill 验证）
bun run test:eval    # 运行 LLM-as-judge 评估（需要 ANTHROPIC_API_KEY）
bun run test:e2e     # 运行 E2E skill 测试（需要 SKILL_E2E=1，每次运行约 0.50 美元）
bun run dev <cmd>    # 在开发模式下运行 CLI，例如 bun run dev goto https://example.com
bun run build        # 生成文档 + 编译二进制文件
bun run gen:skill-docs  # 从模板重新生成 SKILL.md 文件
bun run skill:check  # 所有 skill 的健康仪表板
bun run dev:skill    # 监听模式：更改时自动重新生成 + 验证
```

## 项目结构

```
gstack/
├── browse/          # 无头浏览器 CLI（Playwright）
│   ├── src/         # CLI + 服务器 + 命令
│   │   ├── commands.ts  # 命令注册表（单一真实来源）
│   │   └── snapshot.ts  # SNAPSHOT_FLAGS 元数据数组
│   ├── test/        # 集成测试 + 夹具
│   └── dist/        # 编译后的二进制文件
├── scripts/         # 构建 + DX 工具
│   ├── gen-skill-docs.ts  # 模板 → SKILL.md 生成器
│   ├── skill-check.ts     # 健康仪表板
│   └── dev-skill.ts       # 监听模式
├── test/            # Skill 验证 + 评估测试
│   ├── helpers/     # skill-parser.ts、session-runner.ts
│   ├── skill-validation.test.ts  # 第 1 层：静态命令验证
│   ├── gen-skill-docs.test.ts    # 第 1 层：生成器 + 质量评估
│   ├── skill-e2e.test.ts         # 第 2 层：智能体 SDK E2E
│   └── skill-llm-eval.test.ts   # 第 3 层：LLM-as-judge
├── ship/            # Ship 工作流 skill
├── review/          # PR 审查 skill
├── plan-ceo-review/ # /plan-ceo-review skill
├── plan-eng-review/ # /plan-eng-review skill
├── retro/           # 回顾 skill
├── setup            # 一次性设置：构建二进制文件 + 符号链接 skills
├── SKILL.md         # 从 SKILL.md.tmpl 生成（不要直接编辑）
├── SKILL.md.tmpl    # 模板：编辑此文件，运行 gen:skill-docs
└── package.json     # browse 的构建脚本
```

## SKILL.md 工作流

SKILL.md 文件是从 `.tmpl` 模板**生成**的。要更新文档：

1. 编辑 `.tmpl` 文件（例如 `SKILL.md.tmpl` 或 `browse/SKILL.md.tmpl`）
2. 运行 `bun run gen:skill-docs`（或 `bun run build`，它会自动执行此操作）
3. 提交 `.tmpl` 和生成的 `.md` 文件

要添加新的 browse 命令：将其添加到 `browse/src/commands.ts` 并重新构建。
要添加快照标志：将其添加到 `browse/src/snapshot.ts` 中的 `SNAPSHOT_FLAGS` 并重新构建。

## 浏览器交互

当你需要与浏览器交互时（QA、试用、Cookie 设置），使用
`/browse` skill 或通过 `$B <command>` 直接运行 browse 二进制文件。切勿使用
`mcp__claude-in-chrome__*` 工具——它们速度慢、不可靠，并且不是本项目使用的工具。

## 部署到活动 skill

活动 skill 位于 `~/.claude/skills/gstack/`。进行更改后：

1. 推送你的分支
2. 在 skill 目录中获取并重置：`cd ~/.claude/skills/gstack && git fetch origin && git reset --hard origin/main`
3. 重新构建：`cd ~/.claude/skills/gstack && bun run build`

或直接复制二进制文件：`cp browse/dist/browse ~/.claude/skills/gstack/browse/dist/browse`
