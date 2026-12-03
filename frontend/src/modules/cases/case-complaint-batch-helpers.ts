import type { CaseSummary } from '../../api/cases';

export function summarizeBatchCaseParties(summary: CaseSummary): string {
  const plaintiff =
    summary.displaySummary.rightsHolderName ||
    summary.displaySummary.customerName ||
    '未登记原告';
  const defendants = summary.displaySummary.defendants
    .map((d) => d.name)
    .filter(Boolean)
    .join('、');
  const shop = summary.displaySummary.source.shopName;
  return [
    `原告：${plaintiff}`,
    defendants ? `被告：${defendants}` : null,
    shop ? `店铺：${shop}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
