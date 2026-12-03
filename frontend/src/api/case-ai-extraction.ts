import { getJson, postFormData, type RequestOptions } from './http';

export type CaseAiSceneKey =
  | 'CASE_HEARING_SUMMONS'
  | 'CASE_ACCEPTANCE_NOTICE'
  | 'CASE_PAYMENT_RECEIPT'
  | 'CASE_JUDGMENT_DOCUMENT';
export type CaseAiAudience = 'internal' | 'lawyer';

export type AiFieldCandidate = {
  key: string;
  label: string;
  value: string | null;
  sourcePage: number | null;
  sourceQuote: string | null;
  note: string | null;
  readonlyReference?: boolean;
};

export type AiCaseMismatch = {
  field: string;
  label: string;
  expected: string;
  detected: string;
  sourcePage: number | null;
  sourceQuote: string | null;
};

export type CaseAiStatus = {
  enabled: boolean;
  reason?: 'DISABLED' | 'MISCONFIGURED';
  maxPages: number;
  supportedScenes: CaseAiSceneKey[];
};

export type CaseAiExtractionResult = {
  logId: string;
  scene: CaseAiSceneKey;
  fields: AiFieldCandidate[];
  caseMismatches: AiCaseMismatch[];
  hasCaseNoMismatch: boolean;
  warnings: string[];
  durationMs: number;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asStringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function asNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseFieldCandidate(raw: unknown): AiFieldCandidate | null {
  if (!isObject(raw)) return null;
  if (typeof raw.key !== 'string' || typeof raw.label !== 'string') return null;
  if (raw.value !== null && typeof raw.value !== 'string') return null;
  return {
    key: raw.key,
    label: raw.label,
    value: raw.value,
    sourcePage: asNumberOrNull(raw.sourcePage),
    sourceQuote: asStringOrNull(raw.sourceQuote),
    note: asStringOrNull(raw.note),
    ...(raw.readonlyReference === true ? { readonlyReference: true } : {}),
  };
}

function parseMismatch(raw: unknown): AiCaseMismatch | null {
  if (!isObject(raw)) return null;
  if (
    typeof raw.field !== 'string' ||
    typeof raw.label !== 'string' ||
    typeof raw.expected !== 'string' ||
    typeof raw.detected !== 'string'
  ) {
    return null;
  }
  return {
    field: raw.field,
    label: raw.label,
    expected: raw.expected,
    detected: raw.detected,
    sourcePage: asNumberOrNull(raw.sourcePage),
    sourceQuote: asStringOrNull(raw.sourceQuote),
  };
}

const SUPPORTED_SCENES: readonly CaseAiSceneKey[] = [
  'CASE_HEARING_SUMMONS',
  'CASE_ACCEPTANCE_NOTICE',
  'CASE_PAYMENT_RECEIPT',
  'CASE_JUDGMENT_DOCUMENT',
];

function isSupportedScene(value: unknown): value is CaseAiSceneKey {
  return (
    typeof value === 'string' &&
    (SUPPORTED_SCENES as readonly string[]).includes(value)
  );
}

const statusCache = new Map<CaseAiAudience, Promise<CaseAiStatus>>();

export function resetCaseAiExtractionStatusCache(): void {
  statusCache.clear();
}

export function getCaseAiExtractionStatus(
  audience: CaseAiAudience = 'internal',
): Promise<CaseAiStatus> {
  const existing = statusCache.get(audience);
  if (existing) return existing;

  const prefix = audience === 'lawyer' ? '/lawyer/cases' : '/cases';
  const request = getJson(`${prefix}/ai-extraction/status`)
    .then((raw): CaseAiStatus => {
      if (!isObject(raw) || typeof raw.enabled !== 'boolean') {
        throw new Error('AI 识别配置响应格式无效');
      }
      return {
        enabled: raw.enabled,
        ...(raw.reason === 'DISABLED' || raw.reason === 'MISCONFIGURED'
          ? { reason: raw.reason }
          : {}),
        maxPages:
          typeof raw.maxPages === 'number' && raw.maxPages > 0
            ? raw.maxPages
            : 8,
        supportedScenes: Array.isArray(raw.supportedScenes)
          ? raw.supportedScenes.filter(isSupportedScene)
          : [...SUPPORTED_SCENES],
      };
    })
    .catch((err) => {
      statusCache.delete(audience);
      throw err;
    });

  statusCache.set(audience, request);
  return request;
}

export async function extractCaseDocument(
  caseId: string,
  input: {
    scene: CaseAiSceneKey;
    files: readonly globalThis.File[];
    pageNumbers: readonly number[];
    audience?: CaseAiAudience;
  },
  options: RequestOptions = {},
): Promise<CaseAiExtractionResult> {
  const form = new FormData();
  form.set('scene', input.scene);
  form.set('pageNumbers', JSON.stringify(input.pageNumbers));
  for (const file of input.files) {
    form.append('files', file, file.name);
  }

  const prefix = input.audience === 'lawyer' ? '/lawyer/cases' : '/cases';
  const raw = await postFormData(`${prefix}/${caseId}/ai-extract`, form, {
    timeoutMs: 60000,
    ...options,
  });

  if (
    !isObject(raw) ||
    typeof raw.logId !== 'string' ||
    raw.scene !== input.scene ||
    !Array.isArray(raw.fields)
  ) {
    throw new Error('AI 识别结果格式异常，请稍后重试或手工录入');
  }

  const fields = raw.fields
    .map(parseFieldCandidate)
    .filter((item): item is AiFieldCandidate => item !== null);
  const caseMismatches = Array.isArray(raw.caseMismatches)
    ? raw.caseMismatches
        .map(parseMismatch)
        .filter((item): item is AiCaseMismatch => item !== null)
    : [];
  const warnings = Array.isArray(raw.warnings)
    ? raw.warnings.filter((item): item is string => typeof item === 'string')
    : [];

  return {
    logId: raw.logId,
    scene: input.scene,
    fields,
    caseMismatches,
    hasCaseNoMismatch: raw.hasCaseNoMismatch === true,
    warnings,
    durationMs: typeof raw.durationMs === 'number' ? raw.durationMs : 0,
  };
}
