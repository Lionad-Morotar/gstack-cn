# TODO — gstack 路线图

## 第 1 阶段：基础 (v0.2.0)
  - [x] 重命名为 gstack
  - [x] 重构为 monorepo 布局
  - [x] skill 符号链接的设置脚本
  - [x] 带有基于引用的元素选择的 snapshot 命令
  - [x] 快照测试

## 第 2 阶段：增强浏览器 (v0.2.0) ✅
  - [x] 带注释的截图（--annotate 标志，截图上叠加引用标签）
  - [x] 快照差异对比（--diff 标志，与上一个快照的统一差异）
  - [x] 对话框处理（自动接受/关闭、对话框缓冲区，防止浏览器锁定）
  - [x] 文件上传（upload <sel> <files>）
  - [x] 光标交互式元素（-C 标志，cursor:pointer/onclick/tabindex 扫描）
  - [x] 元素状态检查（is visible/hidden/enabled/disabled/checked/editable/focused）
  - [x] CircularBuffer — 用于 console/network/dialog 的 O(1) 环形缓冲区（之前是 O(n) 的 array+shift）
  - [x] 使用 Bun.write() 的异步缓冲区刷新（之前是 appendFileSync）
  - [x] 使用 page.evaluate('1') + 2s 超时的健康检查
  - [x] Playwright 错误包装 — 为 AI 智能体提供可操作的消息
  - [x] 修复 useragent — 上下文重建保留 Cookie/存储/URL
  - [x] DRY：getCleanText 已导出，链中的命令集已更新
  - [x] 148 个集成测试（之前约 63 个）

## 第 3 阶段：QA 测试智能体 (v0.3.0)
  - [x] `/qa` SKILL.md — 6 阶段工作流：初始化 → 认证 → 定位 → 探索 → 记录 → 总结
  - [x] 问题分类法参考（7 个类别：视觉、功能、UX、内容、性能、控制台、可访问性）
  - [x] 严重程度分类（critical/high/medium/low）
  - [x] 每页探索清单
  - [x] 报告模板（带有每个问题证据的结构化 markdown）
  - [x] 复现优先的理念：每个问题在继续之前都获得证据
  - [x] 两个证据层级：交互式错误（多步骤截图）、静态错误（单个带注释的截图）
  - [x] 关键指导：每会话 5-10 个记录良好的问题，深度优先于广度，增量写入
  - [x] 三种模式：full（系统性）、quick（30 秒冒烟测试）、regression（与基线比较）
  - [x] 框架检测指导（Next.js、Rails、WordPress、SPA）
  - [x] 健康评分标准（7 个类别，加权平均）
  - [x] `wait --networkidle` / `wait --load` / `wait --domcontentloaded`
  - [x] `console --errors`（仅筛选错误/警告）
  - [x] `cookie-import <json-file>`（带有自动填充域的批量 Cookie 导入）
  - [x] `browse/bin/find-browse`（跨 skill 的 DRY 二进制发现）
  - [ ] 视频录制（推迟到第 5 阶段 — recreateContext 破坏页面状态）

## 第 3.5 阶段：浏览器 Cookie 导入 (v0.3.x)
  - [x] `cookie-import-browser` 命令（Chromium Cookie 数据库解密）
  - [x] Cookie 选择器 Web UI（从 browse 服务器提供）
  - [x] `/setup-browser-cookies` skill
  - [x] 带有加密 Cookie 夹具的单元测试（18 个测试）
  - [x] 浏览器注册表（Comet、Chrome、Arc、Brave、Edge）

## 第 3.6 阶段：视觉 PR 注释 + S3 上传
  - [ ] `/setup-gstack-upload` skill（配置用于图像托管的 S3 存储桶）
  - [ ] `browse/bin/gstack-upload` 帮助程序（上传文件到 S3，返回公共 URL）
  - [ ] `/ship` 第 7.5 步：PR 正文中带有截图的视觉验证
  - [ ] `/review` 第 4.5 步：PR 中带有带注释截图的视觉审查
  - [ ] WebM → GIF 转换（ffmpeg）用于 PR 中的视频证据
  - [ ] 视觉 PR 注释的 README 文档

