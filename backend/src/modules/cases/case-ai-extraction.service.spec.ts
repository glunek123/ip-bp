import {
  ConflictException,
  ForbiddenException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ActorContext } from '../../access-control/actor-context';
import {
  AiAbortedError,
  AiConfigService,
  AiExtractionLogService,
  AiGuardService,
  AiTimeoutError,
  type VisionExtractionProvider,
} from '../../ai';
import type { Environment } from '../../common/environment';
import { CaseAiExtractionService } from './case-ai-extraction.service';
import type { CaseReadService } from './case-read.service';

const JPEG_BUFFER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

const actor: ActorContext = {
  userId: '11111111-1111-4111-8111-111111111111',
  departmentId: '22222222-2222-4222-8222-222222222222',
  authorizationRevision: 1,
};

function makeCaseDetail(overrides: Record<string, unknown> = {}) {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    stage: 'WAITING_HEARING',
    canScheduleHearing: true,
    canCorrectHearing: false,
    courtCaseNo: '(2026)浙0102民初1234号',
    courtName: '杭州市上城区人民法院',
    acceptance: {
      acceptedAt: '2026-11-10',
      courtCaseNo: '(2026)浙0102民初1234号',
      court: { name: '杭州市上城区人民法院' },
    },
    filingSubmission: null,
    origin: { kind: 'NOTARY' as const },
    defendants: [{ name: '杭州某食品有限公司' }],
    customer: { name: '百事通' },
    rightsHolder: { name: '上海权利主体' },
    ...overrides,
  };
}

function createHarness(
  options: {
    env?: Partial<Record<keyof Environment, string>>;
    detail?: Record<string, unknown>;
    detailError?: Error;
    provider?: VisionExtractionProvider;
  } = {},
) {
  const config = new ConfigService<Environment>({
    NODE_ENV: 'test',
    PORT: 3101,
    DATABASE_URL: 'postgresql://test:test@127.0.0.1:55433/test',
    AUTH_THROTTLE_SECRET: 'a'.repeat(64),
    TRUST_PROXY_HOPS: 0,
    AI_EXTRACTION_ENABLED: 'true',
    AI_API_BASE_URL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    AI_API_KEY: 'sk-test-key',
    AI_VISION_MODEL: 'qwen-vl-max',
    AI_MAX_PAGES: '8',
    AI_RATE_LIMIT_PER_MIN: '5',
    AI_MAX_CONCURRENCY: '2',
    ...options.env,
  });
  const aiConfig = new AiConfigService(config);
  const aiGuard = new AiGuardService(aiConfig);
  const logCreate = jest.fn().mockResolvedValue({});
  const aiLogs = new AiExtractionLogService({
    aiExtractionLog: { create: logCreate },
  } as unknown as ConstructorParameters<typeof AiExtractionLogService>[0]);

  const caseGet = options.detailError
    ? jest.fn().mockRejectedValue(options.detailError)
    : jest.fn().mockResolvedValue(makeCaseDetail(options.detail));
  const cases = { get: caseGet } as unknown as CaseReadService;

  const provider: VisionExtractionProvider = options.provider ?? {
    extract: jest.fn().mockResolvedValue({
      model: 'qwen-vl-max',
      promptTokens: 200,
      completionTokens: 80,
      rawJsonText: JSON.stringify({
        caseAnchors: {
          docCaseNo: {
            value: '（2026）浙0102民初1234号',
            page: 1,
            quote: '案号：（2026）浙0102民初1234号',
          },
          docDefendant: {
            value: '杭州某食品有限公司',
            page: 1,
            quote: '被告：杭州某食品有限公司',
          },
        },
        fields: {
          hearingAt: {
            value: '2026-12-18 09:30',
            page: 1,
            quote: '定于2026年12月18日9时30分开庭审理',
            note: null,
          },
          hearingPlace: {
            value: '杭州市上城区人民法院第三法庭',
            page: 1,
            quote: '地点：杭州市上城区人民法院第三法庭',
            note: null,
          },
          judgeName: {
            value: '李明',
            page: 1,
            quote: '承办法官：李明',
            note: null,
          },
        },
      }),
    }),
  };

  const service = new CaseAiExtractionService(
    cases,
    aiConfig,
    aiGuard,
    aiLogs,
    provider,
  );
  return { service, logCreate, caseGet, provider };
}

