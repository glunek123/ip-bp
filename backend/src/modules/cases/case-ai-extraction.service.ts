import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { ActorContext } from '../../access-control/actor-context';
import {
  AI_VISION_PROVIDER,
  AiAbortedError,
  AiConfigService,
  AiExtractionLogService,
  AiGuardService,
  AiTimeoutError,
  AiUnavailableError,
  AiUpstreamError,
  type AiCaseMismatch,
  type AiExtractionLogStatus,
  type AiFieldCandidate,
  type VisionExtractionProvider,
  type VisionImageInput,
  type VisionMimeType,
} from '../../ai';
import { CaseReadService } from './case-read.service';
import {
  SUPPORTED_CASE_AI_SCENES,
  getCaseAiSceneSpec,
  isCaseAiSceneKey,
  type CaseAiSceneKey,
  type CaseAnchorFact,
} from './case-ai-schemas';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 12 * 1024 * 1024;

export type UploadedVisionFile = Readonly<{
  originalname?: string;
  mimetype?: string;
  size?: number;
  buffer: Buffer;
}>;

export type ExtractCaseDocumentInput = Readonly<{
  scene: string;
  files: readonly UploadedVisionFile[];
  pageNumbers?: readonly number[];
  signal?: AbortSignal;
}>;

export type CaseAiStatusResult = Readonly<{
  enabled: boolean;
  reason?: 'DISABLED' | 'MISCONFIGURED';
  maxPages: number;
  supportedScenes: readonly CaseAiSceneKey[];
}>;

export type CaseAiExtractionResult = Readonly<{
  logId: string;
  scene: CaseAiSceneKey;
  fields: AiFieldCandidate[];
  caseMismatches: AiCaseMismatch[];
  hasCaseNoMismatch: boolean;
  warnings: string[];
  durationMs: number;
}>;

function detectImageMimeType(buffer: Buffer): VisionMimeType | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function resolveAcceptanceDate(detail: {
  acceptance: { acceptedAt: string } | null;
  origin?:
    | { kind: 'NOTARY' }
    | {
        kind: 'EXTERNAL_ENTRY';
        stageReachedOn: string;
        known?: { acceptedOn?: string | null };
      };
}): string | null {
  const candidates = [detail.acceptance?.acceptedAt];
  if (detail.origin?.kind === 'EXTERNAL_ENTRY') {
    candidates.push(detail.origin.known?.acceptedOn ?? undefined);
    candidates.push(detail.origin.stageReachedOn);
  }
  const sorted = candidates
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .sort();
  return sorted.at(-1) ?? null;
}

function resolveAcceptanceMinDate(detail: {
  filingSubmission: { submittedAt: string } | null;
  origin?:
    | { kind: 'NOTARY' }
    | {
        kind: 'EXTERNAL_ENTRY';
        stageReachedOn: string;
        known?: { acceptedOn?: string | null };
      };
}): string | null {
  const candidates = [detail.filingSubmission?.submittedAt];
  if (detail.origin?.kind === 'EXTERNAL_ENTRY') {
    candidates.push(detail.origin.stageReachedOn);
  }
  const sorted = candidates
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .sort();
  return sorted.at(-1) ?? null;
}

