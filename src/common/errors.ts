import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { ApiProperty, ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';

const errors = {
  400: { code: 'INVALID_ID', message: 'ID must be a positive safe integer.' },
  401: { code: 'UNAUTHORIZED', message: 'A valid Bearer API key is required.' },
  403: { code: 'ACCESS_DENIED', message: 'Order verification failed. Check the ID and access code.' },
  404: { code: 'NOT_FOUND', message: 'The requested resource was not found.' },
  429: { code: 'RATE_LIMITED', message: 'Too many requests. Retry after the indicated delay.' },
  500: { code: 'INTERNAL_ERROR', message: 'The request could not be completed.' },
} as const;

export type ErrorStatus = keyof typeof errors;

export class ApiErrorDto {
  @ApiProperty({ enum: Object.values(errors).map(({ code }) => code) })
  code!: (typeof errors)[ErrorStatus]['code'];

  @ApiProperty()
  message!: string;

  @ApiProperty({ format: 'uuid' })
  requestId!: string;
}

export function ApiErrorResponse(status: ErrorStatus) {
  return ApiResponse({
    status,
    description: errors[status].message,
    type: ApiErrorDto,
    headers: {
      'X-Request-Id': { schema: { type: 'string', format: 'uuid' } },
      ...(status === 401 && { 'WWW-Authenticate': { schema: { type: 'string', example: 'Bearer' } } }),
      ...(status === 429 && { 'Retry-After': { schema: { type: 'integer', minimum: 1 } } }),
    },
  });
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  /** Translate exceptions into the public error contract. */
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response<ApiErrorDto, { requestId?: string }>>();
    const requestedStatus = exception instanceof HttpException ? exception.getStatus() : 500;
    const status = Object.hasOwn(errors, requestedStatus) ? requestedStatus as ErrorStatus : 500;
    const requestId = response.locals.requestId ?? randomUUID();

    if (status === 500) {
      this.logger.error({ event: 'request_failed', requestId });
    }
    if (response.headersSent) {
      response.end();
      return;
    }

    response.setHeader('X-Request-Id', requestId);
    response.setHeader('Cache-Control', 'no-store');
    if (status === 401) {
      response.setHeader('WWW-Authenticate', 'Bearer');
    }
    response.status(status).json({ ...errors[status], requestId });
  }
}
