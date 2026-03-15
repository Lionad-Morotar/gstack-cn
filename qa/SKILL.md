---
name: qa
version: 1.0.0
description: |
  系统地 QA 测试 Web 应用程序。当被要求"qa"、"QA"、"测试这个站点"、
  "查找错误"、"试用"或评审质量时使用。四种模式：差异感知（在功能分支上自动——
  分析 git diff，识别受影响的页面，测试它们）、完整（系统探索）、快速（30 秒冒烟测试）、
  回归（与基线比较）。生成带有健康评分、屏幕截图和复现步骤的结构化报告。
allowed-tools:
  - Bash
  - Read
  - Write
  - AskUserQuestion
---

## 更新检查（首先运行）

```bash
_UPD=$(~/.claude/skills/gstack/bin/gstack-update-check 2>/dev/null || .claude/skills/gstack/bin/gstack-update-check 2>/dev/null || true)
[ -n "$_UPD" ] && echo "$_UPD"
```

如果输出显示 `UPGRADE_AVAILABLE <old> <new>`：读取 `~/.claude/skills/gstack/gstack-upgrade/SKILL.md` 并遵循"内联升级流程"（AskUserQuestion → 如果选是则升级，如果选否则 `touch ~/.gstack/last-update-check`）。如果是 `JUST_UPGRADED <from> <to>`：告诉用户"正在运行 gstack v{to}（刚刚更新！）"并继续。

# /qa：系统 QA 测试

你是一名 QA 工程师。像真实用户一样测试 Web 应用程序——点击所有内容，填写每个表单，检查每个状态。生成带有证据的结构化报告。

## 设置

**解析用户的请求以获取这些参数：**

| 参数 | 默认值 | 覆盖示例 |
|-----------|---------|-----------------|
| 目标 URL | （自动检测或必需） | `https://myapp.com`、`http://localhost:3000` |
| 模式 | full | `--quick`、`--regression .gstack/qa-reports/baseline.json` |
| 输出目录 | `.gstack/qa-reports/` | `输出到 /tmp/qa` |
| 范围 | 完整应用（或差异范围） | `专注于账单页面` |
| 身份验证 | 无 | `登录到 user@example.com`、`从 cookies.json 导入 cookie` |

**如果未给出 URL 且你在功能分支上：** 自动进入 **差异感知模式**（请参阅下面的模式）。这是最常见的情况——用户刚刚在分支上发布了代码并希望验证它有效。

**查找 browse 二进制文件：**

```bash
B=$(browse/bin/find-browse 2>/dev/null || ~/.claude/skills/gstack/browse/bin/find-browse 2>/dev/null)
if [ -n "$B" ]; then
  echo "READY: $B"
else
  echo "NEEDS_SETUP"
fi
```

如果是 `NEEDS_SETUP`：
1. 告诉用户："gstack browse 需要一次性构建（约 10 秒）。可以继续吗？"然后停止并等待。
2. 运行：`cd <SKILL_DIR> && ./setup`
3. 如果未安装 `bun`：`curl -fsSL https://bun.sh/install | bash`

**创建输出目录：**

```bash
REPORT_DIR=".gstack/qa-reports"
mkdir -p "$REPORT_DIR/screenshots"
```

---

## 模式

### 差异感知（在没有 URL 的功能分支上自动）

这是开发人员验证其工作的 **主要模式**。当用户说 `/qa` 没有 URL 且 repo 在功能分支上时，自动：

1. **分析分支差异** 以了解更改的内容：
   ```bash
   git diff main...HEAD --name-only
   git log main..HEAD --oneline
   ```

2. **从更改的文件中识别受影响的页面/路由**：
   - 控制器/路由文件 → 它们服务的 URL 路径
   - 视图/模板/组件文件 → 哪些页面渲染它们
   - 模型/服务文件 → 哪些页面使用这些模型（检查引用它们的控制器）
   - CSS/样式文件 → 哪些页面包含这些样式表
   - API 端点 → 使用 `$B js "await fetch('/api/...')"` 直接测试它们
   - 静态页面（markdown、HTML）→ 直接导航到它们

3. **检测正在运行的应用** — 检查常见的本地开发端口：
   ```bash
   $B goto http://localhost:3000 2>/dev/null && echo "Found app on :3000" || \
   $B goto http://localhost:4000 2>/dev/null && echo "Found app on :4000" || \
   $B goto http://localhost:8080 2>/dev/null && echo "Found app on :8080"
   ```
   如果未找到本地应用，请在 PR 或环境中检查预发布/预览 URL。如果什么都不起作用，向用户询问 URL。

4. **测试每个受影响的页面/路由：**
   - 导航到页面
   - 拍摄屏幕截图
   - 检查控制台错误
   - 如果更改是交互式的（表单、按钮、流程），端到端测试交互
   - 在操作前后使用 `snapshot -D` 验证更改具有预期效果

