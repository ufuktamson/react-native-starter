/// <reference types="expo/types" />

// Public build-time variables. Read them only as static members in a `config` module:
// Expo inlines `process.env.EXPO_PUBLIC_*` at bundle time and nothing else.
declare namespace NodeJS {
  interface ProcessEnv {
    readonly EXPO_PUBLIC_APP_ENV?: string;
    readonly EXPO_PUBLIC_API_URL?: string; // @module auth
  }
}
