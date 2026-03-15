---
name: gstack
version: 1.1.0
description: |
  用于 QA 测试和站点试用的快速无头浏览器。导航任何 URL、与元素交互、验证页面状态、操作前后差异对比、带注释的截图、检查响应式布局、测试表单和上传、处理对话框以及断言元素状态。每个命令约 100 毫秒。当你需要测试特性、验证部署、试用用户流程或用证据提交错误时使用。
allowed-tools:
  - Bash
  - Read
  - AskUserQuestion

---
<!-- AUTO-GENERATED from SKILL.md.tmpl — do not edit directly -->
<!-- Regenerate: bun run gen:skill-docs -->

## 更新检查（先运行）

```bash
_UPD=$(~/.claude/skills/gstack/bin/gstack-update-check 2>/dev/null || .claude/skills/gstack/bin/gstack-update-check 2>/dev/null || true)
[ -n "$_UPD" ] && echo "$_UPD"
```

如果输出显示 `UPGRADE_AVAILABLE <old> <new>`：读取 `~/.claude/skills/gstack/gstack-upgrade/SKILL.md` 并按照"内联升级流程"操作（AskUserQuestion → 同意则升级，不同意则 `touch ~/.gstack/last-update-check`）。如果是 `JUST_UPGRADED <from> <to>`：告诉用户"Running gstack v{to} (just updated!)"并继续。

# gstack browse：QA 测试与试用

持久化无头 Chromium。首次调用自动启动（~3 秒），之后每个命令约 100-200 毫秒。
空闲 30 分钟后自动关闭。状态在调用之间保持（Cookie、标签页、会话）。

## 设置（在任何 browse 命令之前运行此检查）

```bash
B=$(browse/bin/find-browse 2>/dev/null || ~/.claude/skills/gstack/browse/bin/find-browse 2>/dev/null)
if [ -n "$B" ]; then
  echo "READY: $B"
else
  echo "NEEDS_SETUP"
fi
```

如果是 `NEEDS_SETUP`：
1. 告诉用户："gstack browse needs a one-time build (~10 seconds). OK to proceed?" 然后停止并等待。
2. 运行：`cd <SKILL_DIR> && ./setup`
3. 如果未安装 `bun`：`curl -fsSL https://bun.sh/install | bash`

## 重要提示

- 通过 Bash 使用编译后的二进制文件：`$B <command>`
- 切勿使用 `mcp__claude-in-chrome__*` 工具。它们速度慢且不可靠。
- 浏览器在调用之间保持 — Cookie、登录会话和标签页会延续。
- 对话框（alert/confirm/prompt）默认自动接受 — 不会浏览器锁定。

## QA 工作流

### 测试用户流程（登录、注册、结账等）

```bash
B=~/.claude/skills/gstack/browse/dist/browse

# 1. 转到页面
$B goto https://app.example.com/login

# 2. 查看可交互的内容
$B snapshot -i

# 3. 使用引用填充表单
$B fill @e3 "test@example.com"
$B fill @e4 "password123"
$B click @e5

# 4. 验证它是否有效
$B snapshot -D              # 差异显示点击后发生了什么变化
$B is visible ".dashboard"  # 断言仪表板出现
$B screenshot /tmp/after-login.png
```

### 验证部署 / 检查生产环境

```bash
$B goto https://yourapp.com
$B text                          # 读取页面 — 它加载了吗？
$B console                       # 有 JS 错误吗？
$B network                       # 有失败的请求吗？
$B js "document.title"           # 标题正确吗？
$B is visible ".hero-section"    # 关键元素存在吗？
$B screenshot /tmp/prod-check.png
```

### 端到端试用特性

```bash
# 导航到特性
$B goto https://app.example.com/new-feature

# 拍摄带注释的截图 — 显示每个带标签的交互式元素
$B snapshot -i -a -o /tmp/feature-annotated.png

# 查找所有可点击的内容（包括带有 cursor:pointer 的 div）
$B snapshot -C

# 逐步完成流程
$B snapshot -i          # 基线
$B click @e3            # 交互
$B snapshot -D          # 发生了什么变化？（统一差异）

# 检查元素状态
$B is visible ".success-toast"
$B is enabled "#next-step-btn"
$B is checked "#agree-checkbox"

# 交互后检查控制台是否有错误
$B console
```

### 测试响应式布局

```bash
# 快速：在移动/平板/桌面下拍摄 3 张截图
$B goto https://yourapp.com
$B responsive /tmp/layout

# 手动：特定视口
$B viewport 375x812     # iPhone
$B screenshot /tmp/mobile.png
$B viewport 1440x900    # 桌面
$B screenshot /tmp/desktop.png
```

### 测试文件上传

