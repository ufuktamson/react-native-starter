// App identity validation rules (engineering-standards: project-initialization.md, "Identity
// validation rules"). A common subset that is valid on both iOS and Android.

/** Java and Kotlin keywords (hard and soft) that cannot be a package segment. */
const RESERVED_SEGMENTS = new Set([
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

const RESERVED_SCHEMES = new Set([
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

// --- Derived defaults (the interactive suggestions and the defaults of --config files) ---------

const FOLD = {
  ı: 'i',
  İ: 'I',
  ß: 'ss',
  æ: 'ae',
  Æ: 'AE',
  ø: 'o',
  Ø: 'O',
  đ: 'd',
  Đ: 'D',
  ł: 'l',
  Ł: 'L',
};

/** Latin letters without accents ("Açık Saha" becomes "Acik Saha"), for identifiers. */
function asciiFold(value) {
  return value
    .replace(/[ıİßæÆøØđĐłŁ]/g, (letter) => FOLD[letter])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '');
}

const words = (value) =>
  asciiFold(value)
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);

/** "Açık Saha" becomes "AcikSaha" (native project name); "App" fills a name that is too short. */
export function toNativeName(displayName) {
  let name = words(displayName)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join('');
  if (!/^[A-Z]/.test(name)) name = `App${name}`;
  name = name.slice(0, 30);
  return name.length >= 2 ? name : `${name}App`;
}

/** "Açık Saha" becomes "acik-saha" (Expo slug and npm name, at most 40 characters). */
export function toSlug(displayName) {
  return words(displayName).join('-').toLowerCase().slice(0, 40).replace(/-+$/, '');
}

/** "acik-saha" becomes "aciksaha" (deep link scheme). */
export function toScheme(slug) {
  const scheme = slug.replaceAll('-', '').replace(/^[^a-z]+/, '');
  if (!scheme) return 'app';
  return RESERVED_SCHEMES.has(scheme) ? `${scheme}app` : scheme;
}

/**
 * "acme.com" and slug "acik-saha" become "com.acme.aciksaha". The domain must be one the owner
 * controls: it identifies the app in the stores and cannot change after publication, so it is
 * never suggested. Returns undefined when nothing usable remains.
 */
export function toAppId(domain, slug) {
  const segment = (value) => {
    const clean = asciiFold(value)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    if (!clean) return '';
    const lettered = /^[a-z]/.test(clean) ? clean : `a${clean}`;
    return RESERVED_SEGMENTS.has(lettered) ? `${lettered}app` : lettered;
  };
  const host = domain
    .trim()
    .replace(/^[a-z]+:\/\//i, '')
    .split(/[/:]/)[0]
    .replace(/^www\./i, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(asciiFold(host))) return undefined;
  const parts = host.split('.').map(segment).filter(Boolean).reverse();
  const app = segment(slug.replaceAll('-', '')) || 'app';
  return parts.length > 0 ? [...parts, app].join('.') : undefined;
}

/**
 * Fills inputs that can be derived and were not given: name, slug, scheme and packageName from
 * displayName, and one store identifier from the other. Given values always win, so existing
 * config files keep their meaning.
 */
export function deriveInputs(inputs) {
  const derived = { ...inputs };
  if (typeof derived.displayName === 'string' && words(derived.displayName).length > 0) {
    derived.name ??= toNativeName(derived.displayName);
    derived.slug ??= toSlug(derived.displayName);
  }
  if (typeof derived.slug === 'string') {
    derived.scheme ??= toScheme(derived.slug);
    derived.packageName ??= derived.slug;
  }
  derived.iosBundleIdentifier ??= derived.androidApplicationId;
  derived.androidApplicationId ??= derived.iosBundleIdentifier;
  return derived;
}
