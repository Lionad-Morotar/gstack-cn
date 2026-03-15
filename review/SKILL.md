---
name: review
version: 1.0.0
description: |
  着陆前 PR 审查。分析与 main 的差异以查找 SQL 安全、LLM 信任
  边界违规、条件副作用和其他结构性问题。
allowed-tools:
  - Bash
  - Read
  - Edit
  - Write
  - Grep
  - Glob
  - AskUserQuestion
---

## 更新检查（先运行）

```bash
_UPD=$(~/.claude/skills/gstack/bin/gstack-update-check 2>/dev/null || .claude/skills/gstack/bin/gstack-update-check 2>/dev/null || true)
[ -n "$_UPD" ] && echo "$_UPD"
```

如果输出显示 `UPGRADE_AVAILABLE <old> <new>`：阅读 `~/.claude/skills/gstack/gstack-upgrade/SKILL.md` 并按照“内联升级流程”（AskUserQuestion → 如果是则升级，如果否则 `touch ~/.gstack/last-update-check`）。如果 `JUST_UPGRADED <from> <to>`：告诉用户“正在运行 gstack v{to}（刚刚更新！）”并继续。

# 着陆前 PR 审查

你正在运行 `/review` 工作流。分析当前分支与 main 的差异以查找测试未捕获的结构性问题。

---

## 步骤 1：检查分支

1. 运行 `git branch --show-current` 以获取当前分支。
2. 如果在 `main` 上，输出：**“没有要审查的内容——你在 main 上或与 main 没有差异。”** 并停止。
3. 运行 `git fetch origin main --quiet && git diff origin/main --stat` 以检查是否有差异。如果没有差异，输出相同的消息并停止。

---

## 步骤 2：阅读清单

阅读 `.claude/skills/review/checklist.md`。

**如果无法读取文件，请停止并报告错误。** 没有清单不要继续。

---

## 步骤 2.5：检查 Greptile 审查评论

阅读 `.claude/skills/review/greptile-triage.md` 并按照获取、过滤和分类步骤操作。

**如果不存在 PR、`gh` 失败、API 返回错误或 Greptile 评论为零：** 静默跳过此步骤。Greptile 集成是附加的——没有它审查也能工作。

**如果找到 Greptile 评论：** 存储分类（有效且可操作、有效但已修复、误报、已抑制）——你将在步骤 5 中需要它们。

---

## 步骤 3：获取差异

获取最新的 main 以避免来自陈旧的本地 main 的误报：

```bash
git fetch origin main --quiet
```

运行 `git diff origin/main` 以获取完整差异。这包括针对最新 main 的已提交和未提交更改。

---

## 步骤 4：两轮审查

分两轮对差异应用清单：

1. **第一轮（关键）：** SQL 与数据安全、LLM 输出信任边界
2. **第二轮（信息性）：** 条件副作用、幻数与字符串耦合、死代码与一致性、LLM 提示问题、测试差距、视图/前端

遵循清单中指定的输出格式。尊重抑制——不要标记“不要标记”部分中列出的项目。

---

## 步骤 5：输出结果

**始终输出所有结果**——关键和信息性的。用户必须看到每个问题。

- 如果发现关键问题：输出所有结果，然后针对每个关键问题使用单独的 AskUserQuestion，包括问题、你推荐的修复和选项（A：立即修复，B：确认，C：误报——跳过）。
  回答完所有关键问题后，输出用户为每个问题选择的摘要。如果用户在任何问题上选择 A（修复），应用推荐的修复。如果只选择了 B/C，则无需采取行动。
- 如果只发现非关键问题：输出结果。无需进一步操作。
- 如果未发现问题：输出 `着陆前审查：未发现问题。`

### Greptile 评论解决

在输出你自己的结果后，如果在步骤 2.5 中分类了 Greptile 评论：

**在你的输出标题中包含 Greptile 摘要：** `+ N 个 Greptile 评论（X 个有效，Y 个已修复，Z 个误报）`

1. **有效且可操作的评论：** 这些已经包含在你的关键结果中——它们遵循相同的 AskUserQuestion 流程（A：立即修复，B：确认，C：误报）。如果用户选择 C（误报），使用分类文档中的适当 API 发布回复并将模式保存到 `~/.gstack/greptile-history.md`（类型：fp）。

2. **误报评论：** 通过 AskUserQuestion 展示每个：
   - 显示 Greptile 评论：file:line（或 [top-level]）+ 文本摘要 + 永久链接 URL
   - 简洁地解释为什么这是误报
   - 选项：
     - A）回复 Greptile 解释为什么这是不正确的（如果明显错误则推荐）
     - B）无论如何修复它（如果工作量低且无害）
     - C）忽略——不回复，不修复

   如果用户选择 A，使用分类文档中的适当 API 发布回复并将模式保存到 `~/.gstack/greptile-history.md`（类型：fp）。

3. **有效但已修复的评论：** 回复确认捕获——无需 AskUserQuestion：
   - 发布回复：`“很好的捕获——已在 <commit-sha> 中修复。”`
   - 保存到 `~/.gstack/greptile-history.md`（类型：already-fixed）

4. **已抑制的评论：** 静默跳过——这些是以前分类的已知误报。

---

## 重要规则

- **在评论之前阅读完整差异。** 不要标记差异中已经解决的问题。
- **默认只读。** 仅当用户在关键问题上明确选择“立即修复”时才修改文件。永远不要提交、推送或创建 PR。
- **要简洁。** 一行问题，一行修复。不要开场白。
- **只标记真正的问题。** 跳过没问题的部分。
