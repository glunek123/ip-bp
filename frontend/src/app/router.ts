import { createRouter, createWebHistory } from 'vue-router';
import HealthPage from './HealthPage.vue';
import CustomerListPage from '../modules/customers/CustomerListPage.vue';
import CustomerNewPage from '../modules/customers/CustomerNewPage.vue';
import CustomerDetailPage from '../modules/customers/CustomerDetailPage.vue';
import CustomerDeletedDraftsPage from '../modules/customers/CustomerDeletedDraftsPage.vue';
import CustomerEditPage from '../modules/customers/CustomerEditPage.vue';
import RightsHolderDetailPage from '../modules/customers/RightsHolderDetailPage.vue';
import LeadListPage from '../modules/leads/LeadListPage.vue';
import LeadNewPage from '../modules/leads/LeadNewPage.vue';
import LeadDetailPage from '../modules/leads/LeadDetailPage.vue';
import LeadEditPage from '../modules/leads/LeadEditPage.vue';
import NotaryMatterDetailPage from '../modules/leads/NotaryMatterDetailPage.vue';
import NotaryMatterListPage from '../modules/leads/NotaryMatterListPage.vue';
import NotaryOfficesPage from '../modules/leads/NotaryOfficesPage.vue';
import LoginPage from '../modules/auth/LoginPage.vue';
import PeopleAccessPage from '../modules/organization/PeopleAccessPage.vue';
import ClientLeadListPage from '../modules/client/ClientLeadListPage.vue';
import ClientLeadDetailPage from '../modules/client/ClientLeadDetailPage.vue';
import ClientNotaryListPage from '../modules/client/ClientNotaryListPage.vue';
import ClientNotaryDetailPage from '../modules/client/ClientNotaryDetailPage.vue';
import ClientCaseListPage from '../modules/client/ClientCaseListPage.vue';
import ClientCaseDetailPage from '../modules/client/ClientCaseDetailPage.vue';
import NotaryPortalListPage from '../modules/notary/NotaryPortalListPage.vue';
import NotaryPortalDetailPage from '../modules/notary/NotaryPortalDetailPage.vue';
import CaseListPage from '../modules/cases/CaseListPage.vue';
import CaseHandlingGroupsPage from '../modules/cases/CaseHandlingGroupsPage.vue';
import CaseDetailPage from '../modules/cases/CaseDetailPage.vue';
import CaseExternalEntryPage from '../modules/cases/CaseExternalEntryPage.vue';
import LawyerAccountsPage from '../modules/organization/LawyerAccountsPage.vue';
import LawyerLibraryPage from '../modules/organization/LawyerLibraryPage.vue';
import DeletionAuditLogsPage from '../modules/settings/DeletionAuditLogsPage.vue';
import AiSettingsPage from '../modules/settings/AiSettingsPage.vue';
import LawyerCaseListPage from '../modules/cases/LawyerCaseListPage.vue';
import LawyerCaseDetailPage from '../modules/cases/LawyerCaseDetailPage.vue';
import CalendarPage from '../modules/calendar/CalendarPage.vue';
import SettlementCenterPage from '../modules/settlements/SettlementCenterPage.vue';
import EvidencePage from '../modules/evidence/EvidencePage.vue';
import ReportsPage from '../modules/reports/ReportsPage.vue';
import { useAuthStore } from '../stores/auth';
import { pinia } from './pinia';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: LoginPage, meta: { public: true } },
    { path: '/health', component: HealthPage, meta: { public: true } },
    { path: '/', redirect: '/customers' },
    {
      path: '/reports',
      component: ReportsPage,
      meta: {
        audience: 'INTERNAL',
        section: '数据报表',
        breadcrumbs: ['数据报表'],
      },
    },
    {
      path: '/evidence',
      component: EvidencePage,
      meta: { audience: 'INTERNAL', section: '证物', breadcrumbs: ['证物'] },
    },
    {
      path: '/settlements',
      component: SettlementCenterPage,
      meta: {
        audience: 'INTERNAL',
        section: '结算中心',
        breadcrumbs: ['结算中心'],
      },
    },
    {
      path: '/calendar',
      component: CalendarPage,
      meta: { audience: 'INTERNAL', section: '日历', breadcrumbs: ['日历'] },
    },
    {
      path: '/lawyer/calendar',
      component: CalendarPage,
      meta: { audience: 'LAWYER', section: '日历', breadcrumbs: ['日历'] },
    },
    {
      path: '/client/calendar',
      component: CalendarPage,
      meta: { audience: 'CLIENT', section: '日历', breadcrumbs: ['日历'] },
    },
    {
      path: '/lawyer/cases',
      component: LawyerCaseListPage,
      meta: { audience: 'LAWYER', section: '案件', breadcrumbs: ['案件'] },
    },
    {
      path: '/lawyer/cases/:id',
      component: LawyerCaseDetailPage,
      meta: {
        audience: 'LAWYER',
        section: '案件',
        breadcrumbs: ['案件', '案件详情'],
      },
    },
    {
      path: '/client/cases',
      component: ClientCaseListPage,
      meta: { audience: 'CLIENT', section: '案件', breadcrumbs: ['案件'] },
    },
    {
      path: '/client/cases/:id',
      component: ClientCaseDetailPage,
      meta: {
        audience: 'CLIENT',
        section: '案件',
        breadcrumbs: ['案件', '案件详情'],
      },
    },
    {
      path: '/notary-portal/matters',
      component: NotaryPortalListPage,
      meta: {
        audience: 'NOTARY',
        section: '公证事项',
        breadcrumbs: ['公证事项'],
      },
    },
    {
      path: '/notary-portal/matters/:id',
      component: NotaryPortalDetailPage,
      meta: {
        audience: 'NOTARY',
        section: '公证事项',
        breadcrumbs: ['公证事项', '事项详情'],
      },
    },
    {
      path: '/cases/external-entry',
      component: CaseExternalEntryPage,
      meta: {
        audience: 'INTERNAL',
        section: '案件',
        breadcrumbs: ['案件', '转入／补录案件'],
      },
    },
    {
      path: '/cases',
      component: CaseListPage,
      meta: { audience: 'INTERNAL', section: '案件', breadcrumbs: ['案件'] },
    },
    {
      path: '/case-handling-groups/:id?',
      component: CaseHandlingGroupsPage,
      meta: {
        audience: 'INTERNAL',
        section: '案件',
        breadcrumbs: ['案件', '案件系列'],
      },
    },
    {
      path: '/cases/:id',
      component: CaseDetailPage,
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
      component: CustomerListPage,
      meta: { audience: 'INTERNAL', section: '客户', breadcrumbs: ['客户'] },
    },
    {
      path: '/customers/new',
      component: CustomerNewPage,
      meta: {
        audience: 'INTERNAL',
        section: '客户',
        breadcrumbs: ['客户', '新建客户'],
      },
    },
    {
      path: '/customers/deleted-drafts',
      component: CustomerDeletedDraftsPage,
      meta: {
        audience: 'INTERNAL',
        section: '客户',
        breadcrumbs: ['客户', '已删除草稿'],
      },
    },
    {
      path: '/customers/:id/edit',
      component: CustomerEditPage,
      meta: {
        audience: 'INTERNAL',
        section: '客户',
        breadcrumbs: ['客户', '编辑客户'],
      },
    },
    {
      path: '/customers/:customerId/rights-holders/:rightsHolderId',
      component: RightsHolderDetailPage,
      meta: {
        audience: 'INTERNAL',
        section: '客户',
        breadcrumbs: ['客户', '权利主体'],
      },
    },
    {
      path: '/customers/:id',
      component: CustomerDetailPage,
      meta: {
        audience: 'INTERNAL',
        section: '客户',
        breadcrumbs: ['客户', '客户详情'],
      },
    },
    {
      path: '/leads',
      component: LeadListPage,
      meta: { audience: 'INTERNAL', section: '线索', breadcrumbs: ['线索'] },
    },
    {
      path: '/leads/new',
      component: LeadNewPage,
      meta: {
        audience: 'INTERNAL',
        section: '线索',
        breadcrumbs: ['线索', '新建线索'],
      },
    },
    {
      path: '/leads/:id/edit',
      component: LeadEditPage,
      meta: {
        audience: 'INTERNAL',
        section: '线索',
        breadcrumbs: ['线索', '编辑线索'],
      },
    },
    {
      path: '/leads/:id',
      component: LeadDetailPage,
      meta: {
        audience: 'INTERNAL',
        section: '线索',
        breadcrumbs: ['线索', '线索详情'],
      },
    },
    {
      path: '/notary-matters',
      component: NotaryMatterListPage,
      meta: {
        audience: 'INTERNAL',
        section: '公证阶段',
        breadcrumbs: ['公证阶段'],
      },
    },
    {
      path: '/notary-matters/:id',
      component: NotaryMatterDetailPage,
      meta: {
        audience: 'INTERNAL',
        section: '公证阶段',
        breadcrumbs: ['公证阶段', '取证批次'],
      },
    },
    {
      path: '/notary-offices',
      component: NotaryOfficesPage,
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '公证处'],
      },
    },
    {
      path: '/settings/people-access',
      component: PeopleAccessPage,
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '人员与权限'],
      },
    },
    {
      path: '/settings/lawyer-profiles',
      component: LawyerLibraryPage,
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '律师库'],
      },
    },
    {
      path: '/settings/lawyer-accounts',
      component: LawyerAccountsPage,
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '律师账号'],
      },
    },
    {
      path: '/settings/deletion-audit-logs',
      component: DeletionAuditLogsPage,
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '删除日志'],
      },
    },
    {
      path: '/settings/ai-model',
      component: AiSettingsPage,
      meta: {
        audience: 'INTERNAL',
        section: '设置',
        breadcrumbs: ['设置', '大模型配置'],
      },
    },
    {
      path: '/client/leads',
      component: ClientLeadListPage,
      meta: {
        audience: 'CLIENT',
        section: '待审核线索',
        breadcrumbs: ['待审核线索'],
      },
    },
    {
      path: '/client/leads/:id',
      component: ClientLeadDetailPage,
      meta: {
        audience: 'CLIENT',
        section: '待审核线索',
        breadcrumbs: ['待审核线索', '线索详情'],
      },
    },
    {
      path: '/client/notary-matters',
      component: ClientNotaryListPage,
      meta: {
        audience: 'CLIENT',
        section: '公证审核',
        breadcrumbs: ['公证审核'],
      },
    },
    {
      path: '/client/notary-matters/:id',
      component: ClientNotaryDetailPage,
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
