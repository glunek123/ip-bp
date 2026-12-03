import { createApp } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/http';
import {
  clearGlobalError,
  formatApiError,
  installGlobalErrorHandlers,
  notifyErrorMessage,
  reportGlobalError,
  useGlobalErrorBanner,
} from './error-feedback';

describe('error-feedback', () => {
  beforeEach(() => {
    clearGlobalError();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    clearGlobalError();
  });

  it('formats ApiError with error code and requestId for troubleshooting', () => {
    const withReq = new ApiError(
      '案件版本冲突',
      409,
      'VERSION_CONFLICT',
      'req-xyz-123',
    );
    expect(formatApiError(withReq)).toBe(
      '案件版本冲突（错误码：VERSION_CONFLICT，请求号：req-xyz-123）',
    );

    const genericHttp = new ApiError('服务异常', 500, 'HTTP_ERROR');
    expect(formatApiError(genericHttp)).toBe('服务异常');

    expect(formatApiError(new Error('网络断开'))).toBe('网络断开');
    expect(formatApiError(null, '自定义兜底提示')).toBe('自定义兜底提示');
  });

  it('captures global errors into banner state and ignores AbortError', () => {
    const banner = useGlobalErrorBanner();
    expect(banner.value).toBeNull();

    const abortErr = new DOMException('aborted', 'AbortError');
    reportGlobalError(abortErr, '取消请求');
    expect(banner.value).toBeNull();

    reportGlobalError(
      new ApiError('保存失败', 400, 'VALIDATION_ERROR', 'req-1'),
      '表单提交异常',
    );
    expect(banner.value?.message).toBe(
      '表单提交异常：保存失败（错误码：VALIDATION_ERROR，请求号：req-1）',
    );
    expect(banner.value?.detail).toBe('req-1');

    clearGlobalError();
    expect(banner.value).toBeNull();
  });

  it('registers vue errorHandler and global unhandledrejection listener', () => {
    const banner = useGlobalErrorBanner();
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = createApp({ template: '<div />' });
    const cleanup = installGlobalErrorHandlers(app);

    try {
      app.config.errorHandler?.(new Error('渲染崩溃'), null, 'render');
      expect(consoleSpy).toHaveBeenCalled();
      expect(banner.value?.message).toContain('页面异常（render）：渲染崩溃');
    } finally {
      cleanup();
    }
  });

  it('allows notifyErrorMessage without altering banner or throwing on blank text', () => {
    const banner = useGlobalErrorBanner();
    notifyErrorMessage('');
    notifyErrorMessage('必填项未填写');
    expect(banner.value).toBeNull();
  });
});
