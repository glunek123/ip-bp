<script setup lang="ts">
import { ref } from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { ElDialog } from 'element-plus/es/components/dialog/index.mjs';
import {
  legacyAttachmentContentUrl,
  type LegacyAttachmentItem,
} from '../api/legacy-attachments';

defineProps<{
  items: readonly LegacyAttachmentItem[];
}>();

const previewItem = ref<LegacyAttachmentItem | null>(null);

function isImageItem(item: LegacyAttachmentItem): boolean {
  const ext = (item.extname ?? '').toLowerCase();
  const mime = (item.mimeType ?? '').toLowerCase();
  return (
    mime.startsWith('image/') ||
    ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'].includes(ext)
  );
}
</script>

<template>
  <div
    v-if="items.length > 0"
    class="product-legacy-att-list"
    data-test="product-legacy-attachments"
  >
    <div
      v-for="item in items"
      :key="item.id"
      class="product-legacy-att-chip"
    >
      <button
        v-if="isImageItem(item)"
        type="button"
        class="product-legacy-att-thumb-btn"
        :title="`预览 ${item.title || item.filename}`"
        @click="previewItem = item"
      >
        <img
          :src="legacyAttachmentContentUrl(item.id)"
          :alt="item.title || item.filename"
          loading="lazy"
          class="product-legacy-att-thumb"
        />
      </button>
      <span class="product-legacy-att-name" :title="item.title || item.filename">
        {{ item.title || item.filename }}
      </span>
      <ElButton
        v-if="isImageItem(item)"
        size="small"
        text
        @click="previewItem = item"
        >预览</ElButton
      >
      <a
        :href="legacyAttachmentContentUrl(item.id, true)"
        target="_blank"
        rel="noopener noreferrer"
        class="product-legacy-att-link"
        >下载</a
      >
    </div>
    <ElDialog
      :model-value="previewItem !== null"
      :title="previewItem?.title || previewItem?.filename || '商品附件预览'"
      width="min(820px, 94vw)"
      @update:model-value="
        (open: boolean) => {
          if (!open) previewItem = null;
        }
      "
      @close="previewItem = null"
    >
      <div v-if="previewItem" class="product-legacy-att-preview">
        <img
          :src="legacyAttachmentContentUrl(previewItem.id)"
          :alt="previewItem.title || previewItem.filename"
        />
        <p>
          <a
            :href="legacyAttachmentContentUrl(previewItem.id)"
            target="_blank"
            rel="noopener noreferrer"
            >在新窗口打开原图</a
          >
        </p>
      </div>
    </ElDialog>
  </div>
</template>

<style scoped>
.product-legacy-att-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 4px;
}
.product-legacy-att-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 6px;
  border: 1px solid #e3e5eb;
  border-radius: 4px;
  background: #f8f9fb;
  font-size: 12px;
}
.product-legacy-att-thumb-btn {
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  flex: 0 0 auto;
}
.product-legacy-att-thumb {
  width: 28px;
  height: 28px;
  object-fit: cover;
  border-radius: 3px;
  display: block;
}
.product-legacy-att-name {
  min-width: 0;
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.product-legacy-att-link {
  font-size: 12px;
  color: var(--color-primary, #409eff);
  text-decoration: none;
  flex: 0 0 auto;
}
.product-legacy-att-link:hover {
  text-decoration: underline;
}
.product-legacy-att-preview img {
  display: block;
  max-width: 100%;
  max-height: 70vh;
  margin: 0 auto 8px;
}
</style>
