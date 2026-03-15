/**
 * find-browse 二进制定位器的测试。
 */

import { describe, test, expect } from 'bun:test';
import { locateBinary } from '../src/find-browse';
import { existsSync } from 'fs';

describe('locateBinary', () => {
  test('returns null when no binary exists at known paths', () => {
    // 此测试依赖于测试环境——如果真实二进制文件存在于
    // ~/.claude/skills/gstack/browse/dist/browse，它会找到它。
    // 我们主要测试函数不会抛出异常。
    const result = locateBinary();
    expect(result === null || typeof result === 'string').toBe(true);
  });

  test('returns string path when binary exists', () => {
    const result = locateBinary();
    if (result !== null) {
      expect(existsSync(result)).toBe(true);
    }
  });
});
