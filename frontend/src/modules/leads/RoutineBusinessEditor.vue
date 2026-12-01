<script setup lang="ts">
import { computed, ref } from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';

type Product = {
  id: string;
  title: string | null;
  url: string | null;
  quantity: number;
  unitPrice: string;
  commentCount?: number;
  tortNotes?: string | null;
  orderSpecs?: string | null;
  orderAmount?: string | null;
  orderExpress?: string | null;
  orderTracking?: string | null;
  orderStatus?: string | null;
  exhibitNumber?: string | null;
  exhibitShelf?: string | null;
  exhibitOutbound?: string | null;
  returnAmount?: string | null;
  returnShipping?: string | null;
};
const props = defineProps<{
  section?: 'all' | 'base' | 'products';
  shopName: string;
  products: readonly Product[];
  pending: boolean;
  remark?: string | null;
  batchPurpose?: string | null;
  evidenceMode?: 'ONLINE_PURCHASE' | null;
  allowFullProductFields?: boolean;
}>();
const emit = defineEmits<{
  save: [
    value: {
      shopName: string;
      products: Product[];
      remark?: string | null;
      batchPurpose?: string | null;
      evidenceMode?: 'ONLINE_PURCHASE' | null;
    },
  ];
  cancel: [];
}>();
const shopName = ref(props.shopName);
const remark = ref(props.remark ?? '');
const batchPurpose = ref(props.batchPurpose ?? '');
const evidenceMode = ref<'ONLINE_PURCHASE' | ''>(props.evidenceMode ?? '');
const products = ref(
  props.products.map((product) => ({
    ...product,
    title: product.title ?? '',
    url: product.url ?? '',
    quantity: String(product.quantity),
    commentCount: String(product.commentCount ?? 0),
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
  })),
);
const expandedProducts = ref<Record<string, boolean>>(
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
const moneyPattern = /^(0|[1-9]\d{0,15})(\.\d{1,2})?$/u;
function validUrl(value: string) {
  if (!value) return true;
  try {
    const parsed = new globalThis.URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
const valid = computed(() => {
  const name = shopName.value.trim();
  return (
    (props.section === 'products' || (name.length > 0 && name.length <= 200)) &&
    (props.section === 'base' ||
      products.value.every((item) => {
        const qty = Number(item.quantity);
        const cmt = Number(item.commentCount);
        return (
          item.title.trim().length <= 200 &&
          item.url.trim().length <= 2048 &&
          (item.title.trim().length > 0 || item.url.trim().length > 0) &&
          validUrl(item.url.trim()) &&
          /^\d+$/u.test(item.quantity) &&
          Number.isSafeInteger(qty) &&
          qty >= 0 &&
          qty <= 2147483647 &&
          (!props.allowFullProductFields ||
            (/^\d+$/u.test(item.commentCount) &&
              Number.isSafeInteger(cmt) &&
              cmt >= 0 &&
              cmt <= 2147483647 &&
              (!item.orderAmount.trim() ||
                moneyPattern.test(item.orderAmount.trim())) &&
              (!item.returnAmount.trim() ||
                moneyPattern.test(item.returnAmount.trim())) &&
              (!item.returnShipping.trim() ||
                moneyPattern.test(item.returnShipping.trim())))) &&
          moneyPattern.test(item.unitPrice)
        );
      }))
  );
});
function submit() {
  if (props.pending) return;
  if (!valid.value) {
    error.value = '请检查店铺名称、商品链接、数量、评论数、单价和金额格式。';
    return;
  }
  error.value = '';
  emit('save', {
    shopName:
      props.section === 'products' ? props.shopName : shopName.value.trim(),
    products:
      props.section === 'base'
        ? [...props.products]
        : products.value.map((item) => ({
            id: item.id,
            title: item.title.trim() || null,
            url: item.url.trim() || null,
            quantity: Number(item.quantity),
            unitPrice: item.unitPrice,
            ...(props.allowFullProductFields
              ? {
                  commentCount: Number(item.commentCount),
                  orderSpecs: item.orderSpecs.trim() || null,
                  orderAmount: item.orderAmount.trim() || null,
                  orderExpress: item.orderExpress.trim() || null,
                  orderTracking: item.orderTracking.trim() || null,
                  orderStatus: item.orderStatus.trim() || null,
                  exhibitNumber: item.exhibitNumber.trim() || null,
                  exhibitShelf: item.exhibitShelf.trim() || null,
                  exhibitOutbound: item.exhibitOutbound.trim() || null,
                  returnAmount: item.returnAmount.trim() || null,
                  returnShipping: item.returnShipping.trim() || null,
                  tortNotes: item.tortNotes.trim() || null,
                }
              : {}),
          })),
    ...(props.remark !== undefined
      ? { remark: remark.value.trim() || null }
      : {}),
    ...(props.batchPurpose !== undefined
      ? { batchPurpose: batchPurpose.value.trim() || null }
      : {}),
    ...(props.evidenceMode !== undefined
      ? { evidenceMode: evidenceMode.value || null }
      : {}),
  });
}
</script>

<template>
  <form class="routine-editor" @submit.prevent="submit">
    <label v-if="props.section !== 'products'" class="routine-field">
      店铺名称
      <input
        v-model="shopName"
        class="text-input"
        data-test="routine-shop"
        maxlength="200"
        :disabled="pending"
      />
    </label>
    <label
      v-if="props.remark !== undefined && props.section !== 'products'"
      class="routine-field"
    >
      备注
      <textarea
        v-model="remark"
        class="text-input"
        data-test="routine-remark"
        maxlength="5000"
        :disabled="pending"
      />
    </label>
    <div
      v-if="
        (props.batchPurpose !== undefined ||
          props.evidenceMode !== undefined) &&
        props.section !== 'products'
      "
      class="routine-grid"
    >
      <label v-if="props.batchPurpose !== undefined" class="routine-field">
        本批次用途
        <input
          v-model="batchPurpose"
          class="text-input"
          data-test="routine-batch-purpose"
          maxlength="500"
          :disabled="pending"
        />
      </label>
      <label v-if="props.evidenceMode !== undefined" class="routine-field">
        办理方式
        <select
          v-model="evidenceMode"
          class="text-input"
          data-test="routine-evidence-mode"
          :disabled="pending"
        >
          <option value="">未登记</option>
          <option value="ONLINE_PURCHASE">线上购买</option>
        </select>
      </label>
    </div>
    <template v-if="props.section !== 'base'">
      <fieldset
        v-for="(product, index) in products"
        :key="product.id"
        class="routine-product"
        :disabled="pending"
      >
        <legend>商品 {{ index + 1 }}</legend>
        <div class="routine-grid">
          <label class="routine-field"
            >商品名称<input
              v-model="product.title"
              class="text-input"
              data-test="routine-product-title"
              maxlength="200"
          /></label>
          <label class="routine-field"
            >商品链接<input
              v-model="product.url"
              class="text-input"
              data-test="routine-product-url"
              maxlength="2048"
          /></label>
          <label class="routine-field"
            >数量<input
              v-model="product.quantity"
              class="text-input"
              data-test="routine-product-quantity"
              inputmode="numeric"
          /></label>
          <label class="routine-field"
            >单价<input
              v-model="product.unitPrice"
              class="text-input"
              data-test="routine-product-price"
              inputmode="decimal"
          /></label>
          <template v-if="allowFullProductFields">
            <label class="routine-field"
              >评论数<input
                v-model="product.commentCount"
                class="text-input"
                inputmode="numeric"
            /></label>
            <div class="routine-field routine-toggle-row">
              <ElButton
                text
                size="small"
                @click="
                  expandedProducts[product.id] = !expandedProducts[product.id]
                "
                >{{
                  expandedProducts[product.id]
                    ? '收起采购与证物'
                    : '采购与证物信息'
                }}</ElButton
              >
            </div>
            <template v-if="expandedProducts[product.id]">
              <label class="routine-field"
                >采购规格<input
                  v-model="product.orderSpecs"
                  class="text-input"
                  maxlength="500"
              /></label>
              <label class="routine-field"
                >采购金额（元）<input
                  v-model="product.orderAmount"
                  class="text-input"
                  inputmode="decimal"
              /></label>
              <label class="routine-field"
                >快递公司<input
                  v-model="product.orderExpress"
                  class="text-input"
                  maxlength="100"
              /></label>
              <label class="routine-field"
                >快递单号<input
                  v-model="product.orderTracking"
                  class="text-input"
                  maxlength="200"
              /></label>
              <label class="routine-field"
                >订单状态<input
                  v-model="product.orderStatus"
                  class="text-input"
                  maxlength="100"
              /></label>
              <label class="routine-field"
                >证物编号<input
                  v-model="product.exhibitNumber"
                  class="text-input"
                  maxlength="200"
              /></label>
              <label class="routine-field"
                >证物货架号<input
                  v-model="product.exhibitShelf"
                  class="text-input"
                  maxlength="200"
              /></label>
              <label class="routine-field"
                >出库状态<input
                  v-model="product.exhibitOutbound"
                  class="text-input"
                  maxlength="200"
              /></label>
              <label class="routine-field"
                >退货金额（元）<input
                  v-model="product.returnAmount"
                  class="text-input"
                  inputmode="decimal"
              /></label>
              <label class="routine-field"
                >退货运费（元）<input
                  v-model="product.returnShipping"
                  class="text-input"
                  inputmode="decimal"
              /></label>
              <label class="routine-field"
                >商品备注<input
                  v-model="product.tortNotes"
                  class="text-input"
                  maxlength="2000"
              /></label>
            </template>
          </template>
        </div>
      </fieldset>
    </template>
    <p v-if="error" role="alert" class="submit-error">{{ error }}</p>
    <div class="routine-actions">
      <ElButton native-type="submit" type="primary" :loading="pending"
        >保存</ElButton
      >
      <ElButton
        data-test="routine-cancel"
        :disabled="pending"
        @click="emit('cancel')"
        >取消</ElButton
      >
    </div>
  </form>
</template>

<style scoped>
.routine-editor {
  display: grid;
  gap: 16px;
}
.routine-field {
  display: grid;
  gap: 6px;
  font-size: 13px;
  color: #505668;
}
.routine-product {
  margin: 0;
  padding: 14px;
  border: 1px solid #e3e5eb;
  border-radius: 8px;
}
.routine-product legend {
  padding: 0 6px;
  font-weight: 600;
}
.routine-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.routine-toggle-row {
  align-self: end;
}
.routine-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
@media (max-width: 600px) {
  .routine-grid {
    grid-template-columns: 1fr;
  }
}
</style>
