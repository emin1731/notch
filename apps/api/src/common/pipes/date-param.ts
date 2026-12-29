import { Param } from '@nestjs/common';
import { localDateSchema } from '@notch/shared';
import { ZodValidationPipe } from './zod-validation.pipe.js';

/** `@DateParam() date: LocalDate`: a `:date` path segment as YYYY-MM-DD, or a 400. */
export const DateParam = (): ParameterDecorator =>
  Param('date', new ZodValidationPipe(localDateSchema));
