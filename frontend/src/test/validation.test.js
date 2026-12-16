import { describe, expect, it } from 'vitest';
import { isValidEmail } from '../validation.js';

describe('isValidEmail', () => {
  it.each([
    'alice@example.com',
    'first.last+tag@sub.example.co.uk',
    'USER_123@example-domain.io',
    '  padded@example.com  ',
  ])('accepts %s', (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each([
    '',
    'not-an-email',
    'missing-domain@',
    '@missing-local.com',
    'two@@example.com',
    'two@at@example.com',
    'user name@example.com',
    '.leading@example.com',
    'trailing.@example.com',
    'double..dot@example.com',
    'user@localhost',
    'user@-example.com',
    'user@example-.com',
    'user@example..com',
    `${'a'.repeat(65)}@example.com`,
    `${'a'.repeat(250)}@example.com`,
    'user@exam_ple.com',
  ])('rejects %j', (email) => {
    expect(isValidEmail(email)).toBe(false);
  });

  it('rejects non-string input', () => {
    expect(isValidEmail(null)).toBe(false);
    expect(isValidEmail(undefined)).toBe(false);
    expect(isValidEmail(42)).toBe(false);
  });
});