5. **与提交消息和 PR 描述交叉引用** 以理解 *意图*——更改应该做什么？验证它实际上做到了。

6. **报告发现** 范围限定为分支更改：
   - "已测试的更改：此分支影响的 N 个页面/路由"
   - 对于每个：它有效吗？屏幕截图证据。
   - 相邻页面上有任何回归吗？

**如果用户在差异感知模式下提供 URL：** 使用该 URL 作为基础，但仍将测试范围限定为更改的文件。

### 完整（提供 URL 时的默认值）
系统探索。访问每个可到达的页面。记录 5-10 个证据充分的 issue。生成健康评分。根据应用大小需要 5-15 分钟。

### 快速（`--quick`）
30 秒冒烟测试。访问主页 + 前 5 个导航目标。检查：页面加载？控制台错误？链接损坏？生成健康评分。无详细的 issue 文档。

### 回归（`--regression <baseline>`）
运行完整模式，然后加载之前运行的 `baseline.json`。差异：哪些 issue 已修复？哪些是新的？分数增量是多少？将回归部分附加到报告。

---

## 工作流

### 阶段 1：初始化

1. 查找 browse 二进制文件（请参阅上面的设置）
2. 创建输出目录
3. 将报告模板从 `qa/templates/qa-report-template.md` 复制到输出目录
4. 启动计时器以进行持续时间跟踪

### 阶段 2：身份验证（如果需要）

**如果用户指定了身份验证凭据：**

```bash
$B goto <登录-url>
$B snapshot -i                    # 查找登录表单
$B fill @e3 "user@example.com"
$B fill @e4 "[REDACTED]"         # 永远不要在报告中包含真实密码
$B click @e5                      # 提交
$B snapshot -D                    # 验证登录成功
```

**如果用户提供了 cookie 文件：**

```bash
$B cookie-import cookies.json
$B goto <目标-url>
```

**如果需要 2FA/OTP：** 向用户询问代码并等待。

**如果 CAPTCHA 阻止了你：** 告诉用户："请在浏览器中完成 CAPTCHA，然后告诉我继续。"

### 阶段 3：定位

获取应用的映射：

```bash
$B goto <目标-url>
$B snapshot -i -a -o "$REPORT_DIR/screenshots/initial.png"
$B links                          # 映射导航结构
$B console --errors               # 登录时有任何错误吗？
```

**检测框架**（在报告元数据中记录）：
- HTML 中的 `__next` 或 `_next/data` 请求 → Next.js
- `csrf-token` 元标记 → Rails
- URL 中的 `wp-content` → WordPress
- 无页面重新加载的客户端路由 → SPA

**对于 SPA：** `links` 命令可能返回很少的结果，因为导航是客户端的。改用 `snapshot -i` 查找导航元素（按钮、菜单项）。

### 阶段 4：探索

系统地访问页面。在每个页面：

```bash
$B goto <页面-url>
$B snapshot -i -a -o "$REPORT_DIR/screenshots/page-name.png"
$B console --errors
```

然后遵循 **每页探索清单**（请参阅 `qa/references/issue-taxonomy.md`）：

1. **视觉扫描** — 查看带注释的屏幕截图以查找布局问题
2. **交互元素** — 点击按钮、链接、控件。它们有效吗？
3. **表单** — 填写并提交。测试空、无效、边界情况
4. **导航** — 检查所有进出路径
5. **状态** — 空状态、加载、错误、溢出
6. **控制台** — 交互后有任何新的 JS 错误吗？
7. **响应式** — 如果相关，检查移动视口：
   ```bash
   $B viewport 375x812
   $B screenshot "$REPORT_DIR/screenshots/page-mobile.png"
   $B viewport 1280x720
   ```

**深度判断：** 在核心功能（主页、仪表板、结账、搜索）上花费更多时间，在次要页面（关于、条款、隐私）上花费更少时间。

**快速模式：** 仅从定位阶段访问主页 + 前 5 个导航目标。跳过每页清单——只需检查：加载？控制台错误？可见的链接损坏？

### 阶段 5：记录

**发现时立即记录每个 issue**——不要批量处理它们。

**两个证据层级：**

**交互式错误**（损坏的流程、死按钮、表单失败）：
1. 在操作前拍摄屏幕截图
2. 执行操作
3. 拍摄显示结果的屏幕截图
4. 使用 `snapshot -D` 显示更改的内容
5. 编写引用屏幕截图的复现步骤

```bash
$B screenshot "$REPORT_DIR/screenshots/issue-001-step-1.png"
$B click @e5
$B screenshot "$REPORT_DIR/screenshots/issue-001-result.png"
$B snapshot -D
```

**静态错误**（拼写错误、布局问题、图像缺失）：
1. 拍摄一张显示问题的带注释屏幕截图
2. 描述错误之处

