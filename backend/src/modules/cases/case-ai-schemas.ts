import type { AiCaseMismatch, AiFieldCandidate } from '../../ai';

export type CaseAiSceneKey =
  | 'CASE_HEARING_SUMMONS'
  | 'CASE_ACCEPTANCE_NOTICE'
  | 'CASE_PAYMENT_RECEIPT'
  | 'CASE_JUDGMENT_DOCUMENT';

export const SUPPORTED_CASE_AI_SCENES: readonly CaseAiSceneKey[] = [
  'CASE_HEARING_SUMMONS',
  'CASE_ACCEPTANCE_NOTICE',
  'CASE_PAYMENT_RECEIPT',
  'CASE_JUDGMENT_DOCUMENT',
];

export type CaseAnchorFact = Readonly<{
  courtCaseNo: string | null;
  courtName: string | null;
  plaintiffNames: readonly string[];
  defendantNames: readonly string[];
  acceptanceDate: string | null;
  acceptanceMinDate: string | null;
}>;

export type CaseAiExtractionParseResult = Readonly<{
  fields: AiFieldCandidate[];
  caseMismatches: AiCaseMismatch[];
  hasCaseNoMismatch: boolean;
  warnings: string[];
  multiTransactionRejected?: boolean;
}>;

export type CaseAiSceneSpec = Readonly<{
  systemPrompt: string;
  maxTokens: number;
  buildUserPrompt: (pageNumbers: readonly number[]) => string;
  parse: (
    rawJsonText: string,
    pageNumbers: readonly number[],
    caseFact: CaseAnchorFact,
  ) => CaseAiExtractionParseResult | null;
}>;

type RawAnchorEntry = {
  value?: unknown;
  page?: unknown;
  quote?: unknown;
};

type RawFieldEntry = {
  value?: unknown;
  page?: unknown;
  quote?: unknown;
  note?: unknown;
};

type RawExtractionPayload = {
  transactionCount?: unknown;
  caseAnchors?: Record<string, RawAnchorEntry | undefined>;
  fields?: Record<string, RawFieldEntry | undefined>;
};

const HEARING_SUMMONS_PROMPT = [
  '从法院开庭传票图片中提取JSON，不可臆测，未见或看不清填null。',
  'hearingAt取实际开庭日YYYY-MM-DD(勿取签发/送达日)，有时段在note写HH:mm；hearingPlace取法院与法庭；judgeName只取承办法官/审判员(勿取书记员)。',
  'caseAnchors取docCaseNo、docDefendant。page为图片序号(1起)，quote摘录原文<=30字。无额外说明时note为null。',
  '仅输出JSON：{"caseAnchors":{"docCaseNo":{"value":null,"page":null,"quote":null},"docDefendant":{"value":null,"page":null,"quote":null}},"fields":{"hearingAt":{"value":null,"page":null,"quote":null,"note":null},"hearingPlace":{"value":null,"page":null,"quote":null,"note":null},"judgeName":{"value":null,"page":null,"quote":null,"note":null}}}',
].join('\n');

const ACCEPTANCE_NOTICE_PROMPT = [
  '从法院立案受理/缴费通知书图片中提取JSON，不可臆测，未见或看不清填null。',
  'courtCaseNo取法院正式案号；acceptedAt取立案/受理日期YYYY-MM-DD；paymentDueAt取明确载明的缴费截止日期YYYY-MM-DD(勿自行推算期限)；judgeName取承办法官；仅当同一文书附带开庭信息时提取hearingAt(YYYY-MM-DD)与hearingPlace。',
  'caseAnchors取docCaseNo、docDefendant。page为图片序号(1起)，quote摘录原文<=30字。无额外说明时note为null。',
  '仅输出JSON：{"caseAnchors":{"docCaseNo":{"value":null,"page":null,"quote":null},"docDefendant":{"value":null,"page":null,"quote":null}},"fields":{"courtCaseNo":{"value":null,"page":null,"quote":null,"note":null},"acceptedAt":{"value":null,"page":null,"quote":null,"note":null},"paymentDueAt":{"value":null,"page":null,"quote":null,"note":null},"judgeName":{"value":null,"page":null,"quote":null,"note":null},"hearingAt":{"value":null,"page":null,"quote":null,"note":null},"hearingPlace":{"value":null,"page":null,"quote":null,"note":null}}}',
].join('\n');