## 第 4 阶段：Skill + 浏览器集成
  - [ ] ship + browse：部署后验证
    - 推送后浏览暂存/预览 URL
    - 截图关键页面
    - 检查控制台是否有 JS 错误
    - 通过快照差异比较暂存与生产
    - 在 PR 正文中包含验证截图
    - 如果发现严重错误则停止
  - [ ] review + browse：视觉差异审查
    - 浏览 PR 的预览部署
    - 更改页面的带注释截图
    - 与生产进行视觉比较
    - 检查响应式布局（移动/平板/桌面）
    - 验证可访问性树没有回归
  - [ ] deploy-verify skill：轻量级部署后冒烟测试
    - 命中关键 URL，验证 200 状态码
    - 截图关键页面
    - 控制台错误检查
    - 与基线快照比较
    - 带证据的通过/失败

## 第 5 阶段：状态与会话
  - [ ] 将 server.ts 打包到编译的二进制文件中（完全消除 resolveServerScript() 回退链）（P2，M）
  - [ ] v20 加密格式支持（AES-256-GCM）— 未来的 Chromium 版本可能会从 v10 更改
  - [ ] 会话（具有单独 Cookie/存储/历史记录的隔离浏览器实例）
  - [ ] 状态持久化（将 Cookie + localStorage 保存/加载到 JSON 文件）
  - [ ] 身份验证保险库（加密凭据存储，按名称引用，LLM 永远看不到密码）
  - [ ] 视频录制（录制开始/停止 — 需要会话以获得干净的上下文生命周期）
  - [ ] retro + browse：部署健康跟踪
    - 截图生产状态
    - 检查性能指标（页面加载时间）
    - 统计关键页面上的控制台错误
    - 跟踪回顾窗口内的趋势

## 第 6 阶段：高级浏览器
  - [ ] Iframe 支持（frame <sel>、frame main）
  - [ ] 语义定位器（通过角色/标签/文本/占位符/testid 查找并执行操作）
  - [ ] 设备模拟预设（设置设备 "iPhone 16 Pro"）
  - [ ] 网络模拟/路由（拦截、阻止、模拟请求）
  - [ ] 下载处理（带路径控制的点击下载）
  - [ ] 内容安全（--max-output 截断、--allowed-domains）
  - [ ] 流式传输（用于配对浏览的 WebSocket 实时预览）
  - [ ] CDP 模式（连接到已在运行的 Chrome/Electron 应用）

## 未来想法
  - [ ] Linux/Windows Cookie 解密（GNOME Keyring / kwallet / DPAPI）
  - [ ] QA 运行中的趋势跟踪 — 随时间比较 baseline.json，检测回归（P2，S）
  - [ ] CI/CD 集成 — `/qa` 作为 GitHub Action 步骤，如果健康评分下降则使 PR 失败（P2，M）
  - [ ] 可访问性审计模式 — `--a11y` 标志用于专注的可访问性测试（P3，S）
  - [ ] Greptile 训练反馈循环 — 向 Greptile 团队导出抑制模式以改进模型（P3，S）
  - [ ] E2E 测试成本跟踪 — 跟踪累积 API 支出，如果超过阈值则警告（P3，S）
  - [ ] E2E 模型固定 — 将 E2E 测试固定到 claude-sonnet-4-6 以提高成本效率，为不稳定的 LLM 添加 retry:2（P2，XS）

## 想法与备注
  - 浏览器是神经系统 — 每个 skill 都应该能够查看、交互和验证 Web
  - Skills 是产品；浏览器使它们成为可能
  - 一个仓库，一次安装，整个 AI 工程工作流
  - Bun 编译的二进制文件在此用例中与 Rust CLI 性能匹配（瓶颈是 Chromium，而不是 CLI 解析）
  - 可访问性树快照使用约 200-400 个 token，而完整 DOM 使用约 3000-5000 个 token — 对 AI 上下文效率至关重要
  - 引用的定位器映射方法：在 BrowserManager 上存储 Map<string, Locator>，无 DOM 突变，无 CSP 问题
  - 快照范围限定（-i、-c、-d、-s 标志）对大页面的性能至关重要
  - 所有新命令都遵循现有模式：添加到命令集、添加 switch case、返回字符串
