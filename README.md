# The Bard

A narrative chronicler for Foundry VTT that will eventually transform gameplay events into storytelling.

## Phase 1

This is the minimal setup for Foundry VTT Version 14 and the Shadowdark RPG system. At this stage, The Bard only registers an initialization hook and writes a confirmation message to the browser console. It does not track or narrate gameplay.

## Install in Foundry

After the repository is publicly accessible and the `v0.1.0` release ZIP is published, install it from **Setup → Add-on Modules → Install Module** using this manifest URL:

`https://raw.githubusercontent.com/theDMonDemand/the-bard/main/module.json`

Foundry reads the manifest from that URL and uses its `download` field to retrieve the release ZIP. The release asset is expected at:

`https://github.com/theDMonDemand/the-bard/releases/download/v0.1.0/the-bard.zip`

