import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ActorContext } from '../../access-control/actor-context';
import { CurrentActor } from '../../access-control/actor-context.decorator';
import { ActorContextGuard } from '../../access-control/actor-context.guard';
import { CsrfGuard } from '../../auth/csrf.guard';
import {
  CaseAiExtractionService,
  type UploadedVisionFile,
} from './case-ai-extraction.service';

const MAX_FILES_HARD_LIMIT = 12;
const MAX_SINGLE_FILE_BYTES = 2 * 1024 * 1024;

function parsePageNumbers(raw: unknown): number[] | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'pageNumbers 参数格式非法',
      });
    }
  }
  if (!Array.isArray(parsed)) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'pageNumbers 必须为页码数组',
    });
  }
  return parsed.map((item) => {
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 1) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'pageNumbers 包含无效页码',
      });
    }
    return item;
  });
}

async function runWithResponseAbort<T>(
  res: Response,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on('close', onClose);
  try {
    return await run(controller.signal);
  } finally {
    res.off('close', onClose);
  }
}

@ApiTags('cases-ai-extraction')
@ApiBearerAuth()
@Controller('cases')
@UseGuards(ActorContextGuard, CsrfGuard)
export class CaseAiExtractionController {
  constructor(private readonly service: CaseAiExtractionService) {}

  @Get('ai-extraction/status')
  getStatus(@CurrentActor() actor: ActorContext) {
    if (
      actor.clientCustomerId !== undefined ||
      actor.notaryOfficeId !== undefined ||
      actor.lawyerAccountId !== undefined
    ) {
      throw new ForbiddenException({
        code: 'ACTION_FORBIDDEN',
        message: '无权访问内部案件 AI 识别配置',
      });
    }
    return this.service.getStatus();
  }

  @Post(':id/ai-extract')
  @UseInterceptors(
    FilesInterceptor('files', MAX_FILES_HARD_LIMIT, {
      limits: {
        fileSize: MAX_SINGLE_FILE_BYTES,
        files: MAX_FILES_HARD_LIMIT,
      },
    }),
  )
  extract(
    @CurrentActor() actor: ActorContext,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UploadedFiles() files: UploadedVisionFile[] | undefined,
    @Body('scene') scene: unknown,
    @Body('pageNumbers') rawPageNumbers: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (
      actor.clientCustomerId !== undefined ||
      actor.notaryOfficeId !== undefined ||
      actor.lawyerAccountId !== undefined
    ) {
      throw new ForbiddenException({
        code: 'ACTION_FORBIDDEN',
        message: '无权通过内部接口调用案件 AI 识别',
      });
    }
    if (typeof scene !== 'string' || !scene.trim()) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '请指定识别场景 scene',
      });
    }
    const pageNumbers = parsePageNumbers(rawPageNumbers);
    return runWithResponseAbort(res, (signal) =>
      this.service.extract(actor, id, {
        scene: scene.trim(),
        files: files ?? [],
        pageNumbers,
        signal,
      }),
    );
  }
}

@ApiTags('lawyer-cases-ai-extraction')
@ApiBearerAuth()
@Controller('lawyer/cases')
@UseGuards(ActorContextGuard, CsrfGuard)
export class LawyerCaseAiExtractionController {
  constructor(private readonly service: CaseAiExtractionService) {}

  private assertLawyer(actor: ActorContext) {
    if (
      actor.lawyerAccountId !== actor.userId ||
      actor.clientCustomerId !== undefined ||
      actor.notaryOfficeId !== undefined
    ) {
      throw new ForbiddenException({
        code: 'ACTION_FORBIDDEN',
        message: '仅承办律师可访问',
      });
    }
  }

  @Get('ai-extraction/status')
  getStatus(@CurrentActor() actor: ActorContext) {
    this.assertLawyer(actor);
    return this.service.getStatus();
  }

  @Post(':id/ai-extract')
  @UseInterceptors(
    FilesInterceptor('files', MAX_FILES_HARD_LIMIT, {
      limits: {
        fileSize: MAX_SINGLE_FILE_BYTES,
        files: MAX_FILES_HARD_LIMIT,
      },
    }),
  )
  extract(
    @CurrentActor() actor: ActorContext,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UploadedFiles() files: UploadedVisionFile[] | undefined,
    @Body('scene') scene: unknown,
    @Body('pageNumbers') rawPageNumbers: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.assertLawyer(actor);
    if (typeof scene !== 'string' || !scene.trim()) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '请指定识别场景 scene',
      });
    }
    const pageNumbers = parsePageNumbers(rawPageNumbers);
    return runWithResponseAbort(res, (signal) =>
      this.service.extract(actor, id, {
        scene: scene.trim(),
        files: files ?? [],
        pageNumbers,
        signal,
      }),
    );
  }
}
