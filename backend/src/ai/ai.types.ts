export const AI_VISION_PROVIDER = Symbol('AI_VISION_PROVIDER');

export type VisionMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export type VisionImageInput = Readonly<{
  page: number;
  mimeType: VisionMimeType;
  buffer: Buffer;
}>;

export type VisionExtractRequest = Readonly<{
  systemPrompt: string;
  userPrompt: string;
  images: readonly VisionImageInput[];
  maxTokens?: number;
  signal?: AbortSignal;
}>;

export type VisionExtractResponse = Readonly<{
  rawJsonText: string;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
}>;

export interface VisionExtractionProvider {
  extract(request: VisionExtractRequest): Promise<VisionExtractResponse>;
}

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

export type AiExtractionLogStatus =
  'SUCCEEDED' | 'FAILED' | 'TIMEOUT' | 'CANCELLED' | 'RATE_LIMITED';

export class AiAbortedError extends Error {
  readonly code = 'AI_REQUEST_ABORTED';

  constructor(message = '已取消 AI 识别') {
    super(message);
    this.name = 'AiAbortedError';
  }
}

export class AiTimeoutError extends Error {
  readonly code = 'AI_UPSTREAM_TIMEOUT';

  constructor(message = '模型识别超时，请减少页数或手动录入') {
    super(message);
    this.name = 'AiTimeoutError';
  }
}

export class AiUpstreamError extends Error {
  readonly code = 'AI_UPSTREAM_ERROR';
  readonly httpStatus?: number;

  constructor(message = '模型服务暂时不可用，请手动录入', httpStatus?: number) {
    super(message);
    this.name = 'AiUpstreamError';
    this.httpStatus = httpStatus;
  }
}

export class AiUnavailableError extends Error {
  readonly code: 'AI_EXTRACTION_DISABLED' | 'AI_EXTRACTION_UNAVAILABLE';

  constructor(
    code: 'AI_EXTRACTION_DISABLED' | 'AI_EXTRACTION_UNAVAILABLE',
    message: string,
  ) {
    super(message);
    this.name = 'AiUnavailableError';
    this.code = code;
  }
}
