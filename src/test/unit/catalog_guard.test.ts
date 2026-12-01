/**
 * Unit tests for the catalog-resolution guard's decision logic.
 *
 * A diff shows that `catalogSkipReason` returns a string; it does not show that
 * a missing FloxHub credential downgrades a test to pending instead of failing
 * CI, that `SKIP_FLOX_TESTS` still wins over an available credential, or that
 * the reason names the variable a CI reader has to go and set. Those are the
 * decisions this change exists to make, so they are the ones pinned here.
 */

import * as assert from 'assert';
import { catalogSkipReason } from '../support/catalog';

suite('Catalog resolution guard', () => {

  test('a logged-in machine with the CLI runs the test', () => {
    assert.strictEqual(
      catalogSkipReason({ floxInstalled: true, authenticated: true }),
      undefined
    );
  });

  test('a missing FloxHub credential skips rather than fails', () => {
    const reason = catalogSkipReason({ floxInstalled: true, authenticated: false });
    assert.ok(reason, 'an unauthenticated run must produce a skip reason');
    assert.ok(
      reason.includes('FLOX_FLOXHUB_TOKEN'),
      `reason should name the variable to set, got: ${reason}`
    );
    assert.ok(
      reason.includes('MANAGED_FLOXHUB_FLOXHUB_TOKEN'),
      `reason should name the CI secret to grant, got: ${reason}`
    );
  });

  test('SKIP_FLOX_TESTS wins over an available credential', () => {
    assert.strictEqual(
      catalogSkipReason({
        skipFloxTests: '1',
        floxInstalled: true,
        authenticated: true,
      }),
      'SKIP_FLOX_TESTS is set'
    );
  });

  test('an absent CLI is reported as such, not as missing auth', () => {
    assert.strictEqual(
      catalogSkipReason({ floxInstalled: false, authenticated: false }),
      'Flox CLI not found on PATH'
    );
  });
});
