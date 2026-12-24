const { isValidEmail, normalizeEmail } = require('../src/utils/validateEmail');

describe('isValidEmail', () => {
  test.each([
    'ramesh@gmail.com',
    'Ramesh.K+exam@Gmail.com',
    'neet@learning.com',
    'user@college.ac.in',
    'a@x.in',
    'student@163.com',
    'x@3m.com',
  ])('accepts %s', (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  test.each([
    'ramesh@1.in',
    'a@123.com',
    'a@mail.1.in',
    'ramesh@in',
    'ramesh@.in',
    '@x.com',
    'a b@x.com',
    'a..b@x.com',
    '.a@x.com',
    'a@x..com',
    'a@-x.com',
    'a@x.c',
    'a@@x.com',
    'a@x.com1',
    '',
    '   ',
    null,
    undefined,
    { $gt: '' },
  ])('rejects %p', (email) => {
    expect(isValidEmail(email)).toBe(false);
  });

  test('normalizeEmail trims and lowercases, and returns empty for non-strings', () => {
    expect(normalizeEmail('  Ramesh@Gmail.COM ')).toBe('ramesh@gmail.com');
    expect(normalizeEmail(42)).toBe('');
  });
});