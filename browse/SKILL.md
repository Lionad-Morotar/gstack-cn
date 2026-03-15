---
name: browse
version: 1.1.0
description: |
  用于 QA 测试和网站内部试用的快速无头浏览器。导航任何 URL、与元素交互、验证页面状态、操作前后差异对比、带标注截图、检查响应式布局、测试表单和上传、处理对话框，以及断言元素状态。
  每条命令约 100ms。当你需要测试功能、验证部署、内部试用用户流程，或用证据提交 bug 时使用。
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

如果输出显示 `UPGRADE_AVAILABLE <old> <new>`：阅读 `~/.claude/skills/gstack/gstack-upgrade/SKILL.md` 并按照"内联升级工作流"操作（AskUserQuestion → 如果是则升级，如果否则 `touch ~/.gstack/last-update-check`）。如果是 `JUST_UPGRADED <from> <to>`：告诉用户"正在运行 gstack v{to}（刚刚更新！）"并继续。

# browse：QA 测试与内部试用

持久化无头 Chromium。首次调用自动启动（约 3 秒），之后每条命令约 100ms。
状态在调用之间持久化（Cookie、标签页、登录会话）。

## 核心 QA 模式

### 1. 验证页面正常加载
```bash
$B goto https://yourapp.com
$B text                          # 内容加载了吗？
$B console                       # JS 有错误吗？
$B network                       # 请求有失败吗？
$B is visible ".main-content"    # 关键元素存在吗？
```

### 2. 测试用户流程
```bash
$B goto https://app.com/login
$B snapshot -i                   # 查看所有交互元素
$B fill @e3 "user@test.com"
$B fill @e4 "password"
$B click @e5                     # 提交
$B snapshot -D                   # 差异：提交后发生了什么变化？
$B is visible ".dashboard"       # 成功状态存在吗？
```

### 3. 验证操作生效
```bash
$B snapshot                      # 基线
$B click @e3                     # 执行操作
$B snapshot -D                   # 统一差异显示确切变化
```

### 4. Bug 报告的可视化证据
```bash
$B snapshot -i -a -o /tmp/annotated.png   # 带标签截图
$B screenshot /tmp/bug.png                # 纯截图
$B console                                # 错误日志
```

### 5. 查找所有可点击元素（包括非 ARIA）
```bash
$B snapshot -C                   # 查找带有 cursor:pointer、onclick、tabindex 的 div
$B click @c1                     # 与它们交互
```

### 6. 断言元素状态
```bash
$B is visible ".modal"
$B is enabled "#submit-btn"
$B is disabled "#submit-btn"
$B is checked "#agree-checkbox"
$B is editable "#name-field"
$B is focused "#search-input"
$B js "document.body.textContent.includes('Success')"
```

### 7. 测试响应式布局
```bash
$B responsive /tmp/layout        # 移动端 + 平板 + 桌面端截图
$B viewport 375x812              # 或设置特定视口
$B screenshot /tmp/mobile.png
```

### 8. 测试文件上传
```bash
$B upload "#file-input" /path/to/file.pdf
$B is visible ".upload-success"
```

### 9. 测试对话框
```bash
$B dialog-accept "yes"           # 设置处理器
$B click "#delete-button"        # 触发对话框
$B dialog                        # 查看出现了什么
$B snapshot -D                   # 验证删除已发生
```

### 10. 比较环境
```bash
$B diff https://staging.app.com https://prod.app.com
```

## 快照标志

快照是你理解和交互页面的主要工具。

```
-i        --interactive           仅交互元素（按钮、链接、输入框）带有 @e 引用
-c        --compact               紧凑（无空结构节点）
-d <N>    --depth                 限制树深度（0 = 仅根，默认：无限制）
-s <sel>  --selector              限定在 CSS 选择器范围内
-D        --diff                  与上一快照的统一差异（首次调用存储基线）
-a        --annotate              带红色覆盖框和引用标签的标注截图
-o <path> --output                标注截图的输出路径（默认：/tmp/browse-annotated.png）
-C        --cursor-interactive    光标交互元素（@c 引用 — 带指针、onclick 的 div）
```

所有标志可自由组合。`-o` 仅在同时使用 `-a` 时生效。
示例：`$B snapshot -i -a -C -o /tmp/annotated.png`

**引用编号：** @e 引用按树顺序依次分配（@e1、@e2、...）。
来自 `-C` 的 @c 引用单独编号（@c1、@c2、...）。

