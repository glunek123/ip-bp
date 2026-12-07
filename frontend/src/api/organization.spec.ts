import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  copyRoleTemplate,
  createOrganizationUser,
  getOrganizationManagementContext,
  getRoleTemplateImpact,
  resetOrganizationUserPassword,
  updateRoleTemplate,
  updateOrganizationMembership,
} from './organization';
import * as organizationApi from './organization';

afterEach(() => vi.unstubAllGlobals());

describe('report amount/export organization configuration only', () => {
  it.each([
    ['REPORT_AMOUNT_READ', 'SELF'],
    ['REPORT_AMOUNT_READ', 'DEPARTMENT'],
    ['REPORT_EXPORT', 'SELF'],
    ['REPORT_EXPORT', 'DEPARTMENT'],
  ] as const)(
    'decodes %s with %s without creating actor capability',
    async (action, scope) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              ...context,
              roles: [{ ...context.roles[0], grants: [{ action, scope }] }],
            }),
          ),
        ),
      );
      const result = await getOrganizationManagementContext();
      expect(result.roles[0]?.grants).toEqual([{ action, scope }]);
      expect(result).not.toHaveProperty('canReadReports');
      expect(result).not.toHaveProperty('availableViews');
    },
  );
  it.each(['REPORT_AMOUNT_READ', 'REPORT_EXPORT'] as const)(
    'rejects TEAM/GLOBAL role grants and malformed catalog scopes for %s',
    async (action) => {
      for (const scope of ['TEAM', 'GLOBAL']) {
        vi.stubGlobal(
          'fetch',
          vi.fn().mockResolvedValue(
            new Response(
              JSON.stringify({
                ...context,
                roles: [{ ...context.roles[0], grants: [{ action, scope }] }],
              }),
            ),
          ),
        );
        await expect(getOrganizationManagementContext()).rejects.toMatchObject({
          code: 'INVALID_RESPONSE',
        });
      }
      for (const scopes of [
        [],
        ['SELF'],
        ['DEPARTMENT'],
        ['TEAM', 'DEPARTMENT'],
        ['SELF', 'TEAM', 'DEPARTMENT'],
        ['DEPARTMENT', 'SELF'],
        ['SELF', 'SELF'],
      ]) {
        vi.stubGlobal(
          'fetch',
          vi.fn().mockResolvedValue(
            new Response(
              JSON.stringify({
                ...context,
                permissionCatalog: context.permissionCatalog.map((item) =>
                  item.action === action ? { ...item, scopes } : item,
                ),
              }),
            ),
          ),
        );
        await expect(getOrganizationManagementContext()).rejects.toMatchObject({
          code: 'INVALID_RESPONSE',
        });
      }
    },
  );
  it.each(['REPORT_AMOUNT_READ', 'REPORT_EXPORT'] as const)(
    'rejects %s TEAM grant locally before role mutation HTTP',
    async (action) => {
      const fetch = vi.fn();
      vi.stubGlobal('fetch', fetch);
      await expect(
        copyRoleTemplate({
          sourceRoleTemplateId: 'role-1',
          name: '合成角色',
          grants: [{ action, scope: 'TEAM' }],
        }),
      ).rejects.toMatchObject({ code: 'INVALID_PERMISSION_GRANT' });
      await expect(
        updateRoleTemplate('role-1', {
          name: '合成角色',
          expectedVersion: 2,
          grants: [{ action, scope: 'TEAM' }],
        }),
      ).rejects.toMatchObject({ code: 'INVALID_PERMISSION_GRANT' });
      expect(fetch).not.toHaveBeenCalled();
    },
  );
  it('does not accept a third REPORT_READ action or dotted backend permission keys as actions', async () => {
    for (const action of [
      'REPORT_READ',
      'report.amount.read',
      'report.export',
    ]) {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              ...context,
              permissionCatalog: context.permissionCatalog.map((item) =>
                item.action === 'REPORT_AMOUNT_READ'
                  ? { ...item, action }
                  : item,
              ),
            }),
          ),
        ),
      );
      await expect(getOrganizationManagementContext()).rejects.toMatchObject({
        code: 'INVALID_RESPONSE',
      });
    }
  });
});