const PAYMENT_RECEIPT_PROMPT = [
  '从银行回单/电子转账回款凭证图片中提取单笔交易JSON，不可臆测，未见或看不清填null。',
  '先数清图片中独立交易明细笔数填入transactionCount整数；如含2笔及以上不同交易流水，只如实填transactionCount大于1，不要自行相加金额！',
  '仅针对单笔交易提取：paymentDate(交易/到账日期YYYY-MM-DD)、amount(纯阿拉伯数字金额，最多2位小数，不含货币符号和逗号)、payer(付款方户名)、payee(收款方户名)。',
  'page为图片序号(1起)，quote摘录原文<=30字。无额外说明时note为null。',
  '仅输出JSON：{"transactionCount":1,"caseAnchors":{"docCaseNo":{"value":null,"page":null,"quote":null},"docDefendant":{"value":null,"page":null,"quote":null}},"fields":{"paymentDate":{"value":null,"page":null,"quote":null,"note":null},"amount":{"value":null,"page":null,"quote":null,"note":null},"payer":{"value":null,"page":null,"quote":null,"note":null},"payee":{"value":null,"page":null,"quote":null,"note":null}}}',
].join('\n');

const JUDGMENT_DOCUMENT_PROMPT = [
  '从法院民事判决书/调解书图片中提取JSON，严禁臆测，未见或待定填null。',
  '1.judgmentAmount：仅取判决/调解主文判令被告赔偿/支付的总金额（纯数字最多2位小数，不含诉讼费）；若未判赔、未主张赔偿或仅判令停止侵权而未涉金钱给付，一律填null；仅当明确判决驳回全部诉讼请求或明确判决赔偿0元时才填"0.00"并在note写明原因。',
  '2.paidLitigationFee：仅当文书明确载明原告已预交/预缴案件受理费金额时提取，勿将“由被告负担”误作原告预缴额；若无明确预交额填null。',
  '3.courtRefundAmount：仅当主文明示法院退还原告诉讼费/减半收取退费金额时提取，否则null。',
  '4.defendantRefundAmount：仅当主文明示案件受理费由被告负担或被告径付原告金额时提取，否则null。',
  '5.judgmentDocumentDate：提取文书末尾落款裁判日期YYYY-MM-DD（仅作落款参考，非实际送达日）。',
  'caseAnchors取docCaseNo、docDefendant。page为图片序号(1起)，quote摘录原文<=30字。',
  '仅输出JSON：{"caseAnchors":{"docCaseNo":{"value":null,"page":null,"quote":null},"docDefendant":{"value":null,"page":null,"quote":null}},"fields":{"judgmentAmount":{"value":null,"page":null,"quote":null,"note":null},"paidLitigationFee":{"value":null,"page":null,"quote":null,"note":null},"courtRefundAmount":{"value":null,"page":null,"quote":null,"note":null},"defendantRefundAmount":{"value":null,"page":null,"quote":null,"note":null},"judgmentDocumentDate":{"value":null,"page":null,"quote":null,"note":null}}}',
].join('\n');

function cleanText(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!normalized || normalized.toLowerCase() === 'null') return null;
  return normalized.length > maxLen ? normalized.slice(0, maxLen) : normalized;
}

function resolveOriginalPage(
  rawPage: unknown,
  pageNumbers: readonly number[],
): number | null {
  if (typeof rawPage === 'number' && Number.isInteger(rawPage)) {
    if (rawPage >= 1 && rawPage <= pageNumbers.length) {
      return pageNumbers[rawPage - 1] ?? rawPage;
    }
    if (pageNumbers.includes(rawPage)) {
      return rawPage;
    }
  }
  return pageNumbers.length === 1 ? (pageNumbers[0] ?? 1) : null;
}

