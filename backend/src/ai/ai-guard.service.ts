import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { AiConfigService } from './ai.config';

const WINDOW_MS = 60_000;

@Injectable()
export class AiGuardService {
  private readonly inFlightKeys = new Set<string>();
  private readonly userWindows = new Map<string, number[]>();
  private readonly departmentWindows = new Map<string, number[]>();
  private activeCount = 0;

  constructor(private readonly config: AiConfigService) {}

  acquire(params: {
    actorUserId: string;
    departmentId: string;
    targetId: string;
    sceneKey: string;
  }): () => void {
    const status = this.config.getStatus();
    const inFlightKey = `${params.actorUserId}:${params.targetId}:${params.sceneKey}`;
    if (this.inFlightKeys.has(inFlightKey)) {
      throw new ConflictException({
        code: 'AI_REQUEST_IN_PROGRESS',
        message: '当前文书正在识别中，请稍候或先取消',
      });
    }

    if (this.activeCount >= status.maxConcurrency) {
      throw new HttpException(
        {
          code: 'AI_RATE_LIMITED',
          message: '当前 AI 识别请求较多，请稍后重试',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const now = Date.now();
    const userTimestamps = this.pruneWindow(
      this.userWindows,
      params.actorUserId,
      now,
    );
    if (userTimestamps.length >= status.rateLimitPerMin) {
      throw new HttpException(
        {
          code: 'AI_RATE_LIMITED',
          message: 'AI 识别调用过于频繁，请 1 分钟后再试或手动录入',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const deptLimit = status.rateLimitPerMin * 6;
    const deptTimestamps = this.pruneWindow(
      this.departmentWindows,
      params.departmentId,
      now,
    );
    if (deptTimestamps.length >= deptLimit) {
      throw new HttpException(
        {
          code: 'AI_RATE_LIMITED',
          message: '当前部门 AI 识别调用已达分钟上限，请稍后再试或手动录入',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    userTimestamps.push(now);
    deptTimestamps.push(now);
    this.userWindows.set(params.actorUserId, userTimestamps);
    this.departmentWindows.set(params.departmentId, deptTimestamps);

    this.inFlightKeys.add(inFlightKey);
    this.activeCount += 1;

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.inFlightKeys.delete(inFlightKey);
      this.activeCount = Math.max(0, this.activeCount - 1);
    };
  }

  private pruneWindow(
    store: Map<string, number[]>,
    key: string,
    now: number,
  ): number[] {
    const cutoff = now - WINDOW_MS;
    const existing = store.get(key) ?? [];
    const active = existing.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      store.delete(key);
    } else {
      store.set(key, active);
    }
    return active;
  }
}
