import { Injectable, NestMiddleware } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { IncomingMessage, ServerResponse } from 'node:http';

const hideTest = new AsyncLocalStorage<boolean>();

export function hideTestRecords(): boolean {
  return hideTest.getStore() === true;
}

@Injectable()
export class TestVisibilityMiddleware implements NestMiddleware {
  use(req: IncomingMessage & { originalUrl?: string }, _res: ServerResponse, next: () => void): void {
    const query = new URLSearchParams((req.originalUrl || req.url || '').split('?')[1]);
    const flag = query.getAll('includeTest');
    const read = req.method === 'GET' || req.method === 'HEAD';
    hideTest.run(read && !(flag.length === 1 && flag[0] === 'true'), next);
  }
}
