import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { AccessControlService } from '../../access-control/access-control.service';
import { ActorContext } from '../../access-control/actor-context';
import {
  normalizeTrimmedText,
  parseStrictDateOnly,
} from '../../common/legacy-input';
import { DatabaseService } from '../../database/database.service';

export type NotaryLegacyInput = {
  notarizationType?: string | null;
  notarizationPlatform?: string | null;
  notarizationNumber?: string | null;
  notaryOffice?: string | null;
  senderName?: string | null;
  senderPhone?: string | null;
  senderAddress?: string | null;
  senderTracking?: string | null;
  forensicsOpenOn?: string | null;
  forensicsConfirmOn?: string | null;
  forensicsApproveOn?: string | null;
  forensicsIssueOn?: string | null;
  uploadOn?: string | null;
  checkOpinion?: string | null;
  checkNote?: string | null;
  checkResult?: string | null;
  checkInfo?: string | null;
};

/** 旧库公证与寄件字段维护。 */
@Injectable()
export class NotaryLegacyService {
  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly access?: AccessControlService,
  ) {}

  async update(
    actor: ActorContext,
    matterId: string,
    input: NotaryLegacyInput,
  ): Promise<{ id: string }> {
    if (
      actor.lawyerAccountId ||
      actor.clientCustomerId ||
      actor.notaryOfficeId
    )
      throw new ForbiddenException({ code: 'NOTARY_ACTION_FORBIDDEN' });
    const scope = this.access
      ? await this.access.buildLeadScope(actor, 'lead.read')
      : undefined;
    const found = await this.db.notaryMatter.findFirst({
      where: {
        id: matterId,
        departmentId: actor.departmentId,
        ...(scope ? { sourceLead: scope } : {}),
      },
      select: { id: true },
    });
    if (!found) throw new NotFoundException({ code: 'NOTARY_NOT_FOUND' });

    const data: Record<string, Date | string | null> = {};
    if (input.notarizationType !== undefined)
      data.legacyNotarizationType = normalizeTrimmedText(
        input.notarizationType,
      );
    if (input.notarizationPlatform !== undefined)
      data.legacyNotarizationPlatform = normalizeTrimmedText(
        input.notarizationPlatform,
      );
    if (input.notarizationNumber !== undefined)
      data.legacyNotarizationNumber = normalizeTrimmedText(
        input.notarizationNumber,
      );
    if (input.notaryOffice !== undefined)
      data.legacyNotaryOffice = normalizeTrimmedText(input.notaryOffice);
    if (input.senderName !== undefined)
      data.legacySenderName = normalizeTrimmedText(input.senderName);
    if (input.senderPhone !== undefined)
      data.legacySenderPhone = normalizeTrimmedText(input.senderPhone);
    if (input.senderAddress !== undefined)
      data.legacySenderAddress = normalizeTrimmedText(input.senderAddress);
    if (input.senderTracking !== undefined)
      data.legacySenderTracking = normalizeTrimmedText(input.senderTracking);
    if (input.uploadOn !== undefined)
      data.legacyUploadOn = parseStrictDateOnly(input.uploadOn);
    if (input.forensicsOpenOn !== undefined)
      data.legacyForensicsOpenOn = parseStrictDateOnly(input.forensicsOpenOn);
    if (input.forensicsConfirmOn !== undefined)
      data.legacyForensicsConfirmOn = parseStrictDateOnly(
        input.forensicsConfirmOn,
      );
    if (input.forensicsApproveOn !== undefined)
      data.legacyForensicsApproveOn = parseStrictDateOnly(
        input.forensicsApproveOn,
      );
    if (input.forensicsIssueOn !== undefined)
      data.legacyForensicsIssueOn = parseStrictDateOnly(
        input.forensicsIssueOn,
      );
    if (input.checkOpinion !== undefined)
      data.legacyForensicsCheckOpinion = normalizeTrimmedText(
        input.checkOpinion,
      );
    if (input.checkNote !== undefined)
      data.legacyForensicsCheckNote = normalizeTrimmedText(input.checkNote);
    if (input.checkResult !== undefined)
      data.legacyForensicsCheckResult = normalizeTrimmedText(
        input.checkResult,
      );
    if (input.checkInfo !== undefined)
      data.legacyForensicsCheckInfo = normalizeTrimmedText(input.checkInfo);

    if (Object.keys(data).length > 0) {
      await this.db.notaryMatter.update({
        where: { id: matterId },
        data,
      });
    }
    return { id: matterId };
  }
}
