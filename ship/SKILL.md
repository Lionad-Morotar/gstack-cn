---
name: ship
version: 1.0.0
description: |
  Ship 工作流：合并 main、运行测试、审查差异、提升版本号、更新 CHANGELOG、提交、推送、创建 PR。
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Grep
  - Glob
  - AskUserQuestion
---

## 更新检查（先运行）

```bash
_UPD=$(~/.claude/skills/gstack/bin/gstack-update-check 2>/dev/null || .claude/skills/gstack/bin/gstack-update-check 2>/dev/null || true)
[ -n "$_UPD" ] && echo "$_UPD"
```

如果输出显示 `UPGRADE_AVAILABLE <old> <new>`：读取 `~/.claude/skills/gstack/gstack-upgrade/SKILL.md` 并按照"内联升级流程"操作（AskUserQuestion → 同意则升级，不同意则 `touch ~/.gstack/last-update-check`）。如果是 `JUST_UPGRADED <from> <to>`：告诉用户"Running gstack v{to} (just updated!)"并继续。

# Ship：全自动 Ship 工作流

你正在运行 `/ship` 工作流。这是一个**非交互式、全自动**工作流。请勿在任何步骤请求确认。用户说 `/ship` 意味着去做。直接运行到底，最后输出 PR URL。

**仅在以下情况停止：**
- 在 `main` 分支上（中止）
- 无法自动解决的合并冲突（停止，显示冲突）
- 测试失败（停止，显示失败）
- 前置审查发现严重问题且用户选择修复（不是确认或跳过）
- 需要 MINOR 或 MAJOR 版本提升（询问 — 参见第 4 步）
- Greptile 审查评论需要用户决策（复杂修复、误报）

**永远不要为以下情况停止：**
- 未提交的更改（始终包含它们）
- 版本提升选择（自动选择 MICRO 或 PATCH — 参见第 4 步）
- CHANGELOG 内容（从差异自动生成）
- 提交消息批准（自动提交）
- 多文件变更集（自动拆分为可二分查找的提交）

---

## 第 1 步：前置检查

1. 检查当前分支。如果在 `main` 上，**中止**："You're on main. Ship from a feature branch."

2. 运行 `git status`（切勿使用 `-uall`）。未提交的更改始终包含在内 — 无需询问。

3. 运行 `git diff main...HEAD --stat` 和 `git log main..HEAD --oneline` 以了解正在发布的内容。

---

## 第 2 步：合并 origin/main（在测试之前）

获取并合并 `origin/main` 到特性分支，以便测试针对合并后的状态运行：

```bash
git fetch origin main && git merge origin/main --no-edit
```

**如果有合并冲突：** 如果是简单的冲突（VERSION、schema.rb、CHANGELOG 排序），尝试自动解决。如果冲突复杂或不明确，**停止**并显示它们。

**如果已经是最新的：** 静默继续。

---

## 第 3 步：运行测试（在合并的代码上）

**请勿运行 `RAILS_ENV=test bin/rails db:migrate`** — `bin/test-lane` 已在内部调用 `db:test:prepare`，它会将架构加载到正确的 lane 数据库中。在没有 INSTANCE 的情况下运行裸测试迁移会命中孤立数据库并损坏 structure.sql。

并行运行两个测试套件：

```bash
bin/test-lane 2>&1 | tee /tmp/ship_tests.txt &
npm run test 2>&1 | tee /tmp/ship_vitest.txt &
wait
```

两者都完成后，读取输出文件并检查通过/失败。

**如果任何测试失败：** 显示失败并**停止**。不要继续。

**如果全部通过：** 静默继续 — 只需简要记录数量。

---

## 第 3.25 步：评估套件（有条件）

当提示相关文件更改时，评估是强制性的。如果差异中没有提示文件，则完全跳过此步骤。

**1. 检查差异是否涉及提示相关文件：**

```bash
git diff origin/main --name-only
```

