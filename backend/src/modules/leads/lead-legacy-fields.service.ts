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

export type LeadLegacyFieldsInput = {
  clueSource?: string | null;
  approvedOn?: string | null;
  confirmedOn?: string | null;
  purchasedOn?: string | null;
  reviewOpinion?: string | null;
  reviewNote?: string | null;
};

/** 旧库线索流程字段维护：内部授权运营直接通过 Prisma 更新线索快照字段。 */
@Injectable()
export class LeadLegacyFieldsService {
  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly access?: AccessControlService,
  ) {}

  async update(
    actor: ActorContext,
    leadId: string,
    input: LeadLegacyFieldsInput,
  ): Promise<{ id: string }> {
    if (
      actor.lawyerAccountId ||
      actor.clientCustomerId ||
      actor.notaryOfficeId
    )
      throw new ForbiddenException({ code: 'LEAD_ACTION_FORBIDDEN' });
    const scope = this.access
      ? await this.access.buildLeadScope(actor, 'lead.read')
      : { departmentId: actor.departmentId };
    const found = await this.db.lead.findFirst({
      where: { id: leadId, ...scope },
      select: { id: true },
    });
    if (!found) throw new NotFoundException({ code: 'LEAD_NOT_FOUND' });

    const data: Record<string, Date | string | null> = {};
    if (input.clueSource !== undefined)
      data.legacyClueSource = normalizeTrimmedText(input.clueSource);
    if (input.approvedOn !== undefined)
      data.legacyApprovedOn = parseStrictDateOnly(input.approvedOn);
    if (input.confirmedOn !== undefined)
      data.legacyConfirmedOn = parseStrictDateOnly(input.confirmedOn);
    if (input.purchasedOn !== undefined)
      data.legacyPurchasedOn = parseStrictDateOnly(input.purchasedOn);
    if (input.reviewOpinion !== undefined)
      data.legacyReviewOpinion = normalizeTrimmedText(input.reviewOpinion);
    if (input.reviewNote !== undefined)
      data.legacyReviewNote = normalizeTrimmedText(input.reviewNote);

    if (Object.keys(data).length > 0) {
      await this.db.lead.update({
        where: { id: leadId },
        data,
      });
    }
    return { id: leadId };
  }
}
