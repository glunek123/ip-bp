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
  }>(),
  { defaultExpanded: true, editing: false },
);
const emit = defineEmits<{ edit: [sectionKey: SectionKey] }>();
const expanded = ref(props.defaultExpanded !== false);
const id = useId();

watch(
  () => props.contextKey,
  () => {
    expanded.value = props.defaultExpanded !== false;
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
  <section class="case-workspace-section" :data-section="sectionKey">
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
          :aria-describedby="action.hint ? `${id}-hint` : undefined"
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
      <p
        v-if="action.hint"
        :id="`${id}-hint`"
        class="case-workspace-field__help"
      >
        {{ action.hint }}
      </p>
      <slot />
    </div>
  </section>
</template>
