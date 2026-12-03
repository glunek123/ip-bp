<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { ApiError } from '../../api/http';
import {
  getAiSettings,
  testAiSettings,
  updateAiSettings,
  type AiProviderPresetInfo,
  type AiProviderPresetKey,
  type AiSettingsView,
  type TestAiSettingsResult,
} from '../../api/ai-settings';
import { useAuthStore } from '../../stores/auth';

const auth = useAuthStore();
const identity = computed(
  () =>
    `${auth.session?.user.id ?? ''}:${auth.session?.department?.id ?? ''}:${auth.session?.authorizationRevision ?? ''}`,
);

const status = ref<'loading' | 'ready' | 'denied' | 'failed'>('loading');
const loadError = ref('');
const settingsView = ref<AiSettingsView | null>(null);

const enabled = ref(false);
const providerPreset = ref<AiProviderPresetKey>('dashscope');
const baseUrl = ref('https://dashscope.aliyuncs.com/compatible-mode/v1');
const model = ref('qwen3.6-flash');
const apiKeyInput = ref('');
const clearApiKey = ref(false);
const showApiKey = ref(false);
const enableThinking = ref(false);
const maxPages = ref(8);
const timeoutSeconds = ref(45);

const saving = ref(false);
const testing = ref(false);
const feedbackError = ref('');
const feedbackSuccess = ref('');
const testResult = ref<TestAiSettingsResult | null>(null);

let controller: globalThis.AbortController | undefined;
let generation = 0;

const presets = computed<AiProviderPresetInfo[]>(
  () => settingsView.value?.presets ?? [],
);

const currentPresetInfo = computed(
  () => presets.value.find((item) => item.key === providerPreset.value) ?? null,
);

const apiKeyStatusText = computed(() => {
  const view = settingsView.value;
  if (!view || !view.hasApiKey) return '未配置 API Key';
  const sourceLabel =
    view.apiKeySource === 'DATABASE' ? '系统配置加密保存' : '环境变量兜底';
  return `已配置 ${view.apiKeyMask || '****'}（${sourceLabel}）`;
});

function applyViewToForm(view: AiSettingsView): void {
  settingsView.value = view;
  enabled.value = view.enabled;
  providerPreset.value = view.providerPreset;
  baseUrl.value = view.baseUrl;
  model.value = view.model;
  apiKeyInput.value = '';
  clearApiKey.value = false;
  enableThinking.value = view.enableThinking;
  maxPages.value = view.maxPages;
  timeoutSeconds.value = Math.max(
    5,
    Math.min(90, Math.round(view.timeoutMs / 1000)),
  );
}

async function load(): Promise<void> {
  controller?.abort();
  controller = new globalThis.AbortController();
  const current = ++generation;
  status.value = 'loading';
  loadError.value = '';
  feedbackError.value = '';
  feedbackSuccess.value = '';
  testResult.value = null;

  try {
    const view = await getAiSettings({ signal: controller.signal });
    if (current !== generation) return;
    applyViewToForm(view);
    status.value = 'ready';
  } catch (error) {
    if (controller.signal.aborted || current !== generation) return;
    if (error instanceof ApiError && error.status === 403) {
      status.value = 'denied';
      loadError.value = '当前账号无权查看或修改大模型配置。';
      return;
    }
    status.value = 'failed';
    loadError.value =
      error instanceof ApiError
        ? error.message
        : '大模型配置加载失败，请重试。';
  }
}

function selectPreset(presetKey: AiProviderPresetKey): void {
  const prevPreset = presets.value.find(
    (item) => item.key === providerPreset.value,
  );
  const nextPreset = presets.value.find((item) => item.key === presetKey);
  providerPreset.value = presetKey;
  testResult.value = null;
  feedbackError.value = '';
  feedbackSuccess.value = '';
  if (!nextPreset) return;

  if (nextPreset.defaultBaseUrl) {
    if (
      !baseUrl.value.trim() ||
      baseUrl.value.trim() === prevPreset?.defaultBaseUrl
    ) {
      baseUrl.value = nextPreset.defaultBaseUrl;
    }
  }
  if (nextPreset.defaultModel) {
    if (
      !model.value.trim() ||
      model.value.trim() === prevPreset?.defaultModel ||
      (prevPreset?.recommendedModels.includes(model.value.trim()) ?? false)
    ) {
      model.value = nextPreset.defaultModel;
    }
  }
}

async function handleTestConnection(): Promise<void> {
  if (testing.value || saving.value) return;
  testing.value = true;
  feedbackError.value = '';
  feedbackSuccess.value = '';
  testResult.value = null;

  try {
    const result = await testAiSettings({
      baseUrl: baseUrl.value.trim(),
      model: model.value.trim(),
      apiKey: apiKeyInput.value.trim() || undefined,
      clearApiKey: clearApiKey.value,
    });
    testResult.value = result;
  } catch (error) {
    feedbackError.value =
      error instanceof ApiError
        ? error.message
        : '测试连接失败，请检查填写内容。';
  } finally {
    testing.value = false;
  }
}