快照后，在任何命令中使用 @refs 作为选择器：
```bash
$B click @e3       $B fill @e4 "value"     $B hover @e1
$B html @e2        $B css @e5 "color"      $B attrs @e6
$B click @c1       # 光标交互引用（来自 -C）
```

**输出格式：** 带 @ref ID 的缩进可访问性树，每行一个元素。
```
  @e1 [heading] "Welcome" [level=1]
  @e2 [textbox] "Email"
  @e3 [button] "Submit"
```

导航时引用失效 — `goto` 后再次运行 `snapshot`。

## 完整命令列表

### 导航
| 命令 | 描述 |
|---------|-------------|
| `back` | 历史记录后退 |
| `forward` | 历史记录前进 |
| `goto <url>` | 导航到 URL |
| `reload` | 重新加载页面 |
| `url` | 打印当前 URL |

### 读取
| 命令 | 描述 |
|---------|-------------|
| `accessibility` | 完整 ARIA 树 |
| `forms` | 表单字段（JSON 格式） |
| `html [selector]` | 选择器的 innerHTML（未找到则抛出），或无选择器时为完整页面 HTML |
| `links` | 所有链接，格式为"文本 → href" |
| `text` | 清理后的页面文本 |

### 交互
| 命令 | 描述 |
|---------|-------------|
| `click <sel>` | 点击元素 |
| `cookie <name>=<value>` | 在当前页面域设置 Cookie |
| `cookie-import <json>` | 从 JSON 文件导入 Cookie |
| `cookie-import-browser [browser] [--domain d]` | 从 Comet、Chrome、Arc、Brave 或 Edge 导入 Cookie（打开选择器，或使用 --domain 直接导入） |
| `dialog-accept [text]` | 自动接受下一个 alert/confirm/prompt。可选文本作为提示词响应发送 |
| `dialog-dismiss` | 自动关闭下一个对话框 |
| `fill <sel> <val>` | 填充输入框 |
| `header <name>:<value>` | 设置自定义请求头（冒号分隔，敏感值自动脱敏） |
| `hover <sel>` | 悬停元素 |
| `press <key>` | 按键 — Enter、Tab、Escape、ArrowUp/Down/Left/Right、Backspace、Delete、Home、End、PageUp、PageDown，或修饰键如 Shift+Enter |
| `scroll [sel]` | 将元素滚动到视图中，或无选择器时滚动到页面底部 |
| `select <sel> <val>` | 通过值、标签或可见文本选择下拉选项 |
| `type <text>` | 输入到聚焦元素 |
| `upload <sel> <file> [file2...]` | 上传文件 |
| `useragent <string>` | 设置用户代理 |
| `viewport <WxH>` | 设置视口大小 |
| `wait <sel|--networkidle|--load>` | 等待元素、网络空闲或页面加载（超时：15 秒） |

### 检查
| 命令 | 描述 |
|---------|-------------|
| `attrs <sel|@ref>` | 元素属性（JSON 格式） |
| `console [--clear|--errors]` | 控制台消息（--errors 过滤为错误/警告） |
| `cookies` | 所有 Cookie（JSON 格式） |
| `css <sel> <prop>` | 计算的 CSS 值 |
| `dialog [--clear]` | 对话框消息 |
| `eval <file>` | 从文件运行 JavaScript 并返回字符串结果（路径必须在 /tmp 或 cwd 下） |
| `is <prop> <sel>` | 状态检查（visible/hidden/enabled/disabled/checked/editable/focused） |
| `js <expr>` | 运行 JavaScript 表达式并返回字符串结果 |
| `network [--clear]` | 网络请求 |
| `perf` | 页面加载时间 |
| `storage [set k v]` | 读取所有 localStorage + sessionStorage（JSON 格式），或设置 <key> <value> 写入 localStorage |

### 可视化
| 命令 | 描述 |
|---------|-------------|
| `diff <url1> <url2>` | 页面间文本差异 |
| `pdf [path]` | 保存为 PDF |
| `responsive [prefix]` | 在移动端（375x812）、平板（768x1024）、桌面（1280x720）截图。保存为 {prefix}-mobile.png 等 |
| `screenshot [path]` | 保存截图 |

### 快照
| 命令 | 描述 |
|---------|-------------|
| `snapshot [flags]` | 带 @e 引用的可访问性树，用于元素选择。标志：-i 仅交互、-c 紧凑、-d N 深度限制、-s sel 范围、-D 与上一差异、-a 标注截图、-o 路径输出、-C 光标交互 @c 引用 |

### 元命令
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
