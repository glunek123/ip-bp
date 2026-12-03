<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import type {
  AiFieldCandidate,
  CaseAiExtractionResult,
} from '../../api/case-ai-extraction';

const props = withDefaults(
  defineProps<{
    result: CaseAiExtractionResult;
    currentValues: Readonly<Record<string, string>>;
    disabled?: boolean;
    hdRetrying?: boolean;
  }>(),
  {
    disabled: false,
    hdRetrying: false,
  },
);

const emit = defineEmits<{
  apply: [values: Record<string, string>];
  'retry-hd': [];
  close: [];
}>();

const selectedKeys = ref<Set<string>>(new Set());

function currentValueOf(key: string): string {
  return (props.currentValues[key] ?? '').trim();
}

function isSameAsCurrent(field: AiFieldCandidate): boolean {
  if (field.value === null) return false;
  return currentValueOf(field.key) === field.value.trim();
}

function isSelectable(field: AiFieldCandidate): boolean {
  if (field.value === null || field.readonlyReference) return false;
  return !isSameAsCurrent(field);
}

function willOverwrite(field: AiFieldCandidate): boolean {
  if (!isSelectable(field)) return false;
  return currentValueOf(field.key) !== '';
}

watch(
  () => props.result,
  (result) => {
    const next = new Set<string>();
    if (!result.hasCaseNoMismatch) {
      for (const field of result.fields) {
        if (isSelectable(field) && currentValueOf(field.key) === '') {
          next.add(field.key);
        }
      }
    }
    selectedKeys.value = next;
  },
  { immediate: true },
);

function toggleField(key: string, checked: boolean): void {
  const next = new Set(selectedKeys.value);
  if (checked) {
    next.add(key);
  } else {
    next.delete(key);
  }
  selectedKeys.value = next;
}

const selectedCount = computed(() => selectedKeys.value.size);

function applySelected(): void {
  if (props.disabled || selectedKeys.value.size === 0) return;
  const values: Record<string, string> = {};
  for (const field of props.result.fields) {
    if (
      selectedKeys.value.has(field.key) &&
      field.value !== null &&
      !field.readonlyReference
    ) {
      values[field.key] = field.value;
    }
  }
  emit('apply', values);
}
</script>

<template>
  <section
    class="ai-candidate-confirm"
    aria-label="AI 识别候选结果确认"
    data-test="ai-candidate-confirm"
  >
    <header class="ai-confirm__head">
      <div>
        <strong>AI 识别结果（请核对后应用）</strong>
        <span class="ai-confirm__meta">
          耗时 {{ (result.durationMs / 1000).toFixed(1) }}s ·
          仅预填草稿，不会自动保存或提交
        </span>
      </div>
      <button
        type="button"
        class="ai-confirm__close"
        data-test="ai-candidate-close"
        aria-label="关闭识别结果"
        :disabled="disabled"
        @click="emit('close')"
      >
        ×
      </button>
    </header>

    <div
      v-if="result.caseMismatches.length > 0"
      class="ai-mismatch-banner"
      role="alert"
      data-test="ai-case-mismatch-banner"
    >
      <strong>关联信息冲突提醒（疑似传错文书）</strong>
      <p v-if="result.hasCaseNoMismatch" class="ai-mismatch-banner__tip">
        检测到案号与当前案件不一致，已默认取消全部勾选；请先核对是否上传了其他案件的文书。
      </p>
      <ul>
        <li v-for="item in result.caseMismatches" :key="item.field">
          <span>
            {{ item.label }}不一致：当前案件为「{{ item.expected }}」，文书
            <template v-if="item.sourcePage"
              >第 {{ item.sourcePage }} 页</template
            >
            识别为「{{ item.detected }}」
          </span>
          <span v-if="item.sourceQuote" class="ai-quote">
            （原文：{{ item.sourceQuote }}）
          </span>
        </li>
      </ul>
    </div>

    <div
      v-if="result.warnings.length > 0"
      class="ai-warnings-box"
      role="status"
      data-test="ai-warnings"
    >
      <p v-for="(warning, idx) in result.warnings" :key="idx">
        {{ warning }}
      </p>
    </div>

    <div class="ai-fields-list">
      <div
        v-for="field in result.fields"
        :key="field.key"
        class="ai-field-row"
        :data-test="`ai-candidate-row-${field.key}`"
      >
        <label class="ai-field-row__check">
          <input
            type="checkbox"
            :data-test="`ai-candidate-checkbox-${field.key}`"
            :checked="selectedKeys.has(field.key)"
            :disabled="disabled || !isSelectable(field)"
            @change="
              toggleField(
                field.key,
                ($event.target as HTMLInputElement).checked,
              )
            "
          />
          <span class="ai-field-row__label">{{ field.label }}</span>
        </label>

        <div class="ai-field-row__content">
          <div class="ai-field-row__values">
            <span class="ai-field-row__detected">
              识别值：
              <strong v-if="field.value !== null">{{ field.value }}</strong>
              <em v-else class="ai-muted">未识别到</em>
            </span>
            <span v-if="field.readonlyReference" class="ai-tag ai-tag--info">
              仅参考不回填
            </span>
            <span
              v-else-if="isSameAsCurrent(field)"
              class="ai-tag ai-tag--muted"
            >
              与当前一致
            </span>
            <span v-else-if="willOverwrite(field)" class="ai-tag ai-tag--warn">
              已有值，勾选将覆盖
            </span>
            <span class="ai-field-row__current">
              当前表单：{{ currentValueOf(field.key) || '（空）' }}
            </span>
          </div>

          <p
            v-if="field.sourcePage !== null || field.sourceQuote || field.note"
            class="ai-field-row__evidence"
          >
            <span v-if="field.sourcePage !== null" class="ai-page-badge">
              第 {{ field.sourcePage }} 页
            </span>
            <span v-if="field.sourceQuote" class="ai-quote">
              原文：「{{ field.sourceQuote }}」
            </span>
            <span v-if="field.note" class="ai-note">
              {{ field.note }}
            </span>
          </p>
        </div>
      </div>
    </div>

    <footer class="ai-confirm__actions">
      <ElButton
        type="primary"
        size="small"
        data-test="ai-apply-selected"
        :disabled="disabled || selectedCount === 0"
        @click="applySelected"
      >
        应用选中字段（{{ selectedCount }}）
      </ElButton>
      <ElButton
        size="small"
        data-test="ai-retry-hd"
        :loading="hdRetrying"
        :disabled="disabled || hdRetrying"
        @click="emit('retry-hd')"
      >
        高清重识
      </ElButton>
      <ElButton
        size="small"
        data-test="ai-cancel-confirm"
        :disabled="disabled"
        @click="emit('close')"
      >
        忽略
      </ElButton>
    </footer>
  </section>
