<script lang="ts">
import type { LeadCaseType, LeadPlatform } from '../../api/leads';

// Pure presentation seam; the API decoder supplies the approved snapshot.
export type ReportDistributionsView = {
  totalCases: number;
  types: ReadonlyArray<{ value: LeadCaseType | null; count: number }>;
  platforms: ReadonlyArray<{ value: LeadPlatform | null; count: number }>;
  courts: ReadonlyArray<{ id: string; name: string; count: number }>;
  unrecordedCourtCases: number;
};
</script>

<script setup lang="ts">
import { computed } from 'vue';
import { labelLeadPlatform, leadCaseTypeLabels as typeLabels } from '../leads';

const props = defineProps<{
  view: ReportDistributionsView | null;
  scopeLabel?: string;
}>();
const count = (value: number) => Number.isSafeInteger(value) && value >= 0;
const label = (value: string) =>
  typeof value === 'string' && value.trim().length > 0;
const valid = computed(() => {
  const view = props.view;
  if (!view) return false;
  if (!count(view.totalCases) || !count(view.unrecordedCourtCases))
    return false;
  for (const rows of [view.types, view.platforms]) {
    if (
      !Array.isArray(rows) ||
      !rows.every(
        (row) =>
          row &&
          count(row.count) &&
          row.count > 0 &&
          (row.value === null || label(row.value)),
      )
    )
      return false;
    if (new Set(rows.map((row) => row.value)).size !== rows.length)
      return false;
    if (rows.reduce((sum, row) => sum + row.count, 0) !== view.totalCases)
      return false;
  }
  if (
    !view.platforms.every(
      (row) =>
        row.value === null || typeof labelLeadPlatform(row.value) === 'string',
    ) ||
    !view.types.every(
      (row) => row.value === null || Object.hasOwn(typeLabels, row.value),
    )
  )
    return false;
  if (
    !Array.isArray(view.courts) ||
    view.courts.length > 5 ||
    !view.courts.every(
      (row) =>
        row &&
        label(row.id) &&
        label(row.name) &&
        count(row.count) &&
        row.count > 0,
    )
  )
    return false;
  if (new Set(view.courts.map((row) => row.id)).size !== view.courts.length)
    return false;
  return (
    view.courts.reduce(
      (sum, row) => sum + row.count,
      view.unrecordedCourtCases,
    ) <= view.totalCases
  );
});
const sections = computed(() => {
  const view = props.view;
  const groups =
    valid.value && view
      ? [
          view.platforms.map((row) => ({
            key: JSON.stringify(row.value),
            label: row.value === null ? '未登记' : labelLeadPlatform(row.value),
            count: row.count,
          })),
          view.types.map((row) => ({
            key: JSON.stringify(row.value),
            label: row.value === null ? '未登记' : typeLabels[row.value],
            count: row.count,
          })),
          view.courts.map((row) => ({
            key: row.id,
            label: row.name,
            count: row.count,
          })),
        ]
      : [[], [], []];
  return [
    { key: 'platforms', title: '平台分布' },
    { key: 'types', title: '案件类型分布' },
    { key: 'courts', title: '立案法院 TOP 5' },
  ].map((section, index) => {
    const rows = groups[index] ?? [];
    const maximum = rows.reduce(
      (maximum, row) => Math.max(maximum, row.count),
      1,
    );
    return {
      ...section,
      rows: rows.map((row) => ({
        ...row,
        width: `${(row.count / maximum) * 100}%`,
      })),
    };
  });
});
</script>

<template>
  <div class="report-distributions">
    <section
      v-for="section in sections"
      :key="section.key"
      class="distribution-card"
      :aria-label="section.title"
      :data-test="`report-distribution-${section.key}`"
    >
      <h2>{{ section.title }}</h2>
      <p v-if="!view" role="status">统计未读取</p>
      <p v-else-if="!valid" role="alert">统计数据无效，请重新读取。</p>
      <template v-else>
        <p v-if="section.rows.length === 0" role="status">
          {{ view.totalCases === 0 ? '暂无数据' : '暂无已登记法院' }}
        </p>
        <ol
          v-else
          class="distribution-list"
          :aria-label="`${section.title}案件数量`"
        >
          <li
            v-for="row in section.rows"
            :key="row.key"
            :data-distribution-key="row.key"
          >
            <div class="distribution-row">
              <span class="distribution-label">{{ row.label }}</span>
              <span class="distribution-count">{{ row.count }} 件</span>
            </div>
            <div class="distribution-track" aria-hidden="true">
              <span :style="{ width: row.width }" />
            </div>
          </li>
        </ol>
        <p
          v-if="section.key === 'courts'"
          class="distribution-note"
          data-test="report-court-coverage"
        >
          仅展示已登记法院的前 5 项；未登记法院
          {{ view.unrecordedCourtCases }} 件。前 5 项不代表全部法院。
        </p>
        <p v-else class="distribution-note">
          {{ scopeLabel ?? '本部门' }}累计案件；未登记单独列示。
        </p>
        <p v-if="section.rows.length" class="distribution-note">
          条长比较件数，非占比。
        </p>
      </template>
    </section>
  </div>
</template>

<style scoped>
.report-distributions {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.distribution-card {
  min-width: 0;
  padding: 16px 18px;
  border: 1px solid var(--color-hairline);
  border-top: 3px solid var(--color-primary);
  border-radius: 12px;
  background: var(--color-surface-1);
  box-shadow: 0 2px 10px rgb(15 16 17 / 4%);
}
.distribution-card h2 {
  margin: 0 0 12px;
  font-size: 15px;
  font-weight: 600;
  color: var(--color-ink);
}
.distribution-list {
  display: grid;
  gap: 11px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.distribution-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
}
.distribution-label {
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--color-ink);
}
.distribution-count {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--color-primary-subtle);
  color: var(--color-primary);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  font-weight: 600;
}
.distribution-track {
  height: 8px;
  margin-top: 6px;
  border-radius: 999px;
  background: var(--color-surface-2);
  overflow: hidden;
}
.distribution-track span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(
    90deg,
    var(--color-primary) 0%,
    var(--color-progress) 100%
  );
}
.distribution-note {
  margin: 10px 0 0;
  color: var(--color-ink-muted);
  font-size: 12px;
  line-height: 1.45;
}
@media (max-width: 1180px) {
  .report-distributions {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 720px) {
  .report-distributions {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
