import { describe, expect, it } from 'vitest';
import { resolveProductLink, safeProductUrl } from './product-url';

describe('product-url', () => {
  it('accepts direct http and https urls', () => {
    expect(resolveProductLink(' https://example.com/item?id=1 ')).toEqual({
      kind: 'link',
      href: 'https://example.com/item?id=1',
      label: 'https://example.com/item?id=1',
      copyText: 'https://example.com/item?id=1',
    });
    expect(safeProductUrl('http://example.com/item')).toBe(
      'http://example.com/item',
    );
  });

  it('extracts embedded douyin share urls cleanly', () => {
    const douyin =
      '4.84 11/13 E@h.oQ CUL:/ 【抖音商城】https://v.douyin.com/pHdTCR3w0aw/ 【亏本到手10包70张】长按复制';
    expect(resolveProductLink(douyin)).toEqual({
      kind: 'link',
      href: 'https://v.douyin.com/pHdTCR3w0aw/',
      label: 'https://v.douyin.com/pHdTCR3w0aw/',
      copyText: 'https://v.douyin.com/pHdTCR3w0aw/',
    });
    expect(
      safeProductUrl('打开查看：https://v.douyin.com/iP8pTvpt/）。'),
    ).toBe('https://v.douyin.com/iP8pTvpt/');
  });

  it('treats non-empty share tokens without urls as plain copyable text', () => {
    const kuaishou =
      '【艳姨臻选】怡选洗手液清洁除菌 长按复制此条消息，打开【快手】查看商品详情 ##X7iCjIgBblcw1hA##';
    expect(resolveProductLink(kuaishou)).toEqual({
      kind: 'text',
      text: kuaishou,
      copyText: kuaishou,
    });
    expect(safeProductUrl(kuaishou)).toBeNull();
  });

  it('rejects empty values and dangerous schemes', () => {
    for (const bad of [
      null,
      undefined,
      '',
      '   ',
      'javascript:alert(1)',
      '  JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
    ]) {
      expect(resolveProductLink(bad)).toEqual({ kind: 'none' });
      expect(safeProductUrl(bad)).toBeNull();
    }
  });
});
