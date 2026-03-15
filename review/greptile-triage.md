# Greptile 评论分类

在 GitHub PR 上获取、过滤和分类 Greptile 审查评论的共享参考。`/review`（步骤 2.5）和 `/ship`（步骤 3.75）都引用了此文档。

---

## 获取

运行这些命令来检测 PR 并获取评论。两个 API 调用并行运行。

```bash
REPO=$(gh repo view --json nameWithOwner --jq '.nameWithOwner' 2>/dev/null)
PR_NUMBER=$(gh pr view --json number --jq '.number' 2>/dev/null)
```

**如果任一失败或为空：** 静默跳过 Greptile 分类。此集成是附加的——没有它工作流也能工作。

```bash
# 并行获取行级审查评论和顶级 PR 评论
gh api repos/$REPO/pulls/$PR_NUMBER/comments \
  --jq '.[] | select(.user.login == "greptile-apps[bot]") | select(.position != null) | {id: .id, path: .path, line: .line, body: .body, html_url: .html_url, source: "line-level"}' > /tmp/greptile_line.json &
gh api repos/$REPO/issues/$PR_NUMBER/comments \
  --jq '.[] | select(.user.login == "greptile-apps[bot]") | {id: .id, body: .body, html_url: .html_url, source: "top-level"}' > /tmp/greptile_top.json &
wait
```

**如果 API 错误或两个端点的 Greptile 评论为零：** 静默跳过。

行级评论上的 `position != null` 过滤器会自动跳过来自强制推送代码的过时评论。

---

## 抑制检查

如果存在，读取 `~/.gstack/greptile-history.md`。每行记录之前的分类结果：

```
<date> | <repo> | <type:fp|fix|already-fixed> | <file-pattern> | <category>
```

**类别**（固定集合）：`race-condition`、`null-check`、`error-handling`、`style`、`type-safety`、`security`、`performance`、`correctness`、`other`

将每个获取的评论与条目匹配，其中：
- `type == fp`（仅抑制已知的误报，而不是以前修复的真实问题）
- `repo` 匹配当前仓库
- `file-pattern` 匹配评论的文件路径
- `category` 匹配评论中的问题类型

跳过匹配的评论为**已抑制**。

如果历史文件不存在或有无法解析的行，跳过这些行并继续——永远不要因为格式错误的历史文件而失败。

---

## 分类

对于每个未抑制的评论：

1. **行级评论：** 读取指示的 `path:line` 处的文件和周围上下文（±10 行）
2. **顶级评论：** 阅读完整的评论文本
3. 将评论与完整差异（`git diff origin/main`）和审查清单进行交叉引用
4. 分类：
   - **有效且可操作**——当前代码中存在的真实错误、竞争条件、安全问题或正确性问题
   - **有效但已修复**——在分支上的后续提交中已解决的真实问题。识别修复提交 SHA。
   - **误报**——评论误解了代码、标记了其他地方处理的内容，或者是风格噪音
   - **已抑制**——已在上面的抑制检查中过滤

---

## 回复 API

回复 Greptile 评论时，根据评论来源使用正确的端点：

**行级评论**（来自 `pulls/$PR/comments`）：
```bash
gh api repos/$REPO/pulls/$PR_NUMBER/comments/$COMMENT_ID/replies \
  -f body="<reply text>"
```

**顶级评论**（来自 `issues/$PR/comments`）：
```bash
gh api repos/$REPO/issues/$PR_NUMBER/comments \
  -f body="<reply text>"
```

**如果回复 POST 失败**（例如，PR 已关闭，没有写入权限）：警告并继续。不要因为回复失败而停止工作流。

---

## 历史文件写入

在写入之前，确保目录存在：
```bash
mkdir -p ~/.gstack
```

将每个分类结果的一行追加到 `~/.gstack/greptile-history.md`：
```
<YYYY-MM-DD> | <owner/repo> | <type> | <file-pattern> | <category>
```

示例条目：
```
2026-03-13 | garrytan/myapp | fp | app/services/auth_service.rb | race-condition
2026-03-13 | garrytan/myapp | fix | app/models/user.rb | null-check
2026-03-13 | garrytan/myapp | already-fixed | lib/payments.rb | error-handling
```

---

## 输出格式

在输出标题中包含 Greptile 摘要：
```
+ N 个 Greptile 评论（X 个有效，Y 个已修复，Z 个误报）
```

对于每个分类的评论，显示：
- 分类标签：`[有效]`、`[已修复]`、`[误报]`、`[已抑制]`
- File:line 引用（对于行级）或 `[top-level]`（对于顶级）
- 单行文本摘要
- 永久链接 URL（`html_url` 字段）
