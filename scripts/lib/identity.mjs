// App identity validation rules (engineering-standards: project-initialization.md, "Identity
// validation rules"). A common subset that is valid on both iOS and Android.

/** Java and Kotlin keywords (hard and soft) that cannot be a package segment. */
export const RESERVED_SEGMENTS = new Set([
  // Java
  'abstract',
  'assert',
  'boolean',
  'break',
  'byte',
  'case',
  'catch',
  'char',
  'class',
  'const',
  'continue',
  'default',
  'do',
  'double',
  'else',
  'enum',
  'extends',
  'final',
  'finally',
  'float',
  'for',
  'goto',
  'if',
  'implements',
  'import',
  'instanceof',
  'int',
  'interface',
  'long',
  'native',
  'new',
  'package',
  'private',
  'protected',
  'public',
  'return',
  'short',
  'static',
  'strictfp',
  'super',
  'switch',
  'synchronized',
  'this',
  'throw',
  'throws',
  'transient',
  'try',
  'void',
  'volatile',
  'while',
  'true',
  'false',
  'null',
  'var',
  'record',
  'yield',
  'sealed',
  'permits',
  // Kotlin
  'as',
  'fun',
  'in',
  'is',
  'object',
  'typealias',
  'typeof',
  'val',
  'when',
]);

export const RESERVED_SCHEMES = new Set([
  'http',
  'https',
  'mailto',
  'tel',
  'sms',
  'file',
  'content',
  'intent',
  'javascript',
  'data',
  'expo',
  'exp',
]);

const APP_ID = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/;
const NAME = /^[A-Z][A-Za-z0-9]{1,29}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SCHEME = /^[a-z][a-z0-9+.-]*$/;
const PACKAGE_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** Returns a list of problems for an iOS bundle identifier or Android application ID. */
export function validateAppId(value, label = 'application ID') {
  const problems = [];
  if (typeof value !== 'string' || value === '') return [`${label} is required`];
  if (value.length > 150) problems.push(`${label} must be at most 150 characters`);
  if (!APP_ID.test(value)) {
    problems.push(
      `${label} must be lowercase reverse-DNS: at least two dot-separated segments, each starting ` +
        'with a letter and containing only a-z and 0-9 (no "_" or "-")',
    );
  }
  for (const segment of value.split('.')) {
    if (RESERVED_SEGMENTS.has(segment)) {
      problems.push(`${label} segment "${segment}" is a Java or Kotlin keyword`);
    }
  }
  if (value === 'com.example' || value.startsWith('com.example.')) {
    problems.push(`${label} must not start with "com.example" (Google Play rejects it)`);
  }
  return problems;
}

export function validateName(value) {
  if (typeof value !== 'string' || !NAME.test(value)) {
    return ['name must be PascalCase ASCII: a capital letter, then 1-29 letters or digits'];
  }
  return [];
}

export function validateDisplayName(value) {
  if (typeof value !== 'string' || value.length === 0) return ['displayName is required'];
  const problems = [];
  if ([...value].length > 30) problems.push('displayName must be at most 30 characters');
  if (CONTROL.test(value)) problems.push('displayName must not contain control characters');
  if (value.trim() !== value) problems.push('displayName must not start or end with spaces');
  return problems;
}

export function validateSlug(value) {
  if (typeof value !== 'string' || !SLUG.test(value) || value.length > 40) {
    return ['slug must be lowercase kebab-case (a-z, 0-9, single hyphens), at most 40 characters'];
  }
  return [];
}

export function validateScheme(value) {
  if (typeof value !== 'string' || !SCHEME.test(value)) {
    return ['scheme must start with a lowercase letter and contain only a-z, 0-9, "+", "." or "-"'];
  }
  if (RESERVED_SCHEMES.has(value)) return [`scheme "${value}" is reserved`];
  return [];
}

export function validatePackageName(value) {
  if (typeof value !== 'string' || !PACKAGE_NAME.test(value) || value.length > 214) {
    return ['packageName must be a lowercase kebab-case npm name, at most 214 characters'];
  }
  return [];
}

/**
 * Validates every init input. Returns { problems, warnings }. Different iOS and Android IDs are
 * allowed only with `allowDifferentIds`.
 */
export function validateInputs(inputs, { allowDifferentIds = false } = {}) {
  const problems = [
    ...validateName(inputs.name),
    ...validateDisplayName(inputs.displayName),
    ...validateSlug(inputs.slug),
    ...validateScheme(inputs.scheme),
    ...validateAppId(inputs.iosBundleIdentifier, 'iosBundleIdentifier'),
    ...validateAppId(inputs.androidApplicationId, 'androidApplicationId'),
    ...validatePackageName(inputs.packageName),
  ];
  if (typeof inputs.description !== 'string' || inputs.description.trim() === '') {
    problems.push('description is required (one sentence)');
  }
  if (typeof inputs.copyrightHolder !== 'string' || inputs.copyrightHolder.trim() === '') {
    problems.push('copyrightHolder is required');
  }
  const warnings = [];
  if (inputs.iosBundleIdentifier !== inputs.androidApplicationId) {
    if (allowDifferentIds) {
      warnings.push('iOS and Android identifiers differ (confirmed with --allow-different-ids)');
    } else {
      problems.push(
        'iosBundleIdentifier and androidApplicationId differ; identical values are recommended. ' +
          'Pass --allow-different-ids (or "allowDifferentIds": true in the config) to confirm',
      );
    }
  }
  return { problems, warnings };
}