const context = {
  capabilities: {
    createUser: true,
    manageUsers: true,
    createTeam: true,
    manageTeams: true,
    assignDepartmentRoles: true,
    assignTeamRoles: false,
    manageRoleTemplates: true,
  },
  users: [
    {
      id: 'user-1',
      displayName: '运营甲',
      username: 'operator-a',
      accountActive: true,
      membership: { id: 'membership-1', active: true, teamId: null },
      assignments: [
        {
          id: 'assignment-1',
          roleTemplateId: 'role-1',
          roleName: '客户经办',
          teamId: null,
          active: true,
          version: 1,
        },
      ],
    },
  ],
  teams: [{ id: 'team-1', name: '商标组', status: 'ACTIVE' }],
  roles: [
    {
      id: 'role-1',
      name: '客户经办',
      version: 2,
      activeAssignmentCount: 1,
      assignable: true,
      grants: [
        { action: 'CUSTOMER_READ', scope: 'DEPARTMENT' },
        { action: 'ROLE_MANAGE', scope: 'DEPARTMENT' },
      ],
    },
  ],
  permissionCatalog: [
    { action: 'EVIDENCE_READ', label: '查看证物', scopes: ['DEPARTMENT'] },
    { action: 'EVIDENCE_EDIT', label: '编辑证物台账', scopes: ['DEPARTMENT'] },
    {
      action: 'EVIDENCE_BULK_STATUS',
      label: '批量更改证物状态',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'EVIDENCE_EXPORT',
      label: '导出证物清单',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'SETTLEMENT_READ',
      label: '查看结算中心',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'SETTLEMENT_TERMS_UPDATE',
      label: '维护案件结算条件',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'SETTLEMENT_LAUNCH',
      label: '发起案件结算',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'SETTLEMENT_LAUNCH_WITHDRAW',
      label: '撤回结算发起',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'SETTLEMENT_BILL_CREATE',
      label: '创建结算账单',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'SETTLEMENT_BILL_CANCEL',
      label: '撤销结算账单',
      scopes: ['DEPARTMENT'],
    },
    { action: 'FEE_READ', label: '查看费用中心', scopes: ['DEPARTMENT'] },
    { action: 'FEE_CREATE', label: '创建费用', scopes: ['DEPARTMENT'] },
    { action: 'FEE_UPDATE', label: '维护费用', scopes: ['DEPARTMENT'] },
    { action: 'FEE_LAUNCH', label: '发起费用', scopes: ['DEPARTMENT'] },
    { action: 'FEE_DELETE', label: '删除费用', scopes: ['DEPARTMENT'] },
    {
      action: 'CASE_EXECUTION_MAILING_CORRECT',
      label: '更正执行邮寄资料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_EXECUTION_FILING_CORRECT',
      label: '更正执行申请资料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_EXECUTION_FINISH_CORRECT',
      label: '更正执行结束资料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_READ',
      label: '查看客户',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_CREATE_DRAFT',
      label: '创建客户草稿',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_EDIT_ROUTINE',
      label: '编辑客户常规信息',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_DELETE_DRAFT',
      label: '删除客户草稿',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_RESTORE_DRAFT',
      label: '恢复客户草稿',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_DELETE',
      label: '删除客户',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_RESTORE',
      label: '恢复已删除客户',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_RESPONSIBLE_TRANSFER',
      label: '转派负责运营',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_COOPERATION_PAUSE',
      label: '暂停合作',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_COOPERATION_TERMINATE',
      label: '终止合作',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_COOPERATION_RESUME',
      label: '恢复合作',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_RIGHT_ASSET_WITHDRAW',
      label: '撤下权利资产',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_AGREEMENT_READ',
      label: '查看客户协议',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_AGREEMENT_EDIT',
      label: '维护客户协议',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_INVOICE_READ',
      label: '查看开票资料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_INVOICE_EDIT',
      label: '维护开票资料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_SETTLEMENT_READ',
      label: '查看客户结算',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_SETTLEMENT_REGISTER',
      label: '登记客户结算',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_SETTLEMENT_CORRECT',
      label: '更正客户结算',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_ADMIT',
      label: '准入客户',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CUSTOMER_ACCOUNT_CREATE',
      label: '创建企业账号',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'LEAD_READ',
      label: '查看线索',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'LEAD_CREATE',
      label: '创建线索',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'LEAD_EDIT',
      label: '编辑线索',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'LEAD_PUSH',
      label: '推送线索',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'LEAD_WITHDRAW_APPLY',
      label: '申请撤回归档',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'LEAD_EVIDENCE_DECIDE',
      label: '确认取证或不取证',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'LEAD_EVIDENCE_CONFIRM_PROXY',
      label: '代客户确认取证选择',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'LEAD_REVIEW_PROXY',
      label: '代客户审核线索',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'LEAD_WITHDRAW_CONFIRM_PROXY',
      label: '代客户确认撤回',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'NOTARY_EVIDENCE_RECORD',
      label: '登记取证与物流',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'NOTARY_RECORD_CORRECT',
      label: '更正公证登记资料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'NOTARY_UNBOX_RECORD',
      label: '登记开箱材料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'NOTARY_OPENING_REVIEW',
      label: '审核开箱侵权',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'NOTARY_ISSUANCE_DECIDE',
      label: '决定是否出证',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'NOTARY_CERTIFICATE_ISSUE_PROXY',
      label: '代公证处登记出证',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'NOTARY_RETURN_ARCHIVE',
      label: '办理退货归档',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'NOTARY_LIST_EXPORT',
      label: '导出公证办理清单',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_READ',
      label: '查看案件',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'CASE_EXPORT',
      label: '导出案件清单',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'REPORT_AMOUNT_READ',
      label: '查看报表金额',
      scopes: ['SELF', 'DEPARTMENT'],
    },
    {
      action: 'REPORT_EXPORT',
      label: '导出报表',
      scopes: ['SELF', 'DEPARTMENT'],
    },
    {
      action: 'CASE_GROUP_CREATE',
      label: '建立合并办理组',
      scopes: ['TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_GROUP_DISSOLVE',
      label: '解除合并办理组',
      scopes: ['TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_MATCH',
      label: '匹配案件',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_LAWYER_ASSIGN',
      label: '分配案件律师',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_DEPARTMENT_PROXY',
      label: '本部门案件代办',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'CASE_ROUTINE_EDIT',
      label: '编辑案件常规资料',
      scopes: ['SELF', 'DEPARTMENT'],
    },
    {
      action: 'CASE_CLOSURE_SETTLEMENT_UPDATE',
      label: '更新结案结算资料',
      scopes: ['SELF', 'DEPARTMENT'],
    },
    {
      action: 'CASE_CONSOLIDATE',
      label: '合并起诉案件',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_EXTERNAL_ENTRY_CREATE',
      label: '外部案件转入与历史录入',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_EXTERNAL_ENTRY_ARCHIVE',
      label: '直接录入已归档历史案件',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'CASE_COMPLAINT_SUBMIT',
      label: '提交起诉材料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_COMPLAINT_CONFIRM',
      label: '确认诉状',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_COMPLAINT_MAIL',
      label: '登记诉状邮寄',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_FILING_SUBMIT',
      label: '提交法院',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_ACCEPTANCE_REGISTER',
      label: '登记正式立案',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_ACCEPTANCE_CORRECT',
      label: '\u66f4\u6b63\u4e00\u5ba1\u53d7\u7406\u4fe1\u606f',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_SECOND_INSTANCE_ACCEPTANCE_UPDATE',
      label: '\u66f4\u65b0\u4e8c\u5ba1\u53d7\u7406\u4fe1\u606f',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_DEFENDANT_CONTACT_UPDATE',
      label: '\u66f4\u65b0\u88ab\u544a\u8054\u7cfb\u65b9\u5f0f',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_HEARING_SCHEDULE',
      label: '登记开庭安排',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_HEARING_CORRECT',
      label: '更正开庭安排',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_JUDGMENT_REGISTER',
      label: '登记一审判决',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_REFUND_APPLICATION_RECORD',
      label: '登记判决退费已申请',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_JUDGMENT_CORRECT',
      label: '更正一审判决',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_JUDGMENT_NEXT_STEP',
      label: '登记判决后续选择',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_JUDGMENT_NEXT_STEP_REVOKE',
      label: '撤销判决后续选择',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_SECOND_INSTANCE_SAVE',
      label: '登记二审进展',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_SECOND_INSTANCE_RESULT',
      label: '登记二审结果',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_SECOND_INSTANCE_RESULT_REVOKE',
      label: '撤销二审结果',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_EXECUTION_SUBMIT',
      label: '提交执行材料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_EXECUTION_CONFIRM',
      label: '确认执行材料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_EXECUTION_MAIL',
      label: '登记执行邮寄',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_EXECUTION_FILING_SUBMIT',
      label: '申请执行',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    ...[
      ['CASE_EXECUTION_FEEDBACK_RECORD', '登记执行法院反馈'],
      ['CASE_EXECUTION_FEEDBACK_CORRECT', '更正执行法院反馈'],
      ['CASE_EXECUTION_SUPPLEMENT_SUBMIT', '登记执行申请补交'],
      ['CASE_EXECUTION_SUPPLEMENT_CORRECT', '更正执行申请补交'],
    ].map(([action, label]) => ({
      action,
      label,
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    })),
    {
      action: 'CASE_EXECUTION_FINISH',
      label: '登记执行结束',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_CLOSURE_RECORD',
      label: '登记结案资料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_CLOSURE_CORRECT',
      label: '更正结案资料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_ARCHIVE',
      label: '归档案件',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_ARCHIVE_CORRECT',
      label: '更正归档资料',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'NOTARY_OFFICE_MANAGE',
      label: '管理公证处',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'USER_READ',
      label: '查看人员',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'USER_MANAGE',
      label: '管理人员',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'LAWYER_ACCOUNT_MANAGE',
      label: '管理律师账号',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'LAWYER_PROFILE_READ',
      label: '查看律师库',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'LAWYER_PROFILE_MANAGE',
      label: '管理律师库',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'CASE_DELETE',
      label: '删除案件',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'DELETION_AUDIT_READ',
      label: '查看删除留痕',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'AI_SETTINGS_MANAGE',
      label: '配置大模型',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'TEAM_READ',
      label: '查看团队',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'TEAM_MANAGE',
      label: '管理团队',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'ROLE_READ',
      label: '查看角色模板',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'ROLE_ASSIGN',
      label: '分配角色',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'ROLE_MANAGE',
      label: '管理角色模板',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    },
    {
      action: 'CASE_REFUND_READ',
      label: '查看诉讼退费',
      scopes: ['DEPARTMENT'],
    },
    {
      action: 'CASE_REFUND_RECORD',
      label: '登记诉讼退费',
      scopes: ['SELF', 'DEPARTMENT'],
    },
    {
      action: 'CASE_REFUND_FOLLOW',
      label: '跟进诉讼退费',
      scopes: ['SELF', 'DEPARTMENT'],
    },
    {
      action: 'CASE_REFUND_EXPORT',
      label: '导出诉讼退费',
      scopes: ['DEPARTMENT'],
    },
  ],
};

describe('organization API', () => {
  it('decodes refund permission actions with their configured scopes', async () => {
    const refundGrants = [
      { action: 'CASE_REFUND_READ', scope: 'DEPARTMENT' },
      { action: 'CASE_REFUND_RECORD', scope: 'SELF' },
      { action: 'CASE_REFUND_RECORD', scope: 'DEPARTMENT' },
      { action: 'CASE_REFUND_FOLLOW', scope: 'SELF' },
      { action: 'CASE_REFUND_FOLLOW', scope: 'DEPARTMENT' },
      { action: 'CASE_REFUND_EXPORT', scope: 'DEPARTMENT' },
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            ...context,
            roles: [{ ...context.roles[0], grants: refundGrants }],
          }),
        ),
      ),
    );
    await expect(getOrganizationManagementContext()).resolves.toMatchObject({
      roles: [{ grants: refundGrants }],
    });
    for (const invalid of [
      { action: 'CASE_REFUND_READ', scope: 'SELF' },
      { action: 'CASE_REFUND_EXPORT', scope: 'TEAM' },
      { action: 'CASE_REFUND_RECORD', scope: 'TEAM' },
      { action: 'CASE_REFUND_FOLLOW', scope: 'TEAM' },
    ]) {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              ...context,
              roles: [{ ...context.roles[0], grants: [invalid] }],
            }),
          ),
        ),
      );
      await expect(getOrganizationManagementContext()).rejects.toMatchObject({
        code: 'INVALID_RESPONSE',
      });
    }
  });
  it('accepts the two scoped case judgment grants in the permission catalog', async () => {
    const judgmentActions = [
      {
        action: 'CASE_JUDGMENT_REGISTER',
        label: '登记一审判决',
        scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
      },
      {
        action: 'CASE_JUDGMENT_CORRECT',
        label: '更正一审判决',
        scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
      },
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            ...context,
            permissionCatalog: context.permissionCatalog,
          }),
        ),
      ),
    );

    await expect(getOrganizationManagementContext()).resolves.toMatchObject({
      permissionCatalog: expect.arrayContaining(judgmentActions),
    });
  });

  it('decodes the exact backend permission catalog including notary opening', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(context))),
    );

    const result = await getOrganizationManagementContext();
    expect(result.permissionCatalog.map(({ action }) => action)).toEqual([
      'EVIDENCE_READ',
      'EVIDENCE_EDIT',
      'EVIDENCE_BULK_STATUS',
      'EVIDENCE_EXPORT',
      'SETTLEMENT_READ',
      'SETTLEMENT_TERMS_UPDATE',
      'SETTLEMENT_LAUNCH',
      'SETTLEMENT_LAUNCH_WITHDRAW',
      'SETTLEMENT_BILL_CREATE',
      'SETTLEMENT_BILL_CANCEL',
      'FEE_READ',
      'FEE_CREATE',
      'FEE_UPDATE',
      'FEE_LAUNCH',
      'FEE_DELETE',
      'CASE_EXECUTION_MAILING_CORRECT',
      'CASE_EXECUTION_FILING_CORRECT',
      'CASE_EXECUTION_FINISH_CORRECT',
      'CUSTOMER_READ',
      'CUSTOMER_CREATE_DRAFT',
      'CUSTOMER_EDIT_ROUTINE',
      'CUSTOMER_DELETE_DRAFT',
      'CUSTOMER_RESTORE_DRAFT',
      'CUSTOMER_DELETE',
      'CUSTOMER_RESTORE',
      'CUSTOMER_RESPONSIBLE_TRANSFER',
      'CUSTOMER_COOPERATION_PAUSE',
      'CUSTOMER_COOPERATION_TERMINATE',
      'CUSTOMER_COOPERATION_RESUME',
      'CUSTOMER_RIGHT_ASSET_WITHDRAW',
      'CUSTOMER_AGREEMENT_READ',
      'CUSTOMER_AGREEMENT_EDIT',
      'CUSTOMER_INVOICE_READ',
      'CUSTOMER_INVOICE_EDIT',
      'CUSTOMER_SETTLEMENT_READ',
      'CUSTOMER_SETTLEMENT_REGISTER',
      'CUSTOMER_SETTLEMENT_CORRECT',
      'CUSTOMER_ADMIT',
      'CUSTOMER_ACCOUNT_CREATE',
      'LEAD_READ',
      'LEAD_CREATE',
      'LEAD_EDIT',
      'LEAD_PUSH',
      'LEAD_WITHDRAW_APPLY',
      'LEAD_EVIDENCE_DECIDE',
      'LEAD_EVIDENCE_CONFIRM_PROXY',
      'LEAD_REVIEW_PROXY',
      'LEAD_WITHDRAW_CONFIRM_PROXY',
      'NOTARY_EVIDENCE_RECORD',
      'NOTARY_RECORD_CORRECT',
      'NOTARY_UNBOX_RECORD',
      'NOTARY_OPENING_REVIEW',
      'NOTARY_ISSUANCE_DECIDE',
      'NOTARY_CERTIFICATE_ISSUE_PROXY',
      'NOTARY_RETURN_ARCHIVE',
      'NOTARY_LIST_EXPORT',
      'CASE_READ',
      'CASE_EXPORT',
      'REPORT_AMOUNT_READ',
      'REPORT_EXPORT',
      'CASE_GROUP_CREATE',
      'CASE_GROUP_DISSOLVE',
      'CASE_MATCH',
      'CASE_LAWYER_ASSIGN',
      'CASE_DEPARTMENT_PROXY',
      'CASE_ROUTINE_EDIT',
      'CASE_CLOSURE_SETTLEMENT_UPDATE',
      'CASE_CONSOLIDATE',
      'CASE_EXTERNAL_ENTRY_CREATE',
      'CASE_EXTERNAL_ENTRY_ARCHIVE',
      'CASE_COMPLAINT_SUBMIT',
      'CASE_COMPLAINT_CONFIRM',
      'CASE_COMPLAINT_MAIL',
      'CASE_FILING_SUBMIT',
      'CASE_ACCEPTANCE_REGISTER',
      'CASE_ACCEPTANCE_CORRECT',
      'CASE_SECOND_INSTANCE_ACCEPTANCE_UPDATE',
      'CASE_DEFENDANT_CONTACT_UPDATE',
      'CASE_HEARING_SCHEDULE',
      'CASE_HEARING_CORRECT',
      'CASE_JUDGMENT_REGISTER',
      'CASE_REFUND_APPLICATION_RECORD',
      'CASE_JUDGMENT_CORRECT',
      'CASE_JUDGMENT_NEXT_STEP',
      'CASE_JUDGMENT_NEXT_STEP_REVOKE',
      'CASE_SECOND_INSTANCE_SAVE',
      'CASE_SECOND_INSTANCE_RESULT',
      'CASE_SECOND_INSTANCE_RESULT_REVOKE',
      'CASE_EXECUTION_SUBMIT',
      'CASE_EXECUTION_CONFIRM',
      'CASE_EXECUTION_MAIL',
      'CASE_EXECUTION_FILING_SUBMIT',
      'CASE_EXECUTION_FEEDBACK_RECORD',
      'CASE_EXECUTION_FEEDBACK_CORRECT',
      'CASE_EXECUTION_SUPPLEMENT_SUBMIT',
      'CASE_EXECUTION_SUPPLEMENT_CORRECT',
      'CASE_EXECUTION_FINISH',
      'CASE_CLOSURE_RECORD',
      'CASE_CLOSURE_CORRECT',
      'CASE_ARCHIVE',
      'CASE_ARCHIVE_CORRECT',
      'NOTARY_OFFICE_MANAGE',
      'USER_READ',
      'USER_MANAGE',
      'LAWYER_ACCOUNT_MANAGE',
      'LAWYER_PROFILE_READ',
      'LAWYER_PROFILE_MANAGE',
      'CASE_DELETE',
      'DELETION_AUDIT_READ',
      'AI_SETTINGS_MANAGE',
      'TEAM_READ',
      'TEAM_MANAGE',
      'ROLE_READ',
      'ROLE_ASSIGN',
      'ROLE_MANAGE',
      'CASE_REFUND_READ',
      'CASE_REFUND_RECORD',
      'CASE_REFUND_FOLLOW',
      'CASE_REFUND_EXPORT',
    ]);
    expect(result.permissionCatalog).toContainEqual({
      action: 'CUSTOMER_ACCOUNT_CREATE',
      label: '创建企业账号',
      scopes: ['DEPARTMENT'],
    });
    expect(result.permissionCatalog).toContainEqual({
      action: 'SETTLEMENT_LAUNCH_WITHDRAW',
      label: '撤回结算发起',
      scopes: ['DEPARTMENT'],
    });
    expect(result.permissionCatalog).toContainEqual({
      action: 'USER_MANAGE',
      label: '管理人员',
      scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
    });
  });

  it.each([
    ['LEAD_REVIEW_PROXY', '代客户审核线索'],
    ['LEAD_WITHDRAW_CONFIRM_PROXY', '代客户确认撤回'],
    ['NOTARY_CERTIFICATE_ISSUE_PROXY', '代公证处登记出证'],
  ] as const)(
    'accepts backend catalog and role grant for %s',
    async (action, label) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              ...context,
              roles: [
                { ...context.roles[0], grants: [{ action, scope: 'TEAM' }] },
              ],
            }),
          ),
        ),
      );
      const result = await getOrganizationManagementContext();
      expect(result.permissionCatalog).toContainEqual({
        action,
        label,
        scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
      });
      expect(result.roles[0]?.grants).toEqual([{ action, scope: 'TEAM' }]);
    },
  );

  it.each([
    'LEAD_REVIEW_PROXY',
    'LEAD_WITHDRAW_CONFIRM_PROXY',
    'NOTARY_CERTIFICATE_ISSUE_PROXY',
  ] as const)('still rejects a catalog missing %s', async (action) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            ...context,
            permissionCatalog: context.permissionCatalog.filter(
              (item) => item.action !== action,
            ),
          }),
        ),
      ),
    );
    await expect(getOrganizationManagementContext()).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('decodes the management context', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(context))),
    );

    await expect(getOrganizationManagementContext()).resolves.toEqual(context);
  });

  it.each([
    'EVIDENCE_READ',
    'EVIDENCE_EDIT',
    'EVIDENCE_BULK_STATUS',
    'EVIDENCE_EXPORT',
    'SETTLEMENT_READ',
    'SETTLEMENT_TERMS_UPDATE',
    'SETTLEMENT_LAUNCH',
    'SETTLEMENT_BILL_CREATE',
    'SETTLEMENT_BILL_CANCEL',
    'FEE_READ',
    'FEE_CREATE',
    'FEE_UPDATE',
    'FEE_LAUNCH',
    'FEE_DELETE',
  ])('rejects non-department %s grants', async (action) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            ...context,
            roles: [
              { ...context.roles[0], grants: [{ action, scope: 'SELF' }] },
            ],
          }),
        ),
      ),
    );
    await expect(getOrganizationManagementContext()).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('accepts a department-scoped CASE_READ role grant', async () => {
    const body = {
      ...context,
      roles: [
        {
          ...context.roles[0],
          grants: [
            ...context.roles[0].grants,
            { action: 'CASE_READ', scope: 'DEPARTMENT' },
          ],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );

    await expect(getOrganizationManagementContext()).resolves.toMatchObject({
      roles: [
        {
          grants: expect.arrayContaining([
            { action: 'CASE_READ', scope: 'DEPARTMENT' },
          ]),
        },
      ],
    });
  });

  it('accepts only a department-scoped CASE_EXPORT role grant', async () => {
    const body = {
      ...context,
      roles: [
        {
          ...context.roles[0]!,
          grants: [{ action: 'CASE_EXPORT', scope: 'DEPARTMENT' }],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );
    await expect(getOrganizationManagementContext()).resolves.toMatchObject({
      roles: [{ grants: [{ action: 'CASE_EXPORT', scope: 'DEPARTMENT' }] }],
    });
  });

  it('decodes a formally assigned notary list export grant', async () => {
    const body = {
      ...context,
      roles: [
        {
          ...context.roles[0],
          grants: [
            ...context.roles[0].grants,
            { action: 'NOTARY_LIST_EXPORT', scope: 'DEPARTMENT' },
          ],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );
    await expect(getOrganizationManagementContext()).resolves.toMatchObject({
      roles: [
        {
          grants: expect.arrayContaining([
            { action: 'NOTARY_LIST_EXPORT', scope: 'DEPARTMENT' },
          ]),
        },
      ],
    });
  });
  it.each(['CASE_GROUP_CREATE', 'CASE_GROUP_DISSOLVE'] as const)(
    'decodes only TEAM/DEPARTMENT for %s without inferring actor authority',
    async (action) => {
      for (const scope of ['TEAM', 'DEPARTMENT']) {
        vi.stubGlobal(
          'fetch',
          vi.fn().mockResolvedValue(
            new Response(
              JSON.stringify({
                ...context,
                roles: [{ ...context.roles[0], grants: [{ action, scope }] }],
              }),
            ),
          ),
        );
        await expect(getOrganizationManagementContext()).resolves.toMatchObject(
          { roles: [{ grants: [{ action, scope }] }] },
        );
      }
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              ...context,
              roles: [
                { ...context.roles[0], grants: [{ action, scope: 'SELF' }] },
              ],
            }),
          ),
        ),
      );
      await expect(getOrganizationManagementContext()).rejects.toMatchObject({
        code: 'INVALID_RESPONSE',
      });
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              ...context,
              permissionCatalog: context.permissionCatalog.map((item) =>
                item.action === action
                  ? { ...item, scopes: ['SELF', 'TEAM', 'DEPARTMENT'] }
                  : item,
              ),
            }),
          ),
        ),
      );
      await expect(getOrganizationManagementContext()).rejects.toMatchObject({
        code: 'INVALID_RESPONSE',
      });
    },
  );

  it('accepts a self-scoped CASE_MATCH role grant', async () => {
    const body = {
      ...context,
      roles: [
        {
          ...context.roles[0]!,
          grants: [{ action: 'CASE_MATCH', scope: 'SELF' }],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );
    await expect(getOrganizationManagementContext()).resolves.toMatchObject({
      roles: [{ grants: [{ action: 'CASE_MATCH', scope: 'SELF' }] }],
    });
  });

  it.each([
    ['CUSTOMER_DELETE_DRAFT', 'TEAM'],
    ['CUSTOMER_RESTORE_DRAFT', 'DEPARTMENT'],
  ] as const)(
    'accepts a %s role grant with %s scope',
    async (action, scope) => {
      const body = {
        ...context,
        roles: [
          {
            ...context.roles[0]!,
            grants: [{ action, scope }],
          },
        ],
      };
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
      );

      await expect(getOrganizationManagementContext()).resolves.toMatchObject({
        roles: [{ grants: [{ action, scope }] }],
      });
    },
  );

  it('accepts a self-scoped CASE_COMPLAINT_SUBMIT role grant', async () => {
    const body = {
      ...context,
      roles: [
        {
          ...context.roles[0]!,
          grants: [{ action: 'CASE_COMPLAINT_SUBMIT', scope: 'SELF' }],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );
    await expect(getOrganizationManagementContext()).resolves.toMatchObject({
      roles: [{ grants: [{ action: 'CASE_COMPLAINT_SUBMIT', scope: 'SELF' }] }],
    });
  });

  it('accepts execution submission grants with all case scopes', async () => {
    const body = {
      ...context,
      roles: [
        {
          ...context.roles[0]!,
          grants: ['SELF', 'TEAM', 'DEPARTMENT'].map((scope) => ({
            action: 'CASE_EXECUTION_SUBMIT',
            scope,
          })),
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );
    await expect(getOrganizationManagementContext()).resolves.toMatchObject({
      roles: [
        {
          grants: [
            { action: 'CASE_EXECUTION_SUBMIT', scope: 'SELF' },
            { action: 'CASE_EXECUTION_SUBMIT', scope: 'TEAM' },
            { action: 'CASE_EXECUTION_SUBMIT', scope: 'DEPARTMENT' },
          ],
        },
      ],
    });
  });

  it.each([
    'CASE_EXECUTION_CONFIRM',
    'CASE_EXECUTION_FEEDBACK_RECORD',
    'CASE_EXECUTION_FEEDBACK_CORRECT',
    'CASE_EXECUTION_SUPPLEMENT_SUBMIT',
    'CASE_EXECUTION_SUPPLEMENT_CORRECT',
    'CASE_EXECUTION_MAIL',
    'CASE_EXECUTION_FILING_SUBMIT',
    'CASE_EXECUTION_FINISH',
    'CASE_ACCEPTANCE_CORRECT',
    'CASE_SECOND_INSTANCE_ACCEPTANCE_UPDATE',
    'CASE_DEFENDANT_CONTACT_UPDATE',
    'CASE_CLOSURE_RECORD',
    'CASE_CLOSURE_CORRECT',
    'CASE_ARCHIVE',
    'CASE_ARCHIVE_CORRECT',
  ])('accepts %s grants with all case scopes', async (action) => {
    const body = {
      ...context,
      roles: [
        {
          ...context.roles[0]!,
          grants: ['SELF', 'TEAM', 'DEPARTMENT'].map((scope) => ({
            action,
            scope,
          })),
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );
    await expect(getOrganizationManagementContext()).resolves.toMatchObject({
      roles: [
        {
          grants: [
            { action, scope: 'SELF' },
            { action, scope: 'TEAM' },
            { action, scope: 'DEPARTMENT' },
          ],
        },
      ],
    });
  });

  it('accepts a self-scoped CASE_COMPLAINT_CONFIRM role grant', async () => {
    const body = {
      ...context,
      roles: [
        {
          ...context.roles[0]!,
          grants: [{ action: 'CASE_COMPLAINT_CONFIRM', scope: 'SELF' }],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );
    await expect(getOrganizationManagementContext()).resolves.toMatchObject({
      roles: [
        { grants: [{ action: 'CASE_COMPLAINT_CONFIRM', scope: 'SELF' }] },
      ],
    });
  });

  it('accepts a self-scoped CASE_COMPLAINT_MAIL role grant', async () => {
    const body = {
      ...context,
      roles: [
        {
          ...context.roles[0]!,
          grants: [{ action: 'CASE_COMPLAINT_MAIL', scope: 'SELF' }],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );
    await expect(getOrganizationManagementContext()).resolves.toMatchObject({
      roles: [{ grants: [{ action: 'CASE_COMPLAINT_MAIL', scope: 'SELF' }] }],
    });
  });

  it('rejects malformed management data', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ...context, teams: [{}] })),
        ),
    );

    await expect(getOrganizationManagementContext()).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it.each([
    {
      ...context,
      users: [{ ...context.users[0], passwordHash: 'must-not-pass' }],
    },
    {
      ...context,
      roles: [
        {
          ...context.roles[0],
          grants: [{ action: 'MADE_UP_ACTION', scope: 'DEPARTMENT' }],
        },
      ],
    },
    {
      ...context,
      roles: [
        {
          ...context.roles[0],
          grants: [{ action: 'CUSTOMER_READ', scope: 'GLOBAL' }],
        },
      ],
    },
    {
      ...context,
      roles: [
        {
          ...context.roles[0],
          grants: [{ action: 'CASE_EXTERNAL_ENTRY_ARCHIVE', scope: 'SELF' }],
        },
      ],
    },
    {
      ...context,
      roles: [
        {
          ...context.roles[0],
          grants: [{ action: 'CASE_EXTERNAL_ENTRY_ARCHIVE', scope: 'TEAM' }],
        },
      ],
    },
    {
      ...context,
      roles: [
        {
          ...context.roles[0],
          grants: [{ action: 'CASE_EXPORT', scope: 'SELF' }],
        },
      ],
    },
    {
      ...context,
      permissionCatalog: [
        ...context.permissionCatalog,
        context.permissionCatalog[0],
      ],
    },
    {
      ...context,
      permissionCatalog: context.permissionCatalog.filter(
        (item) => item.action !== 'LEAD_EVIDENCE_DECIDE',
      ),
    },
    {
      ...context,
      permissionCatalog: context.permissionCatalog.map((item, index) =>
        index === 0 ? { ...item, extra: true } : item,
      ),
    },
    {
      ...context,
      permissionCatalog: context.permissionCatalog.map((item, index) =>
        index === 0 ? { ...item, action: 'CLIENT_LEAD_READ' } : item,
      ),
    },
    {
      ...context,
      permissionCatalog: context.permissionCatalog.map((item) =>
        item.action === 'CASE_EXTERNAL_ENTRY_ARCHIVE'
          ? { ...item, scopes: ['SELF'] }
          : item,
      ),
    },
    {
      ...context,
      permissionCatalog: context.permissionCatalog.map((item) =>
        item.action === 'CASE_EXTERNAL_ENTRY_ARCHIVE'
          ? { ...item, scopes: ['TEAM'] }
          : item,
      ),
    },
    {
      ...context,
      permissionCatalog: context.permissionCatalog.map((item) =>
        item.action === 'CASE_EXPORT' ? { ...item, scopes: ['SELF'] } : item,
      ),
    },
    {
      ...context,
      permissionCatalog: context.permissionCatalog.map((item) =>
        item.action === 'CASE_READ'
          ? { ...item, scopes: ['SELF', 'TEAM', 'DEPARTMENT'] }
          : item.action === 'CASE_MATCH'
            ? { ...item, scopes: ['SELF'] }
            : item.action === 'CASE_LAWYER_ASSIGN'
              ? { ...item, scopes: ['TEAM', 'DEPARTMENT'] }
              : item.action === 'CASE_DEPARTMENT_PROXY'
                ? { ...item, scopes: ['SELF', 'DEPARTMENT'] }
                : item.action === 'CASE_ROUTINE_EDIT'
                  ? { ...item, scopes: ['TEAM', 'DEPARTMENT'] }
                  : item.action === 'CASE_CLOSURE_SETTLEMENT_UPDATE'
                    ? { ...item, scopes: ['TEAM', 'DEPARTMENT'] }
                    : item.action === 'CASE_COMPLAINT_SUBMIT'
                      ? { ...item, scopes: ['TEAM', 'DEPARTMENT'] }
                      : item.action === 'CASE_COMPLAINT_CONFIRM'
                        ? { ...item, scopes: ['TEAM', 'DEPARTMENT'] }
                        : item.action === 'CASE_COMPLAINT_MAIL'
                          ? { ...item, scopes: ['TEAM', 'DEPARTMENT'] }
                          : item.action === 'CASE_FILING_SUBMIT'
                            ? { ...item, scopes: ['TEAM', 'DEPARTMENT'] }
                            : item,
      ),
    },
  ])('rejects sensitive or invalid management shapes %#', async (body) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );

    await expect(getOrganizationManagementContext()).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('does not expose automatic hearing advancement as a grantable permission', async () => {
    const body = {
      ...context,
      permissionCatalog: [
        ...context.permissionCatalog,
        {
          action: 'CASE_HEARING_AUTO_ADVANCED',
          label: '自动推进开庭后案件',
          scopes: ['DEPARTMENT'],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );

    await expect(getOrganizationManagementContext()).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('decodes the minimal role template impact projection', async () => {
    const impact = {
      roleTemplateId: 'role-1',
      version: 2,
      activeAssignmentCount: 1,
      affectedUsers: [{ id: 'user-1', displayName: '运营甲' }],
    };
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(impact)));
    vi.stubGlobal('fetch', fetch);

    await expect(getRoleTemplateImpact('role/1')).resolves.toEqual(impact);
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/organization/role-templates/role%2F1/impact',
      expect.any(Object),
    );
  });

  it('sends exact copy and update commands and strictly decodes results', async () => {
    const source = context.roles[0];
    const role = {
      id: source.id,
      name: source.name,
      version: source.version,
      activeAssignmentCount: source.activeAssignmentCount,
      grants: source.grants,
    };
    const fetch = vi
      .fn()
      .mockImplementation(async () => new Response(JSON.stringify(role)));
    vi.stubGlobal('fetch', fetch);

    await expect(
      copyRoleTemplate({
        sourceRoleTemplateId: 'role-1',
        name: '复制角色',
        grants: [{ action: 'CUSTOMER_READ', scope: 'TEAM' }],
      }),
    ).resolves.toEqual(role);
    expect(fetch).toHaveBeenLastCalledWith(
      '/api/v1/organization/role-templates',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          sourceRoleTemplateId: 'role-1',
          name: '复制角色',
          grants: [{ action: 'CUSTOMER_READ', scope: 'TEAM' }],
        }),
      }),
    );

    await expect(
      updateRoleTemplate('role/1', {
        name: '更新角色',
        expectedVersion: 2,
        grants: [{ action: 'CUSTOMER_READ', scope: 'DEPARTMENT' }],
      }),
    ).resolves.toEqual(role);
    expect(fetch).toHaveBeenLastCalledWith(
      '/api/v1/organization/role-templates/role%2F1',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          name: '更新角色',
          expectedVersion: 2,
          grants: [{ action: 'CUSTOMER_READ', scope: 'DEPARTMENT' }],
        }),
      }),
    );

    const requestCount = fetch.mock.calls.length;
    await expect(
      copyRoleTemplate({
        sourceRoleTemplateId: 'role-1',
        name: '归档权限角色',
        grants: [{ action: 'CASE_EXTERNAL_ENTRY_ARCHIVE', scope: 'SELF' }],
      }),
    ).rejects.toMatchObject({ code: 'INVALID_PERMISSION_GRANT' });
    await expect(
      updateRoleTemplate('role/1', {
        name: '归档权限角色',
        expectedVersion: 2,
        grants: [{ action: 'CASE_EXTERNAL_ENTRY_ARCHIVE', scope: 'TEAM' }],
      }),
    ).rejects.toMatchObject({ code: 'INVALID_PERMISSION_GRANT' });
    expect(fetch).toHaveBeenCalledTimes(requestCount);
  });

  it('rejects malformed impact and mutation responses', async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          roleTemplateId: 'role-1',
          version: 0,
          activeAssignmentCount: 1,
          affectedUsers: [],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetch);

    await expect(getRoleTemplateImpact('role-1')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });

    fetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ ...context.roles[0], version: '2' })),
    );
    await expect(
      copyRoleTemplate({
        sourceRoleTemplateId: 'role-1',
        name: '复制角色',
        grants: [{ action: 'CUSTOMER_READ', scope: 'TEAM' }],
      }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('creates a person through the organization endpoint', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ id: 'user-2' })));
    vi.stubGlobal('fetch', fetch);

    await createOrganizationUser({
      displayName: '运营乙',
      username: 'operator-b',
      password: 'LongPassword12',
      teamId: null,
      roleTemplateId: 'role-1',
    });

    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/organization/users',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          displayName: '运营乙',
          username: 'operator-b',
          password: 'LongPassword12',
          teamId: null,
          roleTemplateId: 'role-1',
        }),
      }),
    );
  });

  it('uses the streamlined password and team payloads', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ id: 'user-1', passwordReset: true })),
      );
    vi.stubGlobal('fetch', fetch);

    await resetOrganizationUserPassword('user-1', 'NewPassword123');
    expect(fetch).toHaveBeenLastCalledWith(
      '/api/v1/organization/users/user-1/password-reset',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ newPassword: 'NewPassword123' }),
      }),
    );

    fetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 'membership-1' })),
    );
    await updateOrganizationMembership('user-1', { teamId: 'team-1' });
    expect(fetch).toHaveBeenLastCalledWith(
      '/api/v1/organization/users/user-1/membership',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ teamId: 'team-1' }),
      }),
    );
  });

  it('creates and binds lawyer accounts using stable revisions', async () => {
    const lawyerAccount = {
      id: 'lawyer-account-1',
      displayName: '律师甲',
      username: 'lawyer.a',
      active: true,
      authorizationRevision: 3,
      profiles: [],
    };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(lawyerAccount)))
      .mockResolvedValueOnce(new Response(JSON.stringify(lawyerAccount)));
    vi.stubGlobal('fetch', fetch);
    const create = Reflect.get(organizationApi, 'createLawyerAccount') as
      ((input: Record<string, unknown>) => Promise<unknown>) | undefined;
    const bind = Reflect.get(organizationApi, 'bindLawyerProfile') as
      | ((id: string, input: Record<string, unknown>) => Promise<unknown>)
      | undefined;
    expect(create).toBeTypeOf('function');
    expect(bind).toBeTypeOf('function');
    if (!create || !bind) return;
    await create({
      fullName: '律师甲',
      username: 'lawyer.a',
      password: 'LongPassword123',
      lawFirm: '甲律所',
      phone: '13800000000',
    });
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/v1/lawyer-accounts');
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({
      fullName: '律师甲',
      username: 'lawyer.a',
      password: 'LongPassword123',
      lawFirm: '甲律所',
      phone: '13800000000',
    });
    await bind('lawyer-account-1', {
      profileId: 'profile-1',
      expectedAuthorizationRevision: 3,
    });
    expect(fetch.mock.calls[1]?.[0]).toBe(
      '/api/v1/lawyer-accounts/lawyer-account-1/bindings',
    );
  });

  it('loads the explicit unbound historical profile list', async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [
            {
              profileId: 'profile-1',
              fullName: '律师乙',
              lawFirm: '乙律所',
              phone: null,
              caseBusinessNos: ['CA-44'],
              historicalAssignmentCount: 2,
            },
          ],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetch);
    const list = Reflect.get(organizationApi, 'listUnboundLawyerProfiles') as
      ((q: string) => Promise<unknown[]>) | undefined;
    expect(list).toBeTypeOf('function');
    if (!list) return;
    await expect(list('律师乙')).resolves.toHaveLength(1);
    expect(fetch.mock.calls[0]?.[0]).toBe(
      '/api/v1/lawyer-accounts/unbound-profiles?q=%E5%BE%8B%E5%B8%88%E4%B9%99',
    );
  });

  it('uses revision tokens for enable, disable and password reset without reading a password back', async () => {
    const result = {
      id: 'account-1',
      displayName: '律师甲',
      username: 'lawyer.a',
      active: false,
      authorizationRevision: 4,
      profiles: [],
    };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)))
      .mockResolvedValueOnce(new Response(JSON.stringify(result)));
    vi.stubGlobal('fetch', fetch);
    const setStatus = Reflect.get(organizationApi, 'setLawyerAccountStatus') as
      | ((id: string, active: boolean, revision: number) => Promise<unknown>)
      | undefined;
    const setBinding = Reflect.get(
      organizationApi,
      'setLawyerBindingStatus',
    ) as
      | ((
          id: string,
          bindingId: string,
          active: boolean,
          version: number,
        ) => Promise<unknown>)
      | undefined;
    const reset = Reflect.get(organizationApi, 'resetLawyerPassword') as
      | ((id: string, password: string, revision: number) => Promise<unknown>)
      | undefined;
    expect(setStatus).toBeTypeOf('function');
    expect(setBinding).toBeTypeOf('function');
    expect(reset).toBeTypeOf('function');
    if (!setStatus || !setBinding || !reset) return;
    await setStatus('account-1', false, 3);
    await setBinding('account-1', 'binding-1', false, 2);
    await reset('account-1', 'correct horse battery staple', 3);
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({
      active: false,
      expectedAuthorizationRevision: 3,
    });
    expect(JSON.parse(String(fetch.mock.calls[1]?.[1]?.body))).toEqual({
      active: false,
      expectedVersion: 2,
    });
    expect(JSON.parse(String(fetch.mock.calls[2]?.[1]?.body))).toEqual({
      newPassword: 'correct horse battery staple',
      expectedAuthorizationRevision: 3,
    });

    fetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ...result, password: 'must-not-be-returned' }),
      ),
    );
    await expect(setStatus('account-1', true, 4)).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });
});
