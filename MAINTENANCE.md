# Maintenance Policy

This project is maintained with one guiding principle: **stability first**.

## Rules

- Prefer small, targeted fixes over refactors. No aggressive rewrites.
- Every change must pass the full test suite (`npm test`) and a production build (`npm run build`) before it is pushed.
- Dependency updates are conservative: patch/minor updates only after tests pass; major version upgrades require explicit owner approval.
- New test materials may be sourced from public, openly licensed examples; never commit copyrighted course materials, API keys, or personal data.
- When the owner uploads a new source package, it is diffed against the current tree, checked for secrets, tested, and then published as an update commit with a changelog entry.
- Each maintenance change is summarized to the owner after it lands: what changed, why, test results, and the commit link.
- If a change cannot be verified, it does not ship.
