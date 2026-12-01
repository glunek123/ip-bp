import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { errorLocation, requestDiagnostics } from './request-diagnostics';

export type RequestContext = Request & { requestId?: string };

const errorCodes: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  429: 'TOO_MANY_REQUESTS',
  500: 'INTERNAL_ERROR',
  503: 'SERVICE_UNAVAILABLE',
};

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? { ...value } : {};
}

function safeCode(value: unknown): string | undefined {
  return typeof value === 'string' &&
    /^(?:P\d{4}|[0-9A-Z]{5}|E[A-Z0-9_]{2,30})$/.test(value)
    ? value
    : undefined;
}

function safeDetails(value: unknown, code: string): unknown {
  if (code === 'VALIDATION_ERROR') {
    const record = asRecord(value);
    const fields = record.fields;
    if (!Array.isArray(fields) || fields.length < 1 || fields.length > 10)
      return undefined;
    const safe = fields.filter(
      (name): name is string =>
        typeof name === 'string' && /^[A-Za-z0-9_.]{1,64}$/u.test(name),
    );
    return safe.length === fields.length ? { fields: safe } : undefined;
  }
  if (code === 'CASE_EXPORT_EMPTY') {
    const record = asRecord(value);
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
    const reasons = [
      'CASE_UNAVAILABLE',
      'VERSION_UNAVAILABLE',
      'SIZE_LIMIT',
      'FILE_UNAVAILABLE',
    ];
    if (
      Object.keys(record).length !== 1 ||
      !Array.isArray(record.files) ||
      record.files.length < 1 ||
      record.files.length > 100 ||
      !record.files.every((value: unknown) => {
        const file = asRecord(value);
        return (
          Object.keys(file).length === 5 &&
          typeof file.caseId === 'string' &&
          uuid.test(file.caseId) &&
          typeof file.materialId === 'string' &&
          uuid.test(file.materialId) &&
          typeof file.contentVersionId === 'string' &&
          uuid.test(file.contentVersionId) &&
          (file.filename === null ||
            (typeof file.filename === 'string' &&
              file.filename.length > 0 &&
              file.filename.length <= 512 &&
              !/\p{Cc}/u.test(file.filename))) &&
          typeof file.reason === 'string' &&
          reasons.includes(file.reason)
        );
      })
    )
      return undefined;
    return {
      files: record.files.map((value: unknown) => {
        const file = asRecord(value);
        return {
          caseId: file.caseId,
          materialId: file.materialId,
          contentVersionId: file.contentVersionId,
          filename: file.filename,
          reason: file.reason,
        };
      }),
    };
  }
  if (code === 'ARCHIVE_FINANCIAL_NOT_READY') {
    const record = asRecord(value);
    const checks = asRecord(record.checks);
    // These are fixed codes emitted by the archive financial reviewers. Never
    // accept arbitrary reason text, amounts or source identifiers here.
    const settlementReasons = [
      'EXPLICIT_ZERO_CLOSURE_AMOUNT',
      'SOURCE_SCOPE_UNAUTHORIZED',
      'CLOSURE_SOURCE_MISSING',
      'ASSESSMENT_MISSING',
      'SETTLEMENT_DECLARATION_UNKNOWN',
      'ASSESSMENT_SOURCE_STALE',
      'ASSESSMENT_RULE_UNSUPPORTED',
      'ASSESSMENT_INPUTS_CHANGED',
      'SETTLEMENT_EXPLICITLY_NOT_APPLICABLE',
      'INVALID_NOT_APPLICABLE_AMOUNTS',
      'INVALID_SETTLEMENT_CALCULATION',
      'ASSESSMENT_RESULT_UNVERIFIED',
      'ALLOCATION_ID_CONFLICT',
      'INVALID_ALLOCATION_AMOUNT',
      'SETTLEMENT_AMOUNT_OR_ZERO_EVIDENCE_UNKNOWN',
      'SQL_SETTLEMENT_RULE_UNVERIFIED',
    ];
    const allowedReasons: Record<string, readonly string[]> = {
      payment: [
        'EXPLICIT_ZERO_CLOSURE_AMOUNT',
        'CLOSURE_AMOUNT_UNKNOWN',
        'PAYMENT_TYPE_UNKNOWN',
        'ONE_TIME_MULTIPLE_EFFECTIVE_PAYMENTS',
        'CLOSURE_PAYMENT_REACHED',
        'CLOSURE_PAYMENT_INCOMPLETE',
      ],
      refund: [
        'EXPLICIT_ZERO_CLOSURE_AMOUNT',
        'SOURCE_SCOPE_UNAUTHORIZED',
        'REFUND_INVENTORY_MISSING',
        'INVALID_REFUND_INVENTORY',
        'REFUND_EXPLICITLY_NOT_APPLICABLE',
        'REFUND_ITEMS_NOT_RECEIVED_OR_COSTED',
        'ALL_REFUND_ITEMS_RECEIVED_OR_COSTED',
        'REFUND_COMPLETENESS_UNCONFIRMED',
        'REFUND_ITEM_STATUS_UNKNOWN',
      ],
      customer: [
        ...settlementReasons,
        'CUSTOMER_RECEIPTS_REACHED',
        'CUSTOMER_RECEIPTS_INSUFFICIENT',
      ],
      lawyer: [
        ...settlementReasons,
        'LAWYER_INVOICES_REACHED',
        'LAWYER_INVOICES_INSUFFICIENT',
      ],
    };
    const names = Object.keys(allowedReasons);
    if (
      Object.keys(record).length !== 1 ||
      Object.keys(checks).length !== names.length ||
      !names.every((name) => {
        const item = asRecord(checks[name]);
        return (
          Object.keys(item).length === 2 &&
          typeof item.state === 'string' &&
          ['PASSED', 'BLOCKED', 'UNKNOWN', 'EXEMPT'].includes(item.state) &&
          typeof item.reason === 'string' &&
          allowedReasons[name].includes(item.reason)
        );
      })
    )
      return undefined;
    return {
      checks: Object.fromEntries(
        names.map((name) => {
          const item = asRecord(checks[name]);
          return [name, { state: item.state, reason: item.reason }];
        }),
      ),
    };
  }
  if (code === 'CSV_IMPORT_REJECTED') {
    const record = asRecord(value);
    if (
      Object.keys(record).length !== 1 ||
      !Array.isArray(record.failures) ||
      record.failures.length < 1 ||
      record.failures.length > 20
    )
      return undefined;
    const allowed = new Set([
      'NOT_AVAILABLE',
      'VALIDATION_ERROR',
      'CUSTOMER_NOT_COOPERATING',
      'LEAD_NUMBER_EXHAUSTED',
      'OPERATOR_NOT_FOUND',
      'OPERATOR_AMBIGUOUS',
      'OPERATOR_NOT_AVAILABLE',
      'OPERATOR_NOT_AUTHORIZED',
      'OPERATOR_IMAGE_NOT_AUTHORIZED',
    ]);
    const failures = record.failures;
    if (
      !failures.every((value: unknown) => {
        const failure = asRecord(value);
        return (
          Object.keys(failure).length === 3 &&
          Number.isInteger(failure.index) &&
          (failure.index as number) >= 0 &&
          (failure.index as number) < 20 &&
          Number.isInteger(failure.rowNumber) &&
          (failure.rowNumber as number) >= 2 &&
          (failure.rowNumber as number) <= 2_097_153 &&
          typeof failure.code === 'string' &&
          allowed.has(failure.code)
        );
      })
    )
      return undefined;
    return {
      failures: failures.map((value: unknown) => {
        const failure = asRecord(value);
        return {
          index: failure.index,
          rowNumber: failure.rowNumber,
          code: failure.code,
        };
      }),
    };
  }
  if (
    Array.isArray(value) &&
    value.every((item: unknown) => typeof item === 'string')
  )
    return value;
  const record = asRecord(value);
  if (
    code === 'CUSTOMER_IDENTITY_RESTORE_AVAILABLE' &&
    typeof record.customerId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      record.customerId,
    )
  )
    return { customerId: record.customerId };
  const departments = record.departments;
  if (
    Array.isArray(departments) &&
    departments.every((item) => {
      const department = asRecord(item);
      return (
        typeof department.id === 'string' && typeof department.name === 'string'
      );
    })
  ) {
    return {
      departments: departments.map((item) => {
        const department = asRecord(item);
        return { id: department.id, name: department.name };
      }),
    };
  }
  if (
    typeof record.retryAfterSeconds === 'number' &&
    Number.isInteger(record.retryAfterSeconds) &&
    record.retryAfterSeconds > 0
  )
    return { retryAfterSeconds: record.retryAfterSeconds };
  return undefined;
}

