export type ProductLink =
  | { kind: 'link'; href: string; label: string; copyText: string }
  | { kind: 'text'; text: string; copyText: string }
  | { kind: 'none' };

const dangerousSchemePattern = /^\s*(?:javascript|data|vbscript|file):/iu;
const embeddedHttpPattern = /https?:\/\/[^\s<>"'，。！？；：、（）【】《》]+/iu;

function tryHttpUrl(candidate: string): string | null {
  try {
    const parsed = new globalThis.URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

function stripTrailingPunctuation(candidate: string): string {
  let cleaned = candidate.replace(/[.,;:!?'"\]]+$/u, '');
  while (cleaned.endsWith(')') && !cleaned.includes('(')) {
    cleaned = cleaned.slice(0, -1);
  }
  return cleaned;
}

/**
 * 解析商品链接字段：
 * 1) 拦截空值与危险协议；
 * 2) 若为纯 http(s) URL 或包含内嵌 http(s) 链接（如抖音分享口令），提取并校验为可点击安全链接；
 * 3) 对不含链接的非空安全口令（如快手口令），降级为纯文本展示并允许复制。
 */
export function resolveProductLink(
  value: string | null | undefined,
): ProductLink {
  if (!value) return { kind: 'none' };
  const trimmed = value.trim();
  if (!trimmed || dangerousSchemePattern.test(trimmed)) {
    return { kind: 'none' };
  }
  const direct = tryHttpUrl(trimmed);
  if (direct) {
    return { kind: 'link', href: direct, label: trimmed, copyText: direct };
  }
  const match = trimmed.match(embeddedHttpPattern);
  if (match) {
    const candidate = stripTrailingPunctuation(match[0]);
    const extracted = tryHttpUrl(candidate);
    if (extracted) {
      return {
        kind: 'link',
        href: extracted,
        label: extracted,
        copyText: extracted,
      };
    }
  }
  return { kind: 'text', text: trimmed, copyText: trimmed };
}

export function safeProductUrl(
  value: string | null | undefined,
): string | null {
  const resolved = resolveProductLink(value);
  return resolved.kind === 'link' ? resolved.href : null;
}