function isValidGregorianDate(
  year: number,
  month: number,
  day: number,
): boolean {
  if (
    year < 1990 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function normalizeDateAndTimeNote(raw: unknown): {
  date: string | null;
  timeHint: string | null;
  invalidRaw: boolean;
} {
  const text = cleanText(raw, 120);
  if (!text) return { date: null, timeHint: null, invalidRaw: false };

  const match = text.match(
    /(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?(?:\s*(.+))?/u,
  );
  if (!match) {
    return { date: null, timeHint: null, invalidRaw: true };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidGregorianDate(year, month, day)) {
    return { date: null, timeHint: null, invalidRaw: true };
  }
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const tail = match[4]?.trim() || null;
  return { date: iso, timeHint: tail, invalidRaw: false };
}

export function normalizeMoneyValue(raw: unknown): {
  amount: string | null;
  invalidRaw: boolean;
} {
  if (raw === null || raw === undefined) {
    return { amount: null, invalidRaw: false };
  }
  const rawStr =
    typeof raw === 'number' && Number.isFinite(raw)
      ? String(raw)
      : cleanText(raw, 60);
  if (!rawStr) return { amount: null, invalidRaw: false };

  const cleaned = rawStr
    .replace(/^(?:RMB|CNY)\s*/i, '')
    .replace(/[¥￥,\s元]/g, '')
    .trim();
  if (!cleaned) return { amount: null, invalidRaw: false };

  const match = cleaned.match(/^(\d{1,14})(?:\.(\d{1,2})0*)?$/u);
  if (!match) {
    return { amount: null, invalidRaw: true };
  }
  const whole = match[1]!.replace(/^0+(?=\d)/, '') || '0';
  const frac = (match[2] ?? '').padEnd(2, '0');
  return { amount: `${whole}.${frac}`, invalidRaw: false };
}

function normalizeCaseNo(value: string): string {
  return value
    .replaceAll('（', '(')
    .replaceAll('）', ')')
    .replaceAll('〔', '(')
    .replaceAll('〕', ')')
    .replaceAll('【', '[')
    .replaceAll('】', ']')
    .replace(/\s+/g, '')
    .toUpperCase();
}

function normalizePartyName(value: string): string {
  return value
    .replaceAll('（', '(')
    .replaceAll('）', ')')
    .replace(/[\s·•.,，。、()-]/g, '')
    .toLowerCase();
}

function joinNotes(...parts: Array<string | null | undefined>): string | null {
  const nonEmpty = parts
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));
  return nonEmpty.length ? nonEmpty.join('；') : null;
}

function parseJsonObject(rawJsonText: string): RawExtractionPayload | null {
  try {
    const value: unknown = JSON.parse(rawJsonText);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }
    return value as RawExtractionPayload;
  } catch {
    return null;
  }
}

function compareCaseAnchors(
  rawAnchors: Record<string, RawAnchorEntry | undefined>,
  pageNumbers: readonly number[],
  caseFact: CaseAnchorFact,
): { caseMismatches: AiCaseMismatch[]; hasCaseNoMismatch: boolean } {
  const caseMismatches: AiCaseMismatch[] = [];
  let hasCaseNoMismatch = false;

  const docCaseNo = cleanText(rawAnchors.docCaseNo?.value, 120);
  if (docCaseNo && caseFact.courtCaseNo) {
    if (normalizeCaseNo(docCaseNo) !== normalizeCaseNo(caseFact.courtCaseNo)) {
      hasCaseNoMismatch = true;
      caseMismatches.push({
        field: 'courtCaseNo',
        label: '案号',
        expected: caseFact.courtCaseNo,
        detected: docCaseNo,
        sourcePage: resolveOriginalPage(
          rawAnchors.docCaseNo?.page,
          pageNumbers,
        ),
        sourceQuote: cleanText(rawAnchors.docCaseNo?.quote, 80),
      });
    }
  }

  const docDefendant = cleanText(rawAnchors.docDefendant?.value, 200);
  const expectedDefendants = caseFact.defendantNames
    .map((name) => name.trim())
    .filter(Boolean);
  if (docDefendant && expectedDefendants.length > 0) {
    const normDetected = normalizePartyName(docDefendant);
    const matched =
      normDetected.length > 0 &&
      expectedDefendants.some((name) => {
        const normExpected = normalizePartyName(name);
        return (
          normExpected.length > 0 &&
          (normExpected.includes(normDetected) ||
            normDetected.includes(normExpected))
        );
      });
    if (!matched) {
      caseMismatches.push({
        field: 'defendant',
        label: '被告',
        expected: expectedDefendants.join('、'),
        detected: docDefendant,
        sourcePage: resolveOriginalPage(
          rawAnchors.docDefendant?.page,
          pageNumbers,
        ),
        sourceQuote: cleanText(rawAnchors.docDefendant?.quote, 80),
      });
    }
  }

  return { caseMismatches, hasCaseNoMismatch };
}

