import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { sanitizeInternalResponseMetadata } from './internal-response-sanitizer.util';

/**
 * Last-line defense for BD-6: every JSON response body is copied through the
 * recursive internal-metadata sanitizer before serialization. Internal
 * integrity verification continues to use the original entity values.
 */
@Injectable()
export class InternalResponseSanitizerInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<any> {
    return next
      .handle()
      .pipe(map((value) => sanitizeInternalResponseMetadata(value)));
  }
}
