# The Bard

*Every adventure deserves a storyteller.*

**The Bard** is a personal Foundry Virtual Tabletop module designed to transform gameplay events into a readable narrative.

Developed for Foundry VTT v14 and the Shadowdark RPG system, The Bard separates storytelling from mechanical chat messages through a dedicated **Bard's Tale** tab.

### Current Features

- A separate Bard's Tale chat interface.
- GM-authored narration submitted through the existing chat input and saved persistently in the world.
- Safe formatting for bold, italic, headings, and paragraphs.
- Six selectable Bard Card appearances, with a live settings preview.
- A persistent opening Bard Card when Bard's Tale is first initialized.
- GM-managed chapters with editable titles and twelve types: Combat, Travel, Downtime, Dialogue, Discovery, Exploration, Quest & Decision, Rest, Roleplay, Shopping & Trade, Transition, and Other.
- Optional automatic Combat Chapters with editable opening and closing Bard Cards; enabled by default for new configurations.
- GM-only Chapter editing and confirmed deletion, with a choice to keep its Bard Cards or permanently delete them after an additional confirmation.
- GM-only editing and confirmed deletion of Bard Cards.
- GM-only Markdown export and confirmed deletion of the current Tale from Module Settings.
- A setting to enable or disable the narration tab.

The long-term goal is to transform combat events, exploration, dialogue, and character actions into a structured narrative that can be edited and eventually enhanced with AI-generated narration and voiceovers. The development version includes an experimental raw combat diagnostic; narrative interpretation, AI narration, and voiceovers are not implemented.

### Managing the current Tale

**Bard's Tale** is the current narrative record, usually for one session but potentially spanning several. It contains Chapters and standalone Bard Cards. A **Bard Card** is one manually or automatically created narrative entry; a **Chapter** groups related Bard Cards and may begin and end with Intro and Outro Cards. A **Chronicle** is a future collection of exported Tales; Chronicle management is not implemented.

Right-click **Bard's Tale** as GM to start or end a Chapter, export, or delete the current Tale. Ending a Chapter requires confirmation. End the active Chapter before starting another. Right-click a Chapter title to edit or delete it. Deletion defaults to keeping its Bard Cards as standalone entries in their original order; choosing to delete them requires an additional confirmation. Right-click a Bard Card to edit or delete it.

When Bard's Tale is selected, input beginning with `/` is passed to Foundry's normal chat-command processor instead of being saved as narration. This preserves commands such as `/r 1d20` and `/roll 2d6` without changing the selected tab.

In The Bard's Module Settings, **Export Current Tale** downloads the saved Chapters and Bard Cards as Markdown in stored order, with an export date, without deleting anything. **Delete Current Tale** permanently clears the world's Bard's Tale only after confirmation; it does not delete normal chat or create a replacement Tale.

The display groups each Bard Card under its Chapter. If saved Cards and Chapters are interleaved, this grouping can differ from their stored order in the export.

Markdown exports use a level-one heading for Bard's Tale and level-two headings for Chapters. Bard Card headings are nested beneath the Tale, or beneath their Chapter when grouped, while preserving their relative hierarchy.

### Automatic Combat Chapters

**Automatic Combat Chapters** is enabled by default for new configurations; existing saved preferences are preserved. When enabled in The Bard's Module Settings, it creates an editable Combat Chapter and opening Bard Card when a new combat starts. Ending that combat normally adds an editable closing Bard Card and closes its Chapter. The feature does not change combat mechanics or record rolls, damage, or outcomes.

Only one automatic combat chapter can be managed at a time, and an existing active chapter is left untouched. If a combat is reset or deleted without a confirmed normal end, its chapter remains open for the GM to manage. If more than one GM is connected, automatic combat changes are paused to avoid conflicting writes. Use only one GM browser session while this feature is enabled. Enabling the setting does not retroactively create chapters for combats already in progress.

### Experimental combat diagnostic

