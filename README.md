# The Bard

A narrative chronicler for Foundry VTT that will eventually transform gameplay events into storytelling.

## Current functionality

The Bard adds a **Bard's Tale** tab beside Foundry's normal Chat tab. When the GM selects Bard's Tale, the existing chat input submits narration there instead of creating a ChatMessage. Select **Chat** to use the normal chat input and message history as usual. Only the GM can submit Bard's Tale entries.

Narration is saved in the world and appears for users in that world after reloads, oldest first. Basic Markdown formatting is supported for bold, italic, bold italic, headings, and paragraphs; raw HTML is displayed as text. Entries are shown in Bard's Tale only and use the selected message appearance. A GM can right-click an entry and choose **Delete**, then confirm its permanent removal.

The GM-configurable **Message Appearance** setting offers Classic Scroll, Illuminated Chronicle, Adventurer's Journal, Royal Scribe, Dark Grimoire, and Tavern Ledger. Adventurer's Journal is the default. A sample beneath the setting previews the selected appearance before saving. **Enable Bard's Tale Tab** controls whether the tab is shown and requires a reload when changed.

The tab extends Foundry's rendered chat sidebar. Damage Log should be disabled while testing because both modules modify the chat tab interface.

## Install in Foundry

Install or update from **Setup → Add-on Modules → Install Module** using the stable manifest URL:

`https://raw.githubusercontent.com/theDMonDemand/the-bard/main/module.json`

Foundry reads the manifest from that URL and uses its `download` field to retrieve the versioned release ZIP.