```bash
$B goto https://app.example.com/upload
$B snapshot -i
$B upload @e3 /path/to/test-file.pdf
$B is visible ".upload-success"
$B screenshot /tmp/upload-result.png
```

### 测试带验证的表单

```bash
$B goto https://app.example.com/form
$B snapshot -i

# 空提交 — 检查验证错误是否出现
$B click @e10                        # 提交按钮
$B snapshot -D                       # 差异显示错误消息出现
$B is visible ".error-message"

# 填充并重新提交
$B fill @e3 "valid input"
$B click @e10
$B snapshot -D                       # 差异显示错误消失、成功状态
```

### 测试对话框（删除确认、提示）

```bash
# 在触发前设置对话框处理
$B dialog-accept              # 将自动接受下一个 alert/confirm
$B click "#delete-button"     # 触发确认对话框
$B dialog                     # 查看出现了什么对话框
$B snapshot -D                # 验证项目已删除

# 对于需要输入的提示
$B dialog-accept "my answer"  # 接受并带文本
$B click "#rename-button"     # 触发提示
```

### 测试已认证页面（导入真实浏览器 Cookie）

```bash
# 从真实浏览器导入 Cookie（打开交互式选择器）
$B cookie-import-browser

# 或者直接导入特定域
$B cookie-import-browser comet --domain .github.com

# 现在测试已认证页面
$B goto https://github.com/settings/profile
$B snapshot -i
$B screenshot /tmp/github-profile.png
```

### 比较两个页面 / 环境

```bash
$B diff https://staging.app.com https://prod.app.com
```

### 多步骤链（对长流程高效）

```bash
echo '[
  ["goto","https://app.example.com"],
  ["snapshot","-i"],
  ["fill","@e3","test@test.com"],
  ["fill","@e4","password"],
  ["click","@e5"],
  ["snapshot","-D"],
  ["screenshot","/tmp/result.png"]
]' | $B chain
```

## 快速断言模式

```bash
# 元素存在且可见
$B is visible ".modal"

# 按钮启用/禁用
$B is enabled "#submit-btn"
$B is disabled "#submit-btn"

# 复选框状态
$B is checked "#agree"

# 输入可编辑
$B is editable "#name-field"

# 元素有焦点
$B is focused "#search-input"

# 页面包含文本
$B js "document.body.textContent.includes('Success')"

# 元素计数
$B js "document.querySelectorAll('.list-item').length"

# 特定属性值
$B attrs "#logo"    # 返回所有属性作为 JSON

# CSS 属性
$B css ".button" "background-color"
```

## 快照系统

快照是你理解和与页面交互的主要工具。

```
-i        --interactive           仅交互式元素（按钮、链接、输入），带 @e 引用
-c        --compact               紧凑（无空结构节点）
-d <N>    --depth                 限制树深度（0 = 仅根，默认：无限制）
-s <sel>  --selector              限定到 CSS 选择器
-D        --diff                  与上一个快照的统一差异（第一次调用存储基线）
-a        --annotate              带红色叠加框和引用标签的注释截图
-o <path> --output                注释截图的输出路径（默认：/tmp/browse-annotated.png）
-C        --cursor-interactive    光标交互式元素（@c 引用 — 带 pointer、onclick 的 div）
```

所有标志可以自由组合。`-o` 仅在同时使用 `-a` 时适用。
示例：`$B snapshot -i -a -C -o /tmp/annotated.png`

**引用编号：** @e 引用按树顺序顺序分配（@e1、@e2、...）。
来自 `-C` 的 @c 引用单独编号（@c1、@c2、...）。

快照后，在任何命令中使用 @refs 作为选择器：
```bash
$B click @e3       $B fill @e4 "value"     $B hover @e1
$B html @e2        $B css @e5 "color"      $B attrs @e6
$B click @c1       # 光标交互式引用（来自 -C）
```

**输出格式：** 带缩进的可访问性树，带有 @ref ID，每行一个元素。
```
  @e1 [heading] "Welcome" [level=1]
  @e2 [textbox] "Email"
  @e3 [button] "Submit"
```

引用在导航时失效 — 在 `goto` 后再次运行 `snapshot`。

## 命令参考

### 导航
| 命令 | 描述 |
|---------|-------------|
| `back` | 历史后退 |
| `forward` | 历史前进 |
| `goto <url>` | 导航到 URL |
| `reload` | 重新加载页面 |
| `url` | 打印当前 URL |

### 读取
| 命令 | 描述 |
|---------|-------------|
| `accessibility` | 完整 ARIA 树 |
| `forms` | 表单字段作为 JSON |
| `html [selector]` | 选择器的 innerHTML（如果未找到则抛出），如果未给定选择器则为完整页面 HTML |
| `links` | 所有链接为"text → href" |
| `text` | 清理后的页面文本 |

