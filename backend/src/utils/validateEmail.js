const EMAIL_MAX_LENGTH = 254;
const LOCAL_PART_MAX_LENGTH = 64;
const LOCAL_PART_REGEX = /^[a-z0-9._%+-]+$/;
const DOMAIN_LABEL_REGEX = /^(?:xn--[a-z0-9-]+|[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)$/;
const TLD_REGEX = /^(?:xn--[a-z0-9-]+|[a-z]{2,24})$/;
const ALL_DIGITS_REGEX = /^[0-9]+$/;

// Real mail providers whose domain names are purely numeric. Everything else
// with an all-digit label (for example "1.in") is rejected as a likely typo or
// throwaway address. Add a domain here if a genuine provider gets blocked.
const ALLOWED_NUMERIC_DOMAINS = new Set(['163.com', '126.com']);

const normalizeEmail = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');

// Syntax and policy check only. It cannot prove that a mailbox exists; only an
// email verification step can do that.
const isValidEmail = (value) => {
  const email = normalizeEmail(value);
  if (!email || email.length > EMAIL_MAX_LENGTH) return false;

  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;

  if (!local || local.length > LOCAL_PART_MAX_LENGTH) return false;
  if (!LOCAL_PART_REGEX.test(local)) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;

  const labels = domain.split('.');
  if (labels.length < 2) return false;
  if (!labels.every((label) => DOMAIN_LABEL_REGEX.test(label))) return false;
  if (!TLD_REGEX.test(labels[labels.length - 1])) return false;

  if (!ALLOWED_NUMERIC_DOMAINS.has(domain) && labels.some((label) => ALL_DIGITS_REGEX.test(label))) {
    return false;
  }

  return true;
};

module.exports = { isValidEmail, normalizeEmail, ALLOWED_NUMERIC_DOMAINS };