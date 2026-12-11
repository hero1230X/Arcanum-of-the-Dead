# Security incident response

1. **Contain:** stop publishing the affected artifact and disable/mitigate the affected feature if safe. Preserve evidence.
2. **Reproduce:** use a disposable world and minimal test case. Preserve commit, package, logs, and version data.
3. **Assess:** record affected Bedrock versions, single/multiplayer paths, impact, preconditions, and reproducibility.
4. **Fix:** make the smallest complete correction and add a regression test.
5. **Audit:** run static audit, unit tests, Creator Tools, CodeQL, package integrity, and applicable manual tests.
6. **Release:** merge through protected PR; publish corrected artifact with version and SHA-256; document affected versions and mitigation.
7. **Improve:** record root cause and add the missing preventive control/test.

Never ask reporters to post secrets, private worlds, or weaponized exploit details publicly. Use private vulnerability reporting.
