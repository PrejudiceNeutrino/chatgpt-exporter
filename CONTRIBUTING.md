# Contributing

Start with a small issue or pull request describing the expected behavior, a synthetic example and the Chrome version. Keep settings backward compatible and preserve complete mathematical expressions. Include a regression test for changed behavior.

Use Node 22.12+ in the 22 series. Run `npm ci`, `npx playwright install chromium --no-shell`, `npm run check`, `npm run e2e` and `npm run check:equations` in a clean checkout. Browser tests regenerate sample files. Review the diff before staging.

Never submit credentials, personal documents, real chat URLs or configured builds. Follow [SECURITY.md](SECURITY.md) for sensitive reports. Contributions are submitted under the project MIT license.
