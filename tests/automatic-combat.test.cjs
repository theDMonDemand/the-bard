const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../scripts/the-bard.js"), "utf8");

async function setup({ savedEntries = [], enabled, savedCombats = [] } = {}) {
  const callbacks = new Map();
  const settings = new Map();
  if (enabled !== undefined) settings.set("automaticCombatChapters", enabled);
  const config = new Map();
  const warnings = [];
  const users = [{ id: "gm", isGM: true, active: true }];
  const combats = new Map();
  let nextId = 0;
  const Hooks = {
    on(name, fn) {
      const listeners = callbacks.get(name) ?? [];
      listeners.push(fn);
      callbacks.set(name, listeners);
    },
    once(name, fn) { this.on(name, fn); },
    call(name, ...args) {
      for (const fn of callbacks.get(name) ?? []) fn(...args);
    }
  };
  class Combat {
    constructor(id) {
      this.id = id;
      this.round = 0;
      this.started = false;
      combats.set(id, this);
    }
    start() {
      Hooks.call("combatStart", this, {}, {});
      this.round = 1;
      this.started = true;
      Hooks.call("updateCombat", this, { round: 1 }, {}, "gm");
    }
    update(changes) {
      Object.assign(this, changes);
      Hooks.call("updateCombat", this, changes, {}, "gm");
    }
    remove() {
      combats.delete(this.id);
      Hooks.call("deleteCombat", this, {}, "gm");
    }
    endCombat() {
      if (this.cancelEnd) return Promise.resolve(null);
      this.remove();
      this.endResult = Promise.resolve(this);
      return this.endResult;
    }
  }
  Combat.implementation = Combat;
  const game = {
    user: users[0],
    users,
    combats,
    settings: {
      register(module, key, options) {
        config.set(key, options);
        if (!settings.has(key)) settings.set(key, options.default);
      },
      get(module, key) { return settings.get(key); },
      async set(module, key, value) {
        settings.set(key, value);
        config.get(key)?.onChange?.(value);
      }
    }
  };
  const context = vm.createContext({
    Hooks,
    game,
    document: { querySelectorAll: () => [] },
    ui: { notifications: { warn: (message) => warnings.push(message), error: (message) => warnings.push(message) } },
    foundry: {
      documents: { Combat },
      applications: { api: { DialogV2: { confirm: async () => true, input: async () => ({ cards: "keep" }) } } },
      utils: { randomID: () => `id-${++nextId}` }
    },
    console
  });
  vm.runInContext(source, context);
  Hooks.call("init");
  settings.set("chronicleInitialized", true);
  settings.set("narrationEntries", savedEntries);
  for (const data of savedCombats) {
    const combat = new Combat(data.id);
    Object.assign(combat, data);
  }
  Hooks.call("ready");
  const flush = async () => {
    await new Promise((resolve) => setImmediate(resolve));
    await vm.runInContext("narrationSaveQueue", context);
  };
  await flush();
  return {
    Combat,
    Hooks,
    game,
    settings,
    warnings,
    context,
    flush,
    enable() { settings.set("automaticCombatChapters", true); },
    entries() { return JSON.parse(JSON.stringify(settings.get("narrationEntries"))); }
  };
}

test("saved disabled setting remains off and creates one chapter only after a genuine start", async () => {
  const env = await setup({ enabled: false });
  const disabled = new env.Combat("disabled");
  disabled.start();
  await env.flush();
  assert.deepEqual(env.entries(), []);

  env.enable();
  const combat = new env.Combat("a");
  env.Hooks.call("combatStart", combat, {}, {});
  await env.flush();
  assert.deepEqual(env.entries(), []);
  combat.start();
  combat.start();
  combat.update({ round: 2 });
  await env.flush();
  const entries = env.entries();
  assert.equal(entries.filter((entry) => entry.kind === "chapter").length, 1);
  assert.equal(entries.filter((entry) => entry.content).length, 1);
  assert.equal(entries[0].combatId, "a");
  assert.equal(entries[1].id, entries[0].chapterId);
  assert.equal(entries[2].chapterId, entries[1].id);
  assert.match(entries[2].content, /And So, Steel Is Drawn/);
});

