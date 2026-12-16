/**
 * Lightweight client-side email shape check. The backend (Zod) remains the
 * source of truth; this only avoids obvious round-trips for typos.
 */
export function isValidEmail(value) {
  if (typeof value !== 'string') {
    return false;
  }
  const email = value.trim();
  if (email.length === 0 || email.length > 254) {
    return false;
  }
  for (const character of email) {
    if (character === ' ' || character === '\t' || character === '\n' || character === '\r') {
      return false;
    }
  }

  const parts = email.split('@');
  if (parts.length !== 2) {
    return false;
  }
  const [local, domain] = parts;
  if (!local || !domain || local.length > 64) {
    return false;
  }
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return false;
  }
  if (!domain.includes('.') || domain.startsWith('.') || domain.endsWith('.')) {
    return false;
  }

  const allowed = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-';
  return domain.split('.').every((label) => {
    if (label.length === 0 || label.length > 63) {
      return false;
    }
    if (label.startsWith('-') || label.endsWith('-')) {
      return false;
    }
    for (const character of label) {
      if (!allowed.includes(character)) {
        return false;
      }
    }
    return true;
  });
}
