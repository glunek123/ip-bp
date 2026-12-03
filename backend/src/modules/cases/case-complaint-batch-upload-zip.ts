import { BadRequestException } from '@nestjs/common';
import * as CFB from 'cfb';
import { unzipSync } from 'fflate';
import { createRequire } from 'node:module';
import path from 'node:path';
import { BlobValidationError, detectMimeType } from '../materials';

const MAX_ZIP_BYTES = 50 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 500;
const MAX_VALID_FILES = 100;
const MAX_SINGLE_FILE_BYTES = 50 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 150 * 1024 * 1024;

type XmlTag = {
  local: string;
  uri: string;
};
interface XmlParser {
  on(event: 'doctype', handler: () => void): void;
  on(event: 'opentag', handler: (tag: XmlTag) => void): void;
  on(event: 'text', handler: (text: string) => void): void;
  on(event: 'closetag', handler: (tag: XmlTag) => void): void;
  write(source: string): XmlParser;
  close(): void;
}
const saxesPackage: unknown = createRequire(__filename)('saxes');
const SaxesParser = (
  saxesPackage as { SaxesParser: new (options: { xmlns: true }) => XmlParser }
).SaxesParser;

const EXTENSION_MIME_MAP: Readonly<Record<string, string>> = {
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

export type ExtractedComplaintFile = {
  pathInZip: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  data: Buffer;
};

export type SkippedComplaintFile = {
  pathInZip: string;
  filename: string;
  reason: string;
};

export type ComplaintZipExtractionResult = {
  files: ExtractedComplaintFile[];
  skippedFiles: SkippedComplaintFile[];
};

export type ComplaintMatchCandidate = {
  id: string;
  businessNo: string;
  version: number;
  plaintiffName: string | null;
  customerName: string | null;
  defendantNames: string[];
  shopName: string | null;
};

export type ComplaintFileMatchResult = {
  matchedCaseId: string | null;
  matchedFields: string[];
  extractedPreview: string;
};

const invalidZip = (message = 'ZIP 压缩包无效或包含不安全路径') =>
  new BadRequestException({ code: 'INVALID_ZIP', message });

function assertSafeCentralDirectory(bytes: Buffer): void {
  if (bytes.length < 22 || bytes.length > MAX_ZIP_BYTES) {
    throw invalidZip('压缩包大小无效或超过 50MB 限制');
  }
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (
    end < 0 ||
    bytes.readUInt16LE(end + 4) !== 0 ||
    bytes.readUInt16LE(end + 6) !== 0
  ) {
    throw invalidZip();
  }
  const count = bytes.readUInt16LE(end + 10);
  const directorySize = bytes.readUInt32LE(end + 12);
  let offset = bytes.readUInt32LE(end + 16);
  if (
    count < 1 ||
    count > MAX_ZIP_ENTRIES ||
    directorySize === 0xffffffff ||
    offset + directorySize !== end
  ) {
    throw invalidZip();
  }
  let totalUncompressed = 0;
  for (let n = 0; n < count; n += 1) {
    if (offset + 46 > end || bytes.readUInt32LE(offset) !== 0x02014b50) {
      throw invalidZip();
    }
    const flags = bytes.readUInt16LE(offset + 8);
    const method = bytes.readUInt16LE(offset + 10);
    const compressed = bytes.readUInt32LE(offset + 20);
    const expanded = bytes.readUInt32LE(offset + 24);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const extraLength = bytes.readUInt16LE(offset + 30);
    const commentLength = bytes.readUInt16LE(offset + 32);
    const external = bytes.readUInt32LE(offset + 38);
    const next = offset + 46 + nameLength + extraLength + commentLength;
    if (
      next > end ||
      flags & 1 ||
      ![0, 8].includes(method) ||
      compressed === 0xffffffff ||
      expanded === 0xffffffff
    ) {
      throw invalidZip();
    }
    const rawName = bytes
      .subarray(offset + 46, offset + 46 + nameLength)
      .toString('utf8');
    if (
      !rawName ||
      rawName.startsWith('/') ||
      rawName.includes('\0') ||
      rawName
        .replace(/\\/g, '/')
        .split('/')
        .some((part) => part === '..') ||
      ((external >>> 16) & 0xf000) === 0xa000
    ) {
      throw invalidZip();
    }
    if (!rawName.endsWith('/')) {
      if (expanded > MAX_SINGLE_FILE_BYTES) {
        throw invalidZip('压缩包内单个文件超过 50MB 限制');
      }
      totalUncompressed += expanded;
      if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
        throw invalidZip('压缩包解压总大小超过 150MB 限制');
      }
    }
    offset = next;
  }
  if (offset !== end) throw invalidZip();
}

