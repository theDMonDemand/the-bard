# Development instructions

## General standards for Foundry modules

### People and workflow

- Brendan is the project owner, designer, and live tester. Microsoft Copilot assists with architecture and planning; GitHub Copilot (Cody) implements, tests, and handles releases when authorized.
- Brendan tests on The Forge, not a local Foundry installation. Do not assume a local Foundry instance is available or claim live behavior was tested without evidence. Brendan can use F12 console diagnostics; when useful, provide safe, copy-ready JavaScript and clear steps for collecting results without exposing sensitive data.
- Make small, incremental, backward-compatible changes. Inspect the current implementation and relevant history first, reuse existing patterns, and keep changes focused. Preserve working features, persistent data, identifiers, settings, and existing user preferences. Plan and test any necessary migration rather than silently resetting or overwriting data.
- Use documented Foundry VTT v14 APIs. Verify system-specific behavior, particularly Shadowdark behavior where applicable, rather than assuming it matches core Foundry or another system. Identify API and integration assumptions that require live verification.
- Protect GM-only information at every boundary, including capture, storage, rendering, export, logs, and diagnostics. Do not rely solely on hiding a UI control to protect sensitive information. Check permissions for privileged actions and avoid exposing hidden GM information to players.
- Preserve attribution, third-party notices and license obligations, and existing AI disclosure. Do not copy third-party code without checking its license and preserving required notices.

### Validation and releases

- Before changes, check the current manifest version and recent Git history. Inspect existing tests and release configuration rather than assuming their structure.
- Run tests and syntax checks appropriate to the change, add focused regression tests for changed behavior, and report failures or checks that could not be run. Automated tests and mocks do not replace testing in Foundry on The Forge; never present untested features as working.
- In the handoff, state what changed, what checks passed or failed, and what Brendan needs to test on The Forge. Provide concise reproduction or test steps, including relevant GM/player roles and console diagnostics where useful.
- Never modify a proven GitHub-to-Forge release pipeline without Brendan's explicit authorization. Preserve its identifiers, manifest and download URLs, release assets, and compatibility with existing installations. Inspect the actual pipeline before relying on or reusing it; do not assume automation exists.
- Do not publish a module release unless the task explicitly authorizes publication. A code commit, push, or instruction update is not authorization to create a tag, release, or release asset. Check whether a proposed action triggers publication before performing it.

### Future starter: DOPPLE

- DOPPLE is intended as a blank Foundry v14 module starter. Reuse these general development standards and, after inspection, the structure of The Bard's proven release pipeline without changing that pipeline.
- DOPPLE must contain no Bard-specific functionality, terminology, data, or UI. Give it its own appropriate identifiers and metadata; do not carry over The Bard's persistent data or user-facing content.

## The Bard-specific instructions

### Architecture and behavior

- A **Bard Card** is a fundamental narrative entry, including Intro, Outro, and other kinds of Card. A **Chapter** groups related Bard Cards and is ideally framed by Intro and Outro Cards. **Bard's Tale** is the complete current session record and may span multiple sessions. A **Chronicle** is a future collection of exported Tales, not an implemented Chronicle manager.
- Preserve standalone Cards as well as Chapter-associated Cards, chronological stored order, Markdown export, and GM-only authoring and management. The current display groups Cards under their Chapters and can therefore differ from stored/export order when entries are interleaved; do not silently change either behavior.
- Raw combat events are source material, not automatically Bard Cards. Automatic Combat Chapters currently create editable opening and closing Cards, not a record of rolls, damage, or outcomes. Preserve manual Chapter management and existing safeguards for ambiguous combat endings and multiple connected GMs.
- Never expose hidden GM information to players. The Tale panel is displayed to players, and its narration is stored in a world setting; GM-only authoring does not make that content private. Do not add hidden material to the shared Tale or assume world settings or client-side hiding provide secrecy; verify permissions and data flow before introducing any private content.
- Preserve Foundry chat behavior, including passing slash commands through to normal chat processing. Maintain safe narration formatting and rendering; do not render untrusted input as unrestricted HTML.

### Repository map and checks

- `module.json` defines module ID `the-bard`, Foundry v14 compatibility, the Shadowdark relationship, entry points, and the stable manifest and versioned download URLs. Do not rename the ID or break existing installations.
- `scripts/the-bard.js` implements the chat tab, settings, queued world-setting persistence, Chapters, combat integration, rendering, and Markdown export. Preserve the existing `narrationEntries` and `chronicleInitialized` setting keys and saved entry shapes; serialize related writes through the existing queue.
- `styles/the-bard.css` contains the module's presentation. `README.md` documents behavior, installation, attribution, legal notices, and AI disclosure; update relevant documentation when behavior changes.
- `tests/automatic-combat.test.cjs` uses Node's built-in test runner and Foundry mocks. Run `node --test tests/automatic-combat.test.cjs` for relevant changes and `node --check scripts/the-bard.js` for JavaScript syntax; extend coverage as appropriate. These checks do not establish live Foundry, Shadowdark, or Forge compatibility.
- The manifest on `main` is the stable installation URL and points to a versioned GitHub release ZIP. Preserve that relationship and inspect the actual release process before any authorized release; a release should not be inferred from a routine commit.