// Fixed operational reasons only: never log arbitrary message/stack/body/credentials.
function safeErrorReason(value: unknown): string | undefined {
  if (!(value instanceof Error)) return undefined;
  if (value.message === 'Query read timeout')
    return 'PG_CLIENT_QUERY_READ_TIMEOUT';
  if (value.message === 'canceling statement due to statement timeout')
    return 'PG_SERVER_STATEMENT_TIMEOUT';
  return undefined;
}

// Prisma 事务超时（P2028）属于容量/负载问题，不是请求本身有错：映射为 503 并
// 给出可重试的业务码，避免被兜底成"服务内部错误"而无法区分。
function transactionTimeoutCode(exception: unknown): string | null {
  const cause =
    exception instanceof Error && exception.cause ? exception.cause : exception;
  return safeCode(asRecord(cause).code) === 'P2028' ? 'SERVICE_BUSY' : null;
}

function diagnosticFields(exception: unknown) {
  const cause =
    exception instanceof Error && exception.cause ? exception.cause : exception;
  const record = asRecord(cause);
  const meta = asRecord(record.meta);
  const adapterCause = asRecord(asRecord(meta.driverAdapterError).cause);
  const knownTypes = [
    'Error',
    'TypeError',
    'RangeError',
    'PrismaClientKnownRequestError',
    'PrismaClientUnknownRequestError',
    'PrismaClientInitializationError',
    'DriverAdapterError',
  ];
  return {
    errorType:
      cause instanceof Error && knownTypes.includes(cause.name)
        ? cause.name
        : 'UnknownError',
    errorReason: safeErrorReason(cause),
    errorCode: safeCode(record.code),
    databaseErrorCode:
      safeCode(meta.code) ?? safeCode(adapterCause.originalCode),
    // 数据库拒绝写入时，只有原始 message 带得出约束名与表名；
    // 其它异常的消息可能带请求内容或凭据，不进日志。
    databaseMessage: (() => {
      if (!isDatabaseError(cause)) return undefined;
      const fromCause =
        cause instanceof Error
          ? cause.message
          : typeof asRecord(cause).message === 'string'
            ? (asRecord(cause).message as string)
            : '';
      const text = fromCause || String(exception);
      return redactSecrets(text).slice(0, 400);
    })(),
    // CHECK/NOT NULL 冲突时，约束名是定位问题的唯一线索，必须留痕。
    databaseConstraint:
      safeConstraint(asRecord(adapterCause).constraint) ??
      safeConstraint(meta.constraint),
  };
}

