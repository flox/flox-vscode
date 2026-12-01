/**
 * Integration test for the credential probe the guard depends on.
 *
 * `FLOX_FLOXHUB_TOKEN` is the only environment variable the Flox CLI reads for
 * a FloxHub token, and CI hands it an empty string whenever the
 * MANAGED_FLOXHUB_FLOXHUB_TOKEN secret is not granted to this repository. A
 * review of the diff cannot tell whether the probe actually observes that, nor
 * whether a future CLI release renames the variable: this test asks the real
 * CLI.
 */

import * as assert from 'assert';
import { hasFloxhubCredential, isFloxInstalled } from '../support/catalog';

suite('FloxHub credential probe', () => {

  test('an empty FLOX_FLOXHUB_TOKEN reads as no credential', async function() {
    this.timeout(30000);

    if (!await isFloxInstalled()) {
      console.log('⊘ Skipping credential probe test - Flox CLI not found on PATH');
      this.skip();
      return;
    }

    // An explicitly empty token masks any stored credential for the
    // invocation, so this holds on a developer machine that is logged in as
    // well as in CI, where nothing is stored.
    const available = await hasFloxhubCredential({
      ...process.env,
      FLOX_FLOXHUB_TOKEN: '',
    });

    assert.strictEqual(
      available,
      false,
      'an empty FLOX_FLOXHUB_TOKEN must read as no credential, otherwise the '
      + 'guard would let catalog-resolving tests run and fail in CI'
    );
  });
});
