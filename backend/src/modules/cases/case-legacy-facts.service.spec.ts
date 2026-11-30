import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { CaseLegacyFactsService } from './case-legacy-facts.service';

describe('CaseLegacyFactsService', () => {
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
      caseLegacyProduct: {
        findMany: jest.fn(),
        deleteMany: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
      },
      auditEvent: {
        create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
      },
    };
    const db = {
      ...tx,
      case: {
        findFirst: jest.fn(),
      },
      $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) =>
        fn(tx),
      ),
      $executeRawUnsafe: jest.fn(),
    };
    const access = {
      authorizeCase: jest.fn().mockResolvedValue(undefined),
    };
    return {
      db,
      tx,
      access,
      service: new CaseLegacyFactsService(db as never, access as never),
    };
  }

  it('rejects external actors', async () => {
    const { service } = createService();
    await expect(
      service.update({ ...actor, clientCustomerId: 'cust-1' }, 'case-1', {}),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects unauthorized internal actors via AccessControlService', async () => {
    const { db, tx, access, service } = createService();
    db.case.findFirst.mockResolvedValueOnce({
      id: 'case-1',
      departmentId: 'dept-1',
      responsibleUserId: 'other-user',
      responsibleMembership: { teamId: null },
    });
    access.authorizeCase.mockRejectedValueOnce(new ForbiddenException());
    await expect(service.update(actor, 'case-1', {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(access.authorizeCase).toHaveBeenCalledWith(
      actor,
      'case.routine.edit',
      {
        departmentId: 'dept-1',
        responsibleUserId: 'other-user',
      },
    );
    expect(tx.case.update).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('throws when case is missing in actor department', async () => {
    const { db, service } = createService();
    db.case.findFirst.mockResolvedValueOnce(null);
    await expect(service.update(actor, 'case-1', {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('rejects invalid calendar dates', async () => {
    const { db, tx, service } = createService();
    db.case.findFirst.mockResolvedValueOnce({
      id: 'case-1',
      departmentId: 'dept-1',
      responsibleUserId: 'user-1',
      responsibleMembership: { teamId: null },
    });
    await expect(
      service.update(actor, 'case-1', { hearingOn: '2026-02-30' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.case.update).not.toHaveBeenCalled();
  });

  it('updates expanded legacy fields via Prisma without raw SQL functions', async () => {
    const { db, tx, service } = createService();
    db.case.findFirst.mockResolvedValueOnce({
      id: 'case-1',
      departmentId: 'dept-1',
      responsibleUserId: 'user-1',
      responsibleMembership: { teamId: 'team-1' },
    });

    const result = await service.update(actor, 'case-1', {
      mediationNo: '  (2025)诉前调12号  ',
      hearingOn: '2025-05-20',
      notarizationNumber: ' (2025)京长安内经证字第99号 ',
      executionNo: '',
      executionOn: '2025-08-01',
      customerSettleNote: ' 已开票 ',
      lawyerSettleNote: null,
      pleadingsLawyerOn: '2025-04-10',
      cluePushOn: '2025-03-01',
      forensicsCheckOpinion: '1',
    });

    // 10 个入参中 executionNo 与 lawyerSettleNote 归一化后仍为 null，不计入变更。
    expect(result).toEqual({
      id: 'case-1',
      updatedCount: 8,
      auditEventId: 'audit-1',
    });
    expect(db.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(tx.case.update).toHaveBeenCalledWith({
      where: { id: 'case-1' },
      data: {
        legacyMediationNo: '(2025)诉前调12号',
        legacyHearingOn: new Date('2025-05-20T00:00:00.000Z'),
        legacyNotarizationNumber: '(2025)京长安内经证字第99号',
        legacyExecutionNo: null,
        legacyExecutionOn: new Date('2025-08-01T00:00:00.000Z'),
        legacyCustomerSettleNote: '已开票',
        legacyLawyerSettleNote: null,
        legacyPleadingsLawyerOn: new Date('2025-04-10T00:00:00.000Z'),
        legacyCluePushOn: new Date('2025-03-01T00:00:00.000Z'),
        legacyForensicsCheckOpinion: '1',
      },
    });
    expect(tx.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        departmentId: 'dept-1',
        actorUserId: 'user-1',
        internalActorUserId: 'user-1',
        resourceType: 'CASE',
        resourceId: 'case-1',
        action: 'case.legacy_facts.edited',
        details: expect.objectContaining({
          section: 'legacy-facts',
          changes: expect.arrayContaining([
            {
              key: 'mediationNo',
              label: '历史诉调号',
              before: null,
              after: '(2025)诉前调12号',
            },
          ]),
        }),
      }),
      select: { id: true },
    });
  });

  it('records only changed fields with before and after values', async () => {
    const { db, tx, service } = createService();
    db.case.findFirst.mockResolvedValueOnce({
      id: 'case-1',
      departmentId: 'dept-1',
      responsibleUserId: 'user-1',
      responsibleMembership: null,
    });
    tx.case.findUnique.mockResolvedValueOnce({
      legacyHearingOn: new Date('2025-05-20T00:00:00.000Z'),
      legacyMediationNo: '(2025)诉前调12号',
    });

    const result = await service.update(actor, 'case-1', {
      hearingOn: '2025-06-01',
      mediationNo: '  (2025)诉前调12号  ',
    });

    expect(result.updatedCount).toBe(1);
    const created = tx.auditEvent.create.mock.calls[0][0].data;
    expect(created.details.changes).toEqual([
      {
        key: 'hearingOn',
        label: '历史开庭日期',
        before: '2025-05-20',
        after: '2025-06-01',
      },
    ]);
  });

  it('skips the audit log when the submitted values match the stored ones', async () => {
    const { db, tx, service } = createService();
    db.case.findFirst.mockResolvedValueOnce({
      id: 'case-1',
      departmentId: 'dept-1',
      responsibleUserId: 'user-1',
      responsibleMembership: null,
    });
    tx.case.findUnique.mockResolvedValueOnce({
      legacyMediationNo: '(2025)诉前调12号',
    });

    const result = await service.update(actor, 'case-1', {
      mediationNo: '(2025)诉前调12号',
    });

    expect(result).toEqual({
      id: 'case-1',
      updatedCount: 0,
      auditEventId: null,
    });
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
  });

  it('returns without a transaction when no field is submitted', async () => {
    const { db, service } = createService();
    db.case.findFirst.mockResolvedValueOnce({
      id: 'case-1',
      departmentId: 'dept-1',
      responsibleUserId: 'user-1',
      responsibleMembership: null,
    });

    await expect(service.update(actor, 'case-1', {})).resolves.toEqual({
      id: 'case-1',
      updatedCount: 0,
      auditEventId: null,
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('updates, creates, and deletes case_legacy_products in one transaction', async () => {
    const { db, tx, service } = createService();
    db.case.findFirst.mockResolvedValueOnce({
      id: 'case-1',
      departmentId: 'dept-1',
      responsibleUserId: 'user-1',
      responsibleMembership: null,
    });
    tx.caseLegacyProduct.findMany.mockResolvedValueOnce([
      { legacyTortId: '101', title: '保留商品' },
      { legacyTortId: '102', title: '待删除商品' },
    ]);

    const result = await service.updateLegacyProducts(actor, 'case-1', [
      {
        legacyTortId: '101',
        title: '保留商品',
        url: null,
        quantity: 3,
        unitPrice: '10.00',
        commentCount: 5,
        orderSpecs: '黑色XL',
      },
      {
        title: '新增涉案商品',
        url: 'https://example.com/item',
        quantity: 0,
        unitPrice: '20.00',
        commentCount: 4,
      },
    ]);

    expect(result.updatedCount).toBe(2);
    expect(tx.caseLegacyProduct.deleteMany).toHaveBeenCalledWith({
      where: { caseId: 'case-1', legacyTortId: { in: ['102'] } },
    });
    expect(tx.caseLegacyProduct.update).toHaveBeenCalledWith({
      where: { legacyTortId: '101' },
      data: expect.objectContaining({
        title: '保留商品',
        estimatedAmount: '30.00',
        orderSpecs: '黑色XL',
      }),
    });
    expect(tx.caseLegacyProduct.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        caseId: 'case-1',
        legacyTortId: expect.stringMatching(/^manual:/u),
        title: '新增涉案商品',
        estimatedAmount: '80.00',
      }),
    });
    expect(tx.auditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'case.legacy_products.edited',
        details: {
          section: 'legacy-products',
          before: ['保留商品', '待删除商品'],
          after: ['保留商品', '新增涉案商品'],
        },
      }),
      select: { id: true },
    });
  });
});
