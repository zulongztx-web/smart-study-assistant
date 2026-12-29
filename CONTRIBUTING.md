# Contributing

Thanks for helping students preview, review, and consolidate their courses faster.

## Getting started

```bash
npm install
npm run dev
npm test
```

## Guidelines

- Keep the local-first principle: no feature should require uploading documents or API keys to a project server.
- Never commit API keys, personal data, or copyrighted course materials. Use the built-in demo data or synthetic examples in tests.
- Add or update tests for parser, chunking, and question-generation changes (`src/utils/__tests__/`).
- Describe in your pull request what changed, why, and how you verified it.

## Reporting issues

Please include the material type (PDF/PPTX/MD/TXT), what you expected, what happened, and — if possible — a minimal synthetic example that reproduces the problem.