This development-only recorder is separate from Bard Cards, Chapters, world settings, and Tale exports. It starts only when a GM explicitly calls it in the browser console, keeps at most 10,000 observations in that GM browser's memory, and loses them on reload. Each GM browser records independently; no events are synchronized or recovered after disconnect. Do not share a dump publicly: it can contain hidden names, UUIDs, rolls, targets, and other private information. Console output or a copied dump is no longer protected by the recorder.

On a private development installation, open F12 as GM and run:

```js
TheBardCombatRecorder.start()
TheBardCombatRecorder.mark("before attack")
TheBardCombatRecorder.dump()
TheBardCombatRecorder.grouped()
TheBardCombatRecorder.stop()
TheBardCombatRecorder.clear()
```

`mark` requires a selected combat and active recording. `start` and `stop` are safe to repeat; `stop` retains the buffer, while `clear` removes it without stopping. `dump()` returns a copy in original local hook order with timestamps, sequence numbers and a `dropped` count. `grouped()` presents consecutive stretches of the same combat, round and turn without rearranging that order. To copy a dump in the browser console, use `copy(JSON.stringify(TheBardCombatRecorder.dump(), null, 2))`.

The recorder observes combat and combatant document hooks, chat-message creations and updates, HP-value updates, and position updates and movement hooks. When started with a combat selected, it also snapshots its combatants. Events from combat hooks identify the hook's combat; other events are associated only with the currently selected combat and turn, not proven to belong to that encounter or combatant. Events without a selected combat are not recorded unless their hook supplies a combat. The GM's local sequence is not a global server order. A deleted combat is recorded as deletion, not a confirmed normal ending; joining late and tracker resets or reordered turns can leave boundaries incomplete.

Chat snapshots include roll totals, formulas, available die results and Shadowdark roll configuration, with message IDs connecting updates to the same message. A reroll flag is an observation, not a completed action or a proven link to another message. HP updates record the new value separately from rolled values; a previous value, actual delta, damage/healing cause and whether a roll was applied are **not established**. `updateToken` and `moveToken` can describe the same movement: they are separate hook observations, not two actions. Not every action produces a supported hook or chat message.

#### Evidence and Forge test plan

The supplied Foundry 14.371 / Shadowdark 4.1.3 dump observed `combatStart`, `combatTurn`, and `combatRound` before the corresponding `updateCombat`, which contained the new round/turn; `deleteCombat` followed the marked end. It showed attack, check, spell and damage roll snapshots in `createChatMessage` / `updateChatMessage`; attack actor, item and target UUIDs; and spell cast metadata including `damage` or `healing`. The healing roll itself was typed `damage`, so the roll type alone is insufficient. Initiative messages lacked Shadowdark metadata. The dump did not exercise a save or establish a universal combat-end hook.

Same-message IDs directly connect the damage-roll updates, including a two-update damage reroll. The observed main rerolls had new message IDs and reroll flags, but no demonstrated parent ID. Shadowdark 4.1.3's tagged source likewise creates a new message for a main reroll and updates the same message for damage rerolls; matching an earlier message by actor, item, or timing remains a hypothesis. One marked reroll updated an unrelated older message, demonstrating why proximity is insufficient. The dump showed new actor HP values after marked damage, but not old values; its marked healing produced no actor update. Movement generated both `updateToken` and `moveToken`; the latter contained origin, destination and method but no user ID in the probe. The add-combatant marker did not demonstrate a combatant hook; the generic combatant hooks are included for further verification, not claimed as observed.

Before any release, test the development files privately on Forge:

