# The Bard

A narrative chronicler for Foundry VTT that will eventually transform gameplay events into storytelling.

## v0.3.2 visual prototypes

The GM can preview three visual treatments for Bard's Tale cards using the **A · Classic Scroll**, **B · Illuminated Chronicle**, and **C · Adventurer's Journal** buttons. Each style shows the same three sample entries so their readability and spacing can be compared in Foundry's narrow chat sidebar. These are CSS-only styles and use no external image assets.

The **Post Test Message** button remains separate and adds one sample sentence to Bard's Tale only. It is not a Foundry chat message and is retained for the current page session when chat rerenders. The previews do not automate narration or track combat.

The tab remains an experimental extension of Foundry's rendered chat DOM. Damage Log should be disabled while testing because both modules manipulate the chat tab interface.

The GM-configurable **Enable Bard's Tale Tab** setting remains under **Game Settings → Configure Settings → The Bard**. It is enabled by default and Foundry prompts for a reload when changed.

## Install in Foundry

Install or update from **Setup → Add-on Modules → Install Module** using the stable manifest URL:

`https://raw.githubusercontent.com/theDMonDemand/the-bard/main/module.json`

Foundry reads the manifest from that URL and uses its `download` field to retrieve the versioned release ZIP.
