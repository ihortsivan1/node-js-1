export interface ValidationFieldError {
  field: string;
  message: string;
}

export class ValidationError extends Error {
  constructor(public readonly errors: ValidationFieldError[]) {
    super('Validation failed');
    this.name = 'ValidationError';
  }
}
