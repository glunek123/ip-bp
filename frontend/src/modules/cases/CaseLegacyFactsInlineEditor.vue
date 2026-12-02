<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import {
  caseLegacyFactFields,
  type CaseLegacyFactsSection,
} from './case-legacy-facts-fields';
import { legacyEnumOptions } from '../leads';

const props = defineProps<{
  section: CaseLegacyFactsSection;
  initial: Record<string, string>;
  saving: boolean;
  error: string;
  /** 公证处主数据；缺省时只保留当前值与「未登记」。 */
  notaryOffices?: string[];
  /** 已有正式主记录替代时隐藏的字段键（如已有受理记录时由更正受理修改案号）。 */
  hiddenKeys?: string[];
}>();
const emit = defineEmits<{
  save: [payload: { values: Record<string, string>; reason: string }];
  cancel: [];
}>();

const fields = caseLegacyFactFields[props.section];
const visibleFields = computed(() =>
  fields.filter((field) => !props.hiddenKeys?.includes(field.key)),
);
const draft = reactive<Record<string, string>>({});
const reason = ref('');
let lastSection = props.section;
let lastSnapshot = '';
function reset(): void {
  for (const key of Object.keys(draft)) delete draft[key];
  for (const field of fields) draft[field.key] = props.initial[field.key] ?? '';
  reason.value = '';
}
function snapshotOf(): string {
  return JSON.stringify(props.initial);
}
reset();
lastSnapshot = snapshotOf();
// 只有卡片切换或服务端真的改了值时才重置，避免刷新把正在输入的内容抹掉。
watch(
  () => [props.section, props.initial] as const,
  () => {
    const snapshot = snapshotOf();
    if (props.section === lastSection && snapshot === lastSnapshot) return;
    lastSection = props.section;
    lastSnapshot = snapshot;
    reset();
  },
  { deep: true },
);

function optionsFor(field: (typeof fields)[number]) {
  if (field.labels) return legacyEnumOptions(field.labels, draft[field.key]);
  if (field.key === 'notaryOffice') {
    const options = [
      { value: '', label: '未登记' },
      ...(props.notaryOffices ?? []).map((office) => ({
        value: office,
        label: office,
      })),
    ];
    const current = (draft[field.key] ?? '').trim();
    if (current && !options.some((option) => option.value === current))
      options.unshift({ value: current, label: current });
    return options;
  }
  return [];
}

function submit(): void {
  if (props.saving) return;
  const values: Record<string, string> = {};
  for (const field of fields)
    values[field.key] = (draft[field.key] ?? '').trim();
  emit('save', { values, reason: reason.value.trim() });
}
</script>

<template>
  <section class="case-legacy-inline" data-test="case-legacy-inline-editor">
    <div class="case-legacy-inline__grid">
      <label v-for="field in visibleFields" :key="field.key">
        <span>{{ field.label }}</span>
        <select
          v-if="field.kind === 'select'"
          v-model="draft[field.key]"
          class="text-input"
          :data-test="`legacy-field-${field.key}`"
        >
          <option
            v-for="option in optionsFor(field)"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>
        <textarea
          v-else-if="field.kind === 'textarea'"
          v-model="draft[field.key]"
          class="text-input"
          rows="2"
          :maxlength="field.maxLength"
          :data-test="`legacy-field-${field.key}`"
        />
        <input
          v-else
          v-model="draft[field.key]"
          class="text-input"
          :type="field.kind === 'date' ? 'date' : 'text'"
          :inputmode="field.kind === 'money' ? 'decimal' : undefined"
          :maxlength="field.kind === 'date' ? undefined : field.maxLength"
          :data-test="`legacy-field-${field.key}`"
        />
      </label>
    </div>
    <label class="case-legacy-inline__reason">
      <span>修改原因</span>
      <input
        v-model="reason"
        class="text-input"
        maxlength="500"
        placeholder="选填，会写入操作留痕"
        data-test="legacy-reason"
      />
    </label>
    <p v-if="error" class="case-legacy-inline__error" role="alert">
      {{ error }}
    </p>
    <div class="case-legacy-inline__actions">
      <button type="button" :disabled="saving" @click="submit">
        {{ saving ? '保存中…' : '保存补充字段' }}
      </button>
      <button type="button" :disabled="saving" @click="emit('cancel')">
        取消
      </button>
    </div>
  </section>
</template>

<style scoped>
.case-legacy-inline {
  display: grid;
  gap: 8px;
  margin: 8px 0 12px;
}
.case-legacy-inline__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 14px;
}
@media (max-width: 640px) {
  .case-legacy-inline__grid {
    grid-template-columns: 1fr;
  }
}
.case-legacy-inline label {
  display: grid;
  grid-template-columns: 96px 1fr;
  gap: 8px;
  align-items: center;
  font-size: 13px;
}
.case-legacy-inline__reason {
  margin-top: 4px;
}
.case-legacy-inline__error {
  margin: 0;
  color: var(--el-color-danger);
  font-size: 12px;
}
.case-legacy-inline__actions {
  display: flex;
  gap: 8px;
}
.case-legacy-inline__actions button {
  padding: 4px 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.case-legacy-inline__actions button:first-child {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}
</style>