function buildDefaultUserPrompt(
  sceneDesc: string,
  pageNumbers: readonly number[],
): string {
  return `共上传 ${pageNumbers.length} 张图片（对应原始页码：${pageNumbers.join(', ')}），请提取${sceneDesc}信息并输出 JSON（page 请填写 1～${pageNumbers.length}）。`;
}

export function parseAndValidateHearingSummons(
  rawJsonText: string,
  pageNumbers: readonly number[],
  caseFact: CaseAnchorFact,
): CaseAiExtractionParseResult | null {
  const parsed = parseJsonObject(rawJsonText);
  if (!parsed) return null;

  const rawFields = parsed.fields ?? {};
  const rawAnchors = parsed.caseAnchors ?? {};
  const warnings: string[] = [];

  const rawHearingAt = rawFields.hearingAt ?? {};
  const parsedDate = normalizeDateAndTimeNote(rawHearingAt.value);
  if (parsedDate.invalidRaw) {
    warnings.push('AI 返回的开庭日期格式异常，已忽略，请参考原文核对。');
  }
  const hearingAtDate = parsedDate.date;
  let hearingAtNote = cleanText(rawHearingAt.note, 200);
  if (
    parsedDate.timeHint &&
    (!hearingAtNote || !hearingAtNote.includes(parsedDate.timeHint))
  ) {
    hearingAtNote = joinNotes(
      hearingAtNote,
      `原开庭时段：${parsedDate.timeHint}`,
    );
  }
  if (
    hearingAtDate &&
    caseFact.acceptanceDate &&
    hearingAtDate < caseFact.acceptanceDate
  ) {
    hearingAtNote = joinNotes(
      hearingAtNote,
      `识别日期早于本案立案受理日期（${caseFact.acceptanceDate}），请核对`,
    );
  }

  const rawPlace = rawFields.hearingPlace ?? {};
  const rawJudge = rawFields.judgeName ?? {};

  const fields: AiFieldCandidate[] = [
    {
      key: 'hearingAt',
      label: '开庭日期',
      value: hearingAtDate,
      sourcePage: resolveOriginalPage(rawHearingAt.page, pageNumbers),
      sourceQuote: cleanText(rawHearingAt.quote, 80),
      note: hearingAtNote,
    },
    {
      key: 'hearingPlace',
      label: '开庭地点',
      value: cleanText(rawPlace.value, 500),
      sourcePage: resolveOriginalPage(rawPlace.page, pageNumbers),
      sourceQuote: cleanText(rawPlace.quote, 80),
      note: cleanText(rawPlace.note, 200),
    },
    {
      key: 'judgeName',
      label: '法官姓名',
      value: cleanText(rawJudge.value, 200),
      sourcePage: resolveOriginalPage(rawJudge.page, pageNumbers),
      sourceQuote: cleanText(rawJudge.quote, 80),
      note: cleanText(rawJudge.note, 200),
    },
  ];

  const { caseMismatches, hasCaseNoMismatch } = compareCaseAnchors(
    rawAnchors,
    pageNumbers,
    caseFact,
  );
  if (fields.every((f) => f.value === null)) {
    warnings.push(
      '未能从上传图片中提取到有效的开庭传票信息，请确认图片清晰或手工录入。',
    );
  }

  return { fields, caseMismatches, hasCaseNoMismatch, warnings };
}