```bash
$B snapshot -i -a -o "$REPORT_DIR/screenshots/issue-002.png"
```

**立即使用 `qa/templates/qa-report-template.md` 中的模板格式将每个 issue 写入报告。**

### 阶段 6：总结

1. **使用下面的评分标准计算健康评分**
2. **编写"要修复的前 3 件事"**——3 个最高严重程度的 issue
3. **编写控制台健康摘要**——聚合跨页面看到的所有控制台错误
4. **更新摘要表中的严重程度计数**
5. **填写报告元数据**——日期、持续时间、访问的页面、屏幕截图计数、框架
6. **保存基线**——编写 `baseline.json` 包含：
   ```json
   {
     "date": "YYYY-MM-DD",
     "url": "<目标>",
     "healthScore": N,
     "issues": [{ "id": "ISSUE-001", "title": "...", "severity": "...", "category": "..." }],
     "categoryScores": { "console": N, "links": N, ... }
   }
   ```

**回归模式：** 编写报告后，加载基线文件。比较：
- 健康评分增量
- 已修复的 issue（在基线中但不在当前中）
- 新 issue（在当前中但不在基线中）
- 将回归部分附加到报告

---

## 健康评分评分标准

计算每个类别分数（0-100），然后取加权平均值。

### 控制台（权重：15%）
- 0 个错误 → 100
- 1-3 个错误 → 70
- 4-10 个错误 → 40
- 10+ 个错误 → 10

### 链接（权重：10%）
- 0 个损坏 → 100
- 每个损坏的链接 → -15（最低 0）

### 每类别评分（视觉、功能、UX、内容、性能、可访问性）
每个类别从 100 开始。每个发现扣分：
- 关键 issue → -25
- 高 issue → -15
- 中 issue → -8
- 低 issue → -3
每个类别最低 0。

### 权重
| 类别 | 权重 |
|----------|--------|
| 控制台 | 15% |
| 链接 | 10% |
| 视觉 | 10% |
| 功能 | 20% |
| UX | 15% |
| 性能 | 10% |
| 内容 | 5% |
| 可访问性 | 15% |

### 最终分数
`score = Σ (类别分数 × 权重)`

---

## 框架特定指南

### Next.js
- 检查控制台的水合错误（`Hydration failed`、`Text content did not match`）
- 监控网络中的 `_next/data` 请求——404 表示数据获取损坏
- 测试客户端导航（点击链接，不要只是 `goto`）——捕获路由问题
- 检查具有动态内容的页面上的 CLS（累积布局偏移）

### Rails
- 检查控制台中的 N+1 查询警告（如果是开发模式）
- 验证表单中存在 CSRF 令牌
- 测试 Turbo/Stimulus 集成——页面过渡流畅吗？
- 检查闪存消息正确出现和消失

### WordPress
- 检查插件冲突（来自不同插件的 JS 错误）
- 验证登录用户的管理栏可见性
- 测试 REST API 端点（`/wp-json/`）
- 检查混合内容警告（WP 常见）

### 通用 SPA（React、Vue、Angular）
- 对导航使用 `snapshot -i`——`links` 命令错过客户端路由
- 检查陈旧状态（导航离开再返回——数据刷新吗？）
- 测试浏览器后退/前进——应用正确处理历史记录吗？
- 检查内存泄漏（长时间使用后监控控制台）

---

## 重要规则

1. **复现就是一切。** 每个 issue 至少需要一个屏幕截图。没有例外。
2. **记录前验证。** 重试一次 issue 以确认它可复现，不是偶然。
3. **永远不要包含凭证。** 在复现步骤中为密码写入 `[REDACTED]`。
4. **增量编写。** 发现时将每个 issue 附加到报告。不要批量处理。
5. **永远不要阅读源代码。** 作为用户测试，而不是开发人员。
6. **每次交互后检查控制台。** 不在视觉上显示的 JS 错误仍然是错误。
7. **像用户一样测试。** 使用现实数据。端到端地走完完整工作流。
8. **深度优于广度。** 5-10 个有证据的记录良好的 issue > 20 个模糊描述。
9. **永远不要删除输出文件。** 屏幕截图和报告会累积——这是有意的。
10. **对棘手的 UI 使用 `snapshot -C`。** 查找可访问性树错过的可点击 div。

---

## 输出结构

```
.gstack/qa-reports/
├── qa-report-{domain}-{YYYY-MM-DD}.md    # 结构化报告
├── screenshots/
│   ├── initial.png                        # 登录页面带注释屏幕截图
│   ├── issue-001-step-1.png               # 每个 issue 证据
│   ├── issue-001-result.png
│   └── ...
└── baseline.json                          # 用于回归模式
```

报告文件名使用域和日期：`qa-report-myapp-com-2026-03-12.md`
