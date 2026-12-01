<script setup lang="ts">
import { ref, useId, watch } from 'vue';
import type { SectionAction, SectionKey } from './case-workspace-contract';

const props = withDefaults(
  defineProps<{
    sectionKey: SectionKey;
    title: string;
    contextKey: string;
    action: SectionAction;
    actionLabel?: string;
    defaultExpanded?: boolean;
    /** 卡片进入编辑态：自动展开，避免编辑区渲染在折叠内容里看不见。 */
    editing?: boolean;
    /** 外部受控展开：定位胶囊与全部展开／收起使用。 */
    expanded?: boolean | null;
    /** 定位命中高亮。 */
    highlight?: boolean;
    /** 已填／总字段数，用于卡片标题的紧凑角标。 */
    filledCount?: number | null;
    totalCount?: number | null;
  }>(),
  {
    defaultExpanded: true,
    editing: false,
    expanded: null,
    highlight: false,
    filledCount: null,
    totalCount: null,
  },
);
const emit = defineEmits<{ edit: [sectionKey: SectionKey] }>();
const expanded = ref(props.defaultExpanded !== false);
const id = useId();

watch(
  () => props.contextKey,
  () => {
    expanded.value =
      props.expanded === null || props.expanded === undefined
        ? props.defaultExpanded !== false
        : props.expanded;
  },
  { flush: 'sync' },
);

watch(
  () => props.expanded,
  (value) => {
    if (value === null || value === undefined) return;
    expanded.value = value;
  },
  { flush: 'sync' },
);

watch(
  () => props.editing,
  (editing) => {
    if (editing) expanded.value = true;
  },
  { flush: 'sync' },
);

function edit(): void {
  if (props.action.enabled) emit('edit', props.sectionKey);
}
</script>

<template>
  <section
    class="case-workspace-section"
    :class="{ 'case-workspace-section--highlight': highlight }"
    :data-section="sectionKey"
  >
    <div class="case-workspace-section__header">
      <h2 class="case-workspace-section__title">
        <button
          :id="`${id}-toggle`"
          type="button"
          class="case-workspace-section__toggle"
          :aria-expanded="expanded"
          :aria-controls="`${id}-body`"
          @click="expanded = !expanded"
        >
          <span class="case-workspace-section__indicator" aria-hidden="true">
            {{ expanded ? '−' : '+' }}
          </span>
          {{ title }}
          <span
            v-if="filledCount !== null && totalCount !== null"
            class="case-workspace-section__count"
            :class="{
              'case-workspace-section__count--empty': filledCount === 0,
            }"
            :data-test="`section-count-${sectionKey}`"
          >
            已填 {{ filledCount }}/{{ totalCount }}
          </span>
        </button>
      </h2>
      <div class="case-workspace-section__tools">
        <slot name="tools" />
        <button
          type="button"
          class="case-workspace-section__edit"
          :disabled="!action.enabled"
          :title="action.enabled ? '' : action.hint || '当前不可编辑'"
          :aria-label="`${title}：${actionLabel ?? action.label}`"
          @click="edit"
        >
          {{ actionLabel ?? action.label }}
        </button>
      </div>
    </div>
    <div
      :id="`${id}-body`"
      v-show="expanded"
      class="case-workspace-section__body"
      role="region"
      :aria-labelledby="`${id}-toggle`"
    >
      <slot />
    </div>
  </section>
</template>
