import { expect, it } from 'vitest';
import { identityFileError, identityVerified } from './identity';
it('only verified identity enables task eligibility', () => {
  expect(identityVerified('verified')).toBe(true);
  expect(identityVerified('pending_review')).toBe(false);
  expect(identityVerified('unverified')).toBe(false);
  expect(identityVerified(undefined)).toBe(false);
});
it('accepts supported identity documents up to 10 MB and rejects larger files', () => {
  for (const type of ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']) {
    expect(identityFileError({ type, size: 10 * 1024 * 1024 })).toBe('');
  }
  expect(identityFileError({ type: 'image/png', size: 10 * 1024 * 1024 + 1 })).not.toBe('');
  expect(identityFileError({ type: 'image/svg+xml', size: 100 })).not.toBe('');
  expect(identityFileError({ type: 'image/png', size: 0 })).not.toBe('');
});