import type { ZodType } from 'zod';
import { ValidationError, ValidationFieldError } from '../errors/validation.error';

export class ZodValidationPipe {
  transform<T>(schema: ZodType<T>, value: unknown): T {
    const result = schema.safeParse(value);

    if (result.success) {
      return result.data;
    }

    const errors: ValidationFieldError[] = result.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));

    throw new ValidationError(errors);
  }
}
