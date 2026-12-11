# Security test matrix and audit record

For each feature PR mark every row Pass, Fail, N/A (with reason), or Not run. Not run is not pass.

| Category | Required test | Evidence |
|---|---|---|
| Input | wrong type, missing value, malformed ID, oversize string | test name/output |
| Numeric bounds | NaN, Infinity, negative, zero, maximum, maximum+1, fractional integer | boundary-test output |
| Authorization | owner, non-owner, missing owner, offline owner, stale entity | tests + multiplayer notes |
| Replay/race | repeated event, rapid burst, interrupted action | idempotency output |
| Resource control | command limit, rate limit, max work batch | stress/boundary output |
| Persistence | current/old version, unknown version, corrupt/partial/oversize save | migration tests |
| Legion memorial | owner-scoped records, progression snapshot validation, bounded history, duplicate death events, resurrection reservation, failed registry/cleanup recovery | `army-memorial.test.js` and `army-resurrection.test.js` |
| References | identifiers, geometry, textures, animation, controllers, sounds | static audit report |
| API compatibility | stable dependency pin and documented API calls | manifest + Creator Tools |
| CI security | action SHA pins, token permissions, CodeQL, secrets | Actions run URL |
| Package | inventory, unique paths, no traversal, ZIP integrity, SHA-256 | artifact manifest |
| Runtime | clean import, content log, survival, save/reload, multiplayer, add-on conflicts | world/version/device report |

## Audit record template
- Commit / PR:
- Bedrock version:
- Script API version:
- Creator Tools version:
- Static audit:
- Regression tests:
- Creator Tools:
- CodeQL alert triage:
- Package SHA-256:
- Manual scenarios:
- Known limitations / accepted risks:
- Reviewer / date:
