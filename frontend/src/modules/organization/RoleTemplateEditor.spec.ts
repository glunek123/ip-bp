import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/http';
import type { OrganizationPermissionCatalogItem } from '../../api/organization';
import RoleTemplateEditor from './RoleTemplateEditor.vue';

const api = vi.hoisted(() => ({
  getRoleTemplateImpact: vi.fn(),
  copyRoleTemplate: vi.fn(),
  updateRoleTemplate: vi.fn(),
}));
vi.mock('../../api/organization', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/organization')>()),
  ...api,
}));

const role = {
  id: 'role-1',
  name: '客户经办',
  version: 2,
  activeAssignmentCount: 1,
  grants: [{ action: 'CUSTOMER_READ' as const, scope: 'DEPARTMENT' as const }],
};
const permissionCatalog = [
  {
    action: 'CUSTOMER_READ' as const,
    label: '查看客户',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'ROLE_MANAGE' as const,
    label: '管理角色模板',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_READ' as const,
    label: '查看案件',
    scopes: ['DEPARTMENT'] as const,
  },
  {
    action: 'CASE_MATCH' as const,
    label: '匹配案件',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CUSTOMER_ADMIT' as const,
    label: '客户准入',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'FEE_READ' as const,
    label: '查看费用',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'SETTLEMENT_READ' as const,
    label: '查看结算',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'USER_MANAGE' as const,
    label: '管理人员',
    scopes: ['SELF'] as const,
  },
  {
    action: 'TEAM_READ' as const,
    label: '无合法范围示例',
    scopes: [] as const,
  },
  {
    action: 'CASE_COMPLAINT_SUBMIT' as const,
    label: '提交起诉材料',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_COMPLAINT_CONFIRM' as const,
    label: '确认诉状',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_COMPLAINT_MAIL' as const,
    label: '登记诉状邮寄',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_ACCEPTANCE_REGISTER' as const,
    label: '登记正式立案',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_HEARING_SCHEDULE' as const,
    label: '登记开庭安排',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_HEARING_CORRECT' as const,
    label: '更正开庭安排',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_EXECUTION_CONFIRM' as const,
    label: '确认执行材料',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_EXECUTION_MAIL' as const,
    label: '登记执行邮寄',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_EXECUTION_FILING_SUBMIT' as const,
    label: '申请执行',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_EXECUTION_FINISH' as const,
    label: '登记执行结束',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_CLOSURE_RECORD' as const,
    label: '登记结案资料',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_CLOSURE_CORRECT' as const,
    label: '更正结案资料',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_ARCHIVE' as const,
    label: '归档案件',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
  {
    action: 'CASE_ARCHIVE_CORRECT' as const,
    label: '更正归档资料',
    scopes: ['SELF', 'TEAM', 'DEPARTMENT'] as const,
  },
].map((item) => ({ ...item, scopes: [...item.scopes] }));

afterEach(() => vi.clearAllMocks());

describe('RoleTemplateEditor', () => {
  it('shows the three backend proxy actions without granting them automatically', async () => {
    const proxyCatalog: OrganizationPermissionCatalogItem[] = [
      {
        action: 'LEAD_REVIEW_PROXY' as const,
        label: '代客户审核线索',
        scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
      },
      {
        action: 'LEAD_WITHDRAW_CONFIRM_PROXY' as const,
        label: '代客户确认撤回',
        scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
      },
      {
        action: 'NOTARY_CERTIFICATE_ISSUE_PROXY' as const,
        label: '代公证处登记出证',
        scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
      },
    ];
    const wrapper = mount(RoleTemplateEditor, {
      props: {
        mode: 'copy',
        role,
        permissionCatalog: [...permissionCatalog, ...proxyCatalog],
      },
    });
    for (const item of proxyCatalog) {
      expect(wrapper.text()).toContain(item.label);
      expect(
        wrapper.get<HTMLInputElement>(`[data-test="grant-${item.action}"]`)
          .element.checked,
      ).toBe(false);
    }
    expect(api.copyRoleTemplate).not.toHaveBeenCalled();
  });

  it('adds only department customer read and admission grants to the current selection', async () => {
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'copy', role, permissionCatalog },
    });
    await wrapper.get('[data-test="grant-FEE_READ"]').setValue(true);
    await wrapper
      .get('[data-test="add-department-admission-grants"]')
      .trigger('click');
    expect(
      wrapper.get('[data-test="grant-CUSTOMER_READ"]').element,
    ).toHaveProperty('checked', true);
    expect(
      wrapper.get('[data-test="scope-CUSTOMER_READ"]').element,
    ).toHaveProperty('value', 'DEPARTMENT');
    expect(
      wrapper.get('[data-test="grant-CUSTOMER_ADMIT"]').element,
    ).toHaveProperty('checked', true);
    expect(
      wrapper.get('[data-test="scope-CUSTOMER_ADMIT"]').element,
    ).toHaveProperty('value', 'DEPARTMENT');
    expect(wrapper.get('[data-test="grant-FEE_READ"]').element).toHaveProperty(
      'checked',
      true,
    );
    expect(
      wrapper.get('[data-test="grant-ROLE_MANAGE"]').element,
    ).toHaveProperty('checked', false);
    expect(
      wrapper.get('[data-test="grant-USER_MANAGE"]').element,
    ).toHaveProperty('checked', false);
    expect(api.copyRoleTemplate).not.toHaveBeenCalled();
  });
  it('ticks the lawyer library grants by default when copying a template', async () => {
    const catalog = [
      ...permissionCatalog,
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
    ] as OrganizationPermissionCatalogItem[];
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'copy', role, permissionCatalog: catalog },
    });
    await flushPromises();
    expect(
      wrapper.get('[data-test="grant-LAWYER_PROFILE_READ"]').element,
    ).toHaveProperty('checked', true);
    expect(
      wrapper.get('[data-test="scope-LAWYER_PROFILE_READ"]').element,
    ).toHaveProperty('value', 'DEPARTMENT');
    expect(
      wrapper.get('[data-test="grant-LAWYER_PROFILE_MANAGE"]').element,
    ).toHaveProperty('checked', true);
  });

  it('leaves the lawyer library grants untouched when editing', async () => {
    const catalog = [
      ...permissionCatalog,
      {
        action: 'LAWYER_PROFILE_READ',
        label: '查看律师库',
        scopes: ['DEPARTMENT'],
      },
    ] as OrganizationPermissionCatalogItem[];
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog: catalog },
    });
    await flushPromises();
    expect(
      wrapper.get('[data-test="grant-LAWYER_PROFILE_READ"]').element,
    ).toHaveProperty('checked', false);
  });

  it('selects the full catalog at each action’s widest legal scope without auto-saving', async () => {
    api.updateRoleTemplate.mockResolvedValue(role);
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog },
    });
    await flushPromises();
    await wrapper.get('[data-test="permission-search"]').setValue('查看客户');
    await wrapper
      .get('[data-test="select-all-internal-permissions"]')
      .trigger('click');

    expect(api.updateRoleTemplate).not.toHaveBeenCalled();
    expect(api.copyRoleTemplate).not.toHaveBeenCalled();
    await wrapper.get('[data-test="permission-search"]').setValue('');
    for (const item of permissionCatalog.filter((item) => item.scopes.length)) {
      expect(
        wrapper.get<HTMLInputElement>(`[data-test="grant-${item.action}"]`)
          .element.checked,
      ).toBe(true);
    }
    expect(
      wrapper.get<HTMLInputElement>('[data-test="grant-TEAM_READ"]').element
        .checked,
    ).toBe(false);
    expect(
      wrapper.get('[data-test="scope-USER_MANAGE"]').element,
    ).toHaveProperty('value', 'SELF');

    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();
    expect(api.updateRoleTemplate).toHaveBeenCalledOnce();
    const grants = api.updateRoleTemplate.mock.calls[0]?.[1].grants;
    expect(grants).toHaveLength(
      permissionCatalog.filter((item) => item.scopes.length > 0).length,
    );
    expect(grants).toContainEqual({
      action: 'CUSTOMER_ADMIT',
      scope: 'DEPARTMENT',
    });
    expect(grants).toContainEqual({ action: 'FEE_READ', scope: 'DEPARTMENT' });
    expect(grants).toContainEqual({
      action: 'SETTLEMENT_READ',
      scope: 'DEPARTMENT',
    });
    expect(grants).toContainEqual({ action: 'USER_MANAGE', scope: 'SELF' });
    expect(grants).not.toContainEqual(
      expect.objectContaining({ action: 'TEAM_READ' }),
    );
    expect(grants).not.toContainEqual(
      expect.objectContaining({ action: 'EXTERNAL_ACTION' }),
    );
  });

  it('searches permission groups without dropping selected hidden grants', async () => {
    api.updateRoleTemplate.mockResolvedValue(role);
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog },
    });
    await flushPromises();

    await wrapper.get('[data-test="permission-search"]').setValue('管理角色');
    expect(wrapper.find('[data-test="grant-CUSTOMER_READ"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-test="grant-ROLE_MANAGE"]').exists()).toBe(true);
    await wrapper.get('[data-test="grant-ROLE_MANAGE"]').setValue(true);
    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();

    expect(api.updateRoleTemplate).toHaveBeenCalledWith(
      role.id,
      expect.objectContaining({
        grants: expect.arrayContaining([
          { action: 'CUSTOMER_READ', scope: 'DEPARTMENT' },
          { action: 'ROLE_MANAGE', scope: 'SELF' },
        ]),
      }),
    );
  });

  it('offers the two explicit hearing actions but not the automatic audit action', async () => {
    api.getRoleTemplateImpact.mockResolvedValue({
      roleTemplateId: role.id,
      version: role.version,
      activeAssignmentCount: 0,
      affectedUsers: [],
    });
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'copy', role, permissionCatalog },
    });
    await flushPromises();

    expect(
      wrapper.find('[data-test="grant-CASE_HEARING_SCHEDULE"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-test="grant-CASE_HEARING_CORRECT"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-test="grant-CASE_EXECUTION_CONFIRM"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-test="grant-CASE_EXECUTION_MAIL"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-test="grant-CASE_EXECUTION_FILING_SUBMIT"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-test="grant-CASE_EXECUTION_FINISH"]').exists(),
    ).toBe(true);
    for (const action of [
      'CASE_CLOSURE_RECORD',
      'CASE_CLOSURE_CORRECT',
      'CASE_ARCHIVE',
      'CASE_ARCHIVE_CORRECT',
    ]) {
      const field = wrapper.get<HTMLInputElement>(
        `[data-test="grant-${action}"]`,
      );
      expect(field.element.checked).toBe(false);
    }

    expect(
      wrapper.find('[data-test="grant-CASE_HEARING_AUTO_ADVANCED"]').exists(),
    ).toBe(false);
  });

  it('prefills edit values and automatically loads the impact preview', async () => {
    api.getRoleTemplateImpact.mockResolvedValue({
      roleTemplateId: role.id,
      version: role.version,
      activeAssignmentCount: 1,
      affectedUsers: [{ id: 'user-1', displayName: '运营甲' }],
    });
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog },
    });
    await flushPromises();

    expect(api.getRoleTemplateImpact).toHaveBeenCalledWith(role.id);
    expect(
      wrapper.get('[data-test="role-template-name"]').element,
    ).toHaveProperty('value', '客户经办');
    expect(
      wrapper.get('[data-test="grant-CUSTOMER_READ"]').element,
    ).toHaveProperty('checked', true);
    expect(
      wrapper.get('[data-test="scope-CUSTOMER_READ"]').element,
    ).toHaveProperty('value', 'DEPARTMENT');
    expect(
      wrapper
        .get('[data-test="scope-CUSTOMER_READ"]')
        .attributes('aria-describedby'),
    ).toBe('grant-scope-guidance');
    expect(wrapper.text()).toContain('运营甲');
    expect(wrapper.text()).toContain('本人：仅本人负责的数据');
    expect(wrapper.text()).toContain('团队：当前团队数据');
    expect(wrapper.text()).toContain('部门：本部门数据');
    expect(wrapper.text()).not.toContain('CUSTOMER_READ');
    expect(wrapper.find('[data-test="change-reason"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="approval-step"]').exists()).toBe(false);
  });

  it('saves the widest scope for one action when existing grants overlap', async () => {
    api.getRoleTemplateImpact.mockResolvedValue({
      roleTemplateId: role.id,
      version: role.version,
      activeAssignmentCount: 1,
      affectedUsers: [],
    });
    api.updateRoleTemplate.mockResolvedValue(role);
    const roleWithOverlappingGrants = {
      ...role,
      grants: [
        { action: 'CUSTOMER_READ' as const, scope: 'TEAM' as const },
        { action: 'CUSTOMER_READ' as const, scope: 'DEPARTMENT' as const },
      ],
    };
    const wrapper = mount(RoleTemplateEditor, {
      props: {
        mode: 'edit',
        role: roleWithOverlappingGrants,
        permissionCatalog,
      },
    });
    await flushPromises();

    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();

    expect(api.updateRoleTemplate).toHaveBeenCalledWith(role.id, {
      name: role.name,
      expectedVersion: role.version,
      grants: [{ action: 'CUSTOMER_READ', scope: 'DEPARTMENT' }],
    });
    expect(wrapper.emitted('saved')).toHaveLength(1);
  });

  it('copies from the same prefilled form with one save', async () => {
    api.copyRoleTemplate.mockResolvedValue({ ...role, id: 'role-copy' });
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'copy', role, permissionCatalog },
    });

    await wrapper
      .get('[data-test="role-template-name"]')
      .setValue('客户经办副本');
    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();

    expect(api.copyRoleTemplate).toHaveBeenCalledWith({
      sourceRoleTemplateId: role.id,
      name: '客户经办副本',
      grants: [{ action: 'CUSTOMER_READ', scope: 'DEPARTMENT' }],
    });
    expect(wrapper.emitted('saved')).toHaveLength(1);
  });

  it('keeps edit input after a version conflict', async () => {
    api.getRoleTemplateImpact.mockResolvedValue({
      roleTemplateId: role.id,
      version: role.version,
      activeAssignmentCount: 0,
      affectedUsers: [],
    });
    api.updateRoleTemplate.mockRejectedValue(
      new ApiError(
        '角色模板已被他人修改，请刷新后重试',
        409,
        'ROLE_TEMPLATE_VERSION_CONFLICT',
      ),
    );
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog },
    });
    await flushPromises();
    await wrapper.get('[data-test="role-template-name"]').setValue('我的修改');
    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();

    expect(
      wrapper.get('[data-test="role-template-name"]').element,
    ).toHaveProperty('value', '我的修改');
    expect(wrapper.get('[role="alert"]').text()).toContain('刷新');
    expect(wrapper.emitted('saved')).toBeUndefined();
  });

  it('keeps the full selection and name after a 403 response', async () => {
    api.getRoleTemplateImpact.mockResolvedValue({
      roleTemplateId: role.id,
      version: role.version,
      activeAssignmentCount: 0,
      affectedUsers: [],
    });
    api.updateRoleTemplate.mockRejectedValue(
      new ApiError('forbidden', 403, 'FORBIDDEN'),
    );
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog },
    });
    await flushPromises();
    await wrapper
      .get('[data-test="role-template-name"]')
      .setValue('运营全权限');
    await wrapper
      .get('[data-test="select-all-internal-permissions"]')
      .trigger('click');
    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();

    expect(
      wrapper.get('[data-test="role-template-name"]').element,
    ).toHaveProperty('value', '运营全权限');
    expect(
      wrapper.get('[data-test="grant-CUSTOMER_ADMIT"]').element,
    ).toHaveProperty('checked', true);
    expect(wrapper.get('[role="alert"]').text()).toContain('权限不足');
    expect(wrapper.emitted('saved')).toBeUndefined();
  });

  it('requires at least one selected Grant', async () => {
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'copy', role, permissionCatalog },
    });
    await wrapper.get('[data-test="grant-CUSTOMER_READ"]').setValue(false);
    await wrapper.get('[data-test="role-template-save"]').trigger('click');

    expect(wrapper.get('[role="alert"]').text()).toContain('至少选择一项权限');
    expect(api.copyRoleTemplate).not.toHaveBeenCalled();
  });

  it('offers case reading only at department scope and saves the grant', async () => {
    api.updateRoleTemplate.mockResolvedValue(role);
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('查看案件');
    expect(
      wrapper.get('[data-test="scope-CASE_READ"]').findAll('option'),
    ).toHaveLength(1);
    await wrapper.get('[data-test="grant-CASE_READ"]').setValue(true);
    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();

    expect(api.updateRoleTemplate).toHaveBeenCalledWith(role.id, {
      name: role.name,
      expectedVersion: role.version,
      grants: [
        { action: 'CUSTOMER_READ', scope: 'DEPARTMENT' },
        { action: 'CASE_READ', scope: 'DEPARTMENT' },
      ],
    });
  });

  it('offers the backend case matching scope choices', async () => {
    api.updateRoleTemplate.mockResolvedValue(role);
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog },
    });
    await flushPromises();
    expect(wrapper.text()).toContain('匹配案件');
    expect(
      wrapper.get('[data-test="scope-CASE_MATCH"]').findAll('option'),
    ).toHaveLength(3);
    await wrapper.get('[data-test="grant-CASE_MATCH"]').setValue(true);
    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();
    expect(api.updateRoleTemplate).toHaveBeenCalledWith(
      role.id,
      expect.objectContaining({
        grants: expect.arrayContaining([
          { action: 'CASE_MATCH', scope: 'SELF' },
        ]),
      }),
    );
  });

  it('offers case complaint submission with the backend scope choices', async () => {
    api.updateRoleTemplate.mockResolvedValue(role);
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog },
    });
    await flushPromises();
    expect(wrapper.text()).toContain('提交起诉材料');
    expect(
      wrapper
        .get('[data-test="scope-CASE_COMPLAINT_SUBMIT"]')
        .findAll('option'),
    ).toHaveLength(3);
    await wrapper
      .get('[data-test="grant-CASE_COMPLAINT_SUBMIT"]')
      .setValue(true);
    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();
    expect(api.updateRoleTemplate).toHaveBeenCalledWith(
      role.id,
      expect.objectContaining({
        grants: expect.arrayContaining([
          { action: 'CASE_COMPLAINT_SUBMIT', scope: 'SELF' },
        ]),
      }),
    );
  });

  it('offers case complaint confirmation with the backend scope choices', async () => {
    api.updateRoleTemplate.mockResolvedValue(role);
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog },
    });
    await flushPromises();
    expect(wrapper.text()).toContain('确认诉状');
    expect(
      wrapper
        .get('[data-test="scope-CASE_COMPLAINT_CONFIRM"]')
        .findAll('option'),
    ).toHaveLength(3);
    await wrapper
      .get('[data-test="grant-CASE_COMPLAINT_CONFIRM"]')
      .setValue(true);
    await wrapper
      .get('[data-test="scope-CASE_COMPLAINT_CONFIRM"]')
      .setValue('SELF');
    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();
    expect(api.updateRoleTemplate).toHaveBeenCalledWith(
      role.id,
      expect.objectContaining({
        grants: expect.arrayContaining([
          { action: 'CASE_COMPLAINT_CONFIRM', scope: 'SELF' },
        ]),
      }),
    );
  });

  it('offers internal complaint mailing with the backend scope choices', async () => {
    api.updateRoleTemplate.mockResolvedValue(role);
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog },
    });
    await flushPromises();
    expect(wrapper.text()).toContain('登记诉状邮寄');
    expect(
      wrapper.get('[data-test="scope-CASE_COMPLAINT_MAIL"]').findAll('option'),
    ).toHaveLength(3);
    await wrapper.get('[data-test="grant-CASE_COMPLAINT_MAIL"]').setValue(true);
    await wrapper
      .get('[data-test="scope-CASE_COMPLAINT_MAIL"]')
      .setValue('SELF');
    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();
    expect(api.updateRoleTemplate).toHaveBeenCalledWith(
      role.id,
      expect.objectContaining({
        grants: expect.arrayContaining([
          { action: 'CASE_COMPLAINT_MAIL', scope: 'SELF' },
        ]),
      }),
    );
  });

  it('offers formal acceptance registration with all backend case scopes', async () => {
    api.updateRoleTemplate.mockResolvedValue(role);
    const wrapper = mount(RoleTemplateEditor, {
      props: { mode: 'edit', role, permissionCatalog },
    });
    await flushPromises();
    expect(wrapper.text()).toContain('登记正式立案');
    expect(
      wrapper
        .get('[data-test="scope-CASE_ACCEPTANCE_REGISTER"]')
        .findAll('option'),
    ).toHaveLength(3);
    await wrapper
      .get('[data-test="grant-CASE_ACCEPTANCE_REGISTER"]')
      .setValue(true);
    await wrapper
      .get('[data-test="scope-CASE_ACCEPTANCE_REGISTER"]')
      .setValue('TEAM');
    await wrapper.get('[data-test="role-template-save"]').trigger('click');
    await flushPromises();
    expect(api.updateRoleTemplate).toHaveBeenCalledWith(
      role.id,
      expect.objectContaining({
        grants: expect.arrayContaining([
          { action: 'CASE_ACCEPTANCE_REGISTER', scope: 'TEAM' },
        ]),
      }),
    );
  });

  it('groups AI, DELETION, and LAWYER permissions under named sections instead of 其他权限', async () => {
    const wrapper = mount(RoleTemplateEditor, {
      props: {
        mode: 'edit',
        role,
        permissionCatalog: [
          ...permissionCatalog,
          {
            action: 'AI_SETTINGS_MANAGE',
            label: '配置大模型',
            scopes: ['DEPARTMENT'],
          },
          {
            action: 'DELETION_AUDIT_READ',
            label: '查看删除留痕',
            scopes: ['DEPARTMENT'],
          },
          {
            action: 'LAWYER_PROFILE_READ',
            label: '查看律师库',
            scopes: ['DEPARTMENT'],
          },
        ],
      },
    });
    await flushPromises();
    const titles = wrapper.findAll('.grant-group h3').map((h) => h.text());
    expect(titles).toContain('系统设置');
    expect(titles).toContain('审计与留痕');
    expect(titles).toContain('律师管理');
    expect(titles).not.toContain('其他权限');
  });

  it('matches dot-notation permission codes in addition to underscore codes and Chinese labels', async () => {
    const wrapper = mount(RoleTemplateEditor, {
      props: {
        mode: 'edit',
        role,
        permissionCatalog: [
          ...permissionCatalog,
          {
            action: 'CASE_ROUTINE_EDIT' as never,
            label: '编辑案件常规资料',
            scopes: ['SELF', 'TEAM', 'DEPARTMENT'],
          },
        ],
      },
    });
    await flushPromises();

    await wrapper
      .get('[data-test="permission-search"]')
      .setValue('case.routine.edit');
    expect(wrapper.find('[data-test="grant-CASE_ROUTINE_EDIT"]').exists()).toBe(
      true,
    );
    expect(wrapper.find('[data-test="grant-CUSTOMER_READ"]').exists()).toBe(
      false,
    );
  });
});