function parseAcceptanceNotice(
  rawJsonText: string,
  pageNumbers: readonly number[],
  caseFact: CaseAnchorFact,
): CaseAiExtractionParseResult | null {
  const parsed = parseJsonObject(rawJsonText);
  if (!parsed) return null;

  const rawFields = parsed.fields ?? {};
  const rawAnchors = parsed.caseAnchors ?? {};
  const warnings: string[] = [];

  const rawCaseNo = rawFields.courtCaseNo ?? {};
  const caseNoValue =
    cleanText(rawCaseNo.value, 100)?.replace(/\s+/g, '') ?? null;

  const rawAcceptedAt = rawFields.acceptedAt ?? {};
  const acceptedParsed = normalizeDateAndTimeNote(rawAcceptedAt.value);
  if (acceptedParsed.invalidRaw) {
    warnings.push('AI 返回的立案受理日期格式异常，已忽略，请参考原文核对。');
  }
  let acceptedNote = cleanText(rawAcceptedAt.note, 200);
  if (
    acceptedParsed.date &&
    caseFact.acceptanceMinDate &&
    acceptedParsed.date < caseFact.acceptanceMinDate
  ) {
    acceptedNote = joinNotes(
      acceptedNote,
      `识别日期早于前置阶段日期（${caseFact.acceptanceMinDate}），请核对`,
    );
  }

  const rawPaymentDue = rawFields.paymentDueAt ?? {};
  const dueParsed = normalizeDateAndTimeNote(rawPaymentDue.value);
  if (dueParsed.invalidRaw) {
    warnings.push('AI 返回的缴费截止日期格式异常，已忽略。');
  }

  const rawJudge = rawFields.judgeName ?? {};
  const rawHearingAt = rawFields.hearingAt ?? {};
  const hearingParsed = normalizeDateAndTimeNote(rawHearingAt.value);
  if (hearingParsed.invalidRaw) {
    warnings.push('AI 返回的开庭日期格式异常，已忽略。');
  }
  const hearingNote = joinNotes(
    cleanText(rawHearingAt.note, 200),
    hearingParsed.timeHint ? `原开庭时段：${hearingParsed.timeHint}` : null,
  );
  const rawHearingPlace = rawFields.hearingPlace ?? {};

  const fields: AiFieldCandidate[] = [
    {
      key: 'courtCaseNo',
      label: '法院案号',
      value: caseNoValue,
      sourcePage: resolveOriginalPage(rawCaseNo.page, pageNumbers),
      sourceQuote: cleanText(rawCaseNo.quote, 80),
      note: cleanText(rawCaseNo.note, 200),
    },
    {
      key: 'acceptedAt',
      label: '立案受理日期',
      value: acceptedParsed.date,
      sourcePage: resolveOriginalPage(rawAcceptedAt.page, pageNumbers),
      sourceQuote: cleanText(rawAcceptedAt.quote, 80),
      note: acceptedNote,
    },
    {
      key: 'paymentDueAt',
      label: '缴费截止日期',
      value: dueParsed.date,
      sourcePage: resolveOriginalPage(rawPaymentDue.page, pageNumbers),
      sourceQuote: cleanText(rawPaymentDue.quote, 80),
      note: cleanText(rawPaymentDue.note, 200),
    },
    {
      key: 'judgeName',
      label: '承办法官',
      value: cleanText(rawJudge.value, 200),
      sourcePage: resolveOriginalPage(rawJudge.page, pageNumbers),
      sourceQuote: cleanText(rawJudge.quote, 80),
      note: cleanText(rawJudge.note, 200),
    },
    {
      key: 'hearingAt',
      label: '开庭日期（选填）',
      value: hearingParsed.date,
      sourcePage: resolveOriginalPage(rawHearingAt.page, pageNumbers),
      sourceQuote: cleanText(rawHearingAt.quote, 80),
      note: hearingNote,
    },
    {
      key: 'hearingPlace',
      label: '开庭地点（选填）',
      value: cleanText(rawHearingPlace.value, 500),
      sourcePage: resolveOriginalPage(rawHearingPlace.page, pageNumbers),
      sourceQuote: cleanText(rawHearingPlace.quote, 80),
      note: cleanText(rawHearingPlace.note, 200),
    },
  ];

  const { caseMismatches, hasCaseNoMismatch } = compareCaseAnchors(
    rawAnchors,
    pageNumbers,
    caseFact,
  );
  if (fields.every((f) => f.value === null)) {
    warnings.push(
      '未能从上传图片中提取到有效的立案受理通知书字段，请确认图片清晰或手工录入。',
    );
  }

  return { fields, caseMismatches, hasCaseNoMismatch, warnings };
}

