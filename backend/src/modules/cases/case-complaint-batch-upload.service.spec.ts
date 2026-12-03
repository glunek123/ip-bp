import { zipSync } from 'fflate';
import { Readable } from 'node:stream';
import { ActorContext } from '../../access-control/actor-context';
import { CaseComplaintBatchUploadService } from './case-complaint-batch-upload.service';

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

describe('CaseComplaintBatchUploadService', () => {
  const actor: ActorContext = {
    userId: '11111111-1111-4111-8111-111111111111',
    departmentId: '22222222-2222-4222-8222-222222222222',
    authorizationRevision: 1,
  };
  const caseId1 = '33333333-3333-4333-8333-333333333333';
  const caseId2 = '44444444-4444-4444-8444-444444444444';

  function createService() {
    const database = {
      userAccount: {
        findUnique: jest.fn().mockResolvedValue({
          accountType: 'INTERNAL',
          active: true,
        }),
      },
      case: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: caseId1,
            businessNo: 'CA-20261201-0001',
            version: 2,
            departmentId: actor.departmentId,
            responsibleUserId: actor.userId,
            responsibleMembership: { teamId: null },
            customer: { name: '上海原告客户' },
            rightsHolder: { name: '上海原告权利人' },
            routineProfile: { shopName: '星光玩具店' },
            sourceLead: null,
            externalEntry: null,
            defendants: [{ name: '王五' }],
          },
          {
            id: caseId2,
            businessNo: 'CA-20261201-0002',
            version: 3,
            departmentId: actor.departmentId,
            responsibleUserId: actor.userId,
            responsibleMembership: { teamId: null },
            customer: { name: '北京原告客户' },
            rightsHolder: { name: '北京原告权利人' },
            routineProfile: null,
            sourceLead: { shopName: '晨曦数码店' },
            externalEntry: null,
            defendants: [{ name: '赵六' }],
          },
        ]),
      },
    };
    const access = {
      canAuthorizeCase: jest.fn().mockResolvedValue(true),
    };
    const materials = {
      createUploadDraft: jest
        .fn()
        .mockImplementation(async (_actor, input) => ({
          id: `draft-${input.originalFilename}`,
        })),
      finalizeUpload: jest
        .fn()
        .mockImplementation(async (_actor, draftId, stream) => {
          expect(stream).toBeInstanceOf(Readable);
          return {
            materialId: `mat-${draftId}`,
            contentVersionId: `ver-${draftId}`,
          };
        }),
    };
    const caseComplaint = {
      submit: jest.fn(),
    };

    const service = new CaseComplaintBatchUploadService(
      database as never,
      access as never,
      materials as never,
      caseComplaint as never,
    );
    return { service, database, access, materials, caseComplaint };
  }

  it('parses zip files and auto-matches candidates by defendant, shop, and plaintiff', async () => {
    const { service } = createService();
    const zip = Buffer.from(
      zipSync({
        '王五诉状.docx': buildDocxBuffer([
          '原告：上海原告权利人',
          '被告：王五',
          '涉案店铺：星光玩具店',
        ]),
        '附图.png': PNG_HEADER,
      }),
    );

    const parsed = await service.parse(actor, zip);
    expect(parsed.candidates).toHaveLength(2);
    expect(parsed.files).toHaveLength(2);
    const docxFile = parsed.files.find((f) => f.filename === '王五诉状.docx');
    const pngFile = parsed.files.find((f) => f.filename === '附图.png');
    expect(docxFile?.matchedCaseId).toBe(caseId1);
    expect(docxFile?.matchedFields).toEqual(['被告', '店铺名', '原告']);
    expect(pngFile?.matchedCaseId).toBeNull();
  });

  it('commits materials and submits complaints per case while isolating per-case failures', async () => {
    const { service, materials, caseComplaint } = createService();
    caseComplaint.submit
      .mockResolvedValueOnce({
        id: caseId1,
        stage: 'WAITING_COMPLAINT_CONFIRMATION',
        version: 3,
      })
      .mockRejectedValueOnce(new Error('版本号冲突'));

    const zip = Buffer.from(
      zipSync({
        '王五诉状.docx': buildDocxBuffer(['被告：王五']),
        '赵六诉状.png': PNG_HEADER,
      }),
    );

    const committed = await service.commit(actor, zip, {
      items: [
        {
          caseId: caseId1,
          expectedVersion: 2,
          submittedOn: '2026-12-02',
          amountState: 'KNOWN',
          amount: '5.5',
          pendingReason: null,
          filePaths: ['王五诉状.docx'],
        },
        {
          caseId: caseId2,
          expectedVersion: 3,
          submittedOn: '2026-12-02',
          amountState: 'PENDING',
          amount: null,
          pendingReason: null,
          filePaths: ['赵六诉状.png'],
        },
      ],
    });

    expect(materials.createUploadDraft).toHaveBeenCalledTimes(2);
    expect(materials.finalizeUpload).toHaveBeenCalledTimes(2);
    expect(committed.results).toEqual([
      {
        caseId: caseId1,
        businessNo: 'CA-20261201-0001',
        ok: true,
        version: 3,
      },
      {
        caseId: caseId2,
        businessNo: 'CA-20261201-0002',
        ok: false,
        error: '版本号冲突',
      },
    ]);
  });
});
