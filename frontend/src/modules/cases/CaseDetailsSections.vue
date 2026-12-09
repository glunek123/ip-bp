<script setup lang="ts">
import { computed, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
import type { CaseDetail, CaseStage } from '../../api/cases';
import type { LeadDetail } from '../../api/leads';
import type { CaseRoutineProfile } from '../../api/case-routine';
import type { CaseClosureWorkspace } from '../../api/case-closure-workspace';
import type {
  CaseSupplementWorkspace,
  CaseSupplementKind,
} from '../../api/case-supplements';
import type { EvidenceGroup } from '../../api/evidence';
import type { CaseSettlement } from '../../api/settlements';
import type { RefundWorkspace } from '../../api/litigation-refunds';
import {
  downloadMaterialVersion,
  type OwnerMaterial,
} from '../../api/materials';
import CaseSupplementalWorkspacePanel from './CaseSupplementalWorkspacePanel.vue';
import CaseWorkspaceSection from './CaseWorkspaceSection.vue';
import type { SectionAction, SectionKey } from './case-workspace-contract';
import {
  buildCaseWorkspaceEvents,
  buildCaseWorkspaceSections,
  workspaceDate,
  type LeadState,
  type WorkspaceSection,
  type WorkspaceField,
  type WorkspaceEvent,
  type WorkspaceSectionEdit,
} from './case-workspace-read-model';
import { displayValue, isEmptyDisplay } from '../../utils/display-value';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import {
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
} from 'element-plus/es/components/dropdown/index.mjs';

const props = defineProps<{
  item: CaseDetail;
  lead: LeadDetail | null;
  leadState: LeadState;
  routine?: CaseRoutineProfile | null;
  closureWorkspace?: CaseClosureWorkspace | null;
  supplementWorkspace?: CaseSupplementWorkspace | null;
  evidenceGroup?: EvidenceGroup | null;
  settlementWorkspace?: CaseSettlement | null;
  refundWorkspace?: RefundWorkspace | null;
  leadMaterials?: OwnerMaterial[] | null;
  notaryMaterials?: OwnerMaterial[] | null;
  closureReadState?: LeadState;
  supplementReadState?: LeadState;
  evidenceReadState?: LeadState;
  settlementReadState?: LeadState;
  leadMaterialState?: LeadState;
  notaryMaterialState?: LeadState;
  actions: Record<SectionKey, SectionAction>;
  contextKey: string;
  editingSection?: SectionKey | null;
  editFields?: Record<
    string,
    {
      kind: 'text' | 'textarea' | 'select' | 'multi';
      value: string | string[];
      options?: Array<{ value: string; label: string }>;
    }
  > | null;
  supplementActorKey: string;
  /** 卡片更正留痕，用于「操作记录」展示。 */
  sectionEdits?: WorkspaceSectionEdit[] | null;
  /** 页内字段搜索：命中的卡片自动展开并高亮。 */
  searchKeyword?: string;
}>();
const emit = defineEmits<{
  edit: [sectionKey: SectionKey];
  'view-timeline': [];
  'supplement-changed': [];
  'open-files': [];
  'update-field': [label: string, value: string | string[]];
}>();
const sections = computed(() =>
  buildCaseWorkspaceSections(
    props.item,
    props.lead,
    props.leadState,
    props.routine,
    props.closureWorkspace,
    props.supplementWorkspace,
    props.closureReadState,
    props.supplementReadState,
    props.evidenceGroup,
    props.evidenceReadState,
    props.leadMaterials,
    props.notaryMaterials,
    props.leadMaterialState,
    props.notaryMaterialState,
    props.settlementWorkspace,
    props.settlementReadState,
    props.refundWorkspace,
  ),
);
const stageOrderMap: Record<CaseStage, number> = {
  PENDING_MATCH: 0,
  WAITING_COMPLAINT: 1,
  WAITING_COMPLAINT_CONFIRMATION: 2,
  WAITING_COMPLAINT_STAMP: 3,
  WAITING_FILING: 4,
  WAITING_FORMAL_ACCEPTANCE: 5,
  WAITING_HEARING: 6,
  WAITING_JUDGMENT: 7,
  SECOND_INSTANCE: 8,
  WAITING_EXECUTION_DOCUMENTS: 9,
  WAITING_EXECUTION_CONFIRMATION: 10,
  WAITING_EXECUTION_STAMP: 11,
  WAITING_EXECUTION_FILING: 12,
  EXECUTING: 13,
  WAITING_ARCHIVE: 14,
  ARCHIVED: 15,
};

function isSectionVisible(section: WorkspaceSection): boolean {
  const item = props.item;
  const order = stageOrderMap[item.stage];
  const editing = props.editingSection === section.key;
  switch (section.key) {
    case 'case-info':
    case 'lead-info':
    case 'timeline':
      return true;
    case 'first-instance':
      return (
        order >= 1 ||
        editing ||
        Boolean(
          item.complaint ||
          item.complaintConfirmation ||
          item.filingSubmission ||
          item.acceptance ||
          item.hearing.currentArrangement ||
          item.courtCaseNo ||
          item.judgeName,
        )
      );
    case 'judgment':
      return order >= 7 || editing || Boolean(item.judgment?.current);
    case 'second-instance':
      return (
        item.stage === 'SECOND_INSTANCE' ||
        editing ||
        Boolean(
          item.secondInstance.currentProgress ||
          item.secondInstance.currentResult,
        )
      );
    case 'execution':
      return (
        (order >= 9 && order <= 13) ||
        editing ||
        Boolean(
          item.executionSubmission.current ||
          item.executionConfirmation ||
          item.executionMailing ||
          item.executionFiling ||
          item.executionFinish,
        )
      );
    case 'closure-info':
      return (
        order >= 14 || editing || Boolean(item.closure?.current || item.archive)
      );
  }
}

const visibleSections = computed(() =>
  sections.value.filter((section) => isSectionVisible(section)),
);

/** 快速定位：展开收起、只看已填、页内搜索。 */
const locatorKeyword = ref('');
const ONLY_FILLED_KEY = 'dev_cor.case.onlyFilled';
/** 「仅看已填」记住上次选择：勾过一次后下次进页面仍是勾选状态。 */
function readOnlyFilledPreference(): boolean {
  try {
    return globalThis.localStorage?.getItem(ONLY_FILLED_KEY) === '1';
  } catch {
    return false;
  }
}
const onlyFilled = ref(readOnlyFilledPreference());
watch(onlyFilled, (value) => {
  try {
    globalThis.localStorage?.setItem(ONLY_FILLED_KEY, value ? '1' : '0');
  } catch {
    // 隐私模式等场景下不持久化，不影响本次会话内的过滤。
  }
});
const expandedOverride = ref<Partial<Record<SectionKey, boolean>>>({});

function onSupplementCommand(kind: string): void {
  supplementKind.value = kind as CaseSupplementKind;
}

function sectionFields(section: WorkspaceSection): WorkspaceField[] {
  return [
    ...section.summary,
    ...section.groups.flatMap((group) => group.fields),
  ];
}

function sectionFilledCount(section: WorkspaceSection): number {
  return sectionFields(section).filter((field) => !isEmptyDisplay(field.value))
    .length;
}

function sectionTotalCount(section: WorkspaceSection): number {
  return sectionFields(section).length;
}

function isSectionExpanded(key: SectionKey): boolean | undefined {
  return expandedOverride.value[key];
}

function expandAll(): void {
  const next: Partial<Record<SectionKey, boolean>> = {};
  for (const section of visibleSections.value) next[section.key] = true;
  expandedOverride.value = next;
}

function collapseAll(): void {
  const next: Partial<Record<SectionKey, boolean>> = {};
  for (const section of visibleSections.value) next[section.key] = false;
  expandedOverride.value = next;
}

const searchMatches = computed(() => {
  const keyword = locatorKeyword.value.trim().toLowerCase();
  if (keyword.length === 0) return null;
  const matched = new Set<SectionKey>();
  for (const section of visibleSections.value) {
    const fields = [
      ...section.summary,
      ...section.groups.flatMap((group) => group.fields),
    ];
    const hit = fields.some(
      (field) =>
        field.label.toLowerCase().includes(keyword) ||
        field.value.toLowerCase().includes(keyword),
    );
    if (hit) matched.add(section.key);
  }
  return matched;
});

watch(searchMatches, (matched) => {
  if (!matched) return;
  const next: Partial<Record<SectionKey, boolean>> = {
    ...expandedOverride.value,
  };
  for (const key of matched) next[key] = true;
  expandedOverride.value = next;
});

/** 当前卡片是否应展示该字段：搜索命中优先，其次遵守「只看已填」。 */
function fieldVisible(
  section: WorkspaceSection,
  field: WorkspaceField,
): boolean {
  const keyword = locatorKeyword.value.trim().toLowerCase();
  if (keyword.length > 0) {
    return (
      field.label.toLowerCase().includes(keyword) ||
      field.value.toLowerCase().includes(keyword)
    );
  }
  if (!onlyFilled.value) return true;
  if (props.editingSection === section.key) return true;
  return !isEmptyDisplay(field.value);
}

const events = computed(() =>
  buildCaseWorkspaceEvents(
    props.item,
    props.supplementWorkspace,
    props.sectionEdits,
  ),
);
const selectedGroups = ref<Partial<Record<SectionKey, string>>>({});
const supplementKind = ref<CaseSupplementKind | null>(null);
const fileDownloadError = ref<{ section: SectionKey; message: string } | null>(
  null,
);
const fileDownloads = new Set<AbortController>();
function cancelFileDownloads(): void {
  for (const controller of fileDownloads) controller.abort();
  fileDownloads.clear();
}
function isFileField(sectionKey: SectionKey, label: string): boolean {
  // 「律师交起诉状日」是日期字段，被「起诉状」字样误判成文件字段。
  if (sectionKey === 'case-info' && label === '律师交起诉状日') return false;
  return (
    label === '公证书' ||
    /文件|文书|截图|照片|起诉状|通知书|判决书/u.test(label)
  );
}
const defendantNames = [
  '被告一',
  '被告二',
  '被告三',
  '被告四',
  '被告五',
  '被告六',
];
function summaryGroups(
  section: WorkspaceSection,
): Array<{ id?: string; title: string | null; fields: WorkspaceField[] }> {
  if (section.key === 'case-info') {
    const defendants = section.groups
      .filter((group) => group.id.startsWith('defendant:'))
      .map((group, index) => ({
        id: group.id,
        title: defendantNames[index] ?? `被告${index + 1}`,
        fields: group.fields.filter((field) => field.value !== null),
      }));
    return [{ title: null, fields: section.summary }, ...defendants];
  }
  if (section.key !== 'judgment')
    return [{ title: null, fields: section.summary }];
  return [
    {
      title: '一审判决信息',
      fields: section.summary.filter((field) =>
        field.label.startsWith('一审／'),
      ),
    },
    {
      title: '二审判决信息',
      fields: section.summary.filter((field) =>
        field.label.startsWith('二审／'),
      ),
    },
    {
      title: '历史审级与退费归属',
      fields: section.summary.filter(
        (field) =>
          !field.label.startsWith('一审／') &&
          !field.label.startsWith('二审／'),
      ),
    },
  ];
}
async function downloadSummaryFile(
  section: SectionKey,
  materialId: string,
  contentVersionId: string,
): Promise<void> {
  fileDownloadError.value = null;
  const contextKey = props.contextKey;
  const controller = new AbortController();
  fileDownloads.add(controller);
  try {
    await downloadMaterialVersion(
      materialId,
      contentVersionId,
      controller.signal,
    );
  } catch {
    if (!controller.signal.aborted && contextKey === props.contextKey)
      fileDownloadError.value = {
        section,
        message: '该文件版本暂不可下载，请核对原记录权限。',
      };
  } finally {
    fileDownloads.delete(controller);
  }
}
function editField(label: string, groupId?: string) {
  if (groupId?.startsWith('defendant:')) {
    const defendantId = groupId.slice('defendant:'.length);
    return props.editFields?.[`${label}@${defendantId}`] ?? null;
  }
  return props.editFields?.[label] ?? null;
}
/**
 * 编辑回写的字段键：被告分组必须带 @被告ID，否则父级无法识别是谁的资料，
 * 多被告同名联系方式会互相覆盖。
 */
function fieldEditKey(label: string, groupId?: string): string {
  if (groupId?.startsWith('defendant:'))
    return `${label}@${groupId.slice('defendant:'.length)}`;
  return label;
}
function toggleMulti(
  label: string,
  option: string,
  checked: boolean,
  groupId?: string,
): void {
  const current = editField(label, groupId);
  const values = Array.isArray(current?.value) ? [...current.value] : [];
  const next = checked
    ? [...new Set([...values, option])]
    : values.filter((entry) => entry !== option);
  emit('update-field', fieldEditKey(label, groupId), next);
}
/** 时间轴单行摘要：取前两条有值的字段，拼成一行可扫读的变更描述。 */
function timelineSummary(event: WorkspaceEvent): string {
  return event.fields
    .filter((value) => !value.technical && !isEmptyDisplay(value.value))
    .slice(0, 2)
    .map((value) => `${value.label} ${displayValue(value.value)}`)
    .join('；');
}

function inputValue(event: globalThis.Event): string {
  return (
    event.target as globalThis.HTMLInputElement | globalThis.HTMLTextAreaElement
  ).value;
}

function hiddenWhileEditing(key: SectionKey, label: string): boolean {
  if (props.editingSection !== key) return false;
  if (key === 'lead-info') return label === '店铺名';
  return false;
}
const supplementsBySection: Partial<Record<SectionKey, CaseSupplementKind[]>> =
  {
    execution: ['EXECUTION_FORMAL_ACCEPTANCE'],
    judgment: ['REFUND_SOURCE_LINK'],
    timeline: ['MANUAL_ANNOTATION'],
  };
const supplementLabels: Record<CaseSupplementKind, string> = {
  COURT_PREPAYMENT_NOTICE: '补录预缴通知',
  COURT_DISCLOSURE: '补录法院披露',
  RECORD_RETRIEVAL_DOCUMENT: '补录调档文件',
  PRESERVATION_DOCUMENT: '补录保全文书',
  EXECUTION_FORMAL_ACCEPTANCE: '补录执行受理',
  REFUND_SOURCE_LINK: '关联退费归属',
  MANUAL_ANNOTATION: '添加记录',
};
watch(
  () => props.contextKey,
  () => {
    cancelFileDownloads();
    selectedGroups.value = {};
    supplementKind.value = null;
    fileDownloadError.value = null;
  },
  { flush: 'sync' },
);
onDeactivated(cancelFileDownloads);
onBeforeUnmount(cancelFileDownloads);
function edit(key: SectionKey): void {
  if (!props.actions[key].enabled) return;
  expandedOverride.value = { ...expandedOverride.value, [key]: true };
  emit('edit', key);
}
</script>

<template>
  <div class="case-workspace-details">
    <div class="case-workspace-topbar">
      <slot name="glance" />
      <div class="case-workspace-locator" data-test="workspace-locator">
        <div class="case-workspace-locator__actions">
          <button
            type="button"
            class="case-workspace-locator__action"
            data-test="locator-expand-all"
            @click="expandAll"
          >
            全部展开
          </button>
          <button
            type="button"
            class="case-workspace-locator__action"
            data-test="locator-collapse-all"
            @click="collapseAll"
          >
            全部收起
          </button>
          <label class="case-workspace-locator__toggle">
            <input
              v-model="onlyFilled"
              type="checkbox"
              data-test="locator-only-filled"
            />
            仅看已填
          </label>
          <input
            v-model="locatorKeyword"
            class="text-input case-workspace-locator__search"
            type="search"
            placeholder="搜索字段或值"
            data-test="locator-search"
          />
        </div>
      </div>
    </div>
    <CaseWorkspaceSection
      v-for="section in visibleSections"
      :key="section.key"
      :section-key="section.key"
      :title="section.title"
      :context-key="contextKey"
      :action="actions[section.key]"
      :action-label="
        section.key === 'timeline' ? actions[section.key].label : '编辑'
      "
      :default-expanded="section.key === 'case-info'"
      :editing="editingSection === section.key"
      :expanded="isSectionExpanded(section.key)"
      :highlight="false"
      :filled-count="sectionFilledCount(section)"
      :total-count="sectionTotalCount(section)"
      @edit="edit"
    >
      <template
        v-if="
          section.key === 'timeline' || Boolean($slots[`tools-${section.key}`])
        "
        #tools
      >
        <slot :name="`tools-${section.key}`" />
        <button
          v-if="section.key === 'timeline'"
          type="button"
          class="case-workspace-section__view"
          @click="emit('view-timeline')"
        >
          查看记录
        </button>
      </template>
      <div
        v-if="section.summary.length"
        class="case-workspace-main-summary"
        data-test="workspace-main-summary"
      >
        <div
          v-for="group in summaryGroups(section)"
          :key="group.title ?? section.key"
          class="case-workspace-summary-group"
        >
          <h3 v-if="group.title">{{ group.title }}</h3>
          <dl class="case-workspace-fields">
            <div
              v-for="(field, index) in group.fields"
              v-show="
                !hiddenWhileEditing(section.key, field.label) &&
                fieldVisible(section, field)
              "
              :key="`${field.label}:${index}`"
              class="case-workspace-field"
              :class="{ 'case-workspace-field--wide': field.wide }"
            >
              <dt class="case-workspace-field__label">
                {{ field.label }}
              </dt>
              <dd
                class="case-workspace-field__value"
                :class="{
                  'case-workspace-field__value--empty': isEmptyDisplay(
                    field.value,
                  ),
                }"
              >
                <template v-if="editField(field.label, group.id)">
                  <textarea
                    v-if="editField(field.label, group.id)!.kind === 'textarea'"
                    class="text-input"
                    rows="2"
                    :data-test="`edit-field-${field.label}`"
                    :value="
                      String(editField(field.label, group.id)!.value ?? '')
                    "
                    @input="
                      emit(
                        'update-field',
                        fieldEditKey(field.label, group.id),
                        inputValue($event),
                      )
                    "
                  />
                  <select
                    v-else-if="
                      editField(field.label, group.id)!.kind === 'select'
                    "
                    class="text-input"
                    :data-test="`edit-field-${field.label}`"
                    :value="
                      String(editField(field.label, group.id)!.value ?? '')
                    "
                    @change="
                      emit(
                        'update-field',
                        fieldEditKey(field.label, group.id),
                        inputValue($event),
                      )
                    "
                  >
                    <option
                      v-for="option in editField(field.label, group.id)!
                        .options ?? []"
                      :key="option.value"
                      :value="option.value"
                    >
                      {{ option.label }}
                    </option>
                  </select>
                  <span
                    v-else-if="
                      editField(field.label, group.id)!.kind === 'multi'
                    "
                    class="case-workspace-multi"
                    :data-test="`edit-field-${field.label}`"
                  >
                    <label
                      v-for="option in editField(field.label, group.id)!
                        .options ?? []"
                      :key="option.value"
                    >
                      <input
                        type="checkbox"
                        :value="option.value"
                        :checked="
                          (
                            editField(field.label, group.id)!.value as string[]
                          ).includes(option.value)
                        "
                        @change="
                          toggleMulti(
                            field.label,
                            option.value,
                            ($event.target as HTMLInputElement).checked,
                            group.id,
                          )
                        "
                      />
                      {{ option.label }}
                    </label>
                  </span>
                  <input
                    v-else
                    class="text-input"
                    :data-test="`edit-field-${field.label}`"
                    :value="
                      String(editField(field.label, group.id)!.value ?? '')
                    "
                    @input="
                      emit(
                        'update-field',
                        fieldEditKey(field.label, group.id),
                        inputValue($event),
                      )
                    "
                  />
                </template>
                <template v-else>
                  <span
                    v-if="
                      field.label === '链接' &&
                      /^https?:\/\//i.test(field.value)
                    "
                    class="case-workspace-link-ellipsis"
                    :title="field.value"
                    >{{ displayValue(field.value) }}</span
                  >
                  <template v-else>{{ displayValue(field.value) }}</template>
                </template>
                <button
                  v-for="file in field.fileVersions ?? []"
                  :key="`${file.materialId}:${file.contentVersionId}`"
                  type="button"
                  class="case-workspace-section__view"
                  @click="
                    downloadSummaryFile(
                      section.key,
                      file.materialId,
                      file.contentVersionId,
                    )
                  "
                >
                  下载 {{ file.filename }} 版本
                </button>
                <button
                  v-if="
                    isFileField(section.key, field.label) &&
                    !field.fileVersions?.length &&
                    !['未登记', '未记录'].includes(field.value) &&
                    !field.value.includes('暂不可读取') &&
                    !field.value.includes('暂不可核验')
                  "
                  type="button"
                  class="case-workspace-section__view"
                  @click="emit('open-files')"
                >
                  查看文件管理中的版本
                </button>
              </dd>
            </div>
          </dl>
        </div>
      </div>
      <slot :name="`edit-${section.key}`" />
      <p v-if="fileDownloadError?.section === section.key" role="alert">
        {{ fileDownloadError.message }}
      </p>
      <div
        v-if="section.key === 'closure-info' && closureWorkspace"
        class="case-workspace-payment-table"
        data-test="workspace-effective-payments"
      >
        <h3>有效付款记录</h3>
        <table>
          <thead>
            <tr>
              <th>序号</th>
              <th>付款日期</th>
              <th>付款金额</th>
              <th>付款人</th>
              <th>收款人</th>
              <th>付款凭证</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(payment, index) in closureWorkspace.effectivePayments"
              :key="payment.paymentId"
            >
              <td>{{ index + 1 }}</td>
              <td>{{ payment.paidOn }}</td>
              <td>{{ payment.amount }} 元</td>
              <td>{{ payment.payer }}</td>
              <td>{{ payment.payee }}</td>
              <td>
                <template v-if="payment.documents.length"
                  ><button
                    v-for="doc in payment.documents"
                    :key="`${doc.materialId}:${doc.contentVersionId}`"
                    type="button"
                    @click="
                      downloadSummaryFile(
                        section.key,
                        doc.materialId,
                        doc.contentVersionId,
                      )
                    "
                  >
                    下载截图版本 {{ doc.contentVersionId }}
                  </button></template
                ><span v-else>未记录</span>
              </td>
            </tr>
            <tr v-if="!closureWorkspace.effectivePayments.length">
              <td colspan="6">未登记有效付款记录</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p
        v-if="
          section.key === 'closure-info' &&
          closureReadState &&
          closureReadState !== 'ready'
        "
        class="case-workspace-field__help"
        role="status"
      >
        {{
          closureReadState === 'loading'
            ? '正在读取结案、付款和回款来源…'
            : closureReadState === 'denied'
              ? '当前账号无权读取结案财务来源。'
              : '结案财务来源暂不可读取。'
        }}
      </p>
      <p
        v-if="
          ['first-instance', 'execution', 'judgment', 'timeline'].includes(
            section.key,
          ) &&
          supplementReadState &&
          supplementReadState !== 'ready'
        "
        class="case-workspace-field__help"
        role="status"
      >
        {{
          supplementReadState === 'loading'
            ? '正在读取补录来源…'
            : supplementReadState === 'denied'
              ? '当前账号无权读取补录来源。'
              : '补录来源暂不可读取。'
        }}
      </p>
      <div
        v-if="
          supplementWorkspace?.canEdit &&
          supplementsBySection[section.key]?.length
        "
        class="case-workspace-supplement-actions"
      >
        <ElDropdown
          trigger="click"
          :teleported="false"
          @command="onSupplementCommand"
        >
          <ElButton plain size="small" data-test="supplement-menu">
            + 补录
          </ElButton>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem
                v-for="kind in supplementsBySection[section.key]"
                :key="kind"
                :command="kind"
                :data-test="`supplement-kind-${kind}`"
              >
                {{ supplementLabels[kind] }}
              </ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
      </div>
      <CaseSupplementalWorkspacePanel
        v-if="
          supplementKind &&
          supplementsBySection[section.key]?.includes(supplementKind) &&
          supplementWorkspace
        "
        :key="`${contextKey}:${supplementKind}`"
        :case-id="item.id"
        :actor-key="supplementActorKey"
        :initial-kind="supplementKind"
        :workspace="supplementWorkspace"
        @changed="emit('supplement-changed')"
      />
      <ol v-if="section.key === 'timeline'" class="case-workspace-timeline">
        <li
          v-for="event in events"
          :key="`${event.source}:${event.id}`"
          class="case-workspace-timeline__event"
        >
          <div class="case-workspace-timeline__row">
            <span class="case-workspace-timeline__date">
              {{ workspaceDate(event.businessAt ?? event.recordedAt) }}
            </span>
            <div class="case-workspace-timeline__body">
              <h3 class="case-workspace-group__title">{{ event.title }}</h3>
              <p
                v-if="timelineSummary(event)"
                class="case-workspace-timeline__summary"
              >
                {{ timelineSummary(event) }}
              </p>
            </div>
          </div>
          <details
            v-if="event.fields.some((value) => !value.technical)"
            class="case-workspace-timeline__extra"
            data-test="workspace-timeline-detail"
          >
            <summary>展开明细</summary>
            <dl class="case-workspace-fields">
              <div class="case-workspace-field">
                <dt class="case-workspace-field__label">业务日期／时间</dt>
                <dd class="case-workspace-field__value">
                  {{ workspaceDate(event.businessAt) }}
                </dd>
              </div>
              <div class="case-workspace-field">
                <dt class="case-workspace-field__label">记录时间</dt>
                <dd class="case-workspace-field__value">
                  {{ workspaceDate(event.recordedAt) }}
                </dd>
              </div>
              <div
                v-for="(field, index) in event.fields.filter(
                  (value) => !value.technical,
                )"
                :key="`${field.label}:${index}`"
                class="case-workspace-field"
                :class="{ 'case-workspace-field--wide': field.wide }"
              >
                <dt class="case-workspace-field__label">{{ field.label }}</dt>
                <dd
                  class="case-workspace-field__value"
                  :class="{
                    'case-workspace-field__value--empty': isEmptyDisplay(
                      field.value,
                    ),
                  }"
                >
                  {{ displayValue(field.value) }}
                  <p v-if="field.help" class="case-workspace-field__help">
                    {{ field.help }}
                  </p>
                </dd>
              </div>
            </dl>
          </details>
        </li>
      </ol>
      <slot :name="`section-${section.key}`" />
    </CaseWorkspaceSection>
  </div>
</template>