function normalizeZipPath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\/+/u, '');
}

function isIgnorableSystemEntry(
  normalizedPath: string,
  filename: string,
): boolean {
  const parts = normalizedPath.split('/').filter(Boolean);
  if (parts.length === 0) return true;
  if (parts.some((part) => part === '__MACOSX')) return true;
  if (filename.startsWith('.')) return true;
  return false;
}

export function extractComplaintZip(
  zipBuffer: Buffer,
): ComplaintZipExtractionResult {
  if (!Buffer.isBuffer(zipBuffer)) throw invalidZip();
  assertSafeCentralDirectory(zipBuffer);
  let extracted: Record<string, Uint8Array>;
  try {
    extracted = unzipSync(new Uint8Array(zipBuffer));
  } catch {
    throw invalidZip('无法解压该 ZIP 压缩包，请确认压缩包未加密且未损坏');
  }

  const files: ExtractedComplaintFile[] = [];
  const skippedFiles: SkippedComplaintFile[] = [];
  let actualTotal = 0;

  const entries = Object.entries(extracted).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  for (const [rawPath, content] of entries) {
    if (rawPath.endsWith('/')) continue;
    const pathInZip = normalizeZipPath(rawPath);
    const filename = path.posix.basename(pathInZip);
    if (isIgnorableSystemEntry(pathInZip, filename)) continue;
    if (filename.length === 0 || filename.length > 255) {
      skippedFiles.push({
        pathInZip,
        filename: filename || pathInZip,
        reason: '文件名长度不合法',
      });
      continue;
    }

    const data = Buffer.from(content);
    actualTotal += data.length;
    if (
      data.length > MAX_SINGLE_FILE_BYTES ||
      actualTotal > MAX_TOTAL_UNCOMPRESSED_BYTES
    ) {
      throw invalidZip('压缩包解压大小超出安全限制');
    }
    if (data.length === 0) {
      skippedFiles.push({ pathInZip, filename, reason: '文件内容为空' });
      continue;
    }

    const ext = path.posix.extname(filename).toLowerCase();
    const expectedMime = EXTENSION_MIME_MAP[ext];
    if (!expectedMime) {
      skippedFiles.push({
        pathInZip,
        filename,
        reason: '不支持的文件格式（仅支持 DOCX、DOC、PDF、JPG、PNG）',
      });
      continue;
    }

    let detectedMime: string;
    try {
      detectedMime = detectMimeType(data.subarray(0, 12), data);
    } catch (error) {
      if (error instanceof BlobValidationError) {
        skippedFiles.push({
          pathInZip,
          filename,
          reason: '文件内容与扩展名不符或已损坏',
        });
        continue;
      }
      throw error;
    }
    if (detectedMime !== expectedMime) {
      skippedFiles.push({
        pathInZip,
        filename,
        reason: '文件真实格式与扩展名不一致',
      });
      continue;
    }

    files.push({
      pathInZip,
      filename,
      mimeType: detectedMime,
      sizeBytes: data.length,
      data,
    });
    if (files.length > MAX_VALID_FILES) {
      throw invalidZip(`单次最多解析 ${MAX_VALID_FILES} 个有效诉状文件`);
    }
  }

  return { files, skippedFiles };
}

function extractTextFromWordXml(xml: string): string {
  if (!xml) return '';
  const chunks: string[] = [];
  let inTextNode = false;
  let aborted = false;
  const parser = new SaxesParser({ xmlns: true });
  parser.on('doctype', () => {
    aborted = true;
  });
  parser.on('opentag', (tag) => {
    if (aborted) return;
    if (tag.local === 't') inTextNode = true;
    else if (tag.local === 'tab') chunks.push(' ');
    else if (tag.local === 'br') chunks.push('\n');
  });
  parser.on('text', (text) => {
    if (!aborted && inTextNode && text) chunks.push(text);
  });
  parser.on('closetag', (tag) => {
    if (aborted) return;
    if (tag.local === 't') inTextNode = false;
    else if (tag.local === 'p' || tag.local === 'tr') chunks.push('\n');
  });
  try {
    parser.write(xml).close();
  } catch {
    return '';
  }
  return aborted ? '' : chunks.join('');
}

function extractTextFromDocx(data: Buffer): string {
  try {
    const parts = unzipSync(new Uint8Array(data));
    const xmlNames = Object.keys(parts)
      .filter(
        (name) =>
          name === 'word/document.xml' || /^word\/header\d+\.xml$/u.test(name),
      )
      .sort();
    const sections: string[] = [];
    for (const name of xmlNames) {
      const part = parts[name];
      if (!part || part.length > 5 * 1024 * 1024) continue;
      const text = extractTextFromWordXml(Buffer.from(part).toString('utf8'));
      if (text.trim()) sections.push(text.trim());
    }
    return sections.join('\n');
  } catch {
    return '';
  }
}

