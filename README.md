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

The long-term goal is to capture combat events, exploration, dialogue, and character actions as a structured narrative that can be edited and eventually enhanced with AI-generated narration and voiceovers. Event capture, AI narration, and voiceovers are not implemented.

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
