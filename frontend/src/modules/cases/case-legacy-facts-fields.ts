import {
  legacyClueCheckOpinionLabels,
  legacyClueSourceLabels,
  legacyCustomerSettlementLabels,
  legacyForensicsCheckOpinionLabels,
  legacyForensicsCheckResultLabels,
  legacyLawyerSettlementLabels,
  legacyNotarizationPlatformLabels,
  legacyNotarizationTypeLabels,
} from '../leads';

/** 旧库补充字段在七张折叠卡片中的归属，写入与展示共用同一张表。 */
export type CaseLegacyFactsSection =
  | 'case-info'
  | 'lead-info'
  | 'first-instance'
  | 'execution';

export type CaseLegacyFactField = {
  key: string;
  label: string;
  kind: 'text' | 'date' | 'textarea' | 'select';
  /** 枚举字段的码值字典；当前值不在字典内时由 legacyEnumOptions 兜底保留。 */
  labels?: Record<string, string>;
  maxLength?: number;
  placeholder?: string;
};

const text = (
  key: string,
  label: string,
  maxLength = 200,
): CaseLegacyFactField => ({ key, label, kind: 'text', maxLength });

const date = (key: string, label: string): CaseLegacyFactField => ({
  key,
  label,
  kind: 'date',
});

const note = (key: string, label: string): CaseLegacyFactField => ({
  key,
  label,
  kind: 'textarea',
  maxLength: 2000,
});

const select = (
  key: string,
  label: string,
  labels: Record<string, string>,
): CaseLegacyFactField => ({ key, label, kind: 'select', labels });

export const caseLegacyFactFields: Readonly<
  Record<CaseLegacyFactsSection, readonly CaseLegacyFactField[]>
> = {
  'case-info': [
    date('submitRegisterOn', '立案提交日'),
    date('pleadingsApproveOn', '诉状确认日'),
    date('pleadingsConfirmOn', '诉状提交日'),
    date('pleadingsLawyerOn', '律师交起诉状日'),
    date('prepayOn', '预交费日期'),
    date('courtFeeOn', '诉讼费日期'),
    select('customerSettlement', '客户结算进度', legacyCustomerSettlementLabels),
    note('customerSettleNote', '客户结算备注'),
    select('lawyerSettlement', '律师结算进度', legacyLawyerSettlementLabels),
    note('lawyerSettleNote', '律师结算备注'),
  ],
  'lead-info': [
    select('clueSource', '线索来源', legacyClueSourceLabels),
    date('clueFoundOn', '线索发现日'),
    date('cluePushOn', '线索推送日'),
    date('clueConfirmOn', '客户确认日'),
    date('clueApproveOn', '线索审核日'),
    date('cluePurchaseOn', '线索买样日'),
    select('clueCheckOpinion', '线索审核意见', legacyClueCheckOpinionLabels),
    text('clueCheckNote', '线索审核备注', 2000),
    text('clueNotes', '线索备注', 2000),
    text('notarizationNumber', '公证书编号'),
    select('notarizationType', '公证方式', legacyNotarizationTypeLabels),
    select(
      'notarizationPlatform',
      '公证平台',
      legacyNotarizationPlatformLabels,
    ),
    {
      key: 'notaryOffice',
      label: '公证处',
      kind: 'select',
      placeholder: '未登记',
    },
    text('senderName', '寄件人'),
    text('senderPhone', '寄件电话'),
    text('senderTracking', '快递单号', 500),
    text('senderAddress', '寄件地址', 500),
    date('forensicsOpenOn', '取证立案日'),
    date('forensicsConfirmOn', '取证确认日'),
    date('forensicsApproveOn', '取证审核日'),
    select(
      'forensicsCheckOpinion',
      '取证审核意见',
      legacyForensicsCheckOpinionLabels,
    ),
    text('forensicsCheckNote', '取证审核备注', 2000),
    select(
      'forensicsCheckResult',
      '取证审核结论',
      legacyForensicsCheckResultLabels,
    ),
    text('forensicsCheckInfo', '取证审核说明', 2000),
  ],
  'first-instance': [
    text('mediationNo', '历史诉调号'),
    date('hearingOn', '历史开庭日期'),
  ],
  execution: [
    text('executionNo', '历史执行案号'),
    date('executionOn', '历史执行日期'),
  ],
};

export function caseLegacyFactKeys(
  section: CaseLegacyFactsSection,
): string[] {
  return caseLegacyFactFields[section].map((field) => field.key);
}
