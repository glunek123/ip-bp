<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';

withDefaults(
  defineProps<{
    to: RouteLocationRaw;
    label?: string;
  }>(),
  {
    label: '返回上一级',
  },
);
</script>

<template>
  <RouterLink
    class="back-link back-icon-link"
    :to="to"
    :aria-label="label"
    :title="label"
  >
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M13 8H3.5M7.5 4L3.5 8l4 4"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        fill="none"
      />
    </svg>
  </RouterLink>
</template>
