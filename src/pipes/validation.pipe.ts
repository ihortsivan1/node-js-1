import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';

export interface FieldError {
  field: string;
  constraints: Record<string, string>;
}

export class ValidationException extends Error {
  constructor(public readonly errors: FieldError[]) {
    super('Validation failed');
    this.name = 'ValidationException';
  }
}

function flattenErrors(
  errors: ValidationError[],
  parent = '',
): FieldError[] {
  const result: FieldError[] = [];

  for (const error of errors) {
    const field = parent ? `${parent}.${error.property}` : error.property;

    if (error.constraints) {
      result.push({ field, constraints: { ...error.constraints } });
    }

    if (error.children?.length) {
      result.push(...flattenErrors(error.children, field));
    }
  }

  return result;
}

export class ValidationPipe {
  async transform<T extends object>(
    DtoClass: new () => T,
    plain: unknown,
  ): Promise<T> {
    const instance = plainToInstance(DtoClass, plain);
    const errors = await validate(instance);

    if (errors.length > 0) {
      throw new ValidationException(flattenErrors(errors));
    }

    return instance;
  }
}
