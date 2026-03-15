/**
 * 浏览器生命周期管理器
 *
 * Chromium 崩溃处理：
 *   browser.on('disconnected') → 记录错误 → process.exit(1)
 *   CLI 检测到服务器已死 → 下次命令执行时自动重启
 *   我们不尝试自我修复——不要隐藏失败。
 *
 * 对话框处理：
 *   page.on('dialog') → 默认自动接受 → 存储在对话框缓冲区中
 *   防止浏览器因 alert/confirm/prompt 而锁定
 *
 * 上下文重建（用户代理）：
 *   recreateContext() 保存 cookie/存储/URL，创建新上下文，
 *   恢复状态。任何失败时回退到干净状态。
 */

import { chromium, type Browser, type BrowserContext, type Page, type Locator } from 'playwright';
import { addConsoleEntry, addNetworkEntry, addDialogEntry, networkBuffer, type DialogEntry } from './buffers';

export class BrowserManager {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private pages: Map<number, Page> = new Map();
  private activeTabId: number = 0;
  private nextTabId: number = 1;
  private extraHeaders: Record<string, string> = {};
  private customUserAgent: string | null = null;

  /** 服务器端口——服务器启动后设置，供 cookie-import-browser 命令使用 */
  public serverPort: number = 0;

  // ─── 引用映射（快照 → @e1, @e2, @c1, @c2, ...）─────────
  private refMap: Map<string, Locator> = new Map();

  // ─── 快照比较 ────────────────────────────────────────────
  // 导航时不清除——它是用于比较的文本基准
  private lastSnapshot: string | null = null;

  // ─── 对话框处理 ─────────────────────────────────────────
  private dialogAutoAccept: boolean = true;
  private dialogPromptText: string | null = null;

  async launch() {
    this.browser = await chromium.launch({ headless: true });

    // Chromium 崩溃 → 退出并显示清晰消息
    this.browser.on('disconnected', () => {
      console.error('[browse] 致命错误：Chromium 进程崩溃或被终止。服务器正在退出。');
      console.error('[browse] 控制台/网络日志已刷新到 .gstack/browse-*.log');
      process.exit(1);
    });

    const contextOptions: any = {
      viewport: { width: 1280, height: 720 },
    };
    if (this.customUserAgent) {
      contextOptions.userAgent = this.customUserAgent;
    }
    this.context = await this.browser.newContext(contextOptions);

    if (Object.keys(this.extraHeaders).length > 0) {
      await this.context.setExtraHTTPHeaders(this.extraHeaders);
    }

    // 创建第一个标签页
    await this.newTab();
  }

  async close() {
    if (this.browser) {
      // 移除断开连接处理程序以避免在有意关闭时退出
      this.browser.removeAllListeners('disconnected');
      await this.browser.close();
      this.browser = null;
    }
  }

