/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // Reanimated 4 and Worklets resolve their web implementations under Jest.
  resolver: 'react-native-reanimated/jest/resolver',
  restoreMocks: true,
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // Script tests in scripts/ use node:test (npm run test:scripts).
  roots: ['<rootDir>/src'],
  // @module auth:start
  // `*.live.test.ts` needs a running API: `npm run test:live` (docs/modules/auth.md).
  testPathIgnorePatterns: ['/node_modules/', '\\.live\\.test\\.ts$'],
  // @module auth:end
  collectCoverageFrom: [
    'src/core/**/*.{ts,tsx}',
    'src/features/**/*.{ts,tsx}',
    '!**/*.d.ts',
    '!**/index.ts',
    '!**/types.ts',
    '!**/__tests__/**',
    '!**/test-utils/**',
  ],
  coverageThreshold: {
    global: { lines: 80, branches: 80 },
  },
};
