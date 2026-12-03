import { zipSync } from 'fflate';
import {
  extractComplaintText,
  extractComplaintZip,
  matchComplaintFileToCase,
  type ComplaintMatchCandidate,
} from './case-complaint-batch-upload-zip';

function buildDocxBuffer(paragraphs: string[]): Buffer {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
  const body = paragraphs
    .map((line) => `<w:p><w:r><w:t>${line}</w:t></w:r></w:p>`)
    .join('');
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${body}</w:body>
</w:document>`;
  return Buffer.from(
    zipSync({
      '[Content_Types].xml': Buffer.from(contentTypes, 'utf8'),
      '_rels/.rels': Buffer.from(rels, 'utf8'),
      'word/document.xml': Buffer.from(documentXml, 'utf8'),
    }),
  );
}

const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe('case-complaint-batch-upload-zip', () => {
  const candidates: ComplaintMatchCandidate[] = [
    {
      id: 'case-1',
      businessNo: 'CA-20261201-0001',
      version: 2,
      plaintiffName: '杭州泡泡玛特贸易有限公司',
      customerName: '泡泡玛特客户',
      defendantNames: ['张三'],
      shopName: '快乐潮玩专营店',
    },
    {
      id: 'case-2',
      businessNo: 'CA-20261201-0002',
      version: 1,
      plaintiffName: '杭州泡泡玛特贸易有限公司',
      customerName: '泡泡玛特客户',
      defendantNames: ['李四'],
      shopName: '星辰百货店',
    },
  ];

  it('extracts docx and image files while skipping __MACOSX and unsupported formats', () => {
    const docx = buildDocxBuffer([
      '民事起诉状',
      '原告：杭州泡泡玛特贸易有限公司',
      '被告：张三（经营店铺：快乐潮玩专营店）',
    ]);
    const zip = Buffer.from(
      zipSync({
        '诉状一.docx': docx,
        '证据图片.png': PNG_HEADER,
        '__MACOSX/._诉状一.docx': Buffer.from('garbage'),
        '说明.txt': Buffer.from('plain text'),
      }),
    );

    const extracted = extractComplaintZip(zip);
    expect(extracted.files.map((item) => item.filename)).toEqual([
      '诉状一.docx',
      '证据图片.png',
    ]);
    expect(extracted.skippedFiles).toEqual([
      {
        pathInZip: '说明.txt',
        filename: '说明.txt',
        reason: '不支持的文件格式（仅支持 DOCX、DOC、PDF、JPG、PNG）',
      },
    ]);

    const docxText = extractComplaintText(
      extracted.files[0]!.mimeType,
      extracted.files[0]!.data,
    );
    const match = matchComplaintFileToCase(
      docxText.text,
      extracted.files[0]!.filename,
      candidates,
    );
    expect(match.matchedCaseId).toBe('case-1');
    expect(match.matchedFields).toEqual(['被告', '店铺名', '原告']);
  });

  it('leaves unmatched images or ambiguous files unassigned for manual assignment', () => {
    const imgMatch = matchComplaintFileToCase('', 'img_001.png', candidates);
    expect(imgMatch.matchedCaseId).toBeNull();
    expect(imgMatch.matchedFields).toEqual([]);

    // 仅提到共同原告名称时存在多个同分候选，应交由人工归案
    const plaintiffOnlyMatch = matchComplaintFileToCase(
      '原告：杭州泡泡玛特贸易有限公司诉某店侵权纠纷',
      '通用模板.docx',
      candidates,
    );
    expect(plaintiffOnlyMatch.matchedCaseId).toBeNull();
  });

  it('rejects zip path traversal entries', () => {
    const zip = Buffer.from(
      zipSync({
        '../evil.png': PNG_HEADER,
      }),
    );
    expect(() => extractComplaintZip(zip)).toThrow();
  });
});
