/**
 * gstack CLI — 与持久化服务器通信的轻量级包装器
 *
 * 流程:
 *   1. 读取 .gstack/browse.json 获取端口和令牌
 *   2. 如果缺失或 PID 过期 → 在后台启动服务器
 *   3. 健康检查 + 版本不匹配检测
 *   4. 通过 HTTP POST 发送命令
 *   5. 将响应打印到 stdout（错误则打印到 stderr）
 */

import * as fs from 'fs';
import * as path from 'path';
import { resolveConfig, ensureStateDir, readVersionHash } from './config';

const config = resolveConfig();
const MAX_START_WAIT = 8000; // 启动超时 8 秒

export function resolveServerScript(
  env: Record<string, string | undefined> = process.env,
  metaDir: string = import.meta.dir,
  execPath: string = process.execPath
): string {
  if (env.BROWSE_SERVER_SCRIPT) {
    return env.BROWSE_SERVER_SCRIPT;
  }

  // 开发模式：cli.ts 直接从 browse/src 运行
  if (metaDir.startsWith('/') && !metaDir.includes('$bunfs')) {
    const direct = path.resolve(metaDir, 'server.ts');
    if (fs.existsSync(direct)) {
      return direct;
    }
  }

  // 编译后的二进制文件：从 browse/dist/browse 推导源代码树
  if (execPath) {
    const adjacent = path.resolve(path.dirname(execPath), '..', 'src', 'server.ts');
    if (fs.existsSync(adjacent)) {
      return adjacent;
    }
  }

  throw new Error(
    '无法找到 server.ts。请设置 BROWSE_SERVER_SCRIPT 环境变量或从 browse 源代码树中运行。'
  );
}

const SERVER_SCRIPT = resolveServerScript();

interface ServerState {
  pid: number;
  port: number;
  token: string;
  startedAt: string;
  serverPath: string;
  binaryVersion?: string;
}

// ─── 状态文件 ────────────────────────────────────────────────
function readState(): ServerState | null {
  try {
    const data = fs.readFileSync(config.stateFile, 'utf-8');
    return JSON.parse(data);
  } catch {
    return null;
  }
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// ─── 进程管理 ─────────────────────────────────────────
async function killServer(pid: number): Promise<void> {
  if (!isProcessAlive(pid)) return;

  try { process.kill(pid, 'SIGTERM'); } catch { return; }

  // 最多等待 2 秒以实现优雅关闭
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline && isProcessAlive(pid)) {
    await Bun.sleep(100);
  }

  // 如果仍在运行则强制终止
  if (isProcessAlive(pid)) {
    try { process.kill(pid, 'SIGKILL'); } catch {}
  }
}

/**
 * 清理项目本地状态之前遗留的 /tmp/browse-server*.json 文件。
 * 在发送信号前验证 PID 所有权。
 */
function cleanupLegacyState(): void {
  try {
    const files = fs.readdirSync('/tmp').filter(f => f.startsWith('browse-server') && f.endsWith('.json'));
    for (const file of files) {
      const fullPath = `/tmp/${file}`;
      try {
        const data = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
        if (data.pid && isProcessAlive(data.pid)) {
          // 在终止前验证这确实是 browse 服务器
          const check = Bun.spawnSync(['ps', '-p', String(data.pid), '-o', 'command='], {
            stdout: 'pipe', stderr: 'pipe', timeout: 2000,
          });
          const cmd = check.stdout.toString().trim();
          if (cmd.includes('bun') || cmd.includes('server.ts')) {
            try { process.kill(data.pid, 'SIGTERM'); } catch {}
          }
        }
        fs.unlinkSync(fullPath);
      } catch {
        // 尽力而为 — 跳过无法解析或清理的文件
      }
    }
    // 也清理遗留的日志文件
    const logFiles = fs.readdirSync('/tmp').filter(f =>
      f.startsWith('browse-console') || f.startsWith('browse-network') || f.startsWith('browse-dialog')
    );
    for (const file of logFiles) {
      try { fs.unlinkSync(`/tmp/${file}`); } catch {}
    }
  } catch {
    // /tmp 读取失败 — 跳过遗留清理
  }
}

// ─── 服务器生命周期 ──────────────────────────────────────────
async function startServer(): Promise<ServerState> {
  ensureStateDir(config);

  // 清理过期的状态文件
  try { fs.unlinkSync(config.stateFile); } catch {}

  // 以分离的后台进程启动服务器
  const proc = Bun.spawn(['bun', 'run', SERVER_SCRIPT], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, BROWSE_STATE_FILE: config.stateFile },
  });

  // 不保持 CLI 打开
  proc.unref();

  // 等待状态文件出现
  const start = Date.now();
  while (Date.now() - start < MAX_START_WAIT) {
    const state = readState();
    if (state && isProcessAlive(state.pid)) {
      return state;
    }
    await Bun.sleep(100);
  }

  // 如果到了这里，服务器未能及时启动
  // 尝试读取 stderr 获取错误信息
  const stderr = proc.stderr;
  if (stderr) {
    const reader = stderr.getReader();
    const { value } = await reader.read();
    if (value) {
      const errText = new TextDecoder().decode(value);
      throw new Error(`服务器启动失败:\n${errText}`);
    }
  }
  throw new Error(`服务器未能在 ${MAX_START_WAIT / 1000} 秒内启动`);
}