</template>

<style scoped>
.ai-candidate-confirm {
  display: grid;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid #d0e2ff;
  border-radius: 8px;
  background: #f7faff;
  font-size: 13px;
  color: #1f2329;
}
.ai-confirm__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ai-confirm__meta {
  margin-left: 8px;
  font-size: 12px;
  color: #646a73;
}
.ai-confirm__close {
  border: 0;
  background: none;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  color: #8a919f;
}
.ai-mismatch-banner {
  padding: 8px 10px;
  border: 1px solid #f53f3f;
  border-radius: 6px;
  background: #ffece8;
  color: #cb2634;
}
.ai-mismatch-banner__tip {
  margin: 4px 0;
  font-weight: 500;
}
.ai-mismatch-banner ul {
  margin: 4px 0 0 18px;
  padding: 0;
}
.ai-warnings-box {
  padding: 6px 10px;
  border: 1px solid #ffcf8b;
  border-radius: 6px;
  background: #fff7e8;
  color: #d25f00;
}
.ai-warnings-box p {
  margin: 2px 0;
}
.ai-fields-list {
  display: grid;
  gap: 8px;
}
.ai-field-row {
  display: grid;
  grid-template-columns: 120px 1fr;
  gap: 10px;
  align-items: start;
  padding: 8px 10px;
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  background: #fff;
}
.ai-field-row__check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  cursor: pointer;
}
.ai-field-row__content {
  display: grid;
  gap: 4px;
}
.ai-field-row__values {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.ai-field-row__current {
  font-size: 12px;
  color: #646a73;
}
.ai-field-row__evidence {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: #4e5969;
}
.ai-page-badge {
  padding: 1px 6px;
  border-radius: 4px;
  background: #eef3ff;
  color: #3370ff;
}
.ai-quote {
  color: #4e5969;
}
.ai-note {
  color: #d25f00;
}
.ai-muted {
  color: #8f959e;
  font-style: normal;
}
.ai-tag {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 11px;
}
.ai-tag--warn {
  background: #fff3e0;
  color: #d25f00;
}
.ai-tag--muted {
  background: #f2f3f5;
  color: #646a73;
}
.ai-tag--info {
  background: #e8f3ff;
  color: #165dff;
}
.ai-confirm__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