async function handleSave(): Promise<void> {
  if (saving.value || testing.value) return;
  saving.value = true;
  feedbackError.value = '';
  feedbackSuccess.value = '';

  const boundedPages = Math.max(
    1,
    Math.min(12, Math.trunc(maxPages.value || 8)),
  );
  const boundedTimeoutMs =
    Math.max(5, Math.min(90, Math.trunc(timeoutSeconds.value || 45))) * 1000;

  try {
    const saved = await updateAiSettings({
      enabled: enabled.value,
      providerPreset: providerPreset.value,
      baseUrl: baseUrl.value.trim(),
      model: model.value.trim(),
      apiKey: apiKeyInput.value.trim() || undefined,
      clearApiKey: clearApiKey.value,
      enableThinking: enableThinking.value,
      maxPages: boundedPages,
      timeoutMs: boundedTimeoutMs,
    });
    applyViewToForm(saved);
    feedbackSuccess.value = '配置已加密保存并立即生效（无需重启服务）。';
  } catch (error) {
    feedbackError.value =
      error instanceof ApiError
        ? error.message
        : '保存配置失败，请检查填写内容。';
  } finally {
    saving.value = false;
  }
}

watch(
  identity,
  () => {
    void load();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  controller?.abort();
});
</script>

<template>
  <div class="ai-settings-page" data-test="ai-settings-page">
    <section class="demo-card demo-card--pad ai-settings-intro">
      <div>
        <h2>大模型识别配置</h2>
        <p class="ai-settings-desc">
          用于案件的受理通知书、开庭传票、回款凭证、判决书识别预填。保存后<strong>即时生效</strong>，API
          Key
          采用加密保存，页面不展示明文；识别日志仅记录字段键名与耗时，不留存文书原文。
        </p>
      </div>
    </section>

    <section class="demo-card demo-card--pad">
      <p v-if="status === 'loading'">正在加载大模型配置…</p>
      <p v-else-if="status === 'denied' || status === 'failed'" role="alert">
        {{ loadError }}
      </p>

      <form
        v-else
        class="ai-settings-form"
        data-test="ai-settings-form"
        @submit.prevent="handleSave"
      >
        <div class="ai-settings-row">
          <label class="ai-switch-label">
            <input
              v-model="enabled"
              type="checkbox"
              data-test="ai-settings-enabled"
            />
            <span>启用系统 AI 文书识别功能</span>
          </label>
          <span class="ai-field-help">
            关闭后，所有案件详情与结案页面上的 AI 识别按钮将自动隐藏。
          </span>
        </div>

        <div class="ai-settings-row">
          <label for="ai-preset-select">模型服务商</label>
          <div class="ai-preset-cards">
            <button
              v-for="preset in presets"
              :key="preset.key"
              type="button"
              class="ai-preset-card"
              :class="{ active: providerPreset === preset.key }"
              :data-test="`ai-preset-${preset.key}`"
              @click="selectPreset(preset.key)"
            >
              <strong>{{ preset.label }}</strong>
              <small>{{ preset.description }}</small>
            </button>
          </div>
        </div>

        <div class="ai-settings-row">
          <div class="ai-key-head">
            <label for="ai-api-key-input">API Key</label>
            <span class="ai-key-badge" data-test="ai-api-key-status">
              {{ apiKeyStatusText }}
            </span>
          </div>
          <div class="ai-key-input-wrap">
            <input
              id="ai-api-key-input"
              v-model="apiKeyInput"
              :type="showApiKey ? 'text' : 'password'"
              class="text-input"
              data-test="ai-settings-api-key"
              autocomplete="off"
              :placeholder="
                settingsView?.hasApiKey
                  ? '已配置密钥；如需更换请粘贴新 API Key，留空则保持不变'
                  : '请粘贴模型服务商提供的 API Key（如 sk-...）'
              "
              :disabled="clearApiKey || saving || testing"
            />
            <ElButton size="small" plain @click="showApiKey = !showApiKey">
              {{ showApiKey ? '隐藏' : '显示' }}
            </ElButton>
          </div>
          <label
            v-if="settingsView?.apiKeySource === 'DATABASE'"
            class="ai-clear-key-label"
          >
            <input
              v-model="clearApiKey"
              type="checkbox"
              data-test="ai-settings-clear-key"
            />
            <span>清空已保存的 API Key（清空后将回退到服务器环境变量）</span>
          </label>
        </div>

        <div class="ai-settings-row">
          <label for="ai-model-input">视觉识别模型名称</label>
          <input
            id="ai-model-input"
            v-model="model"
            type="text"
            class="text-input"
            data-test="ai-settings-model"
            placeholder="例如 qwen3.6-flash"
            :disabled="saving || testing"
          />
          <div
            v-if="currentPresetInfo?.recommendedModels.length"
            class="ai-model-chips"
          >
            <span>常用推荐：</span>
            <button
              v-for="m in currentPresetInfo.recommendedModels"
              :key="m"
              type="button"
              class="ai-model-chip"
              :class="{ active: model.trim() === m }"
              @click="model = m"
            >
              {{ m }}
            </button>
          </div>
        </div>

        <details class="ai-advanced-box">
          <summary>高级连接与页数限制设置（非技术人员通常无需修改）</summary>
          <div class="ai-advanced-grid">
            <div class="ai-settings-row">
              <label for="ai-base-url-input">API Base URL</label>
              <input
                id="ai-base-url-input"
                v-model="baseUrl"
                type="url"
                class="text-input"
                data-test="ai-settings-base-url"
                placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
                :disabled="saving || testing"
              />
            </div>

            <div class="ai-advanced-inline">
              <label>
                <span>PDF 自动识别上限页数（1～12 页）</span>
                <input
                  v-model.number="maxPages"
                  type="number"
                  min="1"
                  max="12"
                  class="text-input"
                  data-test="ai-settings-max-pages"
                  :disabled="saving || testing"
                />
              </label>
              <label>
                <span>单次请求超时时间（5～90 秒）</span>
                <input
                  v-model.number="timeoutSeconds"
                  type="number"
                  min="5"
                  max="90"
                  class="text-input"
                  data-test="ai-settings-timeout-sec"
                  :disabled="saving || testing"
                />
              </label>
            </div>

            <label class="ai-switch-label">
              <input
                v-model="enableThinking"
                type="checkbox"
                data-test="ai-settings-thinking"
                :disabled="saving || testing"
              />
              <span
                >开启模型深度思考模式（会显著增加等待时间，建议保持关闭）</span
              >
            </label>
          </div>
        </details>

        <div
          v-if="testResult"
          class="ai-feedback-banner"
          :class="testResult.ok ? 'is-success' : 'is-error'"
          role="status"
          data-test="ai-settings-test-result"
        >
          {{ testResult.message }}
        </div>
        <div
          v-if="feedbackError"
          class="ai-feedback-banner is-error"
          role="alert"
          data-test="ai-settings-error"
        >
          {{ feedbackError }}
        </div>
        <div
          v-if="feedbackSuccess"
          class="ai-feedback-banner is-success"
          role="status"
          data-test="ai-settings-success"
        >
          {{ feedbackSuccess }}
        </div>

        <footer class="ai-settings-actions">
          <ElButton
            plain
            :loading="testing"
            :disabled="saving || testing"
            data-test="ai-settings-test"
            @click="handleTestConnection"
          >
            测试连接
          </ElButton>
          <ElButton
            type="primary"
            native-type="submit"
            :loading="saving"
            :disabled="saving || testing"
            data-test="ai-settings-save"
          >
            保存配置
          </ElButton>
        </footer>
      </form>
    </section>
  </div>
