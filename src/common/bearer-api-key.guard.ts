import { type CanActivate, type ExecutionContext, Inject, Injectable, Module, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { APP_CONFIG, bearerTokenPattern, type AppConfig } from '../config';

@Injectable()
export class BearerApiKeyGuard implements CanActivate {
  private readonly expected: Buffer;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.expected = createHash('sha256').update(config.apiKey).digest();
  }

  /** Authenticate a single Bearer credential. */
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const values = request.headersDistinct.authorization;
    const token = values?.length === 1 ? /^Bearer (\S+)$/i.exec(values[0])?.[1] : undefined;

    if (token && token.length <= 256 && bearerTokenPattern.test(token)) {
      const actual = createHash('sha256').update(token).digest();
      if (timingSafeEqual(actual, this.expected)) {
        return true;
      }
    }
    throw new UnauthorizedException();
  }
}

@Module({ providers: [BearerApiKeyGuard], exports: [BearerApiKeyGuard] })
export class SecurityModule {}