describe('CaseAiExtractionService', () => {
  it('extracts hearing summons fields, normalizes date/time note, and logs metadata without raw text', async () => {
    const { service, logCreate } = createHarness();
    const result = await service.extract(
      actor,
      '33333333-3333-4333-8333-333333333333',
      {
        scene: 'CASE_HEARING_SUMMONS',
        pageNumbers: [2],
        files: [{ buffer: JPEG_BUFFER, originalname: 'page2.jpg' }],
      },
    );

    expect(result.hasCaseNoMismatch).toBe(false);
    expect(result.caseMismatches).toEqual([]);
    expect(result.fields).toEqual([
      {
        key: 'hearingAt',
        label: '开庭日期',
        value: '2026-12-18',
        sourcePage: 2,
        sourceQuote: '定于2026年12月18日9时30分开庭审理',
        note: '原开庭时段：09:30',
      },
      {
        key: 'hearingPlace',
        label: '开庭地点',
        value: '杭州市上城区人民法院第三法庭',
        sourcePage: 2,
        sourceQuote: '地点：杭州市上城区人民法院第三法庭',
        note: null,
      },
      {
        key: 'judgeName',
        label: '法官姓名',
        value: '李明',
        sourcePage: 2,
        sourceQuote: '承办法官：李明',
        note: null,
      },
    ]);

    expect(logCreate).toHaveBeenCalledTimes(1);
    const persisted = logCreate.mock.calls[0][0].data as Record<
      string,
      unknown
    >;
    expect(persisted.status).toBe('SUCCEEDED');
    expect(persisted.extractedKeys).toEqual([
      'hearingAt',
      'hearingPlace',
      'judgeName',
    ]);
    expect(JSON.stringify(persisted)).not.toContain('杭州某食品有限公司');
    expect(JSON.stringify(persisted)).not.toContain('sk-test-key');
  });

  it('flags mismatch when document case number or defendant conflicts with current case', async () => {
    const { service } = createHarness({
      provider: {
        extract: jest.fn().mockResolvedValue({
          model: 'qwen-vl-max',
          promptTokens: 100,
          completionTokens: 50,
          rawJsonText: JSON.stringify({
            caseAnchors: {
              docCaseNo: {
                value: '(2026)粤0304民初9999号',
                page: 1,
                quote: '(2026)粤0304民初9999号',
              },
              docDefendant: {
                value: '深圳无关商贸行',
                page: 1,
                quote: '被告：深圳无关商贸行',
              },
            },
            fields: {
              hearingAt: {
                value: '2026-11-01',
                page: 1,
                quote: '2026-11-01',
                note: null,
              },
              hearingPlace: {
                value: null,
                page: null,
                quote: null,
                note: null,
              },
              judgeName: { value: null, page: null, quote: null, note: null },
            },
          }),
        }),
      },
    });

    const result = await service.extract(
      actor,
      '33333333-3333-4333-8333-333333333333',
      {
        scene: 'CASE_HEARING_SUMMONS',
        files: [{ buffer: JPEG_BUFFER }],
      },
    );

    expect(result.hasCaseNoMismatch).toBe(true);
    expect(result.caseMismatches).toHaveLength(2);
    expect(result.fields[0]?.note).toContain('早于本案立案受理日期');
  });

  it('rejects disabled/misconfigured state, unauthorized case stage, and invalid file magic bytes', async () => {
    const disabled = createHarness({ env: { AI_EXTRACTION_ENABLED: 'false' } });
    expect(disabled.service.getStatus().enabled).toBe(false);
    await expect(
      disabled.service.extract(actor, '33333333-3333-4333-8333-333333333333', {
        scene: 'CASE_HEARING_SUMMONS',
        files: [{ buffer: JPEG_BUFFER }],
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    const noStagePermission = createHarness({
      detail: {
        stage: 'WAITING_JUDGMENT',
        canScheduleHearing: false,
        canCorrectHearing: false,
      },
    });
    await expect(
      noStagePermission.service.extract(
        actor,
        '33333333-3333-4333-8333-333333333333',
        { scene: 'CASE_HEARING_SUMMONS', files: [{ buffer: JPEG_BUFFER }] },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const badMagic = createHarness();
    await expect(
      badMagic.service.extract(actor, '33333333-3333-4333-8333-333333333333', {
        scene: 'CASE_HEARING_SUMMONS',
        files: [{ buffer: Buffer.from('%PDF-1.7') }],
      }),
    ).rejects.toThrow(/JPEG\/PNG\/WEBP/);
  });

  it('rejects duplicate in-flight request with 409 and rate limits rapid calls with 429', async () => {
    let resolvePending!: (val: {
      model: string;
      promptTokens: number | null;
      completionTokens: number | null;
      rawJsonText: string;
    }) => void;
    const slowProvider: VisionExtractionProvider = {
      extract: jest.fn(
        () =>
          new Promise((resolve) => {
            resolvePending = resolve;
          }),
      ),
    };
    const { service } = createHarness({ provider: slowProvider });
    const first = service.extract(
      actor,
      '33333333-3333-4333-8333-333333333333',
      { scene: 'CASE_HEARING_SUMMONS', files: [{ buffer: JPEG_BUFFER }] },
    );

    await Promise.resolve();
    await expect(
      service.extract(actor, '33333333-3333-4333-8333-333333333333', {
        scene: 'CASE_HEARING_SUMMONS',
        files: [{ buffer: JPEG_BUFFER }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    resolvePending({
      model: 'qwen-vl-max',
      promptTokens: 1,
      completionTokens: 1,
      rawJsonText: '{"fields":{}}',
    });
    await first;

    const limited = createHarness({ env: { AI_RATE_LIMIT_PER_MIN: '1' } });
    await limited.service.extract(
      actor,
      '33333333-3333-4333-8333-333333333333',
      { scene: 'CASE_HEARING_SUMMONS', files: [{ buffer: JPEG_BUFFER }] },
    );
    await expect(
      limited.service.extract(actor, '33333333-3333-4333-8333-333333333333', {
        scene: 'CASE_HEARING_SUMMONS',
        files: [{ buffer: JPEG_BUFFER }],
      }),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it('logs TIMEOUT and CANCELLED status cleanly', async () => {
    const timeoutHarness = createHarness({
      provider: { extract: jest.fn().mockRejectedValue(new AiTimeoutError()) },
    });
    await expect(
      timeoutHarness.service.extract(
        actor,
        '33333333-3333-4333-8333-333333333333',
        { scene: 'CASE_HEARING_SUMMONS', files: [{ buffer: JPEG_BUFFER }] },
      ),
    ).rejects.toBeInstanceOf(HttpException);
    expect(timeoutHarness.logCreate.mock.calls[0][0].data.status).toBe(
      'TIMEOUT',
    );

    const cancelHarness = createHarness({
      provider: { extract: jest.fn().mockRejectedValue(new AiAbortedError()) },
    });
    await expect(
      cancelHarness.service.extract(
        actor,
        '33333333-3333-4333-8333-333333333333',
        { scene: 'CASE_HEARING_SUMMONS', files: [{ buffer: JPEG_BUFFER }] },
      ),
    ).rejects.toBeInstanceOf(HttpException);
    expect(cancelHarness.logCreate.mock.calls[0][0].data.status).toBe(
      'CANCELLED',
    );
  });
});
