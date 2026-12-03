<script setup lang="ts">
import { computed } from 'vue';
import { RouterView } from 'vue-router';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { ElConfigProvider } from 'element-plus/es/components/config-provider/index.mjs';
import zhCn from 'element-plus/es/locale/lang/zh-cn.mjs';
import { useAuthStore } from '../stores/auth';
import AppShell from './AppShell.vue';
import { clearGlobalError, useGlobalErrorBanner } from './error-feedback';

const auth = useAuthStore();
const globalError = useGlobalErrorBanner();
const sessionKey = computed(() =>
  auth.session
    ? `${auth.session.principalType}:${auth.session.user.id}:${auth.session.department?.id ?? ''}:${auth.session.authorizationRevision}`
    : '',
);
</script>

<template>
  <ElConfigProvider :locale="zhCn">
    <div
      v-if="globalError"
      class="global-error-banner"
      role="alert"
      data-test="global-error-banner"
    >
      <div class="global-error-banner__content">
        <strong class="global-error-banner__tag">异常提示</strong>
        <span>{{ globalError.message }}</span>
        <span class="global-error-banner__time">{{
          globalError.timestamp
        }}</span>
      </div>
      <ElButton
        size="small"
        text
        data-test="dismiss-global-error"
        @click="clearGlobalError"
        >关闭</ElButton
      >
    </div>
    <AppShell v-if="auth.session">
      <RouterView v-slot="{ Component, route }">
        <KeepAlive :key="sessionKey" include="CaseDetailPage">
          <component
            :is="Component"
            :key="
              route.meta.caseWorkspace
                ? `case:${String(route.params.id)}`
                : route.path
            "
          />
        </KeepAlive>
      </RouterView>
    </AppShell>
    <RouterView v-else />
  </ElConfigProvider>
</template>

<style scoped>
.global-error-banner {
  position: sticky;
  top: 0;
  z-index: 2000;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 18px;
  background: #fff5f4;
  border-bottom: 1px solid #f5b7b1;
  border-left: 4px solid var(--color-danger);
  color: var(--color-danger);
  font-size: 13px;
}
.global-error-banner__content {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.global-error-banner__tag {
  font-weight: 700;
}
.global-error-banner__time {
  color: var(--color-ink-muted);
  font-size: 12px;
}
</style>
