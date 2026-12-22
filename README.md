# The Bard

A narrative chronicler for Foundry VTT that will eventually transform gameplay events into storytelling.

## v0.2.1 prototype

The Bard adds a **Bard's Tale** tab beside Chat in Foundry VTT v14. A GM can use **Post Test Message** to display a sample entry in that tab only. The message is kept in client memory for the current page session so it remains visible across chat rerenders; it is not a ChatMessage and is not saved to the world.

The tab is an experimental extension of Foundry's rendered chat DOM because Foundry v14 does not provide a documented API for registering nested chat tabs. Its navigation is placed outside the scrollable chat log, and selecting Bard's Tale hides only that log area. Damage Log should be disabled while testing because both modules manipulate the chat tab interface.

The GM-configurable **Enable Bard's Tale Tab** setting is under **Game Settings → Configure Settings → The Bard**. It is enabled by default. Foundry prompts for a reload when the setting changes.

## Install in Foundry

Install or update from **Setup → Add-on Modules → Install Module** using the stable manifest URL:

`https://raw.githubusercontent.com/theDMonDemand/the-bard/main/module.json`

Foundry reads the manifest from that URL and uses its `download` field to retrieve the versioned release ZIP.