function parsePaymentReceipt(
  rawJsonText: string,
  pageNumbers: readonly number[],
  caseFact: CaseAnchorFact,
): CaseAiExtractionParseResult | null {
  const parsed = parseJsonObject(rawJsonText);
  if (!parsed) return null;

  if (
    typeof parsed.transactionCount === 'number' &&
    Number.isFinite(parsed.transactionCount) &&
    parsed.transactionCount > 1
  ) {
    return {
      fields: [],
      caseMismatches: [],
      hasCaseNoMismatch: false,
      warnings: [],
      multiTransactionRejected: true,
    };
  }

  const rawFields = parsed.fields ?? {};
  const rawAnchors = parsed.caseAnchors ?? {};
  const warnings: string[] = [];

  const rawDate = rawFields.paymentDate ?? {};
  const dateParsed = normalizeDateAndTimeNote(rawDate.value);
  if (dateParsed.invalidRaw) {
    warnings.push('AI 返回的交易日期格式异常，已忽略，请参考原文核对。');
  }

  const rawAmount = rawFields.amount ?? {};
  const amountParsed = normalizeMoneyValue(rawAmount.value);
  if (amountParsed.invalidRaw) {
    warnings.push('AI 返回的回款金额格式异常，已忽略，请手工核对。');
  }
  let amountValue = amountParsed.amount;
  let amountNote = cleanText(rawAmount.note, 200);
  if (amountValue === '0.00') {
    amountValue = null;
    amountNote = joinNotes(amountNote, '金额不能为 0，请核对凭证');
  }

  const rawPayer = rawFields.payer ?? {};
  const rawPayee = rawFields.payee ?? {};

  const fields: AiFieldCandidate[] = [
    {
      key: 'paymentDate',
      label: '付款/交易日期',
      value: dateParsed.date,
      sourcePage: resolveOriginalPage(rawDate.page, pageNumbers),
      sourceQuote: cleanText(rawDate.quote, 80),
      note: cleanText(rawDate.note, 200),
    },
    {
      key: 'amount',
      label: '回款金额（元）',
      value: amountValue,
      sourcePage: resolveOriginalPage(rawAmount.page, pageNumbers),
      sourceQuote: cleanText(rawAmount.quote, 80),
      note: amountNote,
    },
    {
      key: 'payer',
      label: '付款人',
      value: cleanText(rawPayer.value, 200),
      sourcePage: resolveOriginalPage(rawPayer.page, pageNumbers),
      sourceQuote: cleanText(rawPayer.quote, 80),
      note: cleanText(rawPayer.note, 200),
    },
    {
      key: 'payee',
      label: '收款人',
      value: cleanText(rawPayee.value, 200),
      sourcePage: resolveOriginalPage(rawPayee.page, pageNumbers),
      sourceQuote: cleanText(rawPayee.quote, 80),
      note: cleanText(rawPayee.note, 200),
    },
  ];

  const { caseMismatches, hasCaseNoMismatch } = compareCaseAnchors(
    rawAnchors,
    pageNumbers,
    caseFact,
  );
  if (fields.every((f) => f.value === null)) {
    warnings.push(
      '未能从上传图片中提取到有效的单笔回款凭证信息，请确认图片清晰或手工录入。',
    );
  }

  return { fields, caseMismatches, hasCaseNoMismatch, warnings };
}

