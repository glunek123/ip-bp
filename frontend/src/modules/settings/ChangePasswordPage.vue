<script setup lang="ts">
import { computed, ref } from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { changeOwnPassword } from '../../api/auth';
import { ApiError } from '../../api/http';
import { useAuthStore } from '../../stores/auth';

const auth = useAuthStore();
const accountLabel = computed(() => {
  const user = auth.session?.user;
  if (!user) return '';
  return `${user.displayName}（${user.username}）`;
});

const currentPassword = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const showPasswords = ref(false);
const saving = ref(false);
const feedbackError = ref('');
const feedbackSuccess = ref('');

function validateInputs(): string | null {
  if (
    !currentPassword.value ||
    !newPassword.value ||
    !confirmPassword.value
  ) {
    return '请完整填写当前密码、新密码与确认新密码';
  }
  const length = Array.from(newPassword.value).length;
  if (length < 12 || length > 128) {
    return '新密码长度需为 12 至 128 位';
  }
  if (newPassword.value === currentPassword.value) {
    return '新密码不能与当前密码相同';
  }
  if (newPassword.value !== confirmPassword.value) {
    return '两次输入的新密码不一致';
  }
  return null;
}

async function handleSubmit(): Promise<void> {
  if (saving.value) return;
  feedbackError.value = '';
  feedbackSuccess.value = '';

  const validationError = validateInputs();
  if (validationError !== null) {
    feedbackError.value = validationError;
    return;
  }

  saving.value = true;
  try {
    await changeOwnPassword(currentPassword.value, newPassword.value);
    currentPassword.value = '';
    newPassword.value = '';
    confirmPassword.value = '';
    feedbackSuccess.value =
      '密码已更新，其他设备上的登录会话已自动退出。';
  } catch (error) {
    feedbackError.value =
      error instanceof ApiError
        ? error.message
        : '修改密码失败，请检查网络后重试';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="password-settings-page" data-test="change-password-page">
    <section class="demo-card demo-card--pad password-settings-intro">
      <h2>修改登录密码</h2>
      <p class="password-settings-desc">
        <template v-if="accountLabel">
          当前登录账号：<strong>{{ accountLabel }}</strong>。
        </template>
        新密码长度需为 12 至 128
        位；修改成功后当前会话保持有效，其余已登录会话将自动退出。
      </p>
    </section>

    <section class="demo-card demo-card--pad">
      <form
        class="password-settings-form"
        data-test="change-password-form"
        @submit.prevent="handleSubmit"
      >
        <div class="password-settings-row">
          <label for="current-password-input">当前密码</label>
          <input
            id="current-password-input"
            v-model="currentPassword"
            :type="showPasswords ? 'text' : 'password'"
            class="text-input"
            data-test="current-password-input"
            autocomplete="current-password"
            placeholder="请输入当前登录密码"
            :disabled="saving"
          />
        </div>

        <div class="password-settings-row">
          <label for="new-password-input">新密码</label>
          <input
            id="new-password-input"
            v-model="newPassword"
            :type="showPasswords ? 'text' : 'password'"
            class="text-input"
            data-test="new-password-input"
            autocomplete="new-password"
            placeholder="请输入 12 至 128 位新密码"
            :disabled="saving"
          />
        </div>

        <div class="password-settings-row">
          <label for="confirm-password-input">确认新密码</label>
          <input
            id="confirm-password-input"
            v-model="confirmPassword"
            :type="showPasswords ? 'text' : 'password'"
            class="text-input"
            data-test="confirm-password-input"
            autocomplete="new-password"
            placeholder="请再次输入新密码"
            :disabled="saving"
          />
        </div>

        <label class="password-toggle-label">
          <input
            v-model="showPasswords"
            type="checkbox"
            data-test="toggle-password-visibility"
          />
          <span>显示密码明文</span>
        </label>

        <div
          v-if="feedbackError"
          class="password-feedback-banner is-error"
          role="alert"
          data-test="password-error"
        >
          {{ feedbackError }}
        </div>
        <div
          v-if="feedbackSuccess"
          class="password-feedback-banner is-success"
          role="status"
          data-test="password-success"
        >
          {{ feedbackSuccess }}
        </div>

        <footer class="password-settings-actions">
          <ElButton
            type="primary"
            native-type="submit"
            :loading="saving"
            :disabled="saving"
            data-test="submit-password-btn"
          >
            确认修改密码
          </ElButton>
        </footer>
      </form>
    </section>
  </div>
</template>

<style scoped>
.password-settings-page {
  display: grid;
  gap: 16px;
}
.password-settings-intro h2 {
  margin: 0 0 6px;
  font-size: 18px;
}
.password-settings-desc {
  margin: 0;
  color: #5c6675;
  font-size: 13px;
  line-height: 1.6;
}
.password-settings-form {
  display: grid;
  gap: 16px;
  max-width: 480px;
}
.password-settings-row {
  display: grid;
  gap: 6px;
}
.password-settings-row > label {
  font-size: 13px;
  font-weight: 600;
  color: #1f2329;
}
.password-toggle-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #646a73;
  cursor: pointer;
}
.password-feedback-banner {
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 13px;
}
.password-feedback-banner.is-success {
  background: #e8ffea;
  color: #007a3d;
}
.password-feedback-banner.is-error {
  background: #ffece8;
  color: #cb2634;
}
.password-settings-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
</style>
