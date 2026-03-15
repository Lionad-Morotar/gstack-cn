---
name: setup-browser-cookies
version: 1.0.0
description: |
  将真实浏览器（Comet、Chrome、Arc、Brave、Edge）中的 Cookie 导入到无头浏览会话中。打开交互式选择器 UI，你可以在其中选择要导入的 Cookie 域。在 QA 测试已认证页面之前使用。
allowed-tools:
  - Bash
  - Read
  - AskUserQuestion
---

## 更新检查（先运行）

```bash
_UPD=$(~/.claude/skills/gstack/bin/gstack-update-check 2>/dev/null || .claude/skills/gstack/bin/gstack-update-check 2>/dev/null || true)
[ -n "$_UPD" ] && echo "$_UPD"
```

如果输出显示 `UPGRADE_AVAILABLE <old> <new>`：读取 `~/.claude/skills/gstack/gstack-upgrade/SKILL.md` 并按照"内联升级流程"操作（AskUserQuestion → 同意则升级，不同意则 `touch ~/.gstack/last-update-check`）。如果是 `JUST_UPGRADED <from> <to>`：告诉用户"Running gstack v{to} (just updated!)"并继续。

# 设置浏览器 Cookie

将已登录会话从真实的 Chromium 浏览器导入到无头浏览会话中。

## 工作原理

1. 找到 browse 二进制文件
2. 运行 `cookie-import-browser` 检测已安装的浏览器并打开选择器 UI
3. 用户在浏览器中选择要导入的 Cookie 域
4. Cookie 被解密并加载到 Playwright 会话中

## 步骤

### 1. 找到 browse 二进制文件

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

### 2. 打开 Cookie 选择器

```bash
$B cookie-import-browser
```

这会自动检测已安装的 Chromium 浏览器（Comet、Chrome、Arc、Brave、Edge），并在默认浏览器中打开一个交互式选择器 UI，你可以：
- 在已安装的浏览器之间切换
- 搜索域
- 点击"+"导入某个域的 Cookie
- 点击垃圾桶删除已导入的 Cookie

告诉用户：**"Cookie picker opened — select the domains you want to import in your browser, then tell me when you're done."**

### 3. 直接导入（替代方案）

如果用户直接指定了域（例如，`/setup-browser-cookies github.com`），跳过 UI：

```bash
$B cookie-import-browser comet --domain github.com
```

如果指定了浏览器，请将 `comet` 替换为相应的浏览器。

### 4. 验证

用户确认完成后：

```bash
$B cookies
```

向用户显示已导入 Cookie 的摘要（按域统计）。

## 注意事项

- 每个浏览器的首次导入可能会触发 macOS 钥匙串对话框 — 点击"Allow" / "Always Allow"
- Cookie 选择器与 browse 服务器在同一端口上提供服务（无需额外进程）
- UI 中仅显示域名和 Cookie 数量 — 不暴露 Cookie 值
- browse 会话在命令之间保留 Cookie，因此导入的 Cookie 立即可用
