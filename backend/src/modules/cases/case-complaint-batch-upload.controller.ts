import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ActorContext } from '../../access-control/actor-context';
import { CurrentActor } from '../../access-control/actor-context.decorator';
import { ActorContextGuard } from '../../access-control/actor-context.guard';
import { CsrfGuard } from '../../auth/csrf.guard';
import {
  CaseComplaintBatchUploadService,
  type CommitComplaintBatchInput,
} from './case-complaint-batch-upload.service';

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

@Controller('cases/complaint-batch-upload')
@UseGuards(ActorContextGuard, CsrfGuard)
export class CaseComplaintBatchUploadController {
  constructor(private readonly service: CaseComplaintBatchUploadService) {}

  @Post('parse')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  parse(
    @CurrentActor() actor: ActorContext,
    @UploadedFile() file?: { buffer?: Buffer },
  ) {
    if (!file?.buffer) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '请上传诉状 ZIP 压缩包',
      });
    }
    return this.service.parse(actor, file.buffer);
  }

  @Post('commit')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  commit(
    @CurrentActor() actor: ActorContext,
    @UploadedFile() file: { buffer?: Buffer } | undefined,
    @Body('payload') rawPayload: unknown,
  ) {
    if (!file?.buffer) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '请上传诉状 ZIP 压缩包',
      });
    }
    if (typeof rawPayload !== 'string' || !rawPayload.trim()) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '缺少批量提交参数',
      });
    }
    let parsed: CommitComplaintBatchInput;
    try {
      parsed = JSON.parse(rawPayload) as CommitComplaintBatchInput;
    } catch {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '批量提交参数格式无效',
      });
    }
    return this.service.commit(actor, file.buffer, parsed);
  }
}
