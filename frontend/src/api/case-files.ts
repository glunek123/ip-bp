import { ApiError, getJson, postBlob, type RequestOptions } from './http';

export type CatalogFile = {
  materialId: string;
  contentVersionId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  groupId: string;
  isCurrent: boolean;
  labels: string[];
};
export type LegacyCatalogFile = {
  id: string;
  categoryCode: string;
  categoryLabel: string;
  title: string;
  originalFilename: string;
  extname: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
};
export type FileCatalog = {
  caseId: string;
  businessNo: string;
  groups: Array<{
    id: string;
    name: string;
    files: CatalogFile[];
    legacyFiles?: LegacyCatalogFile[];
  }>;
  otherFiles: CatalogFile[];
  otherLegacyFiles?: LegacyCatalogFile[];
  summary?: {
    materialCount: number;
    legacyCount: number;
    totalCount: number;
  };
  limits: { maxFiles: number; maxBytes: number };
};
export type FileSelection = Pick<
  CatalogFile,
  'materialId' | 'contentVersionId'
>;
export type FileExportResult = {
  materialId?: string;
  contentVersionId?: string;
  legacyAttachmentId?: string;
  status: 'SUCCESS' | 'FAILED';
  path?: string;
  reason?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isFile(value: unknown): value is CatalogFile {
  return (
    isRecord(value) &&
    typeof value.materialId === 'string' &&
    typeof value.contentVersionId === 'string' &&
    typeof value.originalFilename === 'string' &&
    typeof value.mimeType === 'string' &&
    typeof value.sizeBytes === 'number' &&
    typeof value.groupId === 'string' &&
    typeof value.isCurrent === 'boolean' &&
    Array.isArray(value.labels) &&
    value.labels.every((label) => typeof label === 'string')
  );
}
function isLegacyFile(value: unknown): value is LegacyCatalogFile {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.categoryCode === 'string' &&
    typeof value.categoryLabel === 'string' &&
    typeof value.title === 'string' &&
    typeof value.originalFilename === 'string' &&
    (value.extname === null || typeof value.extname === 'string') &&
    (value.mimeType === null || typeof value.mimeType === 'string') &&
    (value.sizeBytes === null || typeof value.sizeBytes === 'number') &&
    typeof value.createdAt === 'string'
  );
}
function invalid(): never {
  throw new ApiError('文件目录响应无效', 500, 'INVALID_RESPONSE');
}
export async function listCaseFileCatalog(
  caseId: string,
  options?: RequestOptions,
): Promise<FileCatalog> {
  const data = await getJson(
    `/cases/${encodeURIComponent(caseId)}/file-catalog`,
    options,
  );
  if (
    !isRecord(data) ||
    data.caseId !== caseId ||
    typeof data.businessNo !== 'string' ||
    !Array.isArray(data.groups) ||
    data.groups.length !== 16 ||
    !data.groups.every(
      (group) =>
        isRecord(group) &&
        typeof group.id === 'string' &&
        typeof group.name === 'string' &&
        Array.isArray(group.files) &&
        group.files.every(isFile) &&
        (group.legacyFiles === undefined ||
          (Array.isArray(group.legacyFiles) &&
            group.legacyFiles.every(isLegacyFile))),
    ) ||
    !Array.isArray(data.otherFiles) ||
    !data.otherFiles.every(isFile) ||
    (data.otherLegacyFiles !== undefined &&
      (!Array.isArray(data.otherLegacyFiles) ||
        !data.otherLegacyFiles.every(isLegacyFile))) ||
    (data.summary !== undefined &&
      (!isRecord(data.summary) ||
        typeof data.summary.materialCount !== 'number' ||
        typeof data.summary.legacyCount !== 'number' ||
        typeof data.summary.totalCount !== 'number')) ||
    !isRecord(data.limits) ||
    typeof data.limits.maxFiles !== 'number' ||
    typeof data.limits.maxBytes !== 'number'
  )
    invalid();
  return data as FileCatalog;
}
export async function exportCaseFiles(
  caseId: string,
  selections: FileSelection[],
  options?: RequestOptions,
  legacyAttachmentIds: string[] = [],
): Promise<{
  blob: Blob;
  filename: string;
  results: FileExportResult[];
}> {
  const downloaded = await postBlob(
    `/cases/${encodeURIComponent(caseId)}/files/export`,
    {
      selections,
      ...(legacyAttachmentIds.length ? { legacyAttachmentIds } : {}),
    },
    options,
  );
  const raw = downloaded.responseHeaders.get('X-Case-Export-Result');
  let results: unknown;
  try {
    results = raw ? JSON.parse(raw) : null;
  } catch {
    invalid();
  }
  const expectedCount = selections.length + legacyAttachmentIds.length;
  if (
    downloaded.mimeType !== 'application/zip' ||
    !Array.isArray(results) ||
    results.length !== expectedCount ||
    !results.every(
      (item) =>
        isRecord(item) &&
        ((typeof item.materialId === 'string' &&
          typeof item.contentVersionId === 'string') ||
          typeof item.legacyAttachmentId === 'string') &&
        (item.status === 'SUCCESS' || item.status === 'FAILED'),
    )
  )
    invalid();
  return {
    blob: downloaded.blob,
    filename: downloaded.filename,
    results: results as FileExportResult[],
  };
}
