import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { navalExtras } from '../gameEngine';
import type { GameState } from '../../shared/types';

const stateWith = (lines: number, trimmed = 0) =>
  ({ log: Array.from({ length: lines }, (_, i) => `line ${i + trimmed}`), logTrimmed: trimmed }) as unknown as GameState;

describe('Battle log trimming', () => {
  it('keeps the newest 400 lines once the log passes 600', () => {
    const state = stateWith(601);
    assert.equal(navalExtras.trimLog(state), true);
    assert.equal(state.log.length, 400);
    assert.equal(state.log[0], 'line 201');
    assert.equal(state.logTrimmed, 201);
    assert.equal(navalExtras.trimLog(stateWith(600)), false, 'leaves a shorter log alone');
  });

  it('still finds the new lines across a trim', () => {
    const before = stateWith(598);
    const after = stateWith(605);
    after.log.push('x');
    navalExtras.trimLog(after); // 606 lines -> keeps 400, trimmed 206
    const fresh = navalExtras.getNewLogLines(before, after);
    assert.deepEqual(fresh, ['line 598', 'line 599', 'line 600', 'line 601', 'line 602', 'line 603', 'line 604', 'x']);
    assert.deepEqual(navalExtras.getNewLogLines(stateWith(3), stateWith(5)), ['line 3', 'line 4']);
  });
});
