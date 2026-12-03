import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { AccessControlService } from '../../access-control/access-control.service';
import { ActorContext } from '../../access-control/actor-context';
import { DatabaseService } from '../../database/database.service';
import { Prisma } from '../../generated/prisma/client';
import { MaterialService } from '../materials';
import { CaseComplaintService } from './case-complaint.service';
import {
  extractComplaintText,
  extractComplaintZip,
  matchComplaintFileToCase,
  type ComplaintMatchCandidate,
} from './case-complaint-batch-upload-zip';
import { caseListMembershipWhere } from './case-list-query';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export type CommitComplaintBatchItemInput = {
  caseId: string;
  expectedVersion: number;
  submittedOn?: string | null;
  amountState?: 'KNOWN' | 'PENDING';
  amount?: string | null;
  pendingReason?: string | null;
  filePaths: string[];
};

export type CommitComplaintBatchInput = {
  items: CommitComplaintBatchItemInput[];
};

export type ComplaintBatchUploadParseResult = {
  candidates: ComplaintMatchCandidate[];
  files: Array<{
    pathInZip: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    matchedCaseId: string | null;
    matchedFields: string[];
    extractedPreview: string;
  }>;
  skippedFiles: Array<{
    pathInZip: string;
    filename: string;
    reason: string;
  }>;
};

export type ComplaintBatchUploadCommitResult = {
  results: Array<{
    caseId: string;
    businessNo: string;
    ok: boolean;
    version?: number;
    error?: string;
  }>;
};

