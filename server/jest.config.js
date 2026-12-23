// Jest runs the unit tests in server/tests. The integration tests use node --test instead.
export default {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  collectCoverageFrom: [
    'src/rules/**/*.js',
    'src/services/pricing.js',
    'src/services/paymentSandbox.js',
  ],
  coverageReporters: ['text', 'lcov'],
  coverageThreshold: {
    // The team's agreed target for the business rules (see docs/testing/quality.md).
    './src/rules/': { lines: 90, branches: 80 },
  },
};
