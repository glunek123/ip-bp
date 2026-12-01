<script setup lang="ts">
import { ref } from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import type { LeadProduct, LeadProductInput } from '../../api/leads';

type Row = {
  key: string;
  id: string;
  isExisting: boolean;
  title: string;
  url: string;
  quantity: string;
  unitPrice: string;
  commentCount: string;
  screenshotContentVersionIds: string[];
  orderSpecs: string;
  orderAmount: string;
  orderExpress: string;
  orderTracking: string;
  orderStatus: string;
  exhibitNumber: string;
  exhibitShelf: string;
  exhibitOutbound: string;
  returnAmount: string;
  returnShipping: string;
  tortNotes: string;
};

const props = withDefaults(
  defineProps<{
    products: readonly LeadProduct[];
    pending: boolean;
    allowEmpty?: boolean;
    lockedProductIds?: ReadonlySet<string>;
    preserveNewIdBlank?: boolean;
  }>(),
  { allowEmpty: false, preserveNewIdBlank: false },
);
const emit = defineEmits<{ save: [LeadProductInput[]]; cancel: [] }>();

function toRow(product: LeadProduct): Row {
  return {
    key: product.id,
    id: product.id,
    isExisting: true,
    title: product.title ?? '',
    url: product.url ?? '',
    quantity: String(product.quantity),
    unitPrice: product.unitPrice,
    commentCount: String(product.commentCount),
    screenshotContentVersionIds: [
      ...(product.screenshotContentVersionIds ?? []),
    ],
    orderSpecs: product.orderSpecs ?? '',
    orderAmount: product.orderAmount ?? '',
    orderExpress: product.orderExpress ?? '',
    orderTracking: product.orderTracking ?? '',
    orderStatus: product.orderStatus ?? '',
    exhibitNumber: product.exhibitNumber ?? '',
    exhibitShelf: product.exhibitShelf ?? '',
    exhibitOutbound: product.exhibitOutbound ?? '',
    returnAmount: product.returnAmount ?? '',
    returnShipping: product.returnShipping ?? '',
    tortNotes: product.tortNotes ?? '',
  };
}
function blankRow(): Row {
  return {
    key: globalThis.crypto.randomUUID(),
    id: '',
    isExisting: false,
    title: '',
    url: '',
    quantity: '0',
    unitPrice: '0',
    commentCount: '0',
    screenshotContentVersionIds: [],
    orderSpecs: '',
    orderAmount: '',
    orderExpress: '',
    orderTracking: '',
    orderStatus: '',
    exhibitNumber: '',
    exhibitShelf: '',
    exhibitOutbound: '',
    returnAmount: '',
    returnShipping: '',
    tortNotes: '',
  };
}

const rows = ref<Row[]>(props.products.map(toRow));
const expandedRows = ref<Record<string, boolean>>(
  Object.fromEntries(
    props.products
      .filter(
        (p) =>
          p.orderSpecs ||
          p.orderAmount ||
          p.orderExpress ||
          p.orderTracking ||
          p.orderStatus ||
          p.exhibitNumber ||
          p.exhibitShelf ||
          p.exhibitOutbound ||
          p.returnAmount ||
          p.returnShipping ||
          p.tortNotes,
      )
      .map((p) => [p.id, true]),
  ),
);
const error = ref('');

const nonNegativeInteger = (value: string) =>
  /^(0|[1-9]\d*)$/u.test(value) && BigInt(value) <= 2_147_483_647n;
const money = (value: string) => /^(0|[1-9]\d{0,15})(\.\d{1,2})?$/u.test(value);

function isRowLocked(row: Row): boolean {
  return Boolean(row.id && props.lockedProductIds?.has(row.id));
}

function addProduct(): void {
  if (rows.value.length >= 100) return;
  rows.value.push(blankRow());
}
function removeProduct(index: number): void {
  const row = rows.value[index];
  if (!row || isRowLocked(row)) return;
  if (!props.allowEmpty && rows.value.length <= 1) return;
  rows.value.splice(index, 1);
}
function validUrl(value: string): boolean {
  try {
    const parsed = new globalThis.URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
function optionalMoneyValid(value: string): boolean {
  const trimmed = value.trim();
  return !trimmed || money(trimmed);
}
function submit(): void {
  if (props.pending) return;
  if (!props.allowEmpty && rows.value.length === 0) {
    error.value = '至少保留一条商品';
    return;
  }
  for (const [index, row] of rows.value.entries()) {
    if (!row.title.trim() && !row.url.trim()) {
      error.value = `商品 ${index + 1}：商品链接和名称至少填写一项`;
      return;
    }
    if (row.title.trim().length > 200) {
      error.value = `商品 ${index + 1}：商品名称不能超过 200 字`;
      return;
    }
    if (row.url.trim() && !validUrl(row.url.trim())) {
      error.value = `商品 ${index + 1}：商品链接仅支持 http/https`;
      return;
    }
    if (!nonNegativeInteger(row.quantity)) {
      error.value = `商品 ${index + 1}：销量必须是非负整数`;
      return;
    }
    if (!money(row.unitPrice)) {
      error.value = `商品 ${index + 1}：单价最多保留两位小数`;
      return;
    }
    if (!nonNegativeInteger(row.commentCount)) {
      error.value = `商品 ${index + 1}：评论数必须是非负整数`;
      return;
    }
    if (
      !optionalMoneyValid(row.orderAmount) ||
      !optionalMoneyValid(row.returnAmount) ||
      !optionalMoneyValid(row.returnShipping)
    ) {
      error.value = `商品 ${index + 1}：采购/退货/运费金额最多保留两位小数`;
      return;
    }
  }
  error.value = '';
  emit(
    'save',
    rows.value.map((row) => {
      const legacy = {
        ...(row.orderSpecs.trim()
          ? { orderSpecs: row.orderSpecs.trim() }
          : { orderSpecs: null }),
        ...(row.orderAmount.trim()
          ? { orderAmount: row.orderAmount.trim() }
          : { orderAmount: null }),
        ...(row.orderExpress.trim()
          ? { orderExpress: row.orderExpress.trim() }
          : { orderExpress: null }),
        ...(row.orderTracking.trim()
          ? { orderTracking: row.orderTracking.trim() }
          : { orderTracking: null }),
        ...(row.orderStatus.trim()
          ? { orderStatus: row.orderStatus.trim() }
          : { orderStatus: null }),
        ...(row.exhibitNumber.trim()
          ? { exhibitNumber: row.exhibitNumber.trim() }
          : { exhibitNumber: null }),
        ...(row.exhibitShelf.trim()
          ? { exhibitShelf: row.exhibitShelf.trim() }
          : { exhibitShelf: null }),
        ...(row.exhibitOutbound.trim()
          ? { exhibitOutbound: row.exhibitOutbound.trim() }
          : { exhibitOutbound: null }),
        ...(row.returnAmount.trim()
          ? { returnAmount: row.returnAmount.trim() }
          : { returnAmount: null }),
        ...(row.returnShipping.trim()
          ? { returnShipping: row.returnShipping.trim() }
          : { returnShipping: null }),
        ...(row.tortNotes.trim()
          ? { tortNotes: row.tortNotes.trim() }
          : { tortNotes: null }),
      };
      const resolvedId = row.id
        ? row.id
        : props.preserveNewIdBlank
          ? undefined
          : globalThis.crypto.randomUUID();
      return {
        ...(resolvedId ? { id: resolvedId } : {}),
        ...(row.title.trim() ? { title: row.title.trim() } : {}),
        ...(row.url.trim() ? { url: row.url.trim() } : {}),
        quantity: Number(row.quantity),
        unitPrice: row.unitPrice,
        commentCount: Number(row.commentCount),
        screenshotContentVersionIds: [...row.screenshotContentVersionIds],
        ...legacy,
      };
    }),
  );
}

defineExpose({ addProduct });
</script>

<template>
  <div class="lead-products-editor">
    <div class="lead-products-editor__rows">
      <article
        v-for="(row, index) in rows"
        :key="row.key"
        class="lead-products-editor__row"
        data-test="lead-product-row"
      >
        <div class="lead-products-editor__head">
          <strong>商品 {{ index + 1 }}</strong>
          <div class="lead-products-editor__head-actions">
            <ElButton
              text
              size="small"
              @click="expandedRows[row.key] = !expandedRows[row.key]"
              >{{
                expandedRows[row.key] ? '收起采购与证物' : '采购与证物信息'
              }}</ElButton
            >
            <span v-if="isRowLocked(row)" class="field-help"
              >已关联公证批次</span
            >
            <ElButton
              v-else-if="allowEmpty || rows.length > 1"
              text
              :data-test="`lead-product-remove-${index}`"
              :disabled="pending"
              @click="removeProduct(index)"
              >移除</ElButton
            >
          </div>
        </div>
        <div class="demo-form-grid">
          <label>
            <span>商品名称</span>
            <input
              v-model="row.title"
              class="text-input"
              data-test="lead-product-title"
              maxlength="200"
            />
          </label>
          <label>
            <span>商品链接</span>
            <input
              v-model="row.url"
              class="text-input"
              data-test="lead-product-url"
              maxlength="2048"
            />
          </label>
          <label>
            <span>销量</span>
            <input
              v-model="row.quantity"
              class="text-input"
              data-test="lead-product-quantity"
              inputmode="numeric"
            />
          </label>
          <label>
            <span>单价（元）</span>
            <input
              v-model="row.unitPrice"
              class="text-input"
              data-test="lead-product-price"
              inputmode="decimal"
            />
          </label>
          <label>
            <span>评论数</span>
            <input
              v-model="row.commentCount"
              class="text-input"
              data-test="lead-product-comments"
              inputmode="numeric"
            />
          </label>
          <template v-if="expandedRows[row.key]">
            <label>
              <span>采购规格</span>
              <input
                v-model="row.orderSpecs"
                class="text-input"
                maxlength="500"
              />
            </label>
            <label>
              <span>采购金额（元）</span>
              <input
                v-model="row.orderAmount"
                class="text-input"
                inputmode="decimal"
              />
            </label>
            <label>
              <span>快递公司</span>
              <input
                v-model="row.orderExpress"
                class="text-input"
                maxlength="100"
              />
            </label>
            <label>
              <span>快递单号</span>
              <input
                v-model="row.orderTracking"
                class="text-input"
                maxlength="200"
              />
            </label>
            <label>
              <span>订单状态</span>
              <input
                v-model="row.orderStatus"
                class="text-input"
                maxlength="100"
              />
            </label>
            <label>
              <span>证物编号</span>
              <input
                v-model="row.exhibitNumber"
                class="text-input"
                maxlength="200"
              />
            </label>
            <label>
              <span>证物货架号</span>
              <input
                v-model="row.exhibitShelf"
                class="text-input"
                maxlength="200"
              />
            </label>
            <label>
              <span>出库状态</span>
              <input
                v-model="row.exhibitOutbound"
                class="text-input"
                maxlength="200"
              />
            </label>
            <label>
              <span>退货金额（元）</span>
              <input
                v-model="row.returnAmount"
                class="text-input"
                inputmode="decimal"
              />
            </label>
            <label>
              <span>退货运费（元）</span>
              <input
                v-model="row.returnShipping"
                class="text-input"
                inputmode="decimal"
              />
            </label>
            <label>
              <span>商品备注</span>
              <input
                v-model="row.tortNotes"
                class="text-input"
                maxlength="2000"
              />
            </label>
          </template>
        </div>
      </article>
    </div>
    <p v-if="error" role="alert" class="submit-error">{{ error }}</p>
    <div class="lead-products-editor__actions">
      <ElButton
        data-test="lead-product-add"
        :disabled="pending || rows.length >= 100"
        @click="addProduct"
        >新增商品</ElButton
      >
      <ElButton
        native-type="button"
        type="primary"
        :loading="pending"
        data-test="lead-products-save"
        @click="submit"
        >保存</ElButton
      >
      <ElButton
        data-test="lead-products-cancel"
        :disabled="pending"
        @click="emit('cancel')"
        >取消</ElButton
      >
    </div>
  </div>
</template>

<style scoped>
.lead-products-editor {
  padding: 8px 16px 16px;
}
.lead-products-editor__rows {
  display: grid;
  gap: 12px;
}
.lead-products-editor__row {
  padding: 12px;
  border: 1px solid #e3e5eb;
  border-radius: 8px;
}
.lead-products-editor__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 13px;
}
.lead-products-editor__head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.lead-products-editor__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}
</style>