async function ensureServer(): Promise<ServerState> {
  const state = readState();

  if (state && isProcessAlive(state.pid)) {
    // 检查二进制版本不匹配（更新时自动重启）
    const currentVersion = readVersionHash();
    if (currentVersion && state.binaryVersion && currentVersion !== state.binaryVersion) {
      console.error('[browse] 二进制文件已更新，正在重启服务器...');
      await killServer(state.pid);
      return startServer();
    }

    // 服务器似乎正常运行 — 执行健康检查
    try {
      const resp = await fetch(`http://127.0.0.1:${state.port}/health`, {
        signal: AbortSignal.timeout(2000),
      });
      if (resp.ok) {
        const health = await resp.json() as any;
        if (health.status === 'healthy') {
          return state;
        }
      }
    } catch {
      // 健康检查失败 — 服务器已死或不健康
    }
  }

  // 需要（重新）启动
  console.error('[browse] 正在启动服务器...');
  return startServer();
}

// ─── 命令分发 ──────────────────────────────────────────
async function sendCommand(state: ServerState, command: string, args: string[], retries = 0): Promise<void> {
  const body = JSON.stringify({ command, args });

  try {
    const resp = await fetch(`http://127.0.0.1:${state.port}/command`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${state.token}`,
      },
      body,
      signal: AbortSignal.timeout(30000),
    });

    if (resp.status === 401) {
      // 令牌不匹配 — 服务器可能已重启
      console.error('[browse] 身份验证失败 — 服务器可能已重启。正在重试...');
      const newState = readState();
      if (newState && newState.token !== state.token) {
        return sendCommand(newState, command, args);
      }
      throw new Error('身份验证失败');
    }

    const text = await resp.text();

    if (resp.ok) {
      process.stdout.write(text);
      if (!text.endsWith('\n')) process.stdout.write('\n');
    } else {
      // 尝试解析为 JSON 错误
      try {
        const err = JSON.parse(text);
        console.error(err.error || text);
        if (err.hint) console.error(err.hint);
      } catch {
        console.error(text);
      }
      process.exit(1);
    }
  } catch (err: any) {
    if (err.name === 'AbortError') {
      console.error('[browse] 命令在 30 秒后超时');
      process.exit(1);
    }
    // 连接错误 — 服务器可能已崩溃
    if (err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET' || err.message?.includes('fetch failed')) {
      if (retries >= 1) throw new Error('[browse] 服务器连续崩溃两次 — 正在中止');
      console.error('[browse] 服务器连接已丢失。正在重启...');
      const newState = await startServer();
      return sendCommand(newState, command, args, retries + 1);
    }
    throw err;
  }
}

// ─── 主程序 ──────────────────────────────────────────────────────
async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    console.log(`gstack browse — 面向 AI 编程智能体的快速无头浏览器

用法：browse <command> [args...]

导航：goto <url> | back | forward | reload | url
内容：text | html [sel] | links | forms | accessibility
交互：click <sel> | fill <sel> <val> | select <sel> <val>
      hover <sel> | type <text> | press <key>
      scroll [sel] | wait <sel|--networkidle|--load> | viewport <WxH>
      upload <sel> <file1> [file2...]
      cookie-import <json-file>
      cookie-import-browser [browser] [--domain <d>]
检查：js <expr> | eval <file> | css <sel> <prop> | attrs <sel>
      console [--clear|--errors] | network [--clear] | dialog [--clear]
      cookies | storage [set <k> <v>] | perf
      is <prop> <sel> (visible|hidden|enabled|disabled|checked|editable|focused)
视觉：screenshot [path] | pdf [path] | responsive [prefix]
快照：snapshot [-i] [-c] [-d N] [-s sel] [-D] [-a] [-o path] [-C]
      -D/--diff：与上一个快照对比
      -a/--annotate：带引用标签的带注释截图
      -C/--cursor-interactive：查找非 ARIA 可点击元素
对比：diff <url1> <url2>
多步：chain（从 stdin 读取 JSON）
标签页：tabs | tab <id> | newtab [url] | closetab [id]
服务器：status | cookie <n>=<v> | header <n>:<v>
      useragent <str> | stop | restart
对话框：dialog-accept [text] | dialog-dismiss

引用：在 'snapshot' 之后，使用 @e1, @e2... 作为选择器：
      click @e3 | fill @e4 "value" | hover @e1
      来自 -C 的 @c 引用：click @c1`);
    process.exit(0);
  }

  // 一次性清理遗留的 /tmp 状态文件
  cleanupLegacyState();

  const command = args[0];
  const commandArgs = args.slice(1);

  // 特殊情况：chain 从 stdin 读取
  if (command === 'chain' && commandArgs.length === 0) {
    const stdin = await Bun.stdin.text();
    commandArgs.push(stdin.trim());
  }

  const state = await ensureServer();
  await sendCommand(state, command, commandArgs);
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(`[browse] ${err.message}`);
    process.exit(1);
  });
}
