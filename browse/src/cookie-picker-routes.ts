/**
 * Cookie 选择器路由处理器 — HTTP + Playwright 粘合层
 *
 * 处理所有 /cookie-picker/* 路由。从 cookie-import-browser.ts（解密）
 * 和 cookie-picker-ui.ts（HTML 生成）导入。
 *
 * 路由（无认证 — 仅本地主机，已接受风险）：
 *   GET  /cookie-picker              → 提供选择器 HTML 页面
 *   GET  /cookie-picker/browsers     → 列出已安装的浏览器
 *   GET  /cookie-picker/domains      → 列出浏览器的域名 + 数量
 *   POST /cookie-picker/import       → 解密 + 导入 cookie 到 Playwright
 *   POST /cookie-picker/remove       → 清除域名的 cookie
 *   GET  /cookie-picker/imported     → 当前已导入的域名 + 数量
 */

import type { BrowserManager } from './browser-manager';
import { findInstalledBrowsers, listDomains, importCookies, CookieImportError, type PlaywrightCookie } from './cookie-import-browser';
import { getCookiePickerHTML } from './cookie-picker-ui';

// ─── 状态 ──────────────────────────────────────────────────────
// 跟踪通过选择器导入的域名。
// /imported 仅返回此 Set 中域名的 cookie。
// /remove 从此 Set 中清除。
const importedDomains = new Set<string>();
const importedCounts = new Map<string, number>();

// ─── JSON 辅助函数 ───────────────────────────────────────────────

function corsOrigin(port: number): string {
  return `http://127.0.0.1:${port}`;
}

function jsonResponse(data: any, opts: { port: number; status?: number }): Response {
  return new Response(JSON.stringify(data), {
    status: opts.status ?? 200,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': corsOrigin(opts.port),
    },
  });
}

function errorResponse(message: string, code: string, opts: { port: number; status?: number; action?: string }): Response {
  return jsonResponse(
    { error: message, code, ...(opts.action ? { action: opts.action } : {}) },
    { port: opts.port, status: opts.status ?? 400 },
  );
}

// ─── 路由处理器 ──────────────────────────────────────────────

export async function handleCookiePickerRoute(
  url: URL,
  req: Request,
  bm: BrowserManager,
): Promise<Response> {
  const pathname = url.pathname;
  const port = parseInt(url.port, 10) || 9400;

  // CORS 预检
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': corsOrigin(port),
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  try {
    // GET /cookie-picker — 提供选择器 UI
    if (pathname === '/cookie-picker' && req.method === 'GET') {
      const html = getCookiePickerHTML(port);
      return new Response(html, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    // GET /cookie-picker/browsers — 列出已安装的浏览器
    if (pathname === '/cookie-picker/browsers' && req.method === 'GET') {
      const browsers = findInstalledBrowsers();
      return jsonResponse({
        browsers: browsers.map(b => ({
          name: b.name,
          aliases: b.aliases,
        })),
      }, { port });
    }

    // GET /cookie-picker/domains?browser=<name> — 列出域名 + 数量
    if (pathname === '/cookie-picker/domains' && req.method === 'GET') {
      const browserName = url.searchParams.get('browser');
      if (!browserName) {
        return errorResponse("缺少 'browser' 参数", 'missing_param', { port });
      }
      const result = listDomains(browserName);
      return jsonResponse({
        browser: result.browser,
        domains: result.domains,
      }, { port });
    }

    // POST /cookie-picker/import — 解密 + 导入到 Playwright 会话
    if (pathname === '/cookie-picker/import' && req.method === 'POST') {
      let body: any;
      try {
        body = await req.json();
      } catch {
        return errorResponse('无效的 JSON 主体', 'bad_request', { port });
      }

      const { browser, domains } = body;
      if (!browser) return errorResponse("缺少 'browser' 字段", 'missing_param', { port });
      if (!domains || !Array.isArray(domains) || domains.length === 0) {
        return errorResponse("缺少或为空的 'domains' 数组", 'missing_param', { port });
      }

      // 从浏览器数据库解密 cookie
      const result = await importCookies(browser, domains);

      if (result.cookies.length === 0) {
        return jsonResponse({
          imported: 0,
          failed: result.failed,
          domainCounts: {},
          message: result.failed > 0
            ? `全部 ${result.failed} 个 cookie 解密失败`
            : '未找到指定域名的 cookie',
        }, { port });
      }

      // 添加到 Playwright 上下文
      const page = bm.getPage();
      await page.context().addCookies(result.cookies);

      // 跟踪导入的内容
      for (const domain of Object.keys(result.domainCounts)) {
        importedDomains.add(domain);
        importedCounts.set(domain, (importedCounts.get(domain) || 0) + result.domainCounts[domain]);
      }

      console.log(`[cookie-picker] 已为 ${Object.keys(result.domainCounts).length} 个域名导入 ${result.count} 个 cookie`);

      return jsonResponse({
        imported: result.count,
        failed: result.failed,
        domainCounts: result.domainCounts,
      }, { port });
    }

    // POST /cookie-picker/remove — 清除域名的 cookie
    if (pathname === '/cookie-picker/remove' && req.method === 'POST') {
      let body: any;
      try {
        body = await req.json();
      } catch {
        return errorResponse('无效的 JSON 主体', 'bad_request', { port });
      }

      const { domains } = body;
      if (!domains || !Array.isArray(domains) || domains.length === 0) {
        return errorResponse("缺少或为空的 'domains' 数组", 'missing_param', { port });
      }

      const page = bm.getPage();
      const context = page.context();
      for (const domain of domains) {
        await context.clearCookies({ domain });
        importedDomains.delete(domain);
        importedCounts.delete(domain);
      }

      console.log(`[cookie-picker] 已移除 ${domains.length} 个域名的 cookie`);

      return jsonResponse({
        removed: domains.length,
        domains,
      }, { port });
    }

    // GET /cookie-picker/imported — 当前已导入的域名 + 数量
    if (pathname === '/cookie-picker/imported' && req.method === 'GET') {
      const entries: Array<{ domain: string; count: number }> = [];
      for (const domain of importedDomains) {
        entries.push({ domain, count: importedCounts.get(domain) || 0 });
      }
      entries.sort((a, b) => b.count - a.count);

      return jsonResponse({
        domains: entries,
        totalDomains: entries.length,
        totalCookies: entries.reduce((sum, e) => sum + e.count, 0),
      }, { port });
    }

    return new Response('未找到', { status: 404 });
  } catch (err: any) {
    if (err instanceof CookieImportError) {
      return errorResponse(err.message, err.code, { port, status: 400, action: err.action });
    }
    console.error(`[cookie-picker] 错误：${err.message}`);
    return errorResponse(err.message || '内部错误', 'internal_error', { port, status: 500 });
  }
}
