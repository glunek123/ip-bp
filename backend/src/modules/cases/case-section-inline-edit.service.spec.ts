import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { CaseSectionInlineEditService } from './case-section-inline-edit.service';

describe('CaseSectionInlineEditService', () => {
  const actor = {
    userId: 'user-1',
    departmentId: 'dept-1',
    authorizationRevision: 1,
  };

  function createService() {
    const tx = {
      case: {
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockResolvedValue({ id: 'case-1' }),
      },
      caseExternalEntry: {
        update: jest.fn().mockResolvedValue({ id: 'entry-1' }),
      },
      auditEvent: {
        create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    const db = {
      ...tx,
      case: {
        ...tx.case,
        findFirst: jest.fn(),
      },
      $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) =>
        fn(tx),
      ),
    };
    const access = { authorizeCase: jest.fn().mockResolvedValue(undefined) };
    return {
      db,
      tx,
      access,
      service: new CaseSectionInlineEditService(db as never, access as never),
    };
  }

  function allowCase(db: { case: { findFirst: jest.Mock } }): void {
    db.case.findFirst.mockResolvedValueOnce({
      id: 'case-1',
      departmentId: 'dept-1',
      responsibleUserId: 'user-1',
      responsibleMembership: { teamId: null },
    });
  }

  it('rejects external identities', async () => {
    const { service } = createService();
    await expect(
      service.update({ ...actor, lawyerAccountId: 'lawyer-1' }, 'case-1', {
        section: 'judgment',
        fields: {},
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a case outside the actor department', async () => {
    const { db, service } = createService();
    db.case.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.update(actor, 'case-1', {
        section: 'judgment',
        fields: { judgmentRemark: '备注' },
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects fields that belong to another card', async () => {
    const { db, service } = createService();
    allowCase(db);
    await expect(
      service.update(actor, 'case-1', {
        section: 'judgment',
        fields: { executionNo: 'EX-1' },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an invalid judgment amount', async () => {
    const { db, service } = createService();
    allowCase(db);
    await expect(
      service.update(actor, 'case-1', {
        section: 'judgment',
        fields: { judgmentAmount: '一百元' },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('writes the second instance facts and records before/after values', async () => {
    const { db, tx, service } = createService();
    allowCase(db);
    tx.case.findUnique.mockResolvedValueOnce({
      legacySecondInstanceCourt: '原法院',
      legacySecondInstanceAcceptedOn: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await service.update(actor, 'case-1', {
      section: 'second-instance',
      reason: '法院补录',
      fields: {
        secondInstanceCourt: '新法院',
        secondInstanceAcceptedOn: '2026-02-02',
        secondInstanceRemark: null,
      },
    });

    expect(result).toEqual({
      id: 'case-1',
      updatedCount: 2,
      auditEventId: 'audit-1',
    });
    // 只写补充列，绝不触碰工作流状态列。
    expect(tx.case.update).toHaveBeenCalledWith({
      where: { id: 'case-1' },
      data: {
        legacySecondInstanceCourt: '新法院',
        legacySecondInstanceAcceptedOn: new Date('2026-02-02T00:00:00.000Z'),
        legacySecondInstanceRemark: null,
      },
    });
    expect(tx.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'case.section.edited',
        resourceType: 'CASE',
        resourceId: 'case-1',
        details: {
          section: 'second-instance',
          sectionLabel: '二审信息',
          reason: '法院补录',
          changes: [
            {
              key: 'secondInstanceCourt',
              label: '二审法院',
              before: '原法院',
              after: '新法院',
            },
            {
              key: 'secondInstanceAcceptedOn',
              label: '二审受理日',
              before: '2026-01-01',
              after: '2026-02-02',
            },
          ],
        },
      }),
      select: { id: true },
    });
  });

  it('stores judgment and closure amounts as two-decimal yuan', async () => {
    const { db, tx, service } = createService();
    allowCase(db);
    allowCase(db);
    tx.case.findUnique.mockResolvedValueOnce({});

    await service.update(actor, 'case-1', {
      section: 'judgment',
      fields: { judgmentAmount: '1.5' },
    });
    expect(tx.case.update).toHaveBeenCalledWith({
      where: { id: 'case-1' },
      data: { legacyJudgmentAmount: '1.50' },
    });

    tx.case.findUnique.mockResolvedValueOnce({});
    await service.update(actor, 'case-1', {
      section: 'closure-info',
      fields: { closureAmount: '100' },
    });
    expect(tx.case.update).toHaveBeenLastCalledWith({
      where: { id: 'case-1' },
      data: { legacyClosureAmount: '100.00' },
    });
  });

  it('skips the audit log when nothing actually changes', async () => {
    const { db, tx, service } = createService();
    allowCase(db);
    tx.case.findUnique.mockResolvedValueOnce({
      legacyJudgmentRemark: '原备注',
    });

    const result = await service.update(actor, 'case-1', {
      section: 'judgment',
      fields: { judgmentRemark: '原备注' },
    });

    expect(result).toEqual({
      id: 'case-1',
      updatedCount: 0,
      auditEventId: null,
    });
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
  });

  it('treats a stored decimal and its two-decimal text as the same value', async () => {
    const { db, tx, service } = createService();
    allowCase(db);
    // Prisma Decimal 的字符串化可能是 1500.5，入库后按两位小数存 1500.50。
    tx.case.findUnique.mockResolvedValueOnce({
      legacyJudgmentAmount: { toFixed: () => '1500.50' },
    });

    const result = await service.update(actor, 'case-1', {
      section: 'judgment',
      fields: { judgmentAmount: '1500.50' },
    });

    expect(result.updatedCount).toBe(0);
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
  });

  it('defaults the audit reason when none is provided', async () => {
    const { db, tx, service } = createService();
    allowCase(db);
    tx.case.findUnique.mockResolvedValueOnce({});

    await service.update(actor, 'case-1', {
      section: 'closure-info',
      fields: { closureMethod: '调解结案' },
    });

    const created = tx.auditEvent.create.mock.calls[0][0].data;
    expect(created.details.reason).toBe('运营卡片更正（未填写原因）');
  });
  it('lists card corrections for internal operators only', async () => {
    const { db, tx, service } = createService();
    allowCase(db);
    tx.auditEvent.findMany.mockResolvedValueOnce([
      {
        id: 'audit-1',
        action: 'case.section.edited',
        details: {
          section: 'judgment',
          sectionLabel: '判决信息',
          reason: '判决书更正',
          changes: [
            {
              key: 'judgmentAmount',
              label: '一审判赔金额',
              before: '100.00',
              after: '150.00',
            },
          ],
        },
        createdAt: new Date('2026-11-30T03:00:00.000Z'),
        actorUser: { displayName: '运营甲' },
      },
    ]);

    const records = await service.list(actor, 'case-1');
    expect(records).toEqual([
      {
        id: 'audit-1',
        action: 'case.section.edited',
        section: 'judgment',
        sectionLabel: '判决信息',
        reason: '判决书更正',
        changes: [
          {
            key: 'judgmentAmount',
            label: '一审判赔金额',
            before: '100.00',
            after: '150.00',
          },
        ],
        recordedAt: '2026-11-30T03:00:00.000Z',
        actorName: '运营甲',
      },
    ]);
  });

  it('never exposes the correction trail to external identities', async () => {
    const { service } = createService();
    await expect(
      service.list({ ...actor, lawyerAccountId: 'lawyer-1' }, 'case-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('rejects notary office accounts as external identities', async () => {
    const { service } = createService();
    await expect(
      service.update({ ...actor, notaryOfficeId: 'office-1' }, 'case-1', {
        section: 'judgment',
        fields: { judgmentRemark: '备注' },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.list({ ...actor, notaryOfficeId: 'office-1' }, 'case-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('parses the submit date as a date instead of free text', async () => {
    const { db, tx, service } = createService();
    allowCase(db);
    await service.update(actor, 'case-1', {
      section: 'case-info',
      fields: { submitRegisterOn: '2026-03-04' },
    });
    expect(tx.case.update).toHaveBeenCalledWith({
      where: { id: 'case-1' },
      data: { legacySubmitRegisterOn: new Date('2026-03-04T00:00:00.000Z') },
    });
  });

  it('rejects an amount that does not fit the numeric column', async () => {
    const { db, service } = createService();
    allowCase(db);
    await expect(
      service.update(actor, 'case-1', {
        section: 'judgment',
        fields: { judgmentAmount: '123456789012345' },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not write anything when the submitted values are unchanged', async () => {
    const { db, tx, service } = createService();
    allowCase(db);
    tx.case.findUnique.mockResolvedValueOnce({
      legacyJudgmentRemark: '原备注',
    });

    const result = await service.update(actor, 'case-1', {
      section: 'judgment',
      fields: { judgmentRemark: '原备注' },
    });

    expect(result.updatedCount).toBe(0);
    expect(tx.case.update).not.toHaveBeenCalled();
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
  });

  it('edits first-instance judgeName and syncs externalEntry courtCaseNo when no formal acceptance exists', async () => {
    const { db, tx, service } = createService();
    allowCase(db);
    tx.case.findUnique.mockResolvedValueOnce({
      courtCaseNo: 'OLD-NO',
      judgeName: null,
      currentAcceptanceId: null,
      externalEntry: {
        id: 'entry-1',
        known: { courtCaseNo: 'OLD-NO', courtName: '一审法院' },
      },
    });
    const result = await service.update(actor, 'case-1', {
      section: 'first-instance',
      fields: { courtCaseNo: '（2026）沪0104民初999号', judgeName: '张法官' },
    });
    expect(result.updatedCount).toBe(2);
    expect(tx.case.update).toHaveBeenCalledWith({
      where: { id: 'case-1' },
      data: { courtCaseNo: '（2026）沪0104民初999号', judgeName: '张法官' },
    });
    expect(tx.caseExternalEntry.update).toHaveBeenCalledWith({
      where: { id: 'entry-1' },
      data: {
        known: {
          courtCaseNo: '（2026）沪0104民初999号',
          courtName: '一审法院',
        },
      },
    });
  });

  it('rejects editing courtCaseNo directly when a formal acceptance exists', async () => {
    const { db, tx, service } = createService();
    allowCase(db);
    tx.case.findUnique.mockResolvedValueOnce({
      courtCaseNo: '（2026）沪0104民初1号',
      currentAcceptanceId: 'acc-1',
      externalEntry: null,
    });
    await expect(
      service.update(actor, 'case-1', {
        section: 'first-instance',
        fields: { courtCaseNo: '（2026）沪0104民初2号' },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.case.update).not.toHaveBeenCalled();
  });

  describe('updateStage', () => {
    it('updates stage and writes an audit event', async () => {
      const { db, tx, service } = createService();
      allowCase(db);
      tx.case.findUnique.mockResolvedValueOnce({
        stage: 'WAITING_COMPLAINT',
        version: 2,
        archive: null,
        earlyArchive: null,
        closure: null,
        earlyClosure: null,
        executionFinish: null,
      });
      tx.case.update.mockResolvedValueOnce({
        stage: 'WAITING_FILING',
        version: 3,
      });

      const result = await service.updateStage(actor, 'case-1', {
        stage: 'WAITING_FILING',
      });

      expect(result).toEqual({
        id: 'case-1',
        stage: 'WAITING_FILING',
        version: 3,
        auditEventId: 'audit-1',
      });
      expect(tx.case.update).toHaveBeenCalledWith({
        where: { id: 'case-1' },
        data: { stage: 'WAITING_FILING', version: { increment: 1 } },
        select: { stage: true, version: true },
      });
      expect(tx.auditEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: 'case.section.edited',
          resourceType: 'CASE',
          resourceId: 'case-1',
          details: {
            section: 'case-info',
            sectionLabel: '案件信息',
            reason: '运营卡片更正案件进展',
            changes: [
              {
                key: 'stage',
                label: '案件进展',
                before: '待写诉状',
                after: '待提交立案',
              },
            ],
          },
        }),
        select: { id: true },
      });
    });

    it('returns a no-op when stage is unchanged', async () => {
      const { db, tx, service } = createService();
      allowCase(db);
      tx.case.findUnique.mockResolvedValueOnce({
        stage: 'WAITING_COMPLAINT',
        version: 2,
        archive: null,
        earlyArchive: null,
        closure: null,
        earlyClosure: null,
        executionFinish: null,
      });

      const result = await service.updateStage(actor, 'case-1', {
        stage: 'WAITING_COMPLAINT',
      });

      expect(result).toEqual({
        id: 'case-1',
        stage: 'WAITING_COMPLAINT',
        version: 2,
        auditEventId: null,
      });
      expect(tx.case.update).not.toHaveBeenCalled();
      expect(tx.auditEvent.create).not.toHaveBeenCalled();
    });

    it.each([
      {
        label: 'WAITING_ARCHIVE stage',
        row: {
          stage: 'WAITING_ARCHIVE',
          version: 5,
          archive: null,
          earlyArchive: null,
          closure: null,
          earlyClosure: null,
          executionFinish: null,
        },
      },
      {
        label: 'ARCHIVED stage',
        row: {
          stage: 'ARCHIVED',
          version: 6,
          archive: { id: 'arc-1' },
          earlyArchive: null,
          closure: null,
          earlyClosure: null,
          executionFinish: null,
        },
      },
      {
        label: 'existing closure record',
        row: {
          stage: 'EXECUTING',
          version: 4,
          archive: null,
          earlyArchive: null,
          closure: { id: 'clo-1' },
          earlyClosure: null,
          executionFinish: null,
        },
      },
      {
        label: 'existing executionFinish record',
        row: {
          stage: 'EXECUTING',
          version: 4,
          archive: null,
          earlyArchive: null,
          closure: null,
          earlyClosure: null,
          executionFinish: { id: 'fin-1' },
        },
      },
    ])('rejects editing stage for $label', async ({ row }) => {
      const { db, tx, service } = createService();
      allowCase(db);
      tx.case.findUnique.mockResolvedValueOnce(row);

      await expect(
        service.updateStage(actor, 'case-1', { stage: 'WAITING_HEARING' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(tx.case.update).not.toHaveBeenCalled();
    });

    it('rejects external actors', async () => {
      const { service } = createService();
      await expect(
        service.updateStage(
          { ...actor, clientCustomerId: 'cust-1' },
          'case-1',
          { stage: 'WAITING_HEARING' },
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
