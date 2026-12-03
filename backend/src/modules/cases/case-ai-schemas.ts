import type { AiCaseMismatch, AiFieldCandidate } from '../../ai';

export type CaseAiSceneKey = 'CASE_HEARING_SUMMONS';

export const SUPPORTED_CASE_AI_SCENES: readonly CaseAiSceneKey[] = [
  'CASE_HEARING_SUMMONS',
];

export type CaseAnchorFact = Readonly<{
  courtCaseNo: string | null;
  courtName: string | null;
  plaintiffNames: readonly string[];
  defendantNames: readonly string[];
  acceptanceDate: string | null;
}>;

export type CaseAiExtractionParseResult = Readonly<{
  fields: AiFieldCandidate[];
  caseMismatches: AiCaseMismatch[];
  hasCaseNoMismatch: boolean;
  warnings: string[];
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

type RawSummonsPayload = {
  caseAnchors?: Record<string, RawAnchorEntry | undefined>;
  fields?: Record<string, RawFieldEntry | undefined>;
};

export const HEARING_SUMMONS_SYSTEM_PROMPT = [
  '你是一个中国知识产权及民商事案件文书结构化信息提取助手。',
  '请严格根据用户提供的法院开庭传票（或法院开庭通知）图片内容提取字段，严禁臆测、补全或编造图片中看不清或不存在的信息。',
  '规则：',
  '1. 所有字段若未在图片中明确出现或字迹完全无法辨认，value 必须返回 null。',
  '2. hearingAt（开庭日期）：必须取实际开庭日期（切勿误取传票落款/签发日期或送达日期）。若包含具体时段（如“2026年12月10日 上午9时30分”），value 统一输出标准公历 "YYYY-MM-DD"，并在 note 中简要写明原开庭时段（如“原开庭时间：09:30”）。',
  '3. hearingPlace（开庭地点）：提取法院名称与具体法庭/审判庭/线上庭审房间信息。',
  '4. judgeName（法官姓名）：仅提取明确标注为承办法官/审判员/主审法官的姓名；书记员姓名不要填入 judgeName。',
  '5. caseAnchors（用于核对是否传错案件）：如实提取文书上的案号(docCaseNo)、法院名称(docCourtName)、原告(docPlaintiff)、被告(docDefendant)。',
  '6. page 必须是上传图片从 1 开始的序号整数；quote 必须是该字段在图片中的原文简短摘录（不超过 80 字）。',
  '7. 仅输出合法 JSON，结构如下：',
  '{',
  '  "caseAnchors": {',
  '    "docCaseNo": { "value": string | null, "page": number | null, "quote": string | null },',
  '    "docCourtName": { "value": string | null, "page": number | null, "quote": string | null },',
  '    "docPlaintiff": { "value": string | null, "page": number | null, "quote": string | null },',
  '    "docDefendant": { "value": string | null, "page": number | null, "quote": string | null }',
  '  },',
  '  "fields": {',
  '    "hearingAt": { "value": string | null, "page": number | null, "quote": string | null, "note": string | null },',
  '    "hearingPlace": { "value": string | null, "page": number | null, "quote": string | null, "note": string | null },',
  '    "judgeName": { "value": string | null, "page": number | null, "quote": string | null, "note": string | null }',
  '  }',
  '}',
].join('\n');

export function buildHearingSummonsUserPrompt(
  pageNumbers: readonly number[],
): string {
  return `以下按顺序共上传 ${pageNumbers.length} 张图片（对应原始页码：${pageNumbers.join(', ')}）。请提取开庭传票关键信息并按要求的 JSON 格式输出（page 字段请填写 1 到 ${pageNumbers.length} 的图片序号）。`;
}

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

export function parseAndValidateHearingSummons(
  rawJsonText: string,
  pageNumbers: readonly number[],
  caseFact: CaseAnchorFact,
): CaseAiExtractionParseResult | null {
  let parsed: RawSummonsPayload;
  try {
    const unknownValue: unknown = JSON.parse(rawJsonText);
    if (
      !unknownValue ||
      typeof unknownValue !== 'object' ||
      Array.isArray(unknownValue)
    ) {
      return null;
    }
    parsed = unknownValue as RawSummonsPayload;
  } catch {
    return null;
  }

  const rawFields = parsed.fields ?? {};
  const rawAnchors = parsed.caseAnchors ?? {};
  const warnings: string[] = [];

  // 1. hearingAt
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

  // 2. hearingPlace & judgeName
  const rawPlace = rawFields.hearingPlace ?? {};
  const hearingPlaceValue = cleanText(rawPlace.value, 500);
  const rawJudge = rawFields.judgeName ?? {};
  const judgeNameValue = cleanText(rawJudge.value, 200);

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
      value: hearingPlaceValue,
      sourcePage: resolveOriginalPage(rawPlace.page, pageNumbers),
      sourceQuote: cleanText(rawPlace.quote, 80),
      note: cleanText(rawPlace.note, 200),
    },
    {
      key: 'judgeName',
      label: '法官姓名',
      value: judgeNameValue,
      sourcePage: resolveOriginalPage(rawJudge.page, pageNumbers),
      sourceQuote: cleanText(rawJudge.quote, 80),
      note: cleanText(rawJudge.note, 200),
    },
  ];

  // 3. 关联案件锚点冲突比对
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

  const hasAnyRecognizedField =
    fields.some((f) => f.value !== null) ||
    docCaseNo !== null ||
    docDefendant !== null;
  if (!hasAnyRecognizedField) {
    warnings.push(
      '未能从上传图片中提取到有效的开庭传票信息，请确认图片清晰或手工录入。',
    );
  }

  return {
    fields,
    caseMismatches,
    hasCaseNoMismatch,
    warnings,
  };
}
