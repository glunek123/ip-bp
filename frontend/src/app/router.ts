import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { pinia } from './pinia';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      component: () => import('../modules/auth/LoginPage.vue'),
      meta: { public: true },
    },
    {
      path: '/health',
      component: () => import('./HealthPage.vue'),
      meta: { public: true },
    },
    { path: '/', redirect: '/customers' },
    {
      path: '/reports',
      component: () => import('../modules/reports/ReportsPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '数据报表',
        breadcrumbs: ['数据报表'],
      },
    },
    {
      path: '/evidence',
      component: () => import('../modules/evidence/EvidencePage.vue'),
      meta: { audience: 'INTERNAL', section: '证物', breadcrumbs: ['证物'] },
    },
    {
      path: '/settlements',
      component: () => import('../modules/settlements/SettlementCenterPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '结算中心',
        breadcrumbs: ['结算中心'],
      },
    },
    {
      path: '/calendar',
      component: () => import('../modules/calendar/CalendarPage.vue'),
      meta: { audience: 'INTERNAL', section: '日历', breadcrumbs: ['日历'] },
    },
    {
      path: '/lawyer/calendar',
      component: () => import('../modules/calendar/CalendarPage.vue'),
      meta: { audience: 'LAWYER', section: '日历', breadcrumbs: ['日历'] },
    },
    {
      path: '/client/calendar',
      component: () => import('../modules/calendar/CalendarPage.vue'),
      meta: { audience: 'CLIENT', section: '日历', breadcrumbs: ['日历'] },
    },
    {
      path: '/lawyer/cases',
      component: () => import('../modules/cases/LawyerCaseListPage.vue'),
      meta: { audience: 'LAWYER', section: '案件', breadcrumbs: ['案件'] },
    },
    {
      path: '/lawyer/cases/:id',
      component: () => import('../modules/cases/LawyerCaseDetailPage.vue'),
      meta: {
        audience: 'LAWYER',
        section: '案件',
        breadcrumbs: ['案件', '案件详情'],
      },
    },
    {
      path: '/client/cases',
      component: () => import('../modules/client/ClientCaseListPage.vue'),
      meta: { audience: 'CLIENT', section: '案件', breadcrumbs: ['案件'] },
    },
    {
      path: '/client/cases/:id',
      component: () => import('../modules/client/ClientCaseDetailPage.vue'),
      meta: {
        audience: 'CLIENT',
        section: '案件',
        breadcrumbs: ['案件', '案件详情'],
      },
    },
    {
      path: '/notary-portal/matters',
      component: () => import('../modules/notary/NotaryPortalListPage.vue'),
      meta: {
        audience: 'NOTARY',
        section: '公证事项',
        breadcrumbs: ['公证事项'],
      },
    },
    {
      path: '/notary-portal/matters/:id',
      component: () => import('../modules/notary/NotaryPortalDetailPage.vue'),
      meta: {
        audience: 'NOTARY',
        section: '公证事项',
        breadcrumbs: ['公证事项', '事项详情'],
      },
    },
    {
      path: '/cases/external-entry',
      component: () => import('../modules/cases/CaseExternalEntryPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '案件',
        breadcrumbs: ['案件', '转入／补录案件'],
      },
    },
    {
      path: '/cases',
      component: () => import('../modules/cases/CaseListPage.vue'),
      meta: { audience: 'INTERNAL', section: '案件', breadcrumbs: ['案件'] },
    },
    {
      path: '/case-handling-groups/:id?',
      component: () => import('../modules/cases/CaseHandlingGroupsPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '案件',
        breadcrumbs: ['案件', '案件系列'],
      },
    },
    {
      path: '/cases/:id',
      component: () => import('../modules/cases/CaseDetailPage.vue'),
      props: true,
      meta: {
        audience: 'INTERNAL',
        caseWorkspace: true,
        section: '案件',
        breadcrumbs: ['案件', '案件详情'],
      },
    },
    {
      path: '/customers',
      component: () => import('../modules/customers/CustomerListPage.vue'),
      meta: { audience: 'INTERNAL', section: '客户', breadcrumbs: ['客户'] },
    },
    {
      path: '/customers/new',
      component: () => import('../modules/customers/CustomerNewPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '客户',
        breadcrumbs: ['客户', '新建客户'],
      },
    },
    {
      path: '/customers/deleted-drafts',
      component: () =>
        import('../modules/customers/CustomerDeletedDraftsPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '客户',
        breadcrumbs: ['客户', '已删除草稿'],
      },
    },
    {
      path: '/customers/:id/edit',
      component: () => import('../modules/customers/CustomerEditPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '客户',
        breadcrumbs: ['客户', '编辑客户'],
      },
    },
    {
      path: '/customers/:customerId/rights-holders/:rightsHolderId',
      component: () =>
        import('../modules/customers/RightsHolderDetailPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '客户',
        breadcrumbs: ['客户', '权利主体'],
      },
    },
    {
      path: '/customers/:id',
      component: () => import('../modules/customers/CustomerDetailPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '客户',
        breadcrumbs: ['客户', '客户详情'],
      },
    },
    {
      path: '/leads',
      component: () => import('../modules/leads/LeadListPage.vue'),
      meta: { audience: 'INTERNAL', section: '线索', breadcrumbs: ['线索'] },
    },
    {
      path: '/leads/new',
      component: () => import('../modules/leads/LeadNewPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '线索',
        breadcrumbs: ['线索', '新建线索'],
      },
    },
    {
      path: '/leads/:id/edit',
      component: () => import('../modules/leads/LeadEditPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '线索',
        breadcrumbs: ['线索', '编辑线索'],
      },
    },
    {
      path: '/leads/:id',
      component: () => import('../modules/leads/LeadDetailPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '线索',
        breadcrumbs: ['线索', '线索详情'],
      },
    },
    {
      path: '/notary-matters',
      component: () => import('../modules/leads/NotaryMatterListPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '公证阶段',
        breadcrumbs: ['公证阶段'],
      },
    },
    {
      path: '/notary-matters/:id',
      component: () => import('../modules/leads/NotaryMatterDetailPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '公证阶段',
        breadcrumbs: ['公证阶段', '取证批次'],
      },
    },
    {
      path: '/notary-offices',
      component: () => import('../modules/leads/NotaryOfficesPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '公证处'],
      },
    },
    {
      path: '/settings/people-access',
      component: () => import('../modules/organization/PeopleAccessPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '人员与权限'],
      },
    },
    {
      path: '/settings/lawyer-profiles',
      component: () => import('../modules/organization/LawyerLibraryPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '律师库'],
      },
    },
    {
      path: '/settings/lawyer-accounts',
      component: () => import('../modules/organization/LawyerAccountsPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '律师账号'],
      },
    },
    {
      path: '/settings/deletion-audit-logs',
      component: () =>
        import('../modules/settings/DeletionAuditLogsPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '删除日志'],
      },
    },
    {
      path: '/settings/ai-model',
      component: () => import('../modules/settings/AiSettingsPage.vue'),
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '大模型配置'],
      },
    },
    {
      path: '/settings/password',
      name: 'settings-password',
      component: () => import('../modules/settings/ChangePasswordPage.vue'),
      meta: {
        section: '设置',
        breadcrumbs: ['设置', '修改密码'],
      },
    },
    {
      path: '/client/leads',
      component: () => import('../modules/client/ClientLeadListPage.vue'),
      meta: {
        audience: 'CLIENT',
        section: '待审核线索',
        breadcrumbs: ['待审核线索'],
      },
    },
    {
      path: '/client/leads/:id',
      component: () => import('../modules/client/ClientLeadDetailPage.vue'),
      meta: {
        audience: 'CLIENT',
        section: '待审核线索',
        breadcrumbs: ['待审核线索', '线索详情'],
      },
    },
    {
      path: '/client/notary-matters',
      component: () => import('../modules/client/ClientNotaryListPage.vue'),
      meta: {
        audience: 'CLIENT',
        section: '公证审核',
        breadcrumbs: ['公证审核'],
      },
    },
    {
      path: '/client/notary-matters/:id',
      component: () => import('../modules/client/ClientNotaryDetailPage.vue'),
      meta: {
        audience: 'CLIENT',
        section: '公证审核',
        breadcrumbs: ['公证审核', '公证事项'],
      },
    },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore(pinia);
  if (to.meta.public === true) {
    if (to.path === '/login' && auth.session !== null)
      return homeFor(auth.session.principalType);
    return true;
  }
  try {
    await auth.restore();
  } catch {
    return '/health';
  }
  if (auth.session !== null) {
    const audience = to.meta.audience;
    if (
      (audience === 'INTERNAL' ||
        audience === 'CLIENT' ||
        audience === 'NOTARY' ||
        audience === 'LAWYER') &&
      audience !== auth.session.principalType
    )
      return homeFor(auth.session.principalType);
    if (
      to.meta.caseWorkspace === true &&
      to.query.tab !== undefined &&
      to.query.tab !== 'details' &&
      to.query.tab !== 'files' &&
      to.query.tab !== 'fees'
    ) {
      const query = { ...to.query };
      delete query.tab;
      return { path: to.path, query, hash: to.hash, replace: true };
    }
    return true;
  }
  const returnTo =
    to.fullPath.startsWith('/') && !to.fullPath.startsWith('//')
      ? to.fullPath
      : '/customers';
  return { path: '/login', query: { returnTo } };
});

function homeFor(
  principalType: 'INTERNAL' | 'CLIENT' | 'NOTARY' | 'LAWYER',
): string {
  if (principalType === 'CLIENT') return '/client/leads';
  if (principalType === 'NOTARY') return '/notary-portal/matters';
  if (principalType === 'LAWYER') return '/lawyer/cases';
  return '/customers';
}
