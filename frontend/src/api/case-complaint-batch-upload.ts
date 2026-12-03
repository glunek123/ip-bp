import { postFormData, type RequestOptions } from './http';

export type ComplaintBatchCandidate = {
  id: string;
  businessNo: string;
  version: number;
  plaintiffName: string | null;
  customerName: string | null;
  defendantNames: string[];
  shopName: string | null;
};

export type ComplaintBatchParsedFile = {
  pathInZip: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  matchedCaseId: string | null;
  matchedFields: string[];
  extractedPreview: string;
};

export type ComplaintBatchSkippedFile = {
  pathInZip: string;
  filename: string;
  reason: string;
};

export type ComplaintBatchParseResponse = {
  candidates: ComplaintBatchCandidate[];
  files: ComplaintBatchParsedFile[];
  skippedFiles: ComplaintBatchSkippedFile[];
};

export type ComplaintBatchCommitItem = {
  caseId: string;
  expectedVersion: number;
  submittedOn: string | null;
  amountState: 'KNOWN' | 'PENDING';
  amount: string | null;
  pendingReason: string | null;
  filePaths: string[];
};

export type ComplaintBatchCommitCaseResult = {
  caseId: string;
  businessNo: string;
  ok: boolean;
  version?: number;
  error?: string;
};

export type ComplaintBatchCommitResponse = {
  results: ComplaintBatchCommitCaseResult[];
};

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('批量上传诉状接口返回格式无效');
  }
  return value as Record<string, unknown>;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export async function parseComplaintBatchZip(
  file: File,
  options: RequestOptions = {},
): Promise<ComplaintBatchParseResponse> {
  const form = new FormData();
  form.append('file', file, file.name);
  const raw = asRecord(
    await postFormData('/cases/complaint-batch-upload/parse', form, {
      timeoutMs: 60_000,
      ...options,
    }),
  );
  if (!Array.isArray(raw.candidates) || !Array.isArray(raw.files)) {
    throw new Error('压缩包解析结果格式无效');
  }
  const candidates: ComplaintBatchCandidate[] = raw.candidates.map((item) => {
    const rec = asRecord(item);
    return {
      id: String(rec.id ?? ''),
      businessNo: String(rec.businessNo ?? ''),
      version: Number(rec.version ?? 1),
      plaintiffName:
        typeof rec.plaintiffName === 'string' ? rec.plaintiffName : null,
      customerName:
        typeof rec.customerName === 'string' ? rec.customerName : null,
      defendantNames: asStringArray(rec.defendantNames),
      shopName: typeof rec.shopName === 'string' ? rec.shopName : null,
    };
  });
  const files: ComplaintBatchParsedFile[] = raw.files.map((item) => {
    const rec = asRecord(item);
    return {
      pathInZip: String(rec.pathInZip ?? ''),
      filename: String(rec.filename ?? ''),
      mimeType: String(rec.mimeType ?? ''),
      sizeBytes: Number(rec.sizeBytes ?? 0),
      matchedCaseId:
        typeof rec.matchedCaseId === 'string' ? rec.matchedCaseId : null,
      matchedFields: asStringArray(rec.matchedFields),
      extractedPreview:
        typeof rec.extractedPreview === 'string' ? rec.extractedPreview : '',
    };
  });
  const skippedFiles: ComplaintBatchSkippedFile[] = Array.isArray(
    raw.skippedFiles,
  )
    ? raw.skippedFiles.map((item) => {
        const rec = asRecord(item);
        return {
          pathInZip: String(rec.pathInZip ?? ''),
          filename: String(rec.filename ?? ''),
          reason: String(rec.reason ?? '已跳过'),
        };
      })
    : [];
  return { candidates, files, skippedFiles };
}

export async function commitComplaintBatchUpload(
  file: File,
  items: readonly ComplaintBatchCommitItem[],
  options: RequestOptions = {},
): Promise<ComplaintBatchCommitResponse> {
  const form = new FormData();
  form.append('file', file, file.name);
  form.append('payload', JSON.stringify({ items }));
  const raw = asRecord(
    await postFormData('/cases/complaint-batch-upload/commit', form, {
      timeoutMs: 120_000,
      ...options,
    }),
  );
  if (!Array.isArray(raw.results)) {
    throw new Error('批量提交结果格式无效');
  }
  const results: ComplaintBatchCommitCaseResult[] = raw.results.map((item) => {
    const rec = asRecord(item);
    return {
      caseId: String(rec.caseId ?? ''),
      businessNo: String(rec.businessNo ?? ''),
      ok: Boolean(rec.ok),
      version: typeof rec.version === 'number' ? rec.version : undefined,
      error: typeof rec.error === 'string' ? rec.error : undefined,
    };
  });
  return { results };
}
