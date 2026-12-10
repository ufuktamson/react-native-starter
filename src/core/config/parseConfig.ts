import { ValidationError, type AnyObject, type InferType, type ObjectSchema } from 'yup';

/** Thrown when build-time configuration is missing or invalid. Lists every problem at once. */
export class ConfigError extends Error {
  override readonly name = 'ConfigError';

  constructor(
    readonly source: string,
    readonly issues: readonly string[],
  ) {
    super(`Invalid ${source} configuration: ${issues.join('; ')}`);
  }
}

/** Empty strings from `.env` files mean "not set". */
export function emptyToUndefined(value: unknown): unknown {
  return typeof value === 'string' && value.trim() === '' ? undefined : value;
}

/**
 * Validates raw configuration values (collected from static `process.env.EXPO_PUBLIC_*`
 * references) against a Yup schema and returns the typed, defaulted result.
 */
export function parseConfig<S extends ObjectSchema<AnyObject>>(
  schema: S,
  raw: Record<string, unknown>,
  source: string,
): InferType<S> {
  try {
    return schema.validateSync(raw, { abortEarly: false, stripUnknown: true });
  } catch (error) {
    if (error instanceof ValidationError) {
      throw new ConfigError(source, error.errors);
    }
    throw error;
  }
}
