---
name: gstack-upgrade
version: 1.0.0
description: |
  升级 gstack 到最新版本。检测全局安装 vs  vendored 安装，
  执行升级，并展示新增内容。
allowed-tools:
  - Bash
  - Read
  - AskUserQuestion
---

# /gstack-upgrade

将 gstack 升级到最新版本并展示新增内容。

## 内联升级流程

当所有 skill 前置程序检测到 `UPGRADE_AVAILABLE` 时，会引用此部分。

### 步骤 1：询问用户

使用 AskUserQuestion：
- 问题："gstack **v{new}** 可用（当前版本为 v{old}）。立即升级吗？大约需要 10 秒。"
- 选项：["是，立即升级", "稍后（明天再问）"]

**如果选择"稍后"**：运行 `touch ~/.gstack/last-update-check` 重置 24 小时计时器，并继续当前 skill。不要再提及升级。

### 步骤 2：检测安装类型

```bash
if [ -d "$HOME/.claude/skills/gstack/.git" ]; then
  INSTALL_TYPE="global-git"
  INSTALL_DIR="$HOME/.claude/skills/gstack"
elif [ -d ".claude/skills/gstack/.git" ]; then
  INSTALL_TYPE="local-git"
  INSTALL_DIR=".claude/skills/gstack"
elif [ -d ".claude/skills/gstack" ]; then
  INSTALL_TYPE="vendored"
  INSTALL_DIR=".claude/skills/gstack"
elif [ -d "$HOME/.claude/skills/gstack" ]; then
  INSTALL_TYPE="vendored-global"
  INSTALL_DIR="$HOME/.claude/skills/gstack"
else
  echo "ERROR: gstack not found"
  exit 1
fi
echo "Install type: $INSTALL_TYPE at $INSTALL_DIR"
```

### 步骤 3：保存旧版本

```bash
OLD_VERSION=$(cat "$INSTALL_DIR/VERSION" 2>/dev/null || echo "unknown")
```

### 步骤 4：升级

**对于 git 安装**（global-git、local-git）：
```bash
cd "$INSTALL_DIR"
STASH_OUTPUT=$(git stash 2>&1)
git fetch origin
git reset --hard origin/main
./setup
```
如果 `$STASH_OUTPUT` 包含 "Saved working directory"，提醒用户："注意：本地更改已被暂存。在 skill 目录中运行 `git stash pop` 来恢复它们。"

**对于 vendored 安装**（vendored、vendored-global）：
```bash
PARENT=$(dirname "$INSTALL_DIR")
TMP_DIR=$(mktemp -d)
git clone --depth 1 https://github.com/garrytan/gstack.git "$TMP_DIR/gstack"
mv "$INSTALL_DIR" "$INSTALL_DIR.bak"
mv "$TMP_DIR/gstack" "$INSTALL_DIR"
cd "$INSTALL_DIR" && ./setup
rm -rf "$INSTALL_DIR.bak" "$TMP_DIR"
```

### 步骤 5：写入标记 + 清除缓存

```bash
mkdir -p ~/.gstack
echo "$OLD_VERSION" > ~/.gstack/just-upgraded-from
rm -f ~/.gstack/last-update-check
```

### 步骤 6：展示新增内容

读取 `$INSTALL_DIR/CHANGELOG.md`。查找旧版本与新版本之间的所有版本条目。按主题分组总结为 5-7 个要点。不要过于繁杂——专注于面向用户的更改。跳过内部重构，除非它们很重要。

格式：
```
gstack v{new} — 已从 v{old} 升级！

新增内容：
- [要点 1]
- [要点 2]
- ...

愉快开发！
```

### 步骤 7：继续

展示完新增内容后，继续用户最初调用的任何 skill。升级已完成——无需进一步操作。

---

## 独立使用

当直接作为 `/gstack-upgrade` 调用（而不是从前置程序调用）时，请遵循上述步骤 2-6。如果已经是最新版本，告诉用户："你已经在最新版本上了（v{version}）。"
