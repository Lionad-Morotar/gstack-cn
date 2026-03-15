/**
 * browse CLI + 服务器的共享配置。
 *
 * 解析顺序：
 *   1. BROWSE_STATE_FILE 环境变量 → 从父目录派生 stateDir
 *   2. git rev-parse --show-toplevel → projectDir/.gstack/
 *   3. process.cwd() 后备（非 git 环境）
 *
 * CLI 计算配置并将 BROWSE_STATE_FILE 传递给
 * 生成的服务器。服务器从该环境变量派生所有路径。
 */

import * as fs from 'fs';
import * as path from 'path';

export interface BrowseConfig {
  projectDir: string;
  stateDir: string;
  stateFile: string;
  consoleLog: string;
  networkLog: string;
  dialogLog: string;
}

/**
 * 检测 git 仓库根目录，若不在仓库中或 git 不可用则返回 null。
 */
export function getGitRoot(): string | null {
  try {
    const proc = Bun.spawnSync(['git', 'rev-parse', '--show-toplevel'], {
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: 2_000, // 如果 .git 损坏，不要挂起
    });
    if (proc.exitCode !== 0) return null;
    return proc.stdout.toString().trim() || null;
  } catch {
    return null;
  }
}

/**
 * 解析所有 browse 配置路径。
 *
 * 如果设置了 BROWSE_STATE_FILE（例如由 CLI 在生成服务器时设置，
 * 或由测试为隔离设置），则从该文件派生所有路径。否则，
 * 通过 git 或当前工作目录检测项目根目录。
 */
export function resolveConfig(
  env: Record<string, string | undefined> = process.env,
): BrowseConfig {
  let stateFile: string;
  let stateDir: string;
  let projectDir: string;

  if (env.BROWSE_STATE_FILE) {
    stateFile = env.BROWSE_STATE_FILE;
    stateDir = path.dirname(stateFile);
    projectDir = path.dirname(stateDir); // .gstack/ 的父目录
  } else {
    projectDir = getGitRoot() || process.cwd();
    stateDir = path.join(projectDir, '.gstack');
    stateFile = path.join(stateDir, 'browse.json');
  }

  return {
    projectDir,
    stateDir,
    stateFile,
    consoleLog: path.join(stateDir, 'browse-console.log'),
    networkLog: path.join(stateDir, 'browse-network.log'),
    dialogLog: path.join(stateDir, 'browse-dialog.log'),
  };
}

/**
 * 创建 .gstack/ 状态目录（如果不存在）。
 * 权限错误时抛出清晰的消息。
 */
export function ensureStateDir(config: BrowseConfig): void {
  try {
    fs.mkdirSync(config.stateDir, { recursive: true });
  } catch (err: any) {
    if (err.code === 'EACCES') {
      throw new Error(`无法创建状态目录 ${config.stateDir}：权限被拒绝`);
    }
    if (err.code === 'ENOTDIR') {
      throw new Error(`无法创建状态目录 ${config.stateDir}：该路径上存在一个文件`);
    }
    throw err;
  }
}

/**
 * 从 browse/dist/.version 读取二进制版本（git SHA）。
 * 如果文件不存在或无法读取，则返回 null。
 */
export function readVersionHash(execPath: string = process.execPath): string | null {
  try {
    const versionFile = path.resolve(path.dirname(execPath), '.version');
    return fs.readFileSync(versionFile, 'utf-8').trim() || null;
  } catch {
    return null;
  }
}