function readExternalShopName(known: unknown): string | null {
  if (typeof known !== 'object' || known === null || Array.isArray(known)) {
    return null;
  }
  const value = (known as Record<string, unknown>).shopName;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function errorMessage(error: unknown): string {
  if (error instanceof HttpException) {
    const response = error.getResponse();
    if (
      typeof response === 'object' &&
      response !== null &&
      typeof (response as { message?: unknown }).message === 'string'
    ) {
      return (response as { message: string }).message;
    }
    return error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return '提交诉状失败，请重试';
}

@Injectable()
export class CaseComplaintBatchUploadService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AccessControlService,
    private readonly materials: MaterialService,
    private readonly caseComplaint: CaseComplaintService,
  ) {}

  private async ensureActorCanUseBatch(
    actor: ActorContext,
  ): Promise<'INTERNAL' | 'LAWYER'> {
    if (
      actor.notaryOfficeId !== undefined ||
      actor.clientCustomerId !== undefined
    ) {
      throw new ForbiddenException({
        code: 'ACTION_FORBIDDEN',
        message: '当前账号无权批量上传诉状',
      });
    }
    const account = await this.database.userAccount.findUnique({
      where: { id: actor.userId },
      select: { accountType: true, active: true },
    });
    if (!account?.active) {
      throw new ForbiddenException({
        code: 'ACTION_FORBIDDEN',
        message: '当前账号不可用',
      });
    }
    if (account.accountType === 'LAWYER') {
      if (actor.lawyerAccountId !== actor.userId) {
        throw new ForbiddenException({
          code: 'ACTION_FORBIDDEN',
          message: '当前律师账号上下文无效',
        });
      }
      return 'LAWYER';
    }
    if (
      account.accountType !== 'INTERNAL' ||
      actor.lawyerAccountId !== undefined
    ) {
      throw new ForbiddenException({
        code: 'ACTION_FORBIDDEN',
        message: '当前账号无权批量上传诉状',
      });
    }
    return 'INTERNAL';
  }

  private async loadEligibleCandidates(
    actor: ActorContext,
  ): Promise<ComplaintMatchCandidate[]> {
    const principal = await this.ensureActorCanUseBatch(actor);
    const select = {
      id: true,
      businessNo: true,
      version: true,
      departmentId: true,
      responsibleUserId: true,
      responsibleMembership: { select: { teamId: true } },
      customer: { select: { name: true } },
      rightsHolder: { select: { name: true } },
      routineProfile: { select: { shopName: true } },
      sourceLead: { select: { shopName: true } },
      externalEntry: { select: { known: true } },
      defendants: {
        where: { disabledAt: null },
        select: { name: true },
        orderBy: { id: 'asc' },
      },
    } satisfies Prisma.CaseSelect;
    const records = await this.database.case.findMany({
      where: {
        departmentId: actor.departmentId,
        stage: 'WAITING_COMPLAINT',
        ...caseListMembershipWhere(),
        ...(principal === 'LAWYER'
          ? {
              lawyers: {
                some: {
                  role: 'PRIMARY',
                  endedAt: null,
                  lawyer: {
                    accountBinding: {
                      is: {
                        userId: actor.userId,
                        departmentId: actor.departmentId,
                        active: true,
                      },
                    },
                  },
                },
              },
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: 500,
      select,
    });

    const candidates: ComplaintMatchCandidate[] = [];
    for (const record of records) {
      if (principal === 'INTERNAL') {
        const allowed = await this.access.canAuthorizeCase(
          actor,
          'case.complaint.submit',
          {
            departmentId: record.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          },
        );
        if (!allowed) continue;
      }
      candidates.push({
        id: record.id,
        businessNo: record.businessNo,
        version: record.version,
        plaintiffName: record.rightsHolder?.name ?? null,
        customerName: record.customer?.name ?? null,
        defendantNames: record.defendants
          .map((item) => item.name.trim())
          .filter(Boolean),
        shopName:
          record.routineProfile?.shopName ??
          record.sourceLead?.shopName ??
          readExternalShopName(record.externalEntry?.known),
      });
    }
    return candidates;
  }

  async parse(
    actor: ActorContext,
    zipBuffer: Buffer,
  ): Promise<ComplaintBatchUploadParseResult> {
    const candidates = await this.loadEligibleCandidates(actor);
    const { files, skippedFiles } = extractComplaintZip(zipBuffer);

    const parsedFiles = files.map((file) => {
      const { text } = extractComplaintText(file.mimeType, file.data);
      const match = matchComplaintFileToCase(text, file.filename, candidates);
      return {
        pathInZip: file.pathInZip,
        filename: file.filename,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        matchedCaseId: match.matchedCaseId,
        matchedFields: match.matchedFields,
        extractedPreview: match.extractedPreview,
      };
    });

    return {
      candidates,
      files: parsedFiles,
      skippedFiles,
    };
  }

  private validateCommitInput(
    input: CommitComplaintBatchInput,
  ): CommitComplaintBatchItemInput[] {
    if (
      !input ||
      !Array.isArray(input.items) ||
      input.items.length < 1 ||
      input.items.length > 100
    ) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '请至少选择一个待提交案件',
      });
    }
    const seenCases = new Set<string>();
    for (const item of input.items) {
      if (
        !item ||
        typeof item.caseId !== 'string' ||
        !UUID_RE.test(item.caseId) ||
        seenCases.has(item.caseId) ||
        !Number.isInteger(item.expectedVersion) ||
        item.expectedVersion < 1 ||
        !Array.isArray(item.filePaths) ||
        item.filePaths.length < 1 ||
        item.filePaths.length > 10 ||
        item.filePaths.some(
          (filePath) => typeof filePath !== 'string' || !filePath,
        )
      ) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: '批量提交案件参数无效',
        });
      }
      seenCases.add(item.caseId);
    }
    return input.items;
  }

  async commit(
    actor: ActorContext,
    zipBuffer: Buffer,
    input: CommitComplaintBatchInput,
  ): Promise<ComplaintBatchUploadCommitResult> {
    await this.ensureActorCanUseBatch(actor);
    const items = this.validateCommitInput(input);
    const { files } = extractComplaintZip(zipBuffer);
    const fileMap = new Map(files.map((file) => [file.pathInZip, file]));

    const caseRecords = await this.database.case.findMany({
      where: {
        departmentId: actor.departmentId,
        id: { in: items.map((item) => item.caseId) },
      },
      select: { id: true, businessNo: true },
    });
    const businessNoMap = new Map(
      caseRecords.map((item) => [item.id, item.businessNo]),
    );

    const results: ComplaintBatchUploadCommitResult['results'] = [];

    for (const item of items) {
      const businessNo = businessNoMap.get(item.caseId) ?? item.caseId;
      try {
        const contentVersionIds: string[] = [];
        for (const filePath of item.filePaths) {
          const extractedFile = fileMap.get(filePath);
          if (!extractedFile) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: `压缩包中找不到文件：${filePath}`,
            });
          }
          const draft = await this.materials.createUploadDraft(actor, {
            ownerType: 'CASE',
            ownerId: item.caseId,
            category: 'COMPLAINT',
            purpose: 'COMPLAINT',
            originalFilename: extractedFile.filename,
            declaredMimeType: extractedFile.mimeType,
          });
          const finalized = await this.materials.finalizeUpload(
            actor,
            draft.id,
            Readable.from([extractedFile.data]),
          );
          contentVersionIds.push(finalized.contentVersionId);
        }

        const amountState = item.amountState === 'KNOWN' ? 'KNOWN' : 'PENDING';
        const trimmedReason = item.pendingReason?.trim() ?? '';
        const submitted = await this.caseComplaint.submit(actor, item.caseId, {
          expectedVersion: item.expectedVersion,
          idempotencyKey: `batch-complaint-${randomUUID()}`,
          submittedOn: item.submittedOn ?? null,
          amountState,
          amount:
            amountState === 'KNOWN' ? (item.amount?.trim() ?? null) : null,
          pendingReason:
            amountState === 'PENDING'
              ? trimmedReason || '批量上传诉状暂定，待起诉确认'
              : null,
          complaintContentVersionIds: contentVersionIds,
          authorizationContentVersionIds: [],
        });

        results.push({
          caseId: item.caseId,
          businessNo,
          ok: true,
          version: submitted.version,
        });
      } catch (error) {
        results.push({
          caseId: item.caseId,
          businessNo,
          ok: false,
          error: errorMessage(error),
        });
      }
    }

    return { results };
  }
}
