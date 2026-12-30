# Publication checklist

This is a private release candidate. Publication requires separate owner approval.

- [ ] Decide whether to share the existing history, including author email and historical references, or retain this repository privately and publish a fresh reviewed snapshot in a separate repository. Check documentation links if the repository moves.
- [ ] Review product naming and trademark permissions, MIT ownership and third-party notices. Confirm attribution for new assets.
- [ ] Enable private vulnerability reporting, confirm the security contact route and review repository access, workflows, issues and releases before changing visibility.
- [ ] In a fresh checkout without local configuration or OAuth environment variables, follow [the verification steps](../CONTRIBUTING.md). Check the screenshots with `node scripts/screenshots.mjs`. Inspect regenerated samples before replacing any tracked files.
- [ ] Run `node scripts/archive.mjs`. Unzip and load the folder in a clean Chrome profile. Verify the manifest has no client, key, identity or Google host access. Check both license files. Scan history, staged tree and extracted archive, including metadata and images. Record the archive SHA-256.
- [ ] Smoke-test Word and PDF, and review equation limitations. Keep real Google import marked unverified until a separate authorized test. Never ship the configured test build.
- [ ] After approval, choose a release tag and attach the verified ZIP and checksum. Chrome Web Store submission is separate.

## Candidate verification, 2026-12-29

Version 0.2.15 passed type checking, lint, 565 automated tests, production build, all five browser suites and 186 offline clipboard cases in a separate checkout without local OAuth configuration. Pagination covered 40 cases and 120 PDF pages. Google APIs were simulated. The 174 live clipboard results are prior evidence, not a new live run.

The 54-file ZIP loaded in Chromium after extraction. Its manifest requests storage only and omits OAuth, Google host access and the optional public key. Both notice files were present. The SHA-256 below identifies this build. Repacking can change timestamps and the digest.

```
0951ff70628c86d1b56f7f626bed681941f8481f795e5aaf49e4b8760617f526
```

Review the [OpenAI brand guidelines](https://openai.com/brand/) before public distribution. Using ChatGPT in the product name raises a trademark concern even with an independence disclaimer.
