import identity from '../../../app.identity.json';

/** Public, user-facing parts of the app identity (source of truth: app.identity.json). */
export const appIdentity = {
  displayName: identity.displayName,
  scheme: identity.scheme,
} as const;
