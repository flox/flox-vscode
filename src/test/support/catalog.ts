/**
 * Guard for tests that resolve packages from the Flox Catalog.
 *
 * The catalog decides whether resolution requires authentication, and it now
 * requires it: `flox install <anything>` without a FloxHub credential fails
 * with HTTP 401 and
 *
 *     ✘ ERROR: Authentication is required to resolve packages.
 *
 * This is server-side policy, not a CLI flag, so there is no offline or
 * anonymous path for a test that installs a package. The credential can come
 * from `flox auth login` (a developer's keyring) or from the
 * `FLOX_FLOXHUB_TOKEN` environment variable (CI). `flox auth status` reports
 * either, and reports failure for an expired or revoked token too, so it is the
 * single check used here.
 *
 * Tests that only parse a manifest, run `flox init`, run `flox search`, or
 * activate an already-locked environment resolve nothing and must NOT use this
 * guard — they pass unauthenticated.
 */

import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/** The minimal slice of Mocha's test context that the guard needs. */
export interface Skippable {
  skip(): void;
}

/** Everything a catalog-resolving test needs in order to run. */
export interface CatalogPreconditions {
  /** The value of `SKIP_FLOX_TESTS`, if the developer or CI set it. */
  skipFloxTests?: string;
  /** Whether the `flox` CLI is on `PATH`. */
  floxInstalled: boolean;
  /** Whether `flox auth status` reports a usable FloxHub credential. */
  authenticated: boolean;
}

/**
 * Why a catalog-resolving test cannot run, or `undefined` when it can.
 *
 * A missing credential is a skip, not a failure: a fork or a clone without a
 * FloxHub login cannot resolve packages, and that is not a defect in the
 * extension. The reason is written to be actionable in a CI log.
 */
export function catalogSkipReason(pre: CatalogPreconditions): string | undefined {
  if (pre.skipFloxTests) {
    return 'SKIP_FLOX_TESTS is set';
  }
  if (!pre.floxInstalled) {
    return 'Flox CLI not found on PATH';
  }
  if (!pre.authenticated) {
    return [
      'no FloxHub credential, and the Flox Catalog rejects unauthenticated',
      "package resolution. Log in with 'flox auth login', or set",
      'FLOX_FLOXHUB_TOKEN. In CI that token comes from the',
      'MANAGED_FLOXHUB_FLOXHUB_TOKEN organisation secret, which must list',
      'flox-vscode among its repositories.',
    ].join(' ');
  }
  return undefined;
}

/** Whether the `flox` CLI can be executed. */
export async function isFloxInstalled(): Promise<boolean> {
  try {
    await execFileAsync('flox', ['--version'], { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether `flox auth status` finds a usable FloxHub credential in `env`.
 *
 * An explicitly empty `FLOX_FLOXHUB_TOKEN` masks a stored credential for the
 * invocation, which is what an ungranted CI secret expands to, so this returns
 * `false` in that case even on a logged-in machine.
 */
export async function hasFloxhubCredential(
  env: NodeJS.ProcessEnv = process.env
): Promise<boolean> {
  try {
    await execFileAsync('flox', ['auth', 'status'], { timeout: 15000, env });
    return true;
  } catch {
    return false;
  }
}

let probed: Promise<CatalogPreconditions> | undefined;

/**
 * Probe the preconditions once per test process. Each probe spawns the CLI, and
 * the guard runs in several suites, so the result is memoised.
 */
export function probeCatalogPreconditions(): Promise<CatalogPreconditions> {
  if (!probed) {
    probed = (async () => {
      const floxInstalled = await isFloxInstalled();
      return {
        skipFloxTests: process.env.SKIP_FLOX_TESTS,
        floxInstalled,
        authenticated: floxInstalled ? await hasFloxhubCredential() : false,
      };
    })();
  }
  return probed;
}

/**
 * Skip `ctx` unless the Flox Catalog can resolve packages for this process.
 *
 * Call it from a `setup`/`suiteSetup` hook or from the top of a test. Mocha's
 * `skip()` aborts the runnable by throwing, so the caller normally never sees
 * the `false`; callers still branch on it so the guard reads as a precondition
 * rather than as a side effect.
 */
export async function requireCatalogResolution(ctx: Skippable): Promise<boolean> {
  const reason = catalogSkipReason(await probeCatalogPreconditions());
  if (reason === undefined) {
    return true;
  }
  console.log(`⊘ Skipping test that resolves packages - ${reason}`);
  ctx.skip();
  return false;
}
