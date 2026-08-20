import type { IncomingMessage, ServerResponse } from 'node:http';
import type { RouteMatch } from '../router';

export interface HttpContext {
  requestId: string;
  req: IncomingMessage;
  res: ServerResponse;
  method: string;
  pathname: string;
  match: RouteMatch | null;
}
