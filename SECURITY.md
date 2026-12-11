# Security Policy

## Scope
Security reports include vulnerabilities in Behavior Pack scripts, pack definitions, persistence, ownership/command logic, packaging, validation, and repository automation. This is a Minecraft Bedrock add-on, not a hosted service.

## Report privately
Use GitHub's **Report a vulnerability** feature in the repository Security tab. Do not publish exploit instructions, weaponized save files, credentials, private worlds, or personal data in public issues. The repository owner must enable private vulnerability reporting under repository Security settings.

Include the affected commit, file/feature, Bedrock/API version, single-player or multiplayer context, minimal reproduction in a disposable world, expected/observed behavior, and impact. Test only worlds and servers you own or are authorized to test.

## Response
Reports are triaged by severity and reproducibility. The maintainer investigates, prepares a fix, adds a regression test, audits the patch, and coordinates a corrected release where appropriate. Please allow time for remediation before public disclosure.

## Compatibility baseline
The current target is Bedrock 26.70 and stable \`@minecraft/server\` 2.12.0. This target is not a claim that every feature has been runtime-tested on every device.
