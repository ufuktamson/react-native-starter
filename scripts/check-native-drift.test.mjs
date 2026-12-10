import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  classifyLocalChange,
  classifyRegeneration,
  parsePorcelain,
} from './check-native-drift.mjs';

describe('native drift classification', () => {
  const entries = parsePorcelain(
    [
      ' M ios/App/AppDelegate.swift',
      ' D android/app/src/main/java/com/acme/CustomModule.kt',
      '?? android/app/src/main/res/values/strings.xml',
      '"?? ios/App/Name With Space.swift"',
    ].join('\n'),
  );

  it('parses porcelain status lines', () => {
    assert.deepEqual(
      entries.slice(0, 3).map((entry) => entry.code),
      [' M', ' D', '??'],
    );
    assert.equal(entries[0].file, 'ios/App/AppDelegate.swift');
  });

  it('names what regeneration did to each committed path', () => {
    assert.match(classifyRegeneration(entries[0]), /^modified by regeneration/);
    assert.match(classifyRegeneration(entries[1]), /^deleted by regeneration/);
    assert.match(classifyRegeneration(entries[2]), /^added by regeneration/);
  });

  it('describes local uncommitted changes', () => {
    assert.equal(classifyLocalChange({ code: '??' }), 'untracked');
    assert.equal(classifyLocalChange({ code: ' M' }), 'modified, not committed');
    assert.equal(classifyLocalChange({ code: ' D' }), 'deleted, not committed');
  });

  it('ignores empty output', () => {
    assert.deepEqual(parsePorcelain(''), []);
  });
});
