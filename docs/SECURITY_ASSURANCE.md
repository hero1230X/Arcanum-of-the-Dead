# Security, testing, and audit assurance system

**Status:** Initial assurance framework. It is stricter than a basic JSON linter; it does not claim to prove game behavior correct.

## 1. Assurance objective

Each change passes independent layers that detect different failure classes. A pass means the checks that actually ran found no issue within their stated coverage. It does not mean the add-on is bug-free, exploit-proof, or verified in Minecraft.

| Level | Evidence | What it establishes |
|---|---|---|
| A — static | Strict JSON parsing, manifests/UUIDs, identifier and asset-reference graph, source-policy checks | Internal consistency and absence of selected forbidden patterns |
| B — automated | Regression tests, JavaScript syntax, CodeQL, Creator Tools CLI | Reproducible properties and detected classes of code/content defects |
| C — integration | Pack import, entity/item/animation behavior, persistence, multiplayer, add-on conflicts | Actual engine behavior in defined scenarios |
| D — release | Full Creator Tools validation, repeatable package, clean import, Android/device test, final audit | Evidence for one exact artifact in tested environments |

No level substitutes for the next. Release notes must state which levels passed and which were not run.

## 2. Threat model

### Assets
- World stability, tick performance, and save integrity.
- Player progression, soul/resource balances, inventory, and ownership data.
- Undead ownership, command capacity, evolution state, and entity lifecycle.
- Pack identity, dependencies, geometry, animations, textures, and localization.
- Repository history, reviewed source, CI workflows, and release artifacts.

### Trust boundaries
1. **Player/client → server script:** event payloads, targets, item uses, commands, and player-controlled timing are untrusted.
2. **World/entity/save → script:** entities may be invalid, unloaded, removed, duplicated, externally modified, or restored from old data.
3. **Other add-ons → this add-on:** shared worlds may contain identifier collisions, injected entities, modified tags, or conflicting behavior.
4. **Source tree → game loader:** manifests, JSON, paths, identifiers, geometry, animations, and textures must agree.
5. **Contributor/change → main:** pull requests, Actions workflows, dependencies, and packages are supply-chain boundaries.

### Threat-to-control mapping

| Threat | Required controls | Evidence |
|---|---|---|
| Forged/stale ownership | Server-side owner check at every privileged operation; fail closed if identity cannot be established | Unit and multiplayer tests |
| Duplicate rewards/spawns/evolution | Idempotency marker, atomic precondition check, rollback or safe failure | Repeat/concurrency regression tests |
| Resource/event spam | Per-player and global rate limits, cooldowns, bounded collections and per-tick work | Boundary and stress tests |
| Malformed/stale save data | Version/schema validation, field/range limits, safe migration | Corrupt/old-save tests |
| Invalid entity/component | Validity checks and guarded access at event boundaries | Removal/unload tests |
| Unsafe command use | Prefer typed APIs; never concatenate untrusted values into commands; documented exception review | Static scan and adversarial tests |
| Broken BP/RP mapping | Identifier, geometry, animation, controller, texture, and dependency graph checks | Static audit and Creator Tools |
| Malicious source/action/dependency | SHA-pinned Actions, least privilege, CodeQL, Dependabot, secret scanning | GitHub security and CI |
| Path/packaging manipulation | Reject symlinks/path traversal; inventory and ZIP integrity checks | Packaging tests |
| Add-on conflict/performance | Compatibility and performance tests with another pack and realistic survival settings | Integration matrix |

## 3. Runtime security rules for gameplay code

Static analysis cannot reliably infer gameplay authorization, so each feature must supply explicit tests.

### Input and authority
- Treat every event field and player-selected value as untrusted.
- Validate types, finite numeric values, integer bounds, string lengths, and allowlisted identifiers.
- Resolve targets on the server; verify validity, expected dimension, range, and eligibility immediately before mutation.
- Check ownership and permissions at the operation boundary, not only when opening UI or selecting a target.
- Fail closed when ownership, required components, persistence, or configuration is unavailable.
- Never trust a client-visible name, UI state, tag, or supplied entity identifier as the sole authority for a privileged action.