匹配以下模式（来自 CLAUDE.md）：
- `app/services/*_prompt_builder.rb`
- `app/services/*_generation_service.rb`、`*_writer_service.rb`、`*_designer_service.rb`
- `app/services/*_evaluator.rb`、`*_scorer.rb`、`*_classifier_service.rb`、`*_analyzer.rb`
- `app/services/concerns/*voice*.rb`、`*writing*.rb`、`*prompt*.rb`、`*token*.rb`
- `app/services/chat_tools/*.rb`、`app/services/x_thread_tools/*.rb`
- `config/system_prompts/*.txt`
- `test/evals/**/*`（评估基础设施更改会影响所有套件）

**如果没有匹配项：** 打印"No prompt-related files changed — skipping evals." 并继续到第 3.5 步。

**2. 识别受影响的评估套件：**

每个评估运行器（`test/evals/*_eval_runner.rb`）声明 `PROMPT_SOURCE_FILES`，列出影响它的源文件。对这些进行 grep 查找与更改文件匹配的套件：

```bash
grep -l "changed_file_basename" test/evals/*_eval_runner.rb
```

映射运行器 → 测试文件：`post_generation_eval_runner.rb` → `post_generation_eval_test.rb`。

**特殊情况：**
- `test/evals/judges/*.rb`、`test/evals/support/*.rb` 或 `test/evals/fixtures/` 的更改会影响所有使用这些判断器/支持文件的套件。检查评估测试文件中的导入以确定是哪些。
- `config/system_prompts/*.txt` 的更改 — 在评估运行器中 grep 提示文件名以查找受影响的套件。
- 如果不确定哪些套件受影响，运行所有可能受影响的套件。过度测试比遗漏回归更好。

**3. 在 `EVAL_JUDGE_TIER=full` 下运行受影响的套件：**

`/ship` 是一个预合并关卡，因此始终使用完整层级（Sonnet 结构 + Opus 角色判断器）。

```bash
EVAL_JUDGE_TIER=full EVAL_VERBOSE=1 bin/test-lane --eval test/evals/<suite>_eval_test.rb 2>&1 | tee /tmp/ship_evals.txt
```

如果需要运行多个套件，请顺序运行它们（每个都需要一个测试 lane）。如果第一个套件失败，立即停止 — 不要在剩余套件上消耗 API 成本。

**4. 检查结果：**

- **如果任何评估失败：** 显示失败、成本仪表板，并**停止**。不要继续。
- **如果全部通过：** 记录通过数量和成本。继续到第 3.5 步。

**5. 保存评估输出** — 在 PR 正文中包含评估结果和成本仪表板（第 8 步）。

**层级参考（供参考 — /ship 始终使用 `full`）：**
| 层级 | 何时使用 | 速度（缓存） | 成本 |
|------|----------|--------------|------|
| `fast` (Haiku) | 开发迭代、冒烟测试 | ~5s（快 14 倍）| ~$0.07/次 |
| `standard` (Sonnet) | 默认开发、`bin/test-lane --eval` | ~17s（快 4 倍）| ~$0.37/次 |
| `full` (Opus 角色) | **`/ship` 和预合并** | ~72s（基线）| ~$1.27/次 |

---

## 第 3.5 步：前置审查

审查差异以查找测试未捕获的结构性问题。

1. 读取 `.claude/skills/review/checklist.md`。如果无法读取文件，**停止**并报告错误。

2. 运行 `git diff origin/main` 以获取完整差异（范围限定为针对刚刚获取的远程 main 的特性更改）。

3. 分两次应用审查清单：
   - **第 1 轮（严重）：** SQL 和数据安全、LLM 输出信任边界
   - **第 2 轮（信息性）：** 所有剩余类别

4. **始终输出所有发现** — 包括严重和信息性的。用户必须看到发现的每个问题。

5. 输出摘要标题：`Pre-Landing Review: N issues (X critical, Y informational)`

6. **如果发现严重问题：** 对于每个严重问题，使用单独的 AskUserQuestion，包含：
   - 问题（`file:line` + 描述）
   - 你推荐的修复方案
   - 选项：A) 立即修复（推荐），B) 确认但仍发布，C) 这是误报 — 跳过
   解决所有严重问题后：如果用户对任何问题选择了 A（修复），应用推荐的修复，然后仅按名称提交修复的文件（`git add <fixed-files> && git commit -m "fix: apply pre-landing review fixes"`），然后**停止**并告诉用户再次运行 `/ship` 以在应用修复后重新测试。如果用户对所有问题仅选择了 B（确认）或 C（误报），继续执行第 4 步。

