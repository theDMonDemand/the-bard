# Changelog

## 0.7.0

- Add an experimental, opt-in GM-only combat diagnostic recorder with ordered, in-memory hook observations and turn grouping.
- Keep raw observations separate from Bard Cards and Tale exports; document uncertainties, console commands, and Forge testing.

## 0.6.3

- Clarify Bard Card, Chapter, Bard's Tale, and future Chronicle terminology.
- Give new automatic Combat Intro and Outro Bard Cards bold titles instead of Markdown headings, and present existing Chapter Card headings beneath Chapter titles without changing saved content.
- Document existing display and export ordering behavior and add ordering and Markdown export regression tests.

## 0.6.2

- Make Chapter titles larger than Bard Card headings and nest Chapter Bard Card headings beneath Chapter titles in Markdown exports.
- Offer a choice to keep or permanently delete a Chapter's Bard Cards, with an extra confirmation before deleting them, and count only actual Bard Cards.
- Ask for confirmation before manually ending a Chapter.

## 0.6.1

- Order chapter types with Combat, Travel, and Downtime first and Other last.
- Make chapter-entry level-three headings smaller than the chapter heading.
- Enable automatic Combat chapters by default for new configurations without changing saved preferences.

## 0.6.0

- Add optional, disabled-by-default automatic Combat chapters with editable opening and closing narration.
- Keep combat chapters associated with their Combat document and leave ambiguous resets or deletions for the GM to manage.

## 0.5.2

- Add Dialogue, Discovery, Roleplay, Downtime, Shopping & Trade, Quest & Decision, and Transition chapter types.
- Add GM-only chapter-header editing and confirmed deletion that preserves attached narration as standalone entries.
- Pass slash-prefixed chat input through Foundry's normal command processing while Bard's Tale is selected.

## 0.5.1

- Restore pointer interaction with the Bard's Tale tab context menu.
- Display the Markdown export timestamp in the user's local timezone.

## 0.5.0

- Add manually managed chapters with separately saved narration entries and GM editing.
- Add GM chapter and Tale actions to the Bard's Tale tab context menu.
- Include chapter titles and types in Markdown exports.

## 0.4.4

- Use Foundry's file-download utility for Markdown exports.

## 0.4.3

- Correct paragraph spacing and keep narration cards at their natural height.
- Add GM-only Markdown export and confirmed deletion of the current Tale.

## 0.4.2

- Render approved HTML-style bold, italic, headings, and paragraphs through the same safe card renderer as Markdown and the settings preview.
- Ensure narration cards fill the available panel width across all six themes.
- Add one dated opening entry when an empty Chronicle is initialized, without replacing existing entries.
- Add valid README and changelog manifest links.

## 0.4.1

- Remove temporary demonstration entries and display saved narration oldest first.
- Add an unsaved theme preview to Module Settings and GM-only confirmed entry deletion.
