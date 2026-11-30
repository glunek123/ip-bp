<script setup lang="ts">
import { computed } from 'vue';
import { displayValue, isEmptyDisplay } from '../utils/display-value';

const props = defineProps<{
  value: string | null | undefined;
  mono?: boolean;
}>();

const empty = computed(() => isEmptyDisplay(props.value));
const text = computed(() => displayValue(props.value));
</script>

<template>
  <span
    class="field-value"
    :class="{
      'field-value--empty': empty,
      'field-value--mono': mono,
    }"
  >
    {{ text }}
  </span>
</template>

<style scoped>
.field-value--empty {
  color: var(--color-ink-subtle);
  font-weight: 400;
}

.field-value--mono {
  font-variant-numeric: tabular-nums;
}
</style>