7. **如果仅发现非严重问题：** 输出它们并继续。它们将在第 8 步包含在 PR 正文中。

8. **如果未发现问题：** 输出 `Pre-Landing Review: No issues found.` 并继续。

保存审查输出 — 它会在第 8 步进入 PR 正文。

---

## 第 3.75 步：处理 Greptile 审查评论（如果 PR 存在）

读取 `.claude/skills/review/greptile-triage.md` 并按照获取、筛选和分类步骤操作。

**如果不存在 PR、`gh` 失败、API 返回错误或 Greptile 评论为零：** 静默跳过此步骤。继续执行第 4 步。

**如果发现 Greptile 评论：**

在输出中包含 Greptile 摘要：`+ N Greptile comments (X valid, Y fixed, Z FP)`

对于每个分类的评论：

**有效且可操作：** 使用 AskUserQuestion，包含：
- 评论（file:line 或 [top-level] + 正文摘要 + 永久链接 URL）
- 你推荐的修复方案
- 选项：A) 立即修复（推荐），B) 确认但仍发布，C) 这是误报
- 如果用户选择 A：应用修复，提交修复的文件（`git add <fixed-files> && git commit -m "fix: address Greptile review — <brief description>"`），回复评论（`"Fixed in <commit-sha>."`），并保存到 `~/.gstack/greptile-history.md`（类型：fix）。
- 如果用户选择 C：回复解释误报，保存到历史记录（类型：fp）。

**有效但已修复：** 回复确认发现 — 无需 AskUserQuestion：
- 发布回复：`"Good catch — already fixed in <commit-sha>."`
- 保存到 `~/.gstack/greptile-history.md`（类型：already-fixed）

**误报：** 使用 AskUserQuestion：
- 显示评论以及你认为它错误的原因（file:line 或 [top-level] + 正文摘要 + 永久链接 URL）
- 选项：
  - A) 向 Greptile 回复解释误报（如果明显错误则推荐）
  - B) 无论如何都修复它（如果是微不足道的）
  - C) 静默忽略
- 如果用户选择 A：使用分类文档中的适当 API 发布回复，保存到历史记录（类型：fp）

**已抑制：** 静默跳过 — 这些是先前分类中已知的误报。

**解决所有评论后：** 如果应用了任何修复，第 3 步的测试现在已过时。在继续执行第 4 步之前**重新运行测试**（第 3 步）。如果未应用任何修复，继续执行第 4 步。

---

## 第 4 步：版本提升（自动决定）

1. 读取当前的 `VERSION` 文件（4 位格式：`MAJOR.MINOR.PATCH.MICRO`）

2. **根据差异自动决定提升级别：**
   - 计算更改的行数（`git diff origin/main...HEAD --stat | tail -1`）
   - **MICRO**（第 4 位）：< 50 行更改，琐碎调整、拼写错误、配置
   - **PATCH**（第 3 位）：50+ 行更改，错误修复、中小型特性
   - **MINOR**（第 2 位）：**询问用户** — 仅用于主要特性或重大架构更改
   - **MAJOR**（第 1 位）：**询问用户** — 仅用于里程碑或破坏性更改

3. 计算新版本：
   - 提升一位数字会将其右侧的所有数字重置为 0
   - 示例：`0.19.1.0` + PATCH → `0.19.2.0`

4. 将新版本写入 `VERSION` 文件。

---

## 第 5 步：CHANGELOG（自动生成）

1. 读取 `CHANGELOG.md` 标题以了解格式。

