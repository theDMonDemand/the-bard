const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../scripts/combat-recorder.js"), "utf8");

function setup(isGM = true) {
  const callbacks = new Map();
  let nextId = 0;
  const Hooks = {
    on(name, fn) {
      const id = ++nextId;
      if (!callbacks.has(name)) callbacks.set(name, new Map());
      callbacks.get(name).set(id, fn);
      return id;
    },
    once(name, fn) { return this.on(name, fn); },
    off(name, id) { callbacks.get(name)?.delete(id); },
    call(name, ...args) {
      for (const fn of callbacks.get(name)?.values() ?? []) fn(...args);
    },
    count(name) { return callbacks.get(name)?.size ?? 0; }
  };
  const combat = {
    id: "combat", round: 1, turn: 0, started: true,
    combatant: { id: "one", name: "One" },
    combatants: [{ id: "one", name: "One", actorId: "actor", tokenId: "token", initiative: 9 }]
  };
  const game = { user: { isGM }, combat, version: "14.371", system: { id: "shadowdark", version: "4.1.3" } };
  const context = vm.createContext({ Hooks, game });
  vm.runInContext(source, context);
  Hooks.call("ready");
  return { Hooks, game, combat, api: context.TheBardCombatRecorder };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

test("records ordered immutable message snapshots and groups contiguous observed turns", () => {
  const { Hooks, combat, api } = setup();
  api.start();
  api.start();
  assert.equal(Hooks.count("updateChatMessage"), 1);
  const config = {
    actorUuid: "Actor.a", itemUuid: "Item.sword", targetUuid: "Token.target",
    attack: { type: "melee" }, mainRoll: { reroll: true }, damageRoll: {}
  };
  const message = {
    id: "message", author: { id: "gm" }, speaker: { actor: "a" },
    flags: { shadowdark: { rollConfig: config } },
    rolls: [{
      total: 24, formula: "1d20 + 5", options: { type: "main", reroll: true },
      dice: [{ number: 1, faces: 20, results: [{ result: 19, active: true }] }]
    }]
  };
  Hooks.call("createChatMessage", message, {}, "gm");
  message.rolls.push({ total: 2, formula: "1d6", options: { type: "damage" } });
  Hooks.call("updateChatMessage", message, { rolls: message.rolls }, {}, "gm");
  config.attack.type = "changed";
  combat.turn = 1;
  combat.combatant = { id: "two", name: "Two" };
  Hooks.call("updateCombat", combat, { turn: 1 }, {}, "gm");
  combat.turn = 0;
  combat.combatant = { id: "one", name: "One" };
  api.mark("revisited");
  const dump = plain(api.dump());
  assert.deepEqual(dump.events.map((event) => event.sequence), [1, 2, 3, 4, 5]);
  assert.equal(dump.events[1].message.rolls.length, 1);
  assert.equal(dump.events[2].message.rolls[1].total, 2);
  assert.equal(dump.events[1].message.shadowdark.attack.type, "melee");
  assert.equal(dump.events[1].message.shadowdark.mainReroll, true);
  assert.equal(dump.events[1].message.rolls[0].dice[0].results[0].result, 19);
  assert.equal(dump.events[2].message.id, "message");
  assert.deepEqual(plain(api.grouped()).map((group) => group.events.length), [3, 1, 1]);
  dump.events[1].message.id = "tampered";
  assert.equal(api.dump().events[1].message.id, "message");
});

test("records HP updates and movement as distinct observations, not inferred actions", () => {
  const { Hooks, api } = setup();
  api.start();
  Hooks.call("updateActor", { id: "a", uuid: "Actor.a", name: "A" },
    { system: { attributes: { hp: { value: 0 } } } }, {}, "player");
  const token = { id: "t", uuid: "Scene.s.Token.t", name: "T" };
  Hooks.call("updateToken", token, { x: 100 }, {}, "player");
  Hooks.call("moveToken", token, { id: "move", origin: { x: 0 }, destination: { x: 100 }, method: "dragging" }, {}, null);
  const events = plain(api.dump()).events;
  assert.equal(events[1].hp["system.attributes.hp.value"], 0);
  assert.equal(events[1].previousHp, null);
  assert.equal(events[1].userId, "player");
  assert.equal(events[2].kind, "updateToken");
  assert.equal(events[3].kind, "moveToken");
  assert.equal(events[3].movement.origin.x, 0);
  assert.equal(events[3].userId, null);
});

test("uses hook combat for lifecycle and selected combat only as contextual association", () => {
  const { Hooks, game, api } = setup();
  api.start();
  const other = { id: "other", round: 0, turn: null, started: false };
  Hooks.call("createCombatant", { id: "c", parent: other }, {}, "gm");
  Hooks.call("deleteCombat", other, {}, "gm");
  Hooks.call("createChatMessage", { id: "m", rolls: [] }, {}, "player");
  game.combat = null;
  Hooks.call("updateActor", { id: "a" }, { "system.attributes.hp.value": 4 }, {}, "gm");
  const events = plain(api.dump()).events;
  assert.equal(events.length, 4);
  assert.equal(events[1].combat.id, "other");
  assert.equal(events[1].context, "hook-combat");
  assert.equal(events[2].kind, "deleteCombat");
  assert.equal(events[3].context, "selected-combat");
});

test("is GM-only at initialization, capture and every exposed method", () => {
  const player = setup(false);
  assert.equal(player.api, undefined);
  assert.equal(player.Hooks.count("updateActor"), 0);

  const { Hooks, game, api } = setup();
  api.start();
  const saved = api.dump().events.length;
  game.user.isGM = false;
  Hooks.call("updateActor", { id: "a" }, { "system.attributes.hp.value": 3 }, {}, "gm");
  for (const method of ["start", "stop", "clear", "mark", "dump", "grouped"]) {
    assert.throws(() => api[method]("x"), /GM-only/);
  }
  game.user.isGM = true;
  assert.equal(api.dump().events.length, saved);
  api.stop();
  assert.equal(Hooks.count("updateActor"), 0);
  api.start();
  assert.equal(Hooks.count("updateActor"), 1);
});

test("reports dropped events and clears the buffer without stopping capture", () => {
  const { api } = setup();
  api.start();
  for (let i = 0; i < 10000; i++) api.mark("test");
  assert.equal(api.dump().events.length, 10000);
  assert.equal(api.dump().dropped, 1);
  api.clear();
  api.mark("after clear");
  assert.equal(api.dump().events[0].sequence, 1);
  assert.equal(api.dump().dropped, 0);
  api.stop();
  assert.throws(() => api.mark("stopped"), /not recording/);
});