### Economy, command, progression
- Centralize resource debits/credits, progression transitions, ownership, and command-capacity accounting.
- Validate preconditions before mutation; make costs/rewards transactional where the API permits.
- Prevent negative balances, overflow, unbounded values, duplicate claims, repeated events, and race-like event delivery.
- Check command capacity on the server immediately before spawning/registering an undead.
- Bound active minions, pending operations, stored history, and per-tick scans. Unbounded collections are release blockers.

### Persistence
- Use a versioned namespace and one persistence service.
- Validate stored records before applying them; reject unknown versions and invalid fields safely.
- Clamp numeric ranges and enforce serialized payload-size limits.
- Test each supported migration explicitly.
- Do not store secrets or unnecessary personal information.
- Corrupt, missing, or partial data must never grant ownership, currency, permissions, or army capacity.

### Lifecycle and reliability
- Assume entities/components can disappear between event delivery and deferred work.
- Make subscriptions single-registration and transitions idempotent.
- Clean up transient per-player state on leave/entity removal where supported.
- Avoid heavy scans every tick; use event-driven work and bounded batches.
- Log invariant/security failures without printing secrets or sensitive world data.

### Forbidden/high-risk APIs
No \`eval\`, \`new Function\`, dynamic imports, \`require\`, Node built-ins, arbitrary network requests, remote code execution, external script loading, hidden telemetry, credential collection, or arbitrary file access in pack scripts. Command execution APIs are discouraged and require documented necessity, fully validated arguments, malicious-input tests, and explicit review.

## 4. Repository and supply-chain controls

Keep these controls enabled:
- \`Protect-main\`: pull request required, force pushes blocked, deletions restricted, no bypass actors.
- Require the \`release-security-gate\` status check before merge (one owner-side ruleset edit is still required; section 9).
- CI token is read-only by default; only CodeQL receives \`security-events: write\`.
- Pin every third-party GitHub Action to a full 40-character commit SHA; let Dependabot propose reviewed updates.
- Run CodeQL for JavaScript/TypeScript and Python.
- Keep GitHub secret scanning and push protection enabled; never place secrets in this public repository.
- Enable Dependabot alerts/security updates and private vulnerability reporting where available.
- Never use \`pull_request_target\` to execute pull-request code.
- Treat workflow changes as security-sensitive code.

## 5. Automated assurance pipeline

\`.github/workflows/security-assurance.yml\` runs on PRs, pushes to main, manual dispatch, and weekly schedule. It has three independent analyses and one aggregate gate.

### A. Project-specific static audit
Checks:
- strict UTF-8 JSON parsing, duplicate-key rejection, no non-standard numeric constants, file-size limits;
- pack manifests, unique UUIDs, reciprocal BP/RP dependency UUIDs/versions, engine target and stable Script API pin;
- pack tree symlink/path checks;
- custom BP entity and RP client-entity identifier uniqueness/mapping;
- geometry identifiers, duplicate bones, parent references, client geometry, texture, animation, animation-controller and render-controller references;
- script imports resolve locally or are declared in manifests;
- selected unsafe APIs and forbidden dynamic-code/network/Node patterns;
- high-confidence hard-coded credential formats;
- full-SHA Actions pinning, explicit workflow permissions, and rejection of dangerous workflow triggers.

This is project-specific consistency/policy analysis, not a full Minecraft JSON schema implementation or formal proof.

### B. Minecraft Creator Tools CLI
The official \`@minecraft/creator-tools\` CLI runs against a staged project with standard \`behavior_packs/\` and \`resource_packs/\` folders. It validates content using Minecraft-oriented rules. CI pins the package version to keep validator behavior reproducible. Review findings; do not blindly mass-auto-fix. Full reports should be preserved for release candidates.

### C. CodeQL
CodeQL analyzes JavaScript/TypeScript and Python with security-extended queries. Alerts must be triaged. A green CodeQL job means the analysis completed; it does **not** mean no alerts were found. GitHub code-scanning merge protection can additionally block selected severities.

### D. Aggregate gate
\`release-security-gate\` passes only if the static audit/tests, Creator Tools validation, and CodeQL analyses all pass. Make it required in \`Protect-main\`.

## 6. Local commands

Prerequisites: Python 3.10+, Node.js 22+, npm 10+.

\`\`\`bash
python tools/validate_project.py
python tools/security_audit.py
python -m unittest discover -s tests -v
node --check behavior_pack/Arcanum_BP/scripts/main.js
python tools/prepare_creator_tools_project.py --output ./build/creator-tools-project
npx --yes @minecraft/creator-tools@0.23.1 validate addon -i ./build/creator-tools-project --json
python tools/package_addon.py
\`\`\`

Packaging is not a substitute for validation. The package builder runs structural validation; CI runs the broader security assurance workflow.

## 7. Feature test matrix

| Feature | Required automated cases | Required integration cases |
|---|---|---|
| Resources | zero, negative, max, overflow, duplicate debit/credit, invalid save | death/rejoin, save/reload, multiplayer |
| Spells | invalid target, wrong dimension, range boundary, cooldown, rapid repeats | PvE, configured PvP policy, lag, multiplayer |
| Ownership | owner/non-owner, missing owner, offline owner, stale entity | two-player world, relog, recovery |
| Summoning/capacity | capacity boundary, spam, duplicate event, failed-spawn rollback | survival costs, chunk unload/reload |
| Evolution | invalid tier, insufficient cost, duplicate trigger, interrupted transition | reload mid-transition, multiplayer contention |
| AI/combat | invalid target, ally protection, target removal, stuck recovery | terrain, crowded fights, other add-ons |
| Persistence | current/old version, missing/partial/corrupt/oversize data | close/reopen, backup/restore |
| Items/blocks/recipes | invalid inputs, permissions, crafting outputs, duplication | actual crafting and interaction |
| Models/animations | missing references, bone mismatch, controller transitions, texture paths | rendering, equipment attachment, every tier |
| Packaging | missing manifests, wrong UUID, duplicate paths, corrupt archive | clean import on target platform |

Every bug fix should add a regression test that fails before the fix whenever the behavior is automatable.

## 8. Release readiness and confidence

A release candidate is **theoretically ready for device testing** only when:
1. static audit errors are resolved;
2. unit/regression tests pass;
3. Creator Tools full validation has no unresolved errors;
4. CodeQL alerts are triaged, with no unaccepted critical/high findings;
5. package inventory, path, uniqueness, and ZIP integrity checks pass;
6. feature test matrix is complete or exclusions are documented and approved;
7. multiplayer, save/reload, and add-on compatibility tests have been exercised;
8. exact commit, tool versions, test results, package SHA-256, and known limitations are recorded.

Never describe an Android build as Android-verified until it has actually been installed and tested there. Static/CI gates provide strong theoretical confidence, not proof of runtime correctness.

## 9. Owner-side GitHub settings still required

The connected GitHub tool can inspect rulesets but cannot edit them. In GitHub open:

\`Settings → Rules → Rulesets → Protect-main → Edit\`

Add **Require status checks to pass** and select the check:

\`release-security-gate\`

Enable **Require branches to be up to date before merging** if offered, save, and keep the bypass list empty.

Also review:
- \`Settings → Code security and analysis\`: confirm secret scanning, push protection, Dependabot alerts, and Dependabot security updates.
- Repository \`Security\` tab: enable private vulnerability reporting.
- \`Settings → Actions → General\`: set default \`GITHUB_TOKEN\` permission to read-only; jobs may request narrowly scoped extra permissions.

Until the required check is added, CI runs but the ruleset does not yet force it to pass before merge.