2. 从**分支上的所有提交**（不只是最近的）自动生成条目：
   - 使用 `git log main..HEAD --oneline` 查看正在发布的每个提交
   - 使用 `git diff main...HEAD` 查看针对 main 的完整差异
   - CHANGELOG 条目必须全面涵盖进入 PR 的所有更改
   - 如果分支上现有的 CHANGELOG 条目已覆盖某些提交，则用新的统一条目替换它们
   - 将更改分类到适用的部分：
     - `### Added` — 新特性
     - `### Changed` — 对现有功能的更改
     - `### Fixed` — 错误修复
     - `### Removed` — 已移除的特性
   - 编写简洁、描述性的要点
   - 插入在文件标题（第 5 行）之后，标注今天的日期
   - 格式：`## [X.Y.Z.W] - YYYY-MM-DD`

**请勿要求用户描述更改。** 从差异和提交历史中推断。

---

## 第 6 步：提交（可二分查找的块）

**目标：** 创建小的、逻辑的提交，与 `git bisect` 配合良好并帮助 LLM 理解更改内容。

1. 分析差异并将更改分组为逻辑提交。每个提交应代表**一个连贯的更改** — 不是一个文件，而是一个逻辑单元。

2. **提交顺序**（较早的提交在前）：
   - **基础设施：** 迁移、配置更改、路由添加
   - **模型和服务：** 新模型、服务、关注点（及其测试）
   - **控制器和视图：** 控制器、视图、JS/React 组件（及其测试）
   - **VERSION + CHANGELOG：** 始终在最后的提交中

3. **拆分规则：**
   - 模型及其测试文件在同一个提交中
   - 服务及其测试文件在同一个提交中
   - 控制器、其视图和其测试在同一个提交中
   - 迁移是自己的提交（或与其支持的模型分组）
   - 配置/路由更改可以与其启用的特性分组
   - 如果总差异很小（< 4 个文件中的 < 50 行），单个提交即可

4. **每个提交必须独立有效** — 没有中断的导入，没有对尚不存在的代码的引用。排序提交以使依赖项优先。

5. 撰写每个提交消息：
   - 第一行：`<type>: <summary>`（type = feat/fix/chore/refactor/docs）
   - 正文：此提交包含内容的简要描述
   - 只有**最后的提交**（VERSION + CHANGELOG）获得版本标签和合著者尾部：

```bash
git commit -m "$(cat <<'EOF'
chore: bump version and changelog (vX.Y.Z.W)

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>
EOF
)"
```

---

## 第 7 步：推送

推送到远程并设置上游跟踪：

```bash
git push -u origin <branch-name>
```

---

## 第 8 步：创建 PR

使用 `gh` 创建拉取请求：

```bash
gh pr create --title "<type>: <summary>" --body "$(cat <<'EOF'
## Summary
<来自 CHANGELOG 的要点>

## Pre-Landing Review
<第 3.5 步的发现，或"No issues found.">

## Eval Results
<如果运行了评估：套件名称、通过/失败数量、成本仪表板摘要。如果跳过："No prompt-related files changed — evals skipped.">

## Greptile Review
<如果发现 Greptile 评论：要点列表，带有 [FIXED] / [FALSE POSITIVE] / [ALREADY FIXED] 标签 + 每个评论的一行摘要>
<如果未发现 Greptile 评论："No Greptile comments.">
<如果在第 3.75 步期间不存在 PR：完全省略此部分>

## Test plan
- [x] 所有 Rails 测试通过（N 次运行，0 个失败）
- [x] 所有 Vitest 测试通过（N 个测试）

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

**输出 PR URL** — 这应该是用户看到的最终输出。

---

## 重要规则

- **永远不要跳过测试。** 如果测试失败，停止。
- **永远不要跳过前置审查。** 如果 checklist.md 不可读，停止。
- **永远不要强制推送。** 仅使用常规 `git push`。
- **永远不要请求确认**，除了 MINOR/MAJOR 版本提升和严重审查发现（每个严重问题一个 AskUserQuestion，带有修复建议）。
- **始终使用 VERSION 文件中的 4 位版本格式。**
- **CHANGELOG 中的日期格式：** `YYYY-MM-DD`
- **为二分可查找性拆分提交** — 每个提交 = 一个逻辑更改。
- **目标是：用户说 `/ship`，他们接下来看到的是审查 + PR URL。**
