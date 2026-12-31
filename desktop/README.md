# Build and test Mocklith desktop

The **Desktop builds** GitHub Actions workflow runs on demand. It packages and tests the native app on each operating system and uploads the result as a workflow artifact. It does not publish a release. For local builds, use Node 22.13 or later, npm, Python 3.12 or later, and the native OS for your target. Run from the repository root with a dedicated Python virtual environment.

```sh
npm ci --prefix apps/web
npm ci --prefix desktop/tools
python -m pip install ./apps/api pyinstaller
python desktop/tools/freeze.py
MOCKLITH_STANDALONE=1 NEXT_PUBLIC_API_URL=http://127.0.0.1:8416 npm run build --prefix apps/web
node desktop/tools/package.mjs
node desktop/tools/smoke.cjs
```

Use the workflow's environment variables for PowerShell. The web build writes to the same .next folder as the development server, so use a separate checkout if that server is running. The smoke test starts the built executable with a disposable profile and exercises both local servers, the curriculum, main pages, shutdown and persistence.

The Mac build has a local ad hoc signature. For public distribution, sign and notarize it with a Developer ID and sign the Windows executable with the publisher's code signing certificate. Review the license and required third-party notices before publication. No publisher credentials are included.

The npm distribution is an alternative for users with Node and Python installed. It installs the desktop runtime at first launch. The packaged desktop build contains the runtimes. Both use sandboxed renderer windows and open external application links in the default browser.
