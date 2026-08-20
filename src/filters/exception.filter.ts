import { NotFoundError } from '../errors/not-found.error';
import { ValidationError } from '../errors/validation.error';
import type { HttpContext } from '../types/http-context';

export interface ExceptionResponse {
  statusCode: number;
  body: Record<string, unknown>;
}

export class ExceptionFilter {
  catch(error: unknown, _context: HttpContext): ExceptionResponse {
    if (error instanceof NotFoundError) {
      return {
        statusCode: 404,
        body: {
          statusCode: 404,
          message: error.message,
        },
      };
    }

    if (error instanceof ValidationError) {
      return {
        statusCode: 400,
        body: {
          statusCode: 400,
          message: error.message,
          errors: error.errors,
        },
      };
    }

    return {
      statusCode: 500,
      body: {
        statusCode: 500,
        message: 'Internal Server Error',
      },
    };
  }
}