/** 只有数据库类错误的消息才允许留痕（约束名与表名是定位问题的唯一线索）。 */
function isDatabaseError(cause: unknown): boolean {
  if (!(cause instanceof Error)) return false;
  return [
    'PrismaClientKnownRequestError',
    'PrismaClientUnknownRequestError',
    'PrismaClientInitializationError',
    'DriverAdapterError',
  ].includes(cause.name);
}

/** 去掉消息里的连接串凭据与口令形态参数。 */
function redactSecrets(text: string): string {
  return text
    .replace(/(:\/\/[^:/@\s]+:)[^@\s]+@/g, '$1***@')
    .replace(/((?:password|passwd|pwd)\s*[=:]\s*)[^\s,;"']+/gi, '$1***');
}

function safeConstraint(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 120 ? trimmed : undefined;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<RequestContext>();
    const response = context.getResponse<Response>();
    const status =
      exception instanceof HttpException ? exception.getStatus() : 500;
    const busy = status === 500 ? transactionTimeoutCode(exception) : null;
    const finalStatus = busy === null ? status : 503;
    const raw =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const payload: Record<string, unknown> =
      raw && typeof raw === 'object' ? { ...raw } : {};
    const requestId = request.requestId ?? randomUUID();
    const code =
      busy ??
      (status !== 500 && typeof payload.code === 'string'
        ? payload.code
        : (errorCodes[status] ?? 'HTTP_ERROR'));
    const message = busy
      ? '服务繁忙，请稍后重试'
      : status === 500
        ? '服务内部错误'
        : typeof payload.message === 'string'
          ? payload.message
          : '请求未能完成';
    const details = safeDetails(payload.details, code);
    if (finalStatus >= 500) {
      this.logger.error({
        event: 'request_failed',
        requestId,
        status: finalStatus,
        code,
        ...requestDiagnostics(request),
        location: errorLocation(exception),
        ...diagnosticFields(exception),
      });
    }
    response.setHeader('X-Request-Id', requestId);
    response.status(finalStatus).json({
      code,
      message,
      requestId,
      ...(finalStatus < 500 && details ? { details } : {}),
    });
  }
}