function hasSceneWritePermission(
  scene: CaseAiSceneKey,
  actor: ActorContext,
  detail: {
    stage: string;
    canScheduleHearing: boolean;
    canCorrectHearing: boolean;
    canRegisterAcceptance: boolean;
    canRegisterJudgment: boolean;
    canCorrectJudgment: boolean;
    canEarlyClose: boolean;
    canRecordClosure: boolean;
    canUpdateClosureSettlement: boolean;
    canSupplementPaymentProof: boolean;
    canCorrectClosure: boolean;
  },
): boolean {
  const isInternal = actor.lawyerAccountId === undefined;
  switch (scene) {
    case 'CASE_HEARING_SUMMONS':
      return (
        (detail.stage === 'WAITING_HEARING' && detail.canScheduleHearing) ||
        (detail.stage === 'WAITING_JUDGMENT' &&
          detail.canCorrectHearing &&
          isInternal)
      );
    case 'CASE_ACCEPTANCE_NOTICE':
      return (
        detail.stage === 'WAITING_FORMAL_ACCEPTANCE' &&
        detail.canRegisterAcceptance
      );
    case 'CASE_PAYMENT_RECEIPT':
      return (
        detail.canEarlyClose ||
        detail.canRecordClosure ||
        detail.canUpdateClosureSettlement ||
        detail.canSupplementPaymentProof ||
        detail.canCorrectClosure
      );
    case 'CASE_JUDGMENT_DOCUMENT':
      return (
        detail.stage === 'WAITING_JUDGMENT' &&
        (detail.canRegisterJudgment ||
          (detail.canCorrectJudgment && isInternal))
      );
  }
}

@Injectable()
export class CaseAiExtractionService {
  constructor(
    private readonly cases: CaseReadService,
    private readonly aiConfig: AiConfigService,
    private readonly aiGuard: AiGuardService,
    private readonly aiLogs: AiExtractionLogService,
    @Inject(AI_VISION_PROVIDER)
    private readonly provider: VisionExtractionProvider,
  ) {}

  getStatus(): CaseAiStatusResult {
    const status = this.aiConfig.getStatus();
    return {
      enabled: status.enabled,
      ...(status.reason ? { reason: status.reason } : {}),
      maxPages: status.maxPages,
      supportedScenes: SUPPORTED_CASE_AI_SCENES,
    };
  }