1. As GM, start before combat creation; add/remove combatants, roll initiative, start, advance, go backwards, reset, and end/delete. Check ordering, identity, grouping and missing boundaries; repeat with two combats and while joining an existing one.
2. With marked steps, test attacks, checks, saves, spell casts, healing, main and damage rerolls, separate repeated attacks, and damage application including capped healing and manual HP edits. Compare rolls, message IDs, target UUIDs and actual sheet values; do not infer links from timing. Test a player-originated roll and HP change while the GM records.
3. Move linked and unlinked tokens by dragging, keyboard and other available methods, including a token other than the current combatant. Compare both movement hooks, identity, coordinates and user IDs; check for duplicate observations and missed updates.
4. On a player client, confirm the recorder API is absent and no diagnostic data appears in Bard's Tale, settings, exports or console; repeat after reconnect. As GM, confirm start/stop/clear, reload loss and existing Cards, Chapters and Markdown export. Multiple GM sessions should each have independent logs.

To investigate whether old HP is available on the GM client, the following temporary, GM-only probe logs local `preUpdateActor` and `updateActor` observations. Run it in the GM console, make one GM-originated HP edit and one player-originated edit, then inspect `TheBardHpProbe.dump()` and call `TheBardHpProbe.stop()`. A pre-update event is only a proposed update, not proof it succeeded; pre-operation hooks may only run on the requesting client. Reload also removes this probe.

```js
(() => {
  if (!game.user?.isGM) throw new Error("GM only");
  if (globalThis.TheBardHpProbe) throw new Error("Probe already installed; stop it first");
  const rows = [];
  const capture = (kind, actor, changes, userId) => {
    if (!game.user?.isGM) return;
    const hp = changes["system.attributes.hp.value"] ?? changes.system?.attributes?.hp?.value;
    if (hp === undefined) return;
    rows.push({ kind, time: new Date().toISOString(), actorUuid: actor.uuid,
      currentHp: actor.system?.attributes?.hp?.value ?? null, proposedOrNewHp: hp,
      userId: userId ?? null });
  };
  const pre = Hooks.on("preUpdateActor", (actor, changes, options, userId) => {
    capture("preUpdateActor", actor, changes, userId);
  });
  const post = Hooks.on("updateActor", (actor, changes, options, userId) => {
    capture("updateActor", actor, changes, userId);
  });
  globalThis.TheBardHpProbe = {
    dump() {
      if (!game.user?.isGM) throw new Error("GM only");
      return JSON.parse(JSON.stringify(rows));
    },
    stop() {
      if (!game.user?.isGM) throw new Error("GM only");
      Hooks.off("preUpdateActor", pre);
      Hooks.off("updateActor", post);
      delete globalThis.TheBardHpProbe;
    }
  };
})();
```

## Personal Project and AI Disclosure

**This is an independent, personal hobby project, developed for my own tabletop gaming group.**

The Bard is designed and developed with extensive assistance from artificial intelligence, including AI-assisted programming, debugging, architectural planning, and creative development.

The use of AI is intentional, transparent, and fundamental to this project's development process.

I respect that others may have different opinions about AI-generated or AI-assisted software. However, this repository is not intended to host debates about those methods.

**If you object to AI-assisted development, this project is probably not for you. You are welcome to move along.**

The project is provided publicly for technical convenience, not as a commercial product or a promise of ongoing support.

## Acknowledgments

Special thanks to **Alan Davies (cs96and)**, creator of [Damage Log](https://codeberg.org/cs96and/FoundryVTT-damage-log).

Damage Log's approach to separating information into a dedicated Foundry chat tab provided valuable inspiration and a technical reference during The Bard's development. The Bard is an independent implementation and does not include Damage Log source code.

The Bard is an independent project and is not affiliated with, endorsed by, or maintained by the Damage Log developer.

## Installation

Install or update The Bard in Foundry using the stable GitHub-hosted manifest:

`https://raw.githubusercontent.com/theDMonDemand/the-bard/main/module.json`

Foundry reads the manifest from that URL and uses its `download` field to retrieve the versioned release ZIP. [View The Bard on GitHub](https://github.com/theDMonDemand/the-bard).

## License and Third-Party Notices

This project is intended primarily for personal use.

All applicable third-party copyright notices, licenses, and attribution requirements must be preserved. Any source code incorporated from other projects remains subject to its original license terms.

No additional rights to third-party software are claimed.