function parseJudgmentDocument(
  rawJsonText: string,
  pageNumbers: readonly number[],
  caseFact: CaseAnchorFact,
): CaseAiExtractionParseResult | null {
  const parsed = parseJsonObject(rawJsonText);
  if (!parsed) return null;

  const rawFields = parsed.fields ?? {};
  const rawAnchors = parsed.caseAnchors ?? {};
  const warnings: string[] = [];

  const rawJudgmentAmt = rawFields.judgmentAmount ?? {};
  const judgmentAmtParsed = normalizeMoneyValue(rawJudgmentAmt.value);
  if (judgmentAmtParsed.invalidRaw) {
    warnings.push('AI 返回的判决金额格式异常，已忽略，请参考主文核对。');
  }

  const rawPaidFee = rawFields.paidLitigationFee ?? {};
  const paidFeeParsed = normalizeMoneyValue(rawPaidFee.value);
  if (paidFeeParsed.invalidRaw) {
    warnings.push('AI 返回的预缴诉讼费格式异常，已忽略。');
  }

  const rawCourtRefund = rawFields.courtRefundAmount ?? {};
  const courtRefundParsed = normalizeMoneyValue(rawCourtRefund.value);
  if (courtRefundParsed.invalidRaw) {
    warnings.push('AI 返回的法院退费金额格式异常，已忽略。');
  }

  const rawDefendantRefund = rawFields.defendantRefundAmount ?? {};
  const defendantRefundParsed = normalizeMoneyValue(rawDefendantRefund.value);
  if (defendantRefundParsed.invalidRaw) {
    warnings.push('AI 返回的被告负担诉讼费金额格式异常，已忽略。');
  }

  const rawDocDate = rawFields.judgmentDocumentDate ?? {};
  const docDateParsed = normalizeDateAndTimeNote(rawDocDate.value);

  const fields: AiFieldCandidate[] = [
    {
      key: 'judgmentAmount',
      label: '判决金额（元）',
      value: judgmentAmtParsed.amount,
      sourcePage: resolveOriginalPage(rawJudgmentAmt.page, pageNumbers),
      sourceQuote: cleanText(rawJudgmentAmt.quote, 80),
      note: cleanText(rawJudgmentAmt.note, 200),
    },
    {
      key: 'paidLitigationFee',
      label: '实缴诉讼费（元）',
      value: paidFeeParsed.amount,
      sourcePage: resolveOriginalPage(rawPaidFee.page, pageNumbers),
      sourceQuote: cleanText(rawPaidFee.quote, 80),
      note: cleanText(rawPaidFee.note, 200),
    },
    {
      key: 'courtRefundAmount',
      label: '法院应退诉讼费（元）',
      value: courtRefundParsed.amount,
      sourcePage: resolveOriginalPage(rawCourtRefund.page, pageNumbers),
      sourceQuote: cleanText(rawCourtRefund.quote, 80),
      note: cleanText(rawCourtRefund.note, 200),
    },
    {
      key: 'defendantRefundAmount',
      label: '被告负担诉讼费（元）',
      value: defendantRefundParsed.amount,
      sourcePage: resolveOriginalPage(rawDefendantRefund.page, pageNumbers),
      sourceQuote: cleanText(rawDefendantRefund.quote, 80),
      note: cleanText(rawDefendantRefund.note, 200),
    },
    {
      key: 'judgmentDocumentDate',
      label: '文书落款日期（仅参考）',
      value: docDateParsed.date,
      sourcePage: resolveOriginalPage(rawDocDate.page, pageNumbers),
      sourceQuote: cleanText(rawDocDate.quote, 80),
      note: joinNotes(
        cleanText(rawDocDate.note, 160),
        '落款日不等于「收到判决日期」，请按实际收件日手工填写',
      ),
      readonlyReference: true,
    },
  ];

  const { caseMismatches, hasCaseNoMismatch } = compareCaseAnchors(
    rawAnchors,
    pageNumbers,
    caseFact,
  );
  if (fields.every((f) => f.value === null)) {
    warnings.push(
      '未能从上传图片中提取到有效的判决书/调解书信息，请确认图片清晰或手工录入。',
    );
  }

  return { fields, caseMismatches, hasCaseNoMismatch, warnings };
}

const SCENE_SPECS: Record<CaseAiSceneKey, CaseAiSceneSpec> = {
  CASE_HEARING_SUMMONS: {
    systemPrompt: HEARING_SUMMONS_PROMPT,
    maxTokens: 500,
    buildUserPrompt: (pages) => buildDefaultUserPrompt('开庭传票关键', pages),
    parse: parseAndValidateHearingSummons,
  },
  CASE_ACCEPTANCE_NOTICE: {
    systemPrompt: ACCEPTANCE_NOTICE_PROMPT,
    maxTokens: 650,
    buildUserPrompt: (pages) =>
      buildDefaultUserPrompt('立案受理通知书关键', pages),
    parse: parseAcceptanceNotice,
  },
  CASE_PAYMENT_RECEIPT: {
    systemPrompt: PAYMENT_RECEIPT_PROMPT,
    maxTokens: 550,
    buildUserPrompt: (pages) =>
      buildDefaultUserPrompt('单笔回款凭证关键', pages),
    parse: parsePaymentReceipt,
  },
  CASE_JUDGMENT_DOCUMENT: {
    systemPrompt: JUDGMENT_DOCUMENT_PROMPT,
    maxTokens: 750,
    buildUserPrompt: (pages) =>
      buildDefaultUserPrompt('判决书/调解书核心裁判与费用', pages),
    parse: parseJudgmentDocument,
  },
};

export function isCaseAiSceneKey(value: string): value is CaseAiSceneKey {
  return (SUPPORTED_CASE_AI_SCENES as readonly string[]).includes(value);
}

export function getCaseAiSceneSpec(scene: CaseAiSceneKey): CaseAiSceneSpec {
  return SCENE_SPECS[scene];
}