  async extract(
    actor: ActorContext,
    caseId: string,
    input: ExtractCaseDocumentInput,
  ): Promise<CaseAiExtractionResult> {
    const config = this.aiConfig.getStatus();
    if (!config.enabled || !config.model) {
      const code =
        config.reason === 'MISCONFIGURED'
          ? 'AI_EXTRACTION_UNAVAILABLE'
          : 'AI_EXTRACTION_DISABLED';
      throw new ServiceUnavailableException({
        code,
        message:
          config.reason === 'MISCONFIGURED'
            ? 'AI 识别服务配置不完整，请联系管理员或手动录入'
            : '当前环境未启用 AI 辅助录入，请手动录入',
      });
    }

    if (!isCaseAiSceneKey(input.scene)) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: `不支持的识别场景：${input.scene || '空'}`,
      });
    }
    const scene = input.scene;

    // 复用 CaseReadService 校验部门隔离、律师承办归属与阶段可办权限。
    const detail = await this.cases.get(actor, caseId);
    if (!hasSceneWritePermission(scene, actor, detail)) {
      throw new ForbiddenException({
        code: 'ACTION_FORBIDDEN',
        message: '当前案件阶段或账号无权办理该业务场景',
      });
    }

    const files = input.files ?? [];
    if (files.length === 0 || files.length > config.maxPages) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: `请上传 1～${config.maxPages} 张图片文件`,
      });
    }

    let totalBytes = 0;
    const visionImages: VisionImageInput[] = [];
    const resolvedPages: number[] = [];

    for (let index = 0; index < files.length; index += 1) {
      const file = files[index]!;
      if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `第 ${index + 1} 张图片内容为空`,
        });
      }
      if (file.buffer.length > MAX_FILE_BYTES) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `第 ${index + 1} 张图片超过单页 2MB 上限`,
        });
      }
      totalBytes += file.buffer.length;
      if (totalBytes > MAX_TOTAL_BYTES) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: '单次识别图片总大小超过 12MB 上限，请减少页数',
        });
      }
      const mimeType = detectImageMimeType(file.buffer);
      if (!mimeType) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `第 ${index + 1} 个文件不是有效的 JPEG/PNG/WEBP 图片`,
        });
      }
      const candidatePage = input.pageNumbers?.[index];
      const page =
        typeof candidatePage === 'number' &&
        Number.isInteger(candidatePage) &&
        candidatePage >= 1
          ? candidatePage
          : index + 1;
      resolvedPages.push(page);
      visionImages.push({
        page,
        mimeType,
        buffer: file.buffer,
      });
    }

    let releaseGuard: (() => void) | null = null;
    try {
      releaseGuard = this.aiGuard.acquire({
        actorUserId: actor.userId,
        departmentId: actor.departmentId,
        targetId: caseId,
        sceneKey: input.scene,
      });
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 429) {
        await this.aiLogs.record({
          departmentId: actor.departmentId,
          actorUserId: actor.userId,
          targetType: 'CASE',
          targetId: caseId,
          sceneKey: input.scene,
          providerModel: config.model,
          pageCount: visionImages.length,
          status: 'RATE_LIMITED',
          errorCode: 'AI_RATE_LIMITED',
          durationMs: 0,
        });
      }
      throw error;
    }

    const startedAt = Date.now();
    let logStatus: AiExtractionLogStatus = 'FAILED';
    let logErrorCode: string | null = null;
    let promptTokens: number | null = null;
    let completionTokens: number | null = null;
    let usedModel = config.model;
    let extractedKeys: string[] = [];
    let hasCaseMismatch = false;

    try {
      const sceneSpec = getCaseAiSceneSpec(scene);
      const response = await this.provider.extract({
        systemPrompt: sceneSpec.systemPrompt,
        userPrompt: sceneSpec.buildUserPrompt(resolvedPages),
        images: visionImages,
        maxTokens: sceneSpec.maxTokens,
        signal: input.signal,
      });
      usedModel = response.model;
      promptTokens = response.promptTokens;
      completionTokens = response.completionTokens;

      const caseAnchor: CaseAnchorFact = {
        courtCaseNo:
          detail.acceptance?.courtCaseNo ?? detail.courtCaseNo ?? null,
        courtName:
          detail.acceptance?.court?.name ??
          detail.filingSubmission?.court?.name ??
          ('courtName' in detail ? detail.courtName : null) ??
          null,
        plaintiffNames: [
          detail.rightsHolder?.name,
          detail.customer?.name,
        ].filter((v): v is string => typeof v === 'string' && v.length > 0),
        defendantNames: detail.defendants
          .map((d) => d.name)
          .filter((v): v is string => typeof v === 'string' && v.length > 0),
        acceptanceDate: resolveAcceptanceDate(detail),
        acceptanceMinDate: resolveAcceptanceMinDate(detail),
      };

      const parsed = sceneSpec.parse(
        response.rawJsonText,
        resolvedPages,
        caseAnchor,
      );
      if (!parsed) {
        logErrorCode = 'AI_INVALID_OUTPUT';
        throw new UnprocessableEntityException({
          code: 'AI_INVALID_OUTPUT',
          message: '模型输出无法解析为有效结构化字段，请换清晰图片或手工录入',
        });
      }
      if (parsed.multiTransactionRejected) {
        logErrorCode = 'AI_MULTI_TRANSACTION_UNSUPPORTED';
        throw new UnprocessableEntityException({
          code: 'AI_MULTI_TRANSACTION_UNSUPPORTED',
          message:
            '检测到多笔交易记录，系统不会自动合计，请裁剪单笔回单或手工录入',
        });
      }

      extractedKeys = parsed.fields
        .filter((f) => f.value !== null && !f.readonlyReference)
        .map((f) => f.key);
      hasCaseMismatch = parsed.caseMismatches.length > 0;
      logStatus = 'SUCCEEDED';

      const durationMs = Date.now() - startedAt;
      const logId = await this.aiLogs.record({
        departmentId: actor.departmentId,
        actorUserId: actor.userId,
        targetType: 'CASE',
        targetId: caseId,
        sceneKey: scene,
        providerModel: usedModel,
        pageCount: visionImages.length,
        status: logStatus,
        errorCode: null,
        durationMs,
        promptTokens,
        completionTokens,
        extractedKeys,
        hasCaseMismatch,
      });

      return {
        logId,
        scene,
        fields: parsed.fields,
        caseMismatches: parsed.caseMismatches,
        hasCaseNoMismatch: parsed.hasCaseNoMismatch,
        warnings: parsed.warnings,
        durationMs,
      };
    } catch (error) {
      if (error instanceof AiAbortedError) {
        logStatus = 'CANCELLED';
        logErrorCode = error.code;
        await this.aiLogs.record({
          departmentId: actor.departmentId,
          actorUserId: actor.userId,
          targetType: 'CASE',
          targetId: caseId,
          sceneKey: input.scene,
          providerModel: usedModel,
          pageCount: visionImages.length,
          status: logStatus,
          errorCode: logErrorCode,
          durationMs: Date.now() - startedAt,
        });
        throw new HttpException(
          { code: error.code, message: error.message },
          499,
        );
      }
      if (error instanceof AiTimeoutError) {
        logStatus = 'TIMEOUT';
        logErrorCode = error.code;
        await this.aiLogs.record({
          departmentId: actor.departmentId,
          actorUserId: actor.userId,
          targetType: 'CASE',
          targetId: caseId,
          sceneKey: input.scene,
          providerModel: usedModel,
          pageCount: visionImages.length,
          status: logStatus,
          errorCode: logErrorCode,
          durationMs: Date.now() - startedAt,
        });
        throw new HttpException(
          { code: error.code, message: error.message },
          504,
        );
      }
      if (error instanceof AiUpstreamError) {
        logStatus = 'FAILED';
        logErrorCode = error.code;
        await this.aiLogs.record({
          departmentId: actor.departmentId,
          actorUserId: actor.userId,
          targetType: 'CASE',
          targetId: caseId,
          sceneKey: input.scene,
          providerModel: usedModel,
          pageCount: visionImages.length,
          status: logStatus,
          errorCode: logErrorCode,
          durationMs: Date.now() - startedAt,
        });
        throw new HttpException(
          { code: error.code, message: error.message },
          502,
        );
      }
      if (error instanceof AiUnavailableError) {
        logStatus = 'FAILED';
        logErrorCode = error.code;
        await this.aiLogs.record({
          departmentId: actor.departmentId,
          actorUserId: actor.userId,
          targetType: 'CASE',
          targetId: caseId,
          sceneKey: input.scene,
          providerModel: usedModel,
          pageCount: visionImages.length,
          status: logStatus,
          errorCode: logErrorCode,
          durationMs: Date.now() - startedAt,
        });
        throw new ServiceUnavailableException({
          code: error.code,
          message: error.message,
        });
      }
      if (error instanceof UnprocessableEntityException) {
        await this.aiLogs.record({
          departmentId: actor.departmentId,
          actorUserId: actor.userId,
          targetType: 'CASE',
          targetId: caseId,
          sceneKey: input.scene,
          providerModel: usedModel,
          pageCount: visionImages.length,
          status: 'FAILED',
          errorCode: logErrorCode ?? 'AI_INVALID_OUTPUT',
          durationMs: Date.now() - startedAt,
          promptTokens,
          completionTokens,
        });
        throw error;
      }
      logStatus = 'FAILED';
      logErrorCode = 'AI_UPSTREAM_ERROR';
      await this.aiLogs.record({
        departmentId: actor.departmentId,
        actorUserId: actor.userId,
        targetType: 'CASE',
        targetId: caseId,
        sceneKey: input.scene,
        providerModel: usedModel,
        pageCount: visionImages.length,
        status: logStatus,
        errorCode: logErrorCode,
        durationMs: Date.now() - startedAt,
      });
      throw error;
    } finally {
      releaseGuard?.();
    }
  }
}