  /** 健康检查——验证 Chromium 已连接且响应正常 */
  async isHealthy(): Promise<boolean> {
    if (!this.browser || !this.browser.isConnected()) return false;
    try {
      const page = this.pages.get(this.activeTabId);
      if (!page) return true; // 已连接但没有页面——仍然健康
      await Promise.race([
        page.evaluate('1'),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000)),
      ]);
      return true;
    } catch {
      return false;
    }
  }

  // ─── 标签页管理 ────────────────────────────────────────────
  async newTab(url?: string): Promise<number> {
    if (!this.context) throw new Error('浏览器未启动');

    const page = await this.context.newPage();
    const id = this.nextTabId++;
    this.pages.set(id, page);
    this.activeTabId = id;

    // 连接控制台/网络/对话框捕获
    this.wirePageEvents(page);

    if (url) {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
    }

    return id;
  }

  async closeTab(id?: number): Promise<void> {
    const tabId = id ?? this.activeTabId;
    const page = this.pages.get(tabId);
    if (!page) throw new Error(`标签页 ${tabId} 未找到`);

    await page.close();
    this.pages.delete(tabId);

    // 如果我们关闭了活动标签页，则切换到另一个标签页
    if (tabId === this.activeTabId) {
      const remaining = [...this.pages.keys()];
      if (remaining.length > 0) {
        this.activeTabId = remaining[remaining.length - 1];
      } else {
        // 没有剩余标签页——创建一个新的空白标签页
        await this.newTab();
      }
    }
  }

  switchTab(id: number): void {
    if (!this.pages.has(id)) throw new Error(`标签页 ${id} 未找到`);
    this.activeTabId = id;
  }

  getTabCount(): number {
    return this.pages.size;
  }

  async getTabListWithTitles(): Promise<Array<{ id: number; url: string; title: string; active: boolean }>> {
    const tabs: Array<{ id: number; url: string; title: string; active: boolean }> = [];
    for (const [id, page] of this.pages) {
      tabs.push({
        id,
        url: page.url(),
        title: await page.title().catch(() => ''),
        active: id === this.activeTabId,
      });
    }
    return tabs;
  }

  // ─── 页面访问 ──────────────────────────────────────────────
  getPage(): Page {
    const page = this.pages.get(this.activeTabId);
    if (!page) throw new Error('没有活动页面。请先使用 "browse goto <url>"。');
    return page;
  }

  getCurrentUrl(): string {
    try {
      return this.getPage().url();
    } catch {
      return 'about:blank';
    }
  }

  // ─── 引用映射 ─────────────────────────────────────────────
  setRefMap(refs: Map<string, Locator>) {
    this.refMap = refs;
  }

  clearRefs() {
    this.refMap.clear();
  }

  /**
   * 解析可能是 @ref 的选择器（例如 "@e3"、"@c1"）或 CSS 选择器。
   * 为引用返回 { locator }，为 CSS 选择器返回 { selector }。
   */
  resolveRef(selector: string): { locator: Locator } | { selector: string } {
    if (selector.startsWith('@e') || selector.startsWith('@c')) {
      const ref = selector.slice(1); // "e3" 或 "c1"
      const locator = this.refMap.get(ref);
      if (!locator) {
        throw new Error(
          `引用 ${selector} 未找到。页面可能已更改——运行 'snapshot' 获取新引用。`
        );
      }
      return { locator };
    }
    return { selector };
  }

  getRefCount(): number {
    return this.refMap.size;
  }

  // ─── 快照比较 ─────────────────────────────────────────────
  setLastSnapshot(text: string | null) {
    this.lastSnapshot = text;
  }

  getLastSnapshot(): string | null {
    return this.lastSnapshot;
  }

  // ─── 对话框控制 ────────────────────────────────────────────
  setDialogAutoAccept(accept: boolean) {
    this.dialogAutoAccept = accept;
  }

  getDialogAutoAccept(): boolean {
    return this.dialogAutoAccept;
  }

  setDialogPromptText(text: string | null) {
    this.dialogPromptText = text;
  }

  getDialogPromptText(): string | null {
    return this.dialogPromptText;
  }

  // ─── 视口 ─────────────────────────────────────────────────
  async setViewport(width: number, height: number) {
    await this.getPage().setViewportSize({ width, height });
  }

  // ─── 额外请求头 ────────────────────────────────────────────
  async setExtraHeader(name: string, value: string) {
    this.extraHeaders[name] = value;
    if (this.context) {
      await this.context.setExtraHTTPHeaders(this.extraHeaders);
    }
  }

  // ─── 用户代理 ──────────────────────────────────────────────
  setUserAgent(ua: string) {
    this.customUserAgent = ua;
  }

  getUserAgent(): string | null {
    return this.customUserAgent;
  }

  /**
   * 重新创建浏览器上下文以应用用户代理更改。
   * 保存并恢复 cookie、localStorage、sessionStorage 和打开的页面。
   * 任何失败时回退到干净状态。
   */
  async recreateContext(): Promise<string | null> {
    if (!this.browser || !this.context) {
      throw new Error('浏览器未启动');
    }

    try {
      // 1. 从当前上下文保存状态
      const savedCookies = await this.context.cookies();
      const savedPages: Array<{ url: string; isActive: boolean; storage: any }> = [];

      for (const [id, page] of this.pages) {
        const url = page.url();
        let storage = null;
        try {
          storage = await page.evaluate(() => ({
            localStorage: { ...localStorage },
            sessionStorage: { ...sessionStorage },
          }));
        } catch {}
        savedPages.push({
          url: url === 'about:blank' ? '' : url,
          isActive: id === this.activeTabId,
          storage,
        });
      }

      // 2. 关闭旧页面和上下文
      for (const page of this.pages.values()) {
        await page.close().catch(() => {});
      }
      this.pages.clear();
      await this.context.close().catch(() => {});

      // 3. 使用更新后的设置创建新上下文
      const contextOptions: any = {
        viewport: { width: 1280, height: 720 },
      };
      if (this.customUserAgent) {
        contextOptions.userAgent = this.customUserAgent;
      }
      this.context = await this.browser.newContext(contextOptions);

      if (Object.keys(this.extraHeaders).length > 0) {
        await this.context.setExtraHTTPHeaders(this.extraHeaders);
      }

      // 4. 恢复 cookie
      if (savedCookies.length > 0) {
        await this.context.addCookies(savedCookies);
      }

      // 5. 重新创建页面
      let activeId: number | null = null;
      for (const saved of savedPages) {
        const page = await this.context.newPage();
        const id = this.nextTabId++;
        this.pages.set(id, page);
        this.wirePageEvents(page);

        if (saved.url) {
          await page.goto(saved.url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
        }

        // 6. 恢复存储
        if (saved.storage) {
          try {
            await page.evaluate((s: any) => {
              if (s.localStorage) {
                for (const [k, v] of Object.entries(s.localStorage)) {
                  localStorage.setItem(k, v as string);
                }
              }
              if (s.sessionStorage) {
                for (const [k, v] of Object.entries(s.sessionStorage)) {
                  sessionStorage.setItem(k, v as string);
                }
              }
            }, saved.storage);
          } catch {}
        }

        if (saved.isActive) activeId = id;
      }

      // 如果没有保存页面，创建一个空白页面
      if (this.pages.size === 0) {
        await this.newTab();
      } else {
        this.activeTabId = activeId ?? [...this.pages.keys()][0];
      }

      // 清除引用——页面是新的，定位器已过时
      this.clearRefs();

      return null; // 成功
    } catch (err: any) {
      // 回退：创建一个干净的上下文 + 空白标签页
      try {
        this.pages.clear();
        if (this.context) await this.context.close().catch(() => {});

        const contextOptions: any = {
          viewport: { width: 1280, height: 720 },
        };
        if (this.customUserAgent) {
          contextOptions.userAgent = this.customUserAgent;
        }
        this.context = await this.browser!.newContext(contextOptions);
        await this.newTab();
        this.clearRefs();
      } catch {
        // 即使回退失败，我们也有麻烦了——但浏览器还活着
      }
      return `上下文重建失败：${err.message}。浏览器已重置为空白标签页。`;
    }
  }

  // ─── 控制台/网络/对话框/引用连接 ───────────────────────────
  private wirePageEvents(page: Page) {
    // 导航时清除引用映射——页面更改后引用指向过时元素
    // （lastSnapshot 不清除——它是用于比较的文本基准）
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) {
        this.clearRefs();
      }
    });

    // ─── 对话框自动处理（防止浏览器锁定）───────────────
    page.on('dialog', async (dialog) => {
      const entry: DialogEntry = {
        timestamp: Date.now(),
        type: dialog.type(),
        message: dialog.message(),
        defaultValue: dialog.defaultValue() || undefined,
        action: this.dialogAutoAccept ? 'accepted' : 'dismissed',
        response: this.dialogAutoAccept ? (this.dialogPromptText ?? undefined) : undefined,
      };
      addDialogEntry(entry);

      try {
        if (this.dialogAutoAccept) {
          await dialog.accept(this.dialogPromptText ?? undefined);
        } else {
          await dialog.dismiss();
        }
      } catch {
        // 对话框可能已被导航关闭——忽略
      }
    });

    page.on('console', (msg) => {
      addConsoleEntry({
        timestamp: Date.now(),
        level: msg.type(),
        text: msg.text(),
      });
    });

    page.on('request', (req) => {
      addNetworkEntry({
        timestamp: Date.now(),
        method: req.method(),
        url: req.url(),
      });
    });

    page.on('response', (res) => {
      // 找到匹配的请求条目并更新它（向后扫描）
      const url = res.url();
      const status = res.status();
      for (let i = networkBuffer.length - 1; i >= 0; i--) {
        const entry = networkBuffer.get(i);
        if (entry && entry.url === url && !entry.status) {
          networkBuffer.set(i, { ...entry, status, duration: Date.now() - entry.timestamp });
          break;
        }
      }
    });

    // 通过响应完成捕获响应大小
    page.on('requestfinished', async (req) => {
      try {
        const res = await req.response();
        if (res) {
          const url = req.url();
          const body = await res.body().catch(() => null);
          const size = body ? body.length : 0;
          for (let i = networkBuffer.length - 1; i >= 0; i--) {
            const entry = networkBuffer.get(i);
            if (entry && entry.url === url && !entry.size) {
              networkBuffer.set(i, { ...entry, size });
              break;
            }
          }
        }
      } catch {}
    });
  }
}