test("new configurations enable automatic combat while a saved off preference stays off", async () => {
  const fresh = await setup();
  assert.equal(fresh.settings.get("automaticCombatChapters"), true);
  new fresh.Combat("new").start();
  await fresh.flush();
  assert.equal(fresh.entries().filter((entry) => entry.kind === "chapter").length, 1);

  const existing = await setup({ enabled: false });
  assert.equal(existing.settings.get("automaticCombatChapters"), false);
  new existing.Combat("existing").start();
  await existing.flush();
  assert.equal(existing.entries().length, 0);
});

test("chapter type selectors put priorities first and Other last", async () => {
  const env = await setup({ enabled: false });
  const forms = [];
  env.context.foundry.applications.api.DialogV2.input = async ({ content }) => {
    forms.push(content);
    return null;
  };
  await vm.runInContext("createChapter()", env.context);
  const chapters = [{ kind: "chapter", id: "old", name: "Old", type: "Exploration", active: false }];
  env.settings.set("narrationEntries", chapters);
  await vm.runInContext(`editChapter("old", ${JSON.stringify(JSON.stringify(chapters))})`, env.context);
  for (const form of forms) {
    const choices = [...form.matchAll(/<option value="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(choices.slice(0, 3), ["Combat", "Travel", "Downtime"]);
    assert.equal(choices.at(-1), "Other");
    assert.equal(choices.length, 12);
    assert.ok(choices.includes("Exploration"));
  }
  assert.equal(forms.length, 2);
});

test("overlapping combats do not affect the first and a confirmed end closes exactly once", async () => {
  const env = await setup();
  env.enable();
  const a = new env.Combat("a");
  const b = new env.Combat("b");
  a.start();
  b.start();
  await env.flush();
  await b.endCombat();
  await env.flush();
  assert.equal(env.entries().find((entry) => entry.kind === "chapter").active, true);
  assert.equal(env.entries().filter((entry) => entry.content).length, 1);
  const endResult = a.endCombat();
  assert.equal(endResult, a.endResult);
  await endResult;
  env.Hooks.call("deleteCombat", a, {}, "gm");
  await env.flush();
  const entries = env.entries();
  assert.equal(entries.find((entry) => entry.combatId === "a").status, "finished");
  assert.equal(entries.find((entry) => entry.combatId === "b").status, "skipped");
  assert.equal(entries.find((entry) => entry.kind === "chapter").active, false);
  assert.equal(entries.filter((entry) => entry.content).length, 2);
  assert.match(entries.at(-1).content, /The Dust Settles/);
});

test("cancelled ending, resets and unconfirmed deletion preserve the chapter", async () => {
  const env = await setup();
  env.enable();
  const combat = new env.Combat("reset");
  combat.start();
  await env.flush();
  combat.cancelEnd = true;
  await combat.endCombat();
  await env.flush();
  assert.equal(env.entries().find((entry) => entry.kind === "chapter").active, true);
  assert.equal(env.entries().filter((entry) => entry.content).length, 1);
  combat.update({ round: 0, started: false });
  await env.flush();
  combat.remove();
  await env.flush();
  assert.equal(env.entries().find((entry) => entry.combatId === "reset").status, "interrupted");
  assert.equal(env.entries().find((entry) => entry.kind === "chapter").active, true);
  assert.equal(env.entries().filter((entry) => entry.content).length, 1);
  assert.ok(env.warnings.some((warning) => warning.includes("reset")));
});

test("manual closure and deletion prevent recreating automatic narration", async () => {
  const env = await setup();
  env.enable();
  const combat = new env.Combat("manual");
  combat.start();
  await env.flush();
  await vm.runInContext("endChapter()", env.context);
  await env.flush();
  combat.start();
  await combat.endCombat();
  await env.flush();
  assert.equal(env.entries().find((entry) => entry.combatId === "manual").status, "manual");
  assert.equal(env.entries().filter((entry) => entry.content).length, 1);

  const next = new env.Combat("deleted");
  next.start();
  await env.flush();
  const chapterId = env.entries().find((entry) => entry.combatId === "deleted").chapterId;
  const snapshot = JSON.stringify(env.entries());
  await vm.runInContext(`deleteChapter(${JSON.stringify(chapterId)}, ${JSON.stringify(snapshot)})`, env.context);
  await env.flush();
  next.start();
  await next.endCombat();
  await env.flush();
  const entries = env.entries();
  assert.equal(entries.find((entry) => entry.combatId === "deleted").status, "deleted");
  assert.equal(entries.some((entry) => entry.kind === "chapter" && entry.id === chapterId), false);
  assert.equal(entries.filter((entry) => entry.content && !entry.chapterId).length, 1);
});

test("simultaneously connected GMs cannot race automatic world-setting writes", async () => {
  const env = await setup();
  env.enable();
  env.game.users.push({ id: "other-gm", isGM: true, active: true });
  new env.Combat("multi-gm").start();
  await env.flush();
  assert.deepEqual(env.entries(), []);
  assert.ok(env.warnings.some((warning) => warning.includes("multiple GMs")));
});

test("manual chapter and unconfirmed deletion never produce an automatic closing card", async () => {
  const env = await setup({
    enabled: true,
    savedEntries: [{ kind: "chapter", id: "existing", name: "Existing", type: "Travel", active: true }]
  });
  const combat = new env.Combat("blocked");
  combat.start();
  await env.flush();
  assert.equal(env.entries()[0].name, "Existing");
  assert.equal(env.entries()[0].active, true);
  assert.equal(env.entries().find((entry) => entry.combatId === "blocked").status, "skipped");
  assert.equal(env.entries().filter((entry) => entry.content).length, 0);
  await vm.runInContext("endChapter()", env.context);
  await env.flush();
  const next = new env.Combat("deleted-directly");
  next.start();
  await env.flush();
  next.remove();
  await env.flush();
  assert.equal(env.entries().find((entry) => entry.combatId === "deleted-directly").status, "interrupted");
  assert.equal(env.entries().filter((entry) => entry.content).length, 1);
  assert.ok(env.warnings.some((warning) => warning.includes("without a confirmed normal end")));
});

test("editing an automatic chapter preserves its identity and its normal closing", async () => {
  const env = await setup();
  env.enable();
  const combat = new env.Combat("edited");
  combat.start();
  await env.flush();
  const chapterId = env.entries().find((entry) => entry.kind === "chapter").id;
  const snapshot = JSON.stringify(env.entries());
  env.context.foundry.applications.api.DialogV2.input = async () => ({ name: "The Harbour", type: "Dialogue" });
  await vm.runInContext(`editChapter(${JSON.stringify(chapterId)}, ${JSON.stringify(snapshot)})`, env.context);
  await env.flush();
  await combat.endCombat();
  await env.flush();
  const entries = env.entries();
  const chapter = entries.find((entry) => entry.kind === "chapter");
  assert.equal(chapter.id, chapterId);
  assert.equal(chapter.name, "The Harbour");
  assert.equal(chapter.type, "Dialogue");
  assert.equal(chapter.active, false);
  assert.equal(entries.filter((entry) => entry.chapterId === chapterId && entry.content).length, 2);
});

test("reconnect preserves a tracked combat and warns instead of inventing a missing ending", async () => {
  const first = await setup();
  first.enable();
  const combat = new first.Combat("reconnect");
  combat.start();
  await first.flush();
  const savedEntries = first.entries();
  const connected = await setup({
    enabled: true,
    savedEntries,
    savedCombats: [{ id: "reconnect", started: true, round: 2 }]
  });
  assert.equal(connected.entries().find((entry) => entry.combatId === "reconnect").status, "active");
  assert.equal(connected.entries().filter((entry) => entry.content).length, 1);
  const missing = await setup({ enabled: true, savedEntries });
  assert.equal(missing.entries().find((entry) => entry.combatId === "reconnect").status, "interrupted");
  assert.equal(missing.entries().find((entry) => entry.kind === "chapter").active, true);
  assert.equal(missing.entries().filter((entry) => entry.content).length, 1);
  assert.ok(missing.warnings.some((warning) => warning.includes("while disconnected")));
});

test("manual End Chapter requires confirmation and leaves a cancelled chapter active", async () => {
  const entries = [{ kind: "chapter", id: "c", name: "Chapter", type: "Combat", active: true }];
  const env = await setup({ enabled: false, savedEntries: entries });
  let confirmed = false;
  env.context.foundry.applications.api.DialogV2.confirm = async () => confirmed;
  await vm.runInContext("endChapter()", env.context);
  await env.flush();
  assert.equal(env.entries()[0].active, true);
  confirmed = true;
  await vm.runInContext("endChapter()", env.context);
  await env.flush();
  assert.equal(env.entries()[0].active, false);
});

test("manual End Chapter cannot close a different chapter while confirmation is open", async () => {
  const entries = [{ kind: "chapter", id: "c", name: "Original", type: "Combat", active: true }];
  const env = await setup({ enabled: false, savedEntries: entries });
  env.context.foundry.applications.api.DialogV2.confirm = async () => {
    env.settings.set("narrationEntries", [{ kind: "chapter", id: "d", name: "New", type: "Rest", active: true }]);
    return true;
  };
  await vm.runInContext("endChapter()", env.context);
  await env.flush();
  assert.equal(env.entries()[0].active, true);
  assert.ok(env.warnings.some((warning) => warning.includes("changed")));
});

test("chapter deletion counts only Bard Cards and defaults to keeping them", async () => {
  const entries = [
    { kind: "combat-tracking", combatId: "combat", chapterId: "c", status: "active" },
    { kind: "chapter", id: "c", name: "Chapter", type: "Combat", active: true },
    { id: "one", chapterId: "c", content: "Opening" },
    { id: "two", chapterId: "c", content: "Closing" },
    { id: "outside", content: "Outside" }
  ];
  const env = await setup({ enabled: false, savedEntries: entries });
  let html;
  env.context.foundry.applications.api.DialogV2.input = async ({ content }) => {
    html = content;
    return { cards: "keep" };
  };
  await vm.runInContext(`deleteChapter("c", ${JSON.stringify(JSON.stringify(entries))})`, env.context);
  await env.flush();
  assert.match(html, /contains 2 Bard Cards/);
  assert.match(html, /value="keep" selected/);
  assert.deepEqual(env.entries(), [
    { kind: "combat-tracking", combatId: "combat", chapterId: "c", status: "deleted" },
    { id: "one", content: "Opening" },
    { id: "two", content: "Closing" },
    { id: "outside", content: "Outside" }
  ]);
});

test("deleting Chapter and Bard Cards requires a second confirmation and preserves unrelated data", async () => {
  const entries = [
    { kind: "combat-tracking", combatId: "combat", chapterId: "c", status: "active" },
    { kind: "chapter", id: "c", name: "Chapter", type: "Combat", active: true },
    { id: "one", chapterId: "c", content: "Opening" },
    { id: "two", chapterId: "c", content: "Closing" },
    { id: "outside", content: "Outside" }
  ];
  const env = await setup({ enabled: false, savedEntries: entries });
  let confirm = false;
  env.context.foundry.applications.api.DialogV2.input = async () => ({ cards: "delete" });
  env.context.foundry.applications.api.DialogV2.confirm = async () => confirm;
  const execute = () => vm.runInContext(`deleteChapter("c", ${JSON.stringify(JSON.stringify(entries))})`, env.context);
  await execute();
  await env.flush();
  assert.deepEqual(env.entries(), entries);
  confirm = true;
  await execute();
  await env.flush();
  assert.deepEqual(env.entries(), [
    { kind: "combat-tracking", combatId: "combat", chapterId: "c", status: "deleted" },
    { id: "outside", content: "Outside" }
  ]);
});

test("stale chapter deletion is rejected after a confirmation", async () => {
  const entries = [{ kind: "chapter", id: "c", name: "Chapter", type: "Rest", active: false }];
  const env = await setup({ enabled: false, savedEntries: entries });
  env.context.foundry.applications.api.DialogV2.input = async () => {
    env.settings.set("narrationEntries", [...entries, { chapterId: "c", content: "New" }]);
    return { cards: "delete" };
  };
  await vm.runInContext(`deleteChapter("c", ${JSON.stringify(JSON.stringify(entries))})`, env.context);
  await env.flush();
  assert.equal(env.entries().length, 2);
  assert.ok(env.warnings.some((warning) => warning.includes("changed")));
});

test("an empty automatic Chapter counts zero Bard Cards and cancellation preserves it", async () => {
  const entries = [
    { kind: "combat-tracking", combatId: "combat", chapterId: "c", status: "active" },
    { kind: "chapter", id: "c", name: "Empty", type: "Combat", active: true }
  ];
  const env = await setup({ enabled: false, savedEntries: entries });
  let html;
  env.context.foundry.applications.api.DialogV2.input = async ({ content }) => {
    html = content;
    return null;
  };
  await vm.runInContext(`deleteChapter("c", ${JSON.stringify(JSON.stringify(entries))})`, env.context);
  await env.flush();
  assert.match(html, /contains 0 Bard Cards/);
  assert.deepEqual(env.entries(), entries);
});
