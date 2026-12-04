/**
 * Makes `require` available to CommonJS packages (like gocardless-nodejs) when
 * they're bundled into an ES module function. Without this, bundling can fail
 * at runtime with: Dynamic require of "os" is not supported.
 * Must be the FIRST import in any .mjs function.
 */
import { createRequire } from 'node:module';

// import.meta.url only exists when this really runs as an ES module.
// (Don't test `typeof require` here: esbuild rewrites it to its own stub.)
if (typeof globalThis.require === 'undefined' && import.meta.url) {
  globalThis.require = createRequire(import.meta.url);
}