function extractTextFromLegacyDoc(data: Buffer): string {
  try {
    const compound = CFB.read(data, { type: 'buffer', WTF: false });
    const entry = CFB.find(compound, 'WordDocument');
    if (!entry?.content) return '';
    const stream = Buffer.from(entry.content);
    const utf16Text = stream.toString('utf16le');
    const cjkSegments =
      utf16Text.match(/[\u4e00-\u9fffA-Za-z0-9()（）\-_.,：:、\s]{3,}/gu) ?? [];
    const asciiSegments =
      stream.toString('latin1').match(/[A-Za-z0-9\-_]{4,}/gu) ?? [];
    return [...cjkSegments, ...asciiSegments]
      .join(' ')
      .replace(/\s+/gu, ' ')
      .trim()
      .slice(0, 20000);
  } catch {
    return '';
  }
}

export function extractComplaintText(
  mimeType: string,
  data: Buffer,
): { text: string; preview: string } {
  let raw = '';
  if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    raw = extractTextFromDocx(data);
  } else if (mimeType === 'application/msword') {
    raw = extractTextFromLegacyDoc(data);
  }
  const normalizedWhitespace = raw.replace(/\s+/gu, ' ').trim();
  const preview =
    normalizedWhitespace.length > 160
      ? `${normalizedWhitespace.slice(0, 160)}...`
      : normalizedWhitespace;
  return { text: raw, preview };
}

function normalizeMatchText(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_.,，。、：:；;()（）[\]【】"'“”‘’/\\]+/gu, '');
}

function isMeaningfulToken(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const normalized = normalizeMatchText(raw);
  if (normalized.length < 2) return null;
  if (['未登记', '未知', '无', '待确认', '暂无'].includes(normalized)) {
    return null;
  }
  return normalized;
}

export function matchComplaintFileToCase(
  extractedText: string,
  filename: string,
  candidates: readonly ComplaintMatchCandidate[],
): ComplaintFileMatchResult {
  const preview = extractedText.replace(/\s+/gu, ' ').trim();
  const compactPreview =
    preview.length > 160 ? `${preview.slice(0, 160)}...` : preview;
  const haystack = normalizeMatchText(`${filename}\n${extractedText}`);
  if (!haystack || candidates.length === 0) {
    return {
      matchedCaseId: null,
      matchedFields: [],
      extractedPreview: compactPreview,
    };
  }

  type Scored = {
    caseId: string;
    score: number;
    matchedFields: string[];
  };
  const scored: Scored[] = [];

  for (const candidate of candidates) {
    let score = 0;
    const matchedFields: string[] = [];

    const businessToken = isMeaningfulToken(candidate.businessNo);
    if (businessToken && haystack.includes(businessToken)) {
      score += 6;
      matchedFields.push('案件编号');
    }

    let matchedDefendants = 0;
    for (const defendant of candidate.defendantNames) {
      const token = isMeaningfulToken(defendant);
      if (token && haystack.includes(token)) {
        matchedDefendants += 1;
      }
    }
    if (matchedDefendants > 0) {
      score += 5 + Math.min(2, matchedDefendants - 1);
      matchedFields.push('被告');
    }

    const shopToken = isMeaningfulToken(candidate.shopName);
    if (shopToken && haystack.includes(shopToken)) {
      score += 4;
      matchedFields.push('店铺名');
    }

    const plaintiffTokens = [
      isMeaningfulToken(candidate.plaintiffName),
      isMeaningfulToken(candidate.customerName),
    ].filter((token): token is string => token !== null);
    if (plaintiffTokens.some((token) => haystack.includes(token))) {
      score += 3;
      matchedFields.push('原告');
    }

    if (score > 0) {
      scored.push({ caseId: candidate.id, score, matchedFields });
    }
  }

  if (scored.length === 0) {
    return {
      matchedCaseId: null,
      matchedFields: [],
      extractedPreview: compactPreview,
    };
  }

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0]!;
  const second = scored[1];
  const isUniqueTop = !second || best.score > second.score;
  const meetsConfidence =
    best.matchedFields.length >= 2 ||
    best.matchedFields.includes('案件编号') ||
    best.matchedFields.includes('被告');

  return {
    matchedCaseId: isUniqueTop && meetsConfidence ? best.caseId : null,
    matchedFields: isUniqueTop ? best.matchedFields : [],
    extractedPreview: compactPreview,
  };
}
