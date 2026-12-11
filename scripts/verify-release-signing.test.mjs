import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sha256Fingerprints, verifyReleaseIdentity } from './verify-release-signing.mjs';

const HEX =
  'AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89';
const PLAIN = HEX.replaceAll(':', '');

describe('sha256Fingerprints', () => {
  it('reads keytool output', () => {
    const output = `Certificate fingerprints:\n\t SHA1: 00:11\n\t SHA256: ${HEX}\nSignature algorithm name: SHA256withRSA`;
    assert.deepEqual(sha256Fingerprints(output), [PLAIN]);
  });

  it('reads apksigner output and deduplicates', () => {
    const output = [
      `Signer #1 certificate SHA-256 digest: ${PLAIN.toLowerCase()}`,
      `Signer #1 certificate SHA-1 digest: 0011`,
      `Signer #1 certificate SHA-256 digest: ${PLAIN.toLowerCase()}`,
    ].join('\n');
    assert.deepEqual(sha256Fingerprints(output), [PLAIN]);
  });

  it('returns nothing when there is no SHA-256 fingerprint', () => {
    assert.deepEqual(sha256Fingerprints('Signature algorithm name: SHA256withRSA'), []);
  });
});

it('rejects the temporary namespace before Android release verification', () => {
  assert.throws(
    () => verifyReleaseIdentity({ androidApplicationId: 'test.example.demo' }),
    /temporary Android ID/,
  );
  assert.doesNotThrow(() => verifyReleaseIdentity({ androidApplicationId: 'com.acme.demo' }));
});
