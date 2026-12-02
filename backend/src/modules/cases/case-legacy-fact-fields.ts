import { BadRequestException } from '@nestjs/common';
import {
  MONEY_PATTERN,
  normalizeMoneyOrNull,
  normalizeTrimmedText,
  parseStrictDateOnly,
} from '../../common/legacy-input';

export type LegacyFactKind = 'text' | 'textarea' | 'date' | 'money';

export type LegacyFactField = {
  /** 前后端共用的字段键。 */
  key: string;
  /** cases 表列名。 */
  column: string;
  label: string;
  kind: LegacyFactKind;
  maxLength?: number;
  parse: (value: string | null | undefined) => Date | string | null;
};

const text = (key: string, column: string, label: string, maxLength = 200) => ({
  key,
  column,
  label,
  kind: 'text' as const,
  maxLength,
  parse: normalizeTrimmedText,
});
const textarea = (key: string, column: string, label: string) => ({
  key,
  column,
  label,
  kind: 'textarea' as const,
  maxLength: 2000,
  parse: normalizeTrimmedText,
});
const date = (key: string, column: string, label: string) => ({
  key,
  column,
  label,
  kind: 'date' as const,
  parse: parseStrictDateOnly,
});
/** NUMERIC(16,2) 最多 14 位整数，比通用金额格式更严格。 */
const MONEY_COLUMN_PATTERN = /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u;

const money = (key: string, column: string, label: string) => ({
  key,
  column,
  label,
  kind: 'money' as const,
  maxLength: 18,
  parse: (value: string | null | undefined) => {
    const normalized = normalizeMoneyOrNull(value);
    if (normalized !== null && !MONEY_COLUMN_PATTERN.test(normalized))
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: `金额「${label}」超出可存储范围（最多 14 位整数、2 位小数）`,
      });
    return normalized;
  },
});

/**
 * 案件卡片原位可更正的补充事实：键 → cases 列 → 中文名。
 * 只包含「事实/联系/备注」类字段，绝不包含 stage、archiveState、closureState 等工作流状态列。
 */
export const LEGACY_FACT_FIELDS: readonly LegacyFactField[] = [
  date('matchedOn', 'matchedOn', '委案日期'),
  date('submitRegisterOn', 'legacySubmitRegisterOn', '立案提交日'),
  date('pleadingsApproveOn', 'legacyPleadingsApproveOn', '诉状确认日'),
  date('pleadingsConfirmOn', 'legacyPleadingsConfirmOn', '诉状提交日'),
  date('pleadingsLawyerOn', 'legacyPleadingsLawyerOn', '律师交起诉状日'),
  date('prepayOn', 'legacyPrepayOn', '预交费日期'),
  date('courtFeeOn', 'legacyCourtFeeOn', '诉讼费日期'),
  text('customerSettlement', 'legacyCustomerSettlement', '客户结算进度', 500),
  textarea('customerSettleNote', 'legacyCustomerSettleNote', '客户结算备注'),
  text('lawyerSettlement', 'legacyLawyerSettlement', '律师结算进度', 500),
  textarea('lawyerSettleNote', 'legacyLawyerSettleNote', '律师结算备注'),
  text('courtCaseNo', 'courtCaseNo', '案号', 100),
  text('judgeName', 'judgeName', '承办法官', 100),
  text('mediationNo', 'legacyMediationNo', '历史诉调号'),
  date('hearingOn', 'legacyHearingOn', '历史开庭日期'),
  text('notarizationNumber', 'legacyNotarizationNumber', '公证书编号'),
  text('notarizationType', 'legacyNotarizationType', '公证方式'),
  text('notarizationPlatform', 'legacyNotarizationPlatform', '公证平台', 100),
  text('notaryOffice', 'legacyNotaryOffice', '公证处'),
  text('senderName', 'legacySenderName', '寄件人'),
  text('senderPhone', 'legacySenderPhone', '寄件电话'),
  text('senderAddress', 'legacySenderAddress', '寄件地址', 500),
  text('senderTracking', 'legacySenderTracking', '快递单号', 500),
  date('forensicsOpenOn', 'legacyForensicsOpenOn', '取证立案日'),
  date('forensicsConfirmOn', 'legacyForensicsConfirmOn', '取证确认日'),
  date('forensicsApproveOn', 'legacyForensicsApproveOn', '取证审核日'),
  text(
    'forensicsCheckOpinion',
    'legacyForensicsCheckOpinion',
    '取证审核意见',
    1000,
  ),
  textarea('forensicsCheckNote', 'legacyForensicsCheckNote', '取证审核备注'),
  text(
    'forensicsCheckResult',
    'legacyForensicsCheckResult',
    '取证审核结论',
    500,
  ),
  textarea('forensicsCheckInfo', 'legacyForensicsCheckInfo', '取证审核说明'),
  date('clueFoundOn', 'legacyClueFoundOn', '线索发现日'),
  text('clueSource', 'legacyClueSource', '线索来源'),
  date('cluePushOn', 'legacyCluePushOn', '线索推送日'),
  date('clueConfirmOn', 'legacyClueConfirmOn', '客户确认日'),
  date('clueApproveOn', 'legacyClueApproveOn', '线索审核日'),
  date('cluePurchaseOn', 'legacyCluePurchaseOn', '线索买样日'),
  text('clueCheckOpinion', 'legacyClueCheckOpinion', '线索审核意见', 500),
  textarea('clueCheckNote', 'legacyClueCheckNote', '线索审核备注'),
  textarea('clueNotes', 'legacyClueNotes', '线索备注'),
  text('executionNo', 'legacyExecutionNo', '历史执行案号'),
  date('executionOn', 'legacyExecutionOn', '历史执行日期'),
  text('secondInstanceCourt', 'legacySecondInstanceCourt', '二审法院'),
  text('secondInstanceCaseNo', 'legacySecondInstanceCaseNo', '二审案号'),
  text('secondInstanceJudge', 'legacySecondInstanceJudge', '二审承办法官', 100),
  date(
    'secondInstanceAcceptedOn',
    'legacySecondInstanceAcceptedOn',
    '二审受理日',
  ),
  date(
    'secondInstanceHearingOn',
    'legacySecondInstanceHearingOn',
    '二审开庭日',
  ),
  textarea('secondInstanceRemark', 'legacySecondInstanceRemark', '二审备注'),
  text('judgmentResult', 'legacyJudgmentResult', '一审判决结果', 500),
  date('judgmentDate', 'legacyJudgmentDate', '一审判决日期'),
  date('judgmentEffectiveOn', 'legacyJudgmentEffectiveOn', '一审判决生效日'),
  money('judgmentAmount', 'legacyJudgmentAmount', '一审判赔金额（元）'),
  text(
    'secondJudgmentResult',
    'legacySecondJudgmentResult',
    '二审判决结果',
    500,
  ),
  date('secondJudgmentDate', 'legacySecondJudgmentDate', '二审判决日期'),
  date(
    'secondJudgmentEffectiveOn',
    'legacySecondJudgmentEffectiveOn',
    '二审判决生效日',
  ),
  money(
    'finalJudgmentAmount',
    'legacyFinalJudgmentAmount',
    '终审判赔金额（元）',
  ),
  textarea('judgmentRemark', 'legacyJudgmentRemark', '判决备注'),
  text('closureMethod', 'legacyClosureMethod', '结案方式'),
  date('closureDate', 'legacyClosureDate', '结案日期'),
  money('closureAmount', 'legacyClosureAmount', '结案／和解金额（元）'),
  textarea('closureRemark', 'legacyClosureRemark', '结案备注'),
];

export const LEGACY_FACT_FIELD_BY_KEY = new Map(
  LEGACY_FACT_FIELDS.map((field) => [field.key, field]),
);

/** 七张折叠卡片各自负责的补充字段；一张卡只能改自己的字段。 */
export const CASE_SECTION_FACT_KEYS = {
  'case-info': [
    'matchedOn',
    'submitRegisterOn',
    'pleadingsApproveOn',
    'pleadingsConfirmOn',
    'pleadingsLawyerOn',
    'prepayOn',
    'courtFeeOn',
    'customerSettlement',
    'customerSettleNote',
    'lawyerSettlement',
    'lawyerSettleNote',
  ],
  'lead-info': [
    'clueSource',
    'clueFoundOn',
    'cluePushOn',
    'clueConfirmOn',
    'clueApproveOn',
    'cluePurchaseOn',
    'clueCheckOpinion',
    'clueCheckNote',
    'clueNotes',
    'forensicsOpenOn',
    'forensicsConfirmOn',
    'forensicsApproveOn',
    'forensicsCheckOpinion',
    'forensicsCheckNote',
    'forensicsCheckResult',
    'forensicsCheckInfo',
    'notarizationNumber',
    'notarizationType',
    'notarizationPlatform',
    'notaryOffice',
    'senderName',
    'senderPhone',
    'senderTracking',
    'senderAddress',
  ],
  'first-instance': ['courtCaseNo', 'judgeName', 'mediationNo', 'hearingOn'],
  'second-instance': [
    'secondInstanceCourt',
    'secondInstanceCaseNo',
    'secondInstanceJudge',
    'secondInstanceAcceptedOn',
    'secondInstanceHearingOn',
    'secondInstanceRemark',
  ],
  judgment: [
    'judgmentResult',
    'judgmentDate',
    'judgmentEffectiveOn',
    'judgmentAmount',
    'secondJudgmentResult',
    'secondJudgmentDate',
    'secondJudgmentEffectiveOn',
    'finalJudgmentAmount',
    'judgmentRemark',
  ],
  execution: ['executionNo', 'executionOn'],
  'closure-info': [
    'closureMethod',
    'closureDate',
    'closureAmount',
    'closureRemark',
  ],
} as const satisfies Record<string, readonly string[]>;

export type CaseSectionKey = keyof typeof CASE_SECTION_FACT_KEYS;

export const CASE_SECTION_LABELS: Record<CaseSectionKey, string> = {
  'case-info': '案件信息',
  'lead-info': '线索信息',
  'first-instance': '一审信息',
  'second-instance': '二审信息',
  judgment: '判决信息',
  execution: '执行信息',
  'closure-info': '结案信息',
};

export function isCaseSectionKey(value: unknown): value is CaseSectionKey {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(CASE_SECTION_FACT_KEYS, value)
  );
}

export type LegacyFactChange = {
  key: string;
  label: string;
  before: string | null;
  after: string | null;
};

/** 统一的可比较文本：日期取 yyyy-MM-dd，金额按两位小数，文本取原值。 */
export function legacyFactValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    // Prisma Decimal：统一按两位小数比较，避免 1500.5 与 1500.50 被判成两次变更。
    const toFixed = (value as { toFixed?: (digits: number) => string }).toFixed;
    if (typeof toFixed === 'function') return toFixed.call(value, 2);
  }
  return String(value);
}

export { MONEY_PATTERN };