</template>

<style scoped>
.ai-settings-page {
  display: grid;
  gap: 16px;
}
.ai-settings-intro h2 {
  margin: 0 0 6px;
  font-size: 18px;
}
.ai-settings-desc {
  margin: 0;
  color: #5c6675;
  font-size: 13px;
  line-height: 1.6;
}
.ai-settings-form {
  display: grid;
  gap: 18px;
  max-width: 760px;
}
.ai-settings-row {
  display: grid;
  gap: 6px;
}
.ai-settings-row > label,
.ai-key-head > label {
  font-size: 13px;
  font-weight: 600;
  color: #1f2329;
}
.ai-switch-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
}
.ai-field-help {
  font-size: 12px;
  color: #646a73;
}
.ai-preset-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 10px;
}
.ai-preset-card {
  display: grid;
  gap: 4px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid #d9dee7;
  background: #fff;
  text-align: left;
  cursor: pointer;
}
.ai-preset-card strong {
  font-size: 13px;
  color: #1f2329;
}
.ai-preset-card small {
  font-size: 12px;
  color: #646a73;
  line-height: 1.4;
}
.ai-preset-card.active {
  border-color: #165dff;
  background: #f2f7ff;
}
.ai-key-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ai-key-badge {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #f2f4f8;
  color: #3e4756;
}
.ai-key-input-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ai-key-input-wrap .text-input {
  flex: 1;
}
.ai-clear-key-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #646a73;
  cursor: pointer;
}
.ai-model-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #646a73;
}
.ai-model-chip {
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid #d0d7de;
  background: #f8fafc;
  color: #1f2329;
  font-size: 12px;
  cursor: pointer;
}
.ai-model-chip.active {
  border-color: #165dff;
  background: #e8f1ff;
  color: #165dff;
}
.ai-advanced-box {
  border: 1px solid #e5e8ef;
  border-radius: 8px;
  padding: 10px 12px;
  background: #fafbfc;
}
.ai-advanced-box summary {
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: #3e4756;
}
.ai-advanced-grid {
  margin-top: 12px;
  display: grid;
  gap: 12px;
}
.ai-advanced-inline {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}
.ai-advanced-inline label {
  display: grid;
  gap: 6px;
  font-size: 12px;
  color: #3e4756;
}
.ai-feedback-banner {
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 13px;
}
.ai-feedback-banner.is-success {
  background: #e8ffea;
  color: #007a3d;
}
.ai-feedback-banner.is-error {
  background: #ffece8;
  color: #cb2634;
}
.ai-settings-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
</style>