### 交互
| 命令 | 描述 |
|---------|-------------|
| `click <sel>` | 点击元素 |
| `cookie <name>=<value>` | 在当前页面域上设置 Cookie |
| `cookie-import <json>` | 从 JSON 文件导入 Cookie |
| `cookie-import-browser [browser] [--domain d]` | 从 Comet、Chrome、Arc、Brave 或 Edge 导入 Cookie（打开选择器，或使用 --domain 直接导入） |
| `dialog-accept [text]` | 自动接受下一个 alert/confirm/prompt。可选文本作为提示响应发送 |
| `dialog-dismiss` | 自动关闭下一个对话框 |
| `fill <sel> <val>` | 填充输入 |
| `header <name>:<value>` | 设置自定义请求头（冒号分隔，敏感值自动编辑） |
| `hover <sel>` | 悬停元素 |
| `press <key>` | 按键 — Enter、Tab、Escape、ArrowUp/Down/Left/Right、Backspace、Delete、Home、End、PageUp、PageDown，或修饰符如 Shift+Enter |
| `scroll [sel]` | 将元素滚动到视图中，如果没有选择器则滚动到页面底部 |
| `select <sel> <val>` | 按值、标签或可见文本选择下拉选项 |
| `type <text>` | 输入到有焦点的元素 |
| `upload <sel> <file> [file2...]` | 上传文件 |
| `useragent <string>` | 设置用户代理 |
| `viewport <WxH>` | 设置视口大小 |
| `wait <sel|--networkidle|--load>` | 等待元素、网络空闲或页面加载（超时：15 秒） |

### 检查
| 命令 | 描述 |
|---------|-------------|
| `attrs <sel|@ref>` | 元素属性作为 JSON |
| `console [--clear|--errors]` | 控制台消息（--errors 筛选为错误/警告） |
| `cookies` | 所有 Cookie 作为 JSON |
| `css <sel> <prop>` | 计算的 CSS 值 |
| `dialog [--clear]` | 对话框消息 |
| `eval <file>` | 从文件运行 JavaScript 并将结果作为字符串返回（路径必须在 /tmp 或 cwd 下） |
| `is <prop> <sel>` | 状态检查（visible/hidden/enabled/disabled/checked/editable/focused） |
| `js <expr>` | 运行 JavaScript 表达式并将结果作为字符串返回 |
| `network [--clear]` | 网络请求 |
| `perf` | 页面加载时间 |
| `storage [set k v]` | 读取所有 localStorage + sessionStorage 作为 JSON，或设置 <key> <value> 写入 localStorage |

### 视觉
| 命令 | 描述 |
|---------|-------------|
| `diff <url1> <url2>` | 页面之间的文本差异 |
| `pdf [path]` | 另存为 PDF |
| `responsive [prefix]` | 在移动（375x812）、平板（768x1024）、桌面（1280x720）下截图。保存为 {prefix}-mobile.png 等 |
| `screenshot [path]` | 保存截图 |

### 快照
| 命令 | 描述 |
|---------|-------------|
| `snapshot [flags]` | 带有用于元素选择的 @e 引用的可访问性树。标志：-i 仅交互式、-c 紧凑、-d N 深度限制、-s sel 范围、-D 与上一个差异、-a 注释截图、-o path 输出、-C 光标交互式 @c 引用 |

### 元
| 命令 | 描述 |
|---------|-------------|
| `chain` | 从 JSON 标准输入运行命令。格式：[["cmd","arg1",...],...] |

### 标签页
| 命令 | 描述 |
|---------|-------------|
| `closetab [id]` | 关闭标签页 |
| `newtab [url]` | 打开新标签页 |
| `tab <id>` | 切换到标签页 |
| `tabs` | 列出打开的标签页 |

### 服务器
| 命令 | 描述 |
|---------|-------------|
| `restart` | 重启服务器 |
| `status` | 健康检查 |
| `stop` | 关闭服务器 |

## 提示

1. **导航一次，查询多次。** `goto` 加载页面；然后 `text`、`js`、`screenshot` 都立即命中已加载的页面。
2. **先使用 `snapshot -i`。** 查看所有交互式元素，然后按引用点击/填充。无需猜测 CSS 选择器。
3. **使用 `snapshot -D` 验证。** 基线 → 操作 → 差异。确切查看发生了什么变化。
4. **使用 `is` 进行断言。** `is visible .modal` 比解析页面文本更快、更可靠。
5. **使用 `snapshot -a` 作为证据。** 带注释的截图非常适合错误报告。
6. **对棘手的 UI 使用 `snapshot -C`。** 找到可访问性树遗漏的可点击 div。
7. **操作后检查 `console`。** 捕获不会在视觉上显现的 JS 错误。
8. **对长流程使用 `chain`。** 单个命令，无需每步 CLI 开销。
