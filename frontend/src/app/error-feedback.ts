import { readonly, ref, type App } from 'vue';
import { ElMessage } from 'element-plus/es/components/message/index.mjs';
import { ApiError } from '../api/http';

export type GlobalErrorBanner = {
  message: string;
  detail: string;
  timestamp: string;
};

const globalErrorBanner = ref<GlobalErrorBanner | null>(null);
let lastReportedKey = '';
let lastReportedAt = 0;

function isAbortLikeError(error: unknown): boolean {
  if (error === null || error === undefined) return false;
  if (
    typeof error === 'object' &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  ) {
    return true;
  }
  if (error instanceof Error && error.message.includes('ResizeObserver loop')) {
    return true;
  }
  return false;
}

function diagnosticParts(error: ApiError): string[] {
  const parts: string[] = [];
  if (error.code && error.code !== 'HTTP_ERROR') {
    parts.push(`错误码：${error.code}`);
  }
  if (error.requestId) {
    parts.push(`请求号：${error.requestId}`);
  }
  return parts;
}

export function formatApiError(
  error: unknown,
  fallback = '操作失败，请稍后重试',
): string {
  if (error instanceof ApiError) {
    const base = error.message.trim() || fallback;
    const parts = diagnosticParts(error);
    return parts.length > 0 ? `${base}（${parts.join('，')}）` : base;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  if (typeof error === 'string' && error.trim()) {
    return error.trim();
  }
  return fallback;
}

function showRedToast(message: string): void {
  try {
    if (typeof globalThis.document === 'undefined') return;
    ElMessage.error({
      message,
      showClose: true,
      duration: 5000,
    });
  } catch {
    // 测试环境缺少完整浏览器布局时不阻断正常业务流程。
  }
}

export function notifyActionError(
  error: unknown,
  fallback = '操作失败，请稍后重试',
): string {
  const formatted = formatApiError(error, fallback);
  if (!isAbortLikeError(error)) {
    showRedToast(formatted);
  }
  return formatted;
}

export function notifyErrorMessage(message: string): void {
  const trimmed = message.trim();
  if (trimmed) {
    showRedToast(trimmed);
  }
}

export function clearGlobalError(): void {
  globalErrorBanner.value = null;
}

export function reportGlobalError(error: unknown, context?: string): void {
  if (isAbortLikeError(error)) return;
  const formatted = formatApiError(
    error,
    '系统出现未预期异常，请刷新或联系管理员',
  );
  const now = Date.now();
  const dedupeKey = `${context ?? ''}:${formatted}`;
  if (dedupeKey === lastReportedKey && now - lastReportedAt < 1500) {
    return;
  }
  lastReportedKey = dedupeKey;
  lastReportedAt = now;

  globalErrorBanner.value = {
    message: context ? `${context}：${formatted}` : formatted,
    detail: error instanceof ApiError && error.requestId ? error.requestId : '',
    timestamp: new Date(now).toLocaleTimeString('zh-CN', { hour12: false }),
  };
  showRedToast(globalErrorBanner.value.message);
}

export function useGlobalErrorBanner() {
  return readonly(globalErrorBanner);
}

export function installGlobalErrorHandlers(app: App): () => void {
  app.config.errorHandler = (err, _instance, info) => {
    console.error('[Vue Error]', info, err);
    reportGlobalError(err, info ? `页面异常（${info}）` : '页面渲染异常');
  };

  const onWindowError = (event: globalThis.ErrorEvent) => {
    if (event.message?.includes('ResizeObserver loop')) return;
    console.error('[Window Error]', event.error ?? event.message);
    reportGlobalError(event.error ?? event.message, '页面运行异常');
  };

  const onUnhandledRejection = (event: globalThis.PromiseRejectionEvent) => {
    if (isAbortLikeError(event.reason)) return;
    console.error('[Unhandled Rejection]', event.reason);
    reportGlobalError(event.reason, '未处理请求异常');
  };

  globalThis.addEventListener('error', onWindowError);
  globalThis.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    globalThis.removeEventListener('error', onWindowError);
    globalThis.removeEventListener('unhandledrejection', onUnhandledRejection);
  };
}
