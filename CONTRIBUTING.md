# Contributing safely

## Change process
1. Use a focused branch and pull request; do not push directly to \`main\`.
2. Include matching Behavior Pack and Resource Pack changes when a feature crosses pack boundaries.
3. Add or update tests and documentation in the same pull request.
4. Run the commands in \`docs/SECURITY_ASSURANCE.md\`.
5. Complete the security review checklist below.

## Required pull request evidence
- Summary, scope, and affected identifiers/assets/scripts.
- Actual validation commands and results.
- Security implications: player input, authority/ownership, multiplayer, persistence, limits, and error handling.
- Automated tests and adversarial/boundary cases.
- Manual test plan, or a reason why in-game testing is not yet applicable.
- Known limitations and compatibility assumptions.

## Engineering rules
- Treat player-controlled values, event payloads, entity state, saved data, and other add-ons as untrusted.
- Enforce authority and ownership in server-side logic at every privileged operation; UI visibility is not authorization.
- Validate types, allowlists, ranges, and string lengths before use.
- Bound loops, collections, per-tick work, active minions, and event rates.
- Use idempotent state transitions and transactional checks for costs/rewards/spawning.
- Version and validate persistent data; fail closed on invalid ownership or corrupted state.
- Prefer typed Script API operations over command strings. Any command-execution API needs a documented justification, validated arguments, adversarial tests, and review.
- Do not add \`eval\`, dynamic code loading, Node.js APIs, network clients, remote script loading, or arbitrary file access to pack scripts.
- Pin stable Script API dependencies and review all API upgrades.
- Never commit credentials, private world data, or unnecessary player information.
- Never weaken CI or branch protection to silence a failing check.

## Definition of done
A feature is not complete merely because JSON parses or the pack imports. Apply the feature test matrix and release readiness criteria in \`docs/SECURITY_ASSURANCE.md\`.
