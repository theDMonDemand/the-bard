Hooks.once("ready", () => {
  if (!game.user?.isGM || globalThis.TheBardCombatRecorder) return;

  const limit = 10000;
  const events = [];
  const listeners = [];
  let sequence = 0;
  let dropped = 0;
  let recording = false;

  function requireGM() {
    if (!game.user?.isGM) throw new Error("The Bard combat recorder is GM-only.");
  }

  function combatState(combat) {
    if (!combat) return null;
    return {
      id: combat.id ?? null,
      round: combat.round ?? null,
      turn: combat.turn ?? null,
      combatantId: combat.combatant?.id ?? null,
      combatantName: combat.combatant?.name ?? null,
      started: combat.started ?? null
    };
  }

  function record(kind, data, combat = game.combat, context = "selected-combat") {
    requireGM();
    if (!recording || !combat) return;
    const event = JSON.parse(JSON.stringify({
      sequence: ++sequence,
      time: new Date().toISOString(),
      kind,
      context,
      combat: combatState(combat),
      ...data
    }));
    if (events.length < limit) events.push(event);
    else dropped++;
  }

  function listen(name, callback) {
    const id = Hooks.on(name, (...args) => {
      if (!game.user?.isGM || !recording) return;
      callback(...args);
    });
    listeners.push([name, id]);
  }

  function changeValue(changes, path) {
    if (Object.hasOwn(changes, path)) return changes[path];
    return path.split(".").reduce((value, part) => value?.[part], changes);
  }

  function hpChanges(changes) {
    const result = {};
    for (const path of ["system.attributes.hp.value", "system.attributes.hp.max", "system.attributes.hp.temp"]) {
      const value = changeValue(changes, path);
      if (value !== undefined) result[path] = value;
    }
    return result;
  }

  function messageState(message) {
    const config = message.flags?.shadowdark?.rollConfig;
    return {
      id: message.id ?? null,
      authorId: message.author?.id ?? message.user?.id ?? null,
      speaker: {
        actor: message.speaker?.actor ?? null,
        token: message.speaker?.token ?? null,
        scene: message.speaker?.scene ?? null,
        alias: message.speaker?.alias ?? null
      },
      rolls: Array.from(message.rolls ?? [], (roll) => ({
        total: roll.total ?? null,
        formula: roll.formula ?? null,
        type: roll.options?.type ?? null,
        reroll: roll.options?.reroll ?? null,
        dice: Array.from(roll.dice ?? [], (die) => ({
          number: die.number ?? null,
          faces: die.faces ?? null,
          results: Array.from(die.results ?? [], (result) => ({ ...result }))
        }))
      })),
      shadowdark: config ? {
        keys: Object.keys(config),
        actorUuid: config.actorUuid ?? null,
        itemUuid: config.itemUuid ?? null,
        targetUuid: config.targetUuid ?? null,
        type: config.type ?? null,
        heading: config.heading ?? null,
        check: config.check ?? null,
        attack: config.attack ?? null,
        cast: config.cast ?? null,
        mainReroll: config.mainRoll?.reroll ?? null,
        damageReroll: config.damageRoll?.reroll ?? null
      } : null
    };
  }

  function start() {
    requireGM();
    if (recording) return;
    recording = true;
    listen("createCombat", (combat, options, userId) => {
      record("createCombat", { userId: userId ?? null }, combat, "hook-combat");
    });
    for (const name of ["combatStart", "combatTurn", "combatRound"]) {
      listen(name, (combat) => record(name, {}, combat, "hook-combat"));
    }
    listen("updateCombat", (combat, changes, options, userId) => {
      record("updateCombat", { changes: { ...changes }, userId: userId ?? null }, combat, "hook-combat");
    });
    listen("deleteCombat", (combat, options, userId) => {
      record("deleteCombat", { userId: userId ?? null }, combat, "hook-combat");
    });
    for (const name of ["createCombatant", "updateCombatant", "deleteCombatant"]) {
      listen(name, (combatant, ...args) => {
        const changes = name === "updateCombatant" ? args[0] : null;
        const userId = args[name === "updateCombatant" ? 2 : 1];
        record(name, {
          combatant: {
            id: combatant.id ?? null,
            name: combatant.name ?? null,
            actorId: combatant.actorId ?? null,
            tokenId: combatant.tokenId ?? null,
            initiative: combatant.initiative ?? null
          },
          changes: changes ? { ...changes } : null,
          userId: userId ?? null
        }, combatant.parent, "hook-combat");
      });
    }
    for (const name of ["createChatMessage", "updateChatMessage"]) {
      listen(name, (message, ...args) => {
        const changes = name === "updateChatMessage" ? args[0] : null;
        const userId = args[name === "updateChatMessage" ? 2 : 1];
        record(name, {
          message: messageState(message),
          changeKeys: changes ? Object.keys(changes) : null,
          userId: userId ?? null
        });
      });
    }
    listen("updateActor", (actor, changes, options, userId) => {
      const hp = hpChanges(changes);
      if (!Object.keys(hp).length) return;
      record("updateActor", {
        actor: { id: actor.id ?? null, uuid: actor.uuid ?? null, name: actor.name ?? null },
        hp,
        previousHp: null,
        userId: userId ?? null
      });
    });
    listen("updateToken", (token, changes, options, userId) => {
      const movement = {};
      for (const key of ["x", "y", "elevation"]) {
        if (Object.hasOwn(changes, key)) movement[key] = changes[key];
      }
      const hp = hpChanges(changes);
      if (!Object.keys(movement).length && !Object.keys(hp).length) return;
      record("updateToken", {
        token: { id: token.id ?? null, uuid: token.uuid ?? null, name: token.name ?? null },
        movement,
        hp,
        changeKeys: Object.keys(changes),
        userId: userId ?? null
      });
    });
    listen("moveToken", (token, movement, operation, userId) => {
      record("moveToken", {
        token: { id: token.id ?? null, uuid: token.uuid ?? null, name: token.name ?? null },
        movement: {
          id: movement?.id ?? null,
          subpathId: movement?.subpathId ?? null,
          method: movement?.method ?? null,
          origin: movement?.origin ?? null,
          destination: movement?.destination ?? null
        },
        userId: typeof userId === "string" ? userId : userId?.id ?? null
      });
    });
    if (game.combat) {
      record("recorderStarted", {
        combatants: Array.from(game.combat.combatants ?? [], (combatant) => ({
          id: combatant.id ?? null,
          name: combatant.name ?? null,
          actorId: combatant.actorId ?? null,
          tokenId: combatant.tokenId ?? null,
          initiative: combatant.initiative ?? null
        }))
      });
    }
  }

  function stop() {
    requireGM();
    recording = false;
    for (const [name, id] of listeners.splice(0)) Hooks.off(name, id);
  }

  function clear() {
    requireGM();
    events.length = 0;
    sequence = 0;
    dropped = 0;
  }

  function mark(label) {
    requireGM();
    if (typeof label !== "string" || !label.trim()) throw new Error("A marker label is required.");
    if (!recording) throw new Error("The Bard combat recorder is not recording.");
    if (!game.combat) throw new Error("No combat is selected.");
    record("marker", { label: label.trim() });
  }

  function dump() {
    requireGM();
    return JSON.parse(JSON.stringify({
      foundryVersion: game.version ?? null,
      systemId: game.system?.id ?? null,
      systemVersion: game.system?.version ?? null,
      recording,
      dropped,
      events
    }));
  }

  function grouped() {
    requireGM();
    const groups = [];
    for (const event of dump().events) {
      const state = event.combat;
      const key = JSON.stringify([state?.id, state?.round, state?.turn, state?.combatantId]);
      let group = groups.at(-1);
      if (!group || group.key !== key) {
        group = { key, combat: state, events: [] };
        groups.push(group);
      }
      group.events.push(event);
    }
    return groups;
  }

  globalThis.TheBardCombatRecorder = Object.freeze({ start, stop, clear, mark, dump, grouped });
});
