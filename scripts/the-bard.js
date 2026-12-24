const MODULE_ID = "the-bard";
const ENABLE_BARDS_TALE_SETTING = "enableBardsTaleTab";
const MESSAGE_APPEARANCE_SETTING = "messageAppearance";
const NARRATION_ENTRIES_SETTING = "narrationEntries";
const CHRONICLE_INITIALIZED_SETTING = "chronicleInitialized";
const AUTO_COMBAT_SETTING = "automaticCombatChapters";
const COMBAT_TRACKING_KIND = "combat-tracking";
const OPENING_ENTRY_ID = "the-bard-opening-chronicle";
const COMBAT_OPENING = "**And So, Steel Is Drawn...**\n\nOnce again, our intrepid adventurers face the uncertain whims of battle. Whether courage, cunning, or spectacular foolishness shall prevail remains to be seen. The Bard sharpens his quill.";
const COMBAT_CLOSING = "**The Dust Settles**\n\nThe clash has ended, and the Bard pauses to collect his thoughts. The finer details of this encounter shall be recorded once the witnesses have stopped arguing about what happened.";
const CHAPTER_TYPES = [
  "Combat",
  "Travel",
  "Downtime",
  "Dialogue",
  "Discovery",
  "Exploration",
  "Quest & Decision",
  "Rest",
  "Roleplay",
  "Shopping & Trade",
  "Transition",
  "Other"
];
const STYLE_IDS = ["scroll", "illuminated", "journal", "royal", "grimoire", "ledger"];
const activeTabs = new WeakMap();
const previewListeners = new WeakMap();
const pendingCombatStarts = new Set();
const pendingCombatEnds = new Map();
let narrationSaveQueue = Promise.resolve();

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, ENABLE_BARDS_TALE_SETTING, {
    name: "Enable Bard's Tale Tab",
    hint: "Show the Bard's Tale tab in the chat sidebar. Changing this setting requires a reload.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true
  });

  game.settings.register(MODULE_ID, MESSAGE_APPEARANCE_SETTING, {
    name: "Bard Card Appearance",
    hint: "Choose the visual style used for Bard Cards in Bard's Tale.",
    scope: "world",
    config: true,
    type: String,
    choices: {
      scroll: "A. Classic Scroll",
      illuminated: "B. Illuminated Chronicle",
      journal: "C. Adventurer's Journal",
      royal: "D. Royal Scribe",
      grimoire: "E. Dark Grimoire",
      ledger: "F. Tavern Ledger"
    },
    default: "journal",
    onChange: applyMessageAppearance
  });

  game.settings.register(MODULE_ID, AUTO_COMBAT_SETTING, {
    name: "Automatic Combat Chapters",
    hint: "Create a Chapter and opening and closing Bard Cards for a combat. Only one automatic Combat Chapter can be managed at a time.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, NARRATION_ENTRIES_SETTING, {
    scope: "world",
    config: false,
    type: Array,
    default: [],
    onChange: renderNarrationEntries
  });

  game.settings.register(MODULE_ID, CHRONICLE_INITIALIZED_SETTING, {
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });

  Hooks.once("ready", initializeChronicle);
  Hooks.once("ready", setupCombatChapters);

  Hooks.on("chatMessage", (chatLog, message) => {
    if (activeTabs.get(chatLog) !== "bards-tale") return;
    if (/^\s*\//.test(String(message ?? ""))) return;
    if (!game.user.isGM) {
      ui.notifications.warn("Only the GM can post to Bard's Tale.");
      return false;
    }

    const content = String(message ?? "").trim();
    if (content) queueNarration(content);
    return false;
  });

  Hooks.on("renderSettingsConfig", (app, html) => {
    const root = app.element ?? html;
    const select = root.querySelector(`select[name="${MODULE_ID}.${MESSAGE_APPEARANCE_SETTING}"]`);
    const group = select?.closest(".form-group");
    if (!group) return;

    group.parentElement.querySelector(".the-bard-appearance-preview")?.remove();
    group.parentElement.querySelector(".the-bard-tale-actions")?.remove();
    const previousListener = previewListeners.get(select);
    if (previousListener) select.removeEventListener("change", previousListener);

    const preview = document.createElement("section");
    preview.classList.add("the-bard-appearance-preview");
    preview.setAttribute("aria-label", "Bard Card appearance preview");
    preview.append(createNarrationCard("### A Bard's Tale\n\nAnd so the **adventure** begins..."));
    group.after(preview);

    if (game.user.isGM) {
      const actions = document.createElement("div");
      actions.classList.add("the-bard-tale-actions");
      const exportButton = document.createElement("button");
      exportButton.type = "button";
      exportButton.textContent = "Export Current Tale";
      exportButton.addEventListener("click", exportCurrentTale);
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.textContent = "Delete Current Tale";
      deleteButton.addEventListener("click", deleteCurrentTale);
      actions.append(exportButton, deleteButton);
      preview.after(actions);
    }

    const updatePreview = () => setAppearance(preview, select.value);
    previewListeners.set(select, updatePreview);
    select.addEventListener("change", updatePreview);
    updatePreview();
  });

  Hooks.on("renderChatLog", (app, html) => {
    if (!game.settings.get(MODULE_ID, ENABLE_BARDS_TALE_SETTING)) return;

    const chatLog = html.querySelector(".chat-scroll > .chat-log");
    const chatScroll = chatLog?.parentElement;
    if (!chatLog || !chatScroll?.classList.contains("chat-scroll")) {
      console.warn("The Bard | Could not find the Foundry chat scroll area; Bard's Tale tab was not added.");
      return;
    }

    html.querySelector(".the-bard-tabs")?.remove();
    html.querySelector(".the-bard-tale-panel")?.remove();

    const nav = document.createElement("nav");
    nav.classList.add("tabs", "the-bard-tabs");
    nav.setAttribute("role", "tablist");

    const chatTab = document.createElement("button");
    chatTab.type = "button";
    chatTab.classList.add("item");
    chatTab.dataset.tab = "chat";
    chatTab.setAttribute("role", "tab");
    chatTab.textContent = "Chat";

    const bardTab = document.createElement("button");
    bardTab.type = "button";
    bardTab.classList.add("item");
    bardTab.dataset.tab = "bards-tale";
    bardTab.setAttribute("role", "tab");
    bardTab.textContent = "Bard's Tale";

    nav.append(chatTab, bardTab);
    chatScroll.before(nav);
    if (game.user.isGM) {
      new foundry.applications.ux.ContextMenu.implementation(nav, '[data-tab="bards-tale"]', [
        { label: "New Chapter...", icon: "fa-solid fa-book-open", onClick: () => createChapter() },
        { label: "End Chapter", icon: "fa-solid fa-book", visible: () => !!getActiveChapter(getNarrationEntries()), onClick: () => endChapter() },
        { label: "Export Current Tale", icon: "fa-solid fa-download", onClick: () => exportCurrentTale() },
        { label: "Delete Current Tale...", icon: "fa-solid fa-trash", onClick: () => deleteCurrentTale() }
      ], { jQuery: false });
    }

    const panel = document.createElement("section");
    panel.classList.add("the-bard-tale-panel");
    panel.classList.add(`the-bard-tale-panel--${getMessageAppearance()}`);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-label", "Bard's Tale");

    chatScroll.after(panel);
    renderNarrationEntries(getNarrationEntries());

    const originalChatDisplay = chatScroll.style.display;
    const selectTab = (tabName) => {
      activeTabs.set(app, tabName);
      chatScroll.style.display = tabName === "chat" ? originalChatDisplay : "none";
      panel.style.display = tabName === "bards-tale" ? "" : "none";

      for (const tab of nav.querySelectorAll("button[data-tab]")) {
        const isActive = tab.dataset.tab === tabName;
        tab.classList.toggle("active", isActive);
        tab.setAttribute("aria-selected", String(isActive));
        tab.tabIndex = isActive ? 0 : -1;
      }
    };

    chatTab.addEventListener("click", () => selectTab("chat"));
    bardTab.addEventListener("click", () => selectTab("bards-tale"));

    selectTab(activeTabs.get(app) ?? "chat");
  });

  console.log("The Bard v0.7.0 loaded successfully.");
});

function getMessageAppearance() {
  const style = game.settings.get(MODULE_ID, MESSAGE_APPEARANCE_SETTING);
  return STYLE_IDS.includes(style) ? style : "journal";
}

function applyMessageAppearance(style) {
  for (const panel of document.querySelectorAll(".the-bard-tale-panel")) {
    setAppearance(panel, style);
  }
}

function setAppearance(element, style) {
  const selectedStyle = STYLE_IDS.includes(style) ? style : "journal";
  element.classList.remove(...STYLE_IDS.map((id) => `the-bard-tale-panel--${id}`));
  element.classList.add(`the-bard-tale-panel--${selectedStyle}`);
}

function getNarrationEntries() {
  const entries = game.settings.get(MODULE_ID, NARRATION_ENTRIES_SETTING);
  if (!Array.isArray(entries)) throw new Error("The Bard's saved narration is not an array.");
  return entries;
}

function queueNarration(content) {
  queueNarrationChange((entries) => {
    const activeChapter = getActiveChapter(entries);
    return [...entries, activeChapter ? { content, chapterId: activeChapter.id } : { content }];
  });
}

function getActiveChapter(entries) {
  return entries.findLast((entry) => entry?.kind === "chapter" && entry.active === true);
}

function canManageCombat(userId) {
  try {
    if (!game.user.isGM || !game.settings.get(MODULE_ID, AUTO_COMBAT_SETTING)) return false;
    if (userId !== game.user.id) return false;
    if (Array.from(game.users).filter((user) => user.isGM && user.active).length !== 1) {
      ui.notifications.warn("The Bard cannot safely manage combat chapters while multiple GMs are connected.");
      return false;
    }
    return true;
  } catch (error) {
    console.error("The Bard | Could not check combat chapter settings.", error);
    return false;
  }
}

function setupCombatChapters() {
  const combatPrototype = foundry.documents.Combat.implementation.prototype;
  const originalEndCombat = combatPrototype.endCombat;
  combatPrototype.endCombat = function (...args) {
    let manage;
    try {
      manage = canManageCombat(game.user.id);
    } catch (error) {
      console.error("The Bard | Could not check combat chapter settings.", error);
      return originalEndCombat.apply(this, args);
    }
    if (!manage) return originalEndCombat.apply(this, args);
    const combatId = this.id;
    const existing = pendingCombatEnds.get(combatId);
    if (existing) {
      existing.ambiguous = true;
      return originalEndCombat.apply(this, args);
    }

    const pending = { deleted: false, ambiguous: false };
    pendingCombatEnds.set(combatId, pending);
    let result;
    try {
      result = originalEndCombat.apply(this, args);
    } catch (error) {
      pendingCombatEnds.delete(combatId);
      throw error;
    }
    Promise.resolve(result).then((endedCombat) => {
      pendingCombatEnds.delete(combatId);
      if (!pending.deleted) return;
      if (pending.ambiguous || endedCombat?.id !== combatId) {
        interruptCombatChapter(combatId, "The combat's end could not be confirmed.");
        return;
      }
      finishCombatChapter(combatId);
    }, () => {
      pendingCombatEnds.delete(combatId);
      if (pending.deleted) interruptCombatChapter(combatId, "The combat's end could not be confirmed.");
    });
    return result;
  };

  Hooks.on("combatStart", (combat) => {
    if (game.user.isGM && game.settings.get(MODULE_ID, AUTO_COMBAT_SETTING)) {
      pendingCombatStarts.add(combat.id);
    }
  });

  Hooks.on("updateCombat", (combat, changes, options, userId) => {
    const isStart = pendingCombatStarts.has(combat.id) && combat.started && Number(changes.round) > 0;
    if (isStart) pendingCombatStarts.delete(combat.id);
    if (!canManageCombat(userId)) return;
    if (isStart) {
      startCombatChapter(combat.id);
    } else if (Object.hasOwn(changes, "round") && (changes.round === 0 || changes.round === null)) {
      interruptCombatChapter(combat.id, "The combat was reset.");
    }
  });

  Hooks.on("deleteCombat", (combat, options, userId) => {
    pendingCombatStarts.delete(combat.id);
    if (!canManageCombat(userId)) return;
    const pending = pendingCombatEnds.get(combat.id);
    if (pending) {
      pending.deleted = true;
      return;
    }
    interruptCombatChapter(combat.id, "The combat was deleted without a confirmed normal end.");
  });

  if (canManageCombat(game.user.id)) {
    queueNarrationChange((entries) => {
      if (!canManageCombat(game.user.id)) return null;
      let changed = false;
      const reconciled = entries.map((entry) => {
        if (entry?.kind !== COMBAT_TRACKING_KIND || entry.status !== "active") return entry;
        const combat = game.combats.get(entry.combatId);
        if (combat?.started) return entry;
        changed = true;
        ui.notifications.warn("The Bard could not confirm the combat's end or reset while disconnected. Its chapter remains open.");
        return { ...entry, status: "interrupted" };
      });
      return changed ? reconciled : null;
    });
  }
}

function startCombatChapter(combatId) {
  queueNarrationChange((entries) => {
    if (!canManageCombat(game.user.id)) return null;
    if (entries.some((entry) => entry?.kind === COMBAT_TRACKING_KIND && entry.combatId === combatId)) return null;

    const activeChapter = getActiveChapter(entries);
    const activeCombat = entries.find((entry) => entry?.kind === COMBAT_TRACKING_KIND && entry.status === "active");
    if (activeChapter || activeCombat) {
      ui.notifications.warn("The Bard did not start a combat chapter because a chapter is already active.");
      return [...entries, { kind: COMBAT_TRACKING_KIND, combatId, status: "skipped" }];
    }

    const chapterId = foundry.utils.randomID();
    return [
      ...entries,
      { kind: COMBAT_TRACKING_KIND, combatId, chapterId, status: "active" },
      { kind: "chapter", id: chapterId, name: "An Encounter Begins", type: "Combat", active: true },
      { id: foundry.utils.randomID(), chapterId, content: COMBAT_OPENING }
    ];
  });
}

function finishCombatChapter(combatId) {
  queueNarrationChange((entries) => {
    if (!canManageCombat(game.user.id)) return null;
    const tracking = entries.find((entry) => entry?.kind === COMBAT_TRACKING_KIND && entry.combatId === combatId);
    if (!tracking || tracking.status !== "active") return null;
    const chapter = entries.find((entry) => entry?.kind === "chapter" && entry.id === tracking.chapterId);
    if (!chapter?.active) {
      ui.notifications.warn("The Bard left the combat chapter unchanged because it is no longer active.");
      return entries.map((entry) => entry === tracking ? { ...entry, status: "interrupted" } : entry);
    }
    return [
      ...closeChapter(entries, chapter, "finished"),
      { id: foundry.utils.randomID(), chapterId: chapter.id, content: COMBAT_CLOSING }
    ];
  });
}

function interruptCombatChapter(combatId, reason) {
  queueNarrationChange((entries) => {
    if (!canManageCombat(game.user.id)) return null;
    const tracking = entries.find((entry) => entry?.kind === COMBAT_TRACKING_KIND && entry.combatId === combatId);
    if (!tracking || tracking.status !== "active") return null;
    ui.notifications.warn(`${reason} The Bard left the chapter open for the GM to manage.`);
    return entries.map((entry) => entry === tracking ? { ...entry, status: "interrupted" } : entry);
  });
}

async function createChapter() {
  if (!game.user.isGM) return;
  try {
    await narrationSaveQueue;
    if (getActiveChapter(getNarrationEntries())) {
      ui.notifications.warn("End the active chapter before starting a new one.");
      return;
    }
    const result = await foundry.applications.api.DialogV2.input({
      window: { title: "New Chapter" },
      content: `<label>Chapter name <input name="name" type="text" maxlength="120" required autofocus></label>
        <label>Chapter type <select name="type">
          ${CHAPTER_TYPES.map((type) => `<option value="${type}">${type}</option>`).join("")}
        </select></label>`,
      ok: { label: "Start Chapter" },
      rejectClose: false,
      modal: true
    });
    if (!result || !game.user.isGM) return;
    const name = typeof result.name === "string" ? result.name.trim() : "";
    if (!name || name.length > 120 || !CHAPTER_TYPES.includes(result.type)) {
      ui.notifications.warn("Enter a chapter name and select a valid chapter type.");
      return;
    }
    queueNarrationChange((entries) => {
      if (!game.user.isGM) return null;
      if (getActiveChapter(entries)) {
        ui.notifications.warn("End the active chapter before starting a new one.");
        return null;
      }
      return [...entries, { kind: "chapter", id: foundry.utils.randomID(), name, type: result.type, active: true }];
    });
  } catch (error) {
    console.error("The Bard | Could not start a chapter.", error);
    ui.notifications.error("The Bard could not start a chapter. See the console for details.");
  }
}

async function endChapter() {
  if (!game.user.isGM) return;
  try {
    await narrationSaveQueue;
    if (!game.user.isGM) return null;
    const chapter = getActiveChapter(getNarrationEntries());
    if (!chapter) {
      ui.notifications.warn("There is no active Chapter.");
      return;
    }
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "End Chapter?" },
      content: `<p>End the Chapter "${escapeHtmlAttribute(chapter.name)}"? Its Bard Cards will be kept.</p>`,
      rejectClose: false,
      modal: true
    });
    if (confirmed !== true || !game.user.isGM) return;
    queueNarrationChange((entries) => {
      if (!game.user.isGM) return null;
      const active = getActiveChapter(entries);
      if (!active || active.id !== chapter.id) {
        ui.notifications.warn("The active Chapter changed. Please select it again before ending it.");
        return null;
      }
      return closeChapter(entries, active, "manual");
    });
  } catch (error) {
    console.error("The Bard | Could not end the Chapter.", error);
    ui.notifications.error("The Bard could not end the Chapter. See the console for details.");
  }
}

function closeChapter(entries, chapter, status) {
  return entries.map((entry) => {
    if (entry === chapter) return { ...entry, active: false };
    if (entry?.kind === COMBAT_TRACKING_KIND && entry.chapterId === chapter.id && entry.status === "active") {
      return { ...entry, status };
    }
    return entry;
  });
}

function showChapterMenu(card, chapterId, snapshot) {
  const previous = document.querySelector(".the-bard-delete-menu");
  previous?.querySelector(":focus")?.blur();
  previous?.remove();

  const menu = document.createElement("div");
  menu.classList.add("the-bard-delete-menu");
  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.textContent = "Edit Chapter";
  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.textContent = "Delete Chapter";
  menu.append(editButton, deleteButton);
  card.append(menu);
  menu.addEventListener("focusout", (event) => {
    if (!menu.contains(event.relatedTarget)) menu.remove();
  });
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") document.activeElement.blur();
  });
  editButton.addEventListener("click", () => {
    document.activeElement.blur();
    editChapter(chapterId, snapshot);
  });
  deleteButton.addEventListener("click", () => {
    document.activeElement.blur();
    deleteChapter(chapterId, snapshot);
  });
  editButton.focus();
}

async function editChapter(chapterId, snapshot) {
  if (!game.user.isGM) return;
  try {
    await narrationSaveQueue;
    const entries = getNarrationEntries();
    const chapter = entries.find((entry) => entry?.kind === "chapter" && entry.id === chapterId);
    if (JSON.stringify(entries) !== snapshot || !chapter) {
      ui.notifications.warn("Bard's Tale changed. Please select the chapter again before editing it.");
      return;
    }

    const result = await foundry.applications.api.DialogV2.input({
      window: { title: "Edit Chapter" },
      content: `<label>Chapter name <input name="name" type="text" maxlength="120" required value="${escapeHtmlAttribute(chapter.name)}"></label>
        <label>Chapter type <select name="type">
          ${CHAPTER_TYPES.map((type) => `<option value="${type}"${type === chapter.type ? " selected" : ""}>${type}</option>`).join("")}
        </select></label>`,
      ok: { label: "Save Chapter" },
      rejectClose: false,
      modal: true
    });
    if (!result || !game.user.isGM) return;

    const name = typeof result.name === "string" ? result.name.trim() : "";
    if (!name || name.length > 120 || !CHAPTER_TYPES.includes(result.type)) {
      ui.notifications.warn("Enter a chapter name and select a valid chapter type.");
      return;
    }
    queueNarrationChange((current) => {
      if (!game.user.isGM) return null;
      if (JSON.stringify(current) !== snapshot) {
        ui.notifications.warn("Bard's Tale changed. Please select the chapter again before editing it.");
        return null;
      }
      return current.map((entry) => entry?.kind === "chapter" && entry.id === chapterId
        ? { ...entry, name, type: result.type }
        : entry);
    });
  } catch (error) {
    console.error("The Bard | Could not edit a chapter.", error);
    ui.notifications.error("The Bard could not edit the chapter. See the console for details.");
  }
}

async function deleteChapter(chapterId, snapshot) {
  if (!game.user.isGM) return;
  try {
    await narrationSaveQueue;
    const entries = getNarrationEntries();
    const chapter = entries.find((entry) => entry?.kind === "chapter" && entry.id === chapterId);
    if (JSON.stringify(entries) !== snapshot || !chapter) {
      ui.notifications.warn("Bard's Tale changed. Please select the chapter again before deleting it.");
      return;
    }

    const entryCount = entries.filter((entry) =>
      entry?.kind !== "chapter" && entry?.kind !== COMBAT_TRACKING_KIND &&
      entry?.chapterId === chapterId && typeof entry.content === "string"
    ).length;
    const result = await foundry.applications.api.DialogV2.input({
      window: { title: "Delete Chapter?" },
      content: `<p>Delete the Chapter "${escapeHtmlAttribute(chapter.name)}"? It contains ${entryCount} ${entryCount === 1 ? "Bard Card" : "Bard Cards"}.</p>
        <label>What should happen to its Bard Cards?
          <select name="cards">
            <option value="keep" selected>Keep Bard Cards as standalone entries</option>
            <option value="delete">Delete Chapter and all its Bard Cards</option>
          </select>
        </label>`,
      ok: { label: "Continue" },
      rejectClose: false,
      modal: true
    });
    if (!result || !game.user.isGM) return;
    if (result.cards !== "keep" && result.cards !== "delete") {
      ui.notifications.warn("Choose what should happen to the Chapter's Bard Cards.");
      return;
    }
    if (result.cards === "delete") {
      const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Permanently Delete Bard Cards?" },
        content: `<p>Permanently delete the Chapter "${escapeHtmlAttribute(chapter.name)}" and all ${entryCount} of its Bard Cards? This cannot be undone.</p>`,
        rejectClose: false,
        modal: true
      });
      if (confirmed !== true || !game.user.isGM) return;
    }

    queueNarrationChange((current) => {
      if (!game.user.isGM) return null;
      if (JSON.stringify(current) !== snapshot) {
        ui.notifications.warn("Bard's Tale changed. Please review it and confirm chapter deletion again.");
        return null;
      }
      return current
        .filter((entry) => {
          if (entry?.kind === "chapter" && entry.id === chapterId) return false;
          return !(result.cards === "delete" && entry?.kind !== COMBAT_TRACKING_KIND &&
            entry?.kind !== "chapter" && entry?.chapterId === chapterId && typeof entry.content === "string");
        })
        .map((entry) => {
          if (entry?.kind === COMBAT_TRACKING_KIND) {
            return entry.chapterId === chapterId && entry.status === "active"
              ? { ...entry, status: "deleted" }
              : entry;
          }
          if (entry?.kind === "chapter" || entry?.chapterId !== chapterId || typeof entry.content !== "string") return entry;
          const standaloneEntry = { ...entry };
          delete standaloneEntry.chapterId;
          return standaloneEntry;
        });
    });
  } catch (error) {
    console.error("The Bard | Could not delete a chapter.", error);
    ui.notifications.error("The Bard could not delete the chapter. See the console for details.");
  }
}

function escapeHtmlAttribute(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function queueNarrationChange(change) {
  narrationSaveQueue = narrationSaveQueue
    .then(async () => {
      const entries = getNarrationEntries();
      const updatedEntries = await change(entries);
      if (!updatedEntries) return;
      await game.settings.set(MODULE_ID, NARRATION_ENTRIES_SETTING, updatedEntries);
      renderNarrationEntries(getNarrationEntries());
    })
    .catch((error) => {
      console.error("The Bard | Failed to save changes to Bard's Tale.", error);
      ui.notifications.error("The Bard could not save changes to Bard's Tale. See the console for details.");
    });
  return narrationSaveQueue;
}

function initializeChronicle() {
  if (!game.user.isGM) return;

  narrationSaveQueue = narrationSaveQueue
    .then(async () => {
      if (game.settings.get(MODULE_ID, CHRONICLE_INITIALIZED_SETTING)) return;

      const entries = getNarrationEntries();
      if (entries.length === 0) {
        await game.settings.set(MODULE_ID, NARRATION_ENTRIES_SETTING, [{
          id: OPENING_ENTRY_ID,
          content: `# The Tale Begins\n\nThe ink is fresh, the road uncharted, and the next page waits to be written.\n\n${getOpeningDate()}`
        }]);
      }

      await game.settings.set(MODULE_ID, CHRONICLE_INITIALIZED_SETTING, true);
    })
    .catch((error) => {
      console.error("The Bard | Failed to initialize Bard's Tale.", error);
      ui.notifications.error("The Bard could not initialize Bard's Tale. See the console for details.");
    });
}

function getOpeningDate() {
  const components = game.time?.components;
  if (
    Number.isFinite(components?.year) &&
    Number.isFinite(components?.month) &&
    Number.isFinite(components?.dayOfMonth)
  ) {
    return `In-game date: Year ${components.year}, Month ${components.month + 1}, Day ${components.dayOfMonth + 1}`;
  }

  const realDate = new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date());
  return `Real-world date: ${realDate}`;
}

async function exportCurrentTale() {
  if (!game.user.isGM) return;
  try {
    await narrationSaveQueue;
    if (!game.user.isGM) return;
    const entries = getNarrationEntries().filter((entry) => entry?.kind !== COMBAT_TRACKING_KIND);
    if (entries.some((entry) => !entry || (entry.kind === "chapter"
      ? typeof entry.name !== "string" || !CHAPTER_TYPES.includes(entry.type)
      : typeof entry.content !== "string"))) {
      throw new Error("A saved narration entry has invalid content.");
    }
    const now = new Date();
    const date = now.toISOString();
    const exportDate = new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short"
    }).format(now);
    const chapterIds = new Set(entries.filter((entry) => entry.kind === "chapter").map((entry) => entry.id));
    const sections = entries.map((entry) => entry.kind === "chapter"
      ? `## ${escapeMarkdown(entry.name)}\n\n*${entry.type}*`
      : narrationToMarkdown(entry.content, chapterIds.has(entry.chapterId)));
    const markdown = [`# The Bard's Tale`, `Exported: ${exportDate}`, ...sections].join("\n\n---\n\n") + "\n";
    foundry.utils.saveDataToFile(markdown, "text/markdown;charset=utf-8", `the-bards-tale-${date.slice(0, 10)}.md`);
  } catch (error) {
    console.error("The Bard | Failed to export the current Tale.", error);
    ui.notifications.error("The Bard could not export the current Tale. See the console for details.");
  }
}

function narrationToMarkdown(content, inChapter = false) {
  const formatted = createMarkdownContent(content);
  const headingLevels = Array.from(formatted.children, (element) => /^H([1-3])$/.exec(element.tagName))
    .filter(Boolean).map((match) => Number(match[1]));
  const headingOffset = headingLevels.length ? Math.max(0, (inChapter ? 3 : 2) - Math.min(...headingLevels)) : 0;
  return Array.from(formatted.children, (element) => {
    const text = Array.from(element.childNodes, inlineToMarkdown).join("");
    const heading = /^H([1-3])$/.exec(element.tagName);
    return heading ? `${"#".repeat(Number(heading[1]) + headingOffset)} ${text}` : text;
  }).join("\n\n");
}

function inlineToMarkdown(node) {
  if (node.nodeType === 3) return escapeMarkdown(node.textContent);
  const content = Array.from(node.childNodes, inlineToMarkdown).join("");
  if (node.tagName === "STRONG") return `**${content}**`;
  if (node.tagName === "EM") return `*${content}*`;
  return content;
}

function escapeMarkdown(text) {
  return text.replace(/[\\`*_[\]<>#]/g, "\\$&");
}

async function deleteCurrentTale() {
  if (!game.user.isGM) return;
  try {
    await narrationSaveQueue;
    if (!game.user.isGM) return;
    const snapshot = JSON.stringify(getNarrationEntries());
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Delete Current Tale?" },
      content: "<p>All Bard's Tale entries in this world will be permanently deleted. This cannot be undone.</p>",
      rejectClose: false,
      modal: true
    });
    if (confirmed !== true || !game.user.isGM) return;
    queueNarrationChange(async (entries) => {
      if (!game.user.isGM) return null;
      if (JSON.stringify(entries) !== snapshot) {
        ui.notifications.warn("Bard's Tale changed. Please review it and confirm deletion again.");
        return null;
      }
      if (!game.settings.get(MODULE_ID, CHRONICLE_INITIALIZED_SETTING)) {
        await game.settings.set(MODULE_ID, CHRONICLE_INITIALIZED_SETTING, true);
      }
      if (JSON.stringify(getNarrationEntries()) !== snapshot) {
        ui.notifications.warn("Bard's Tale changed. Please review it and confirm deletion again.");
        return null;
      }
      return entries
        .filter((entry) => entry?.kind === COMBAT_TRACKING_KIND)
        .map((entry) => entry.status === "active" ? { ...entry, status: "deleted" } : entry);
    });
  } catch (error) {
    console.error("The Bard | Failed to confirm deletion of the current Tale.", error);
    ui.notifications.error("The Bard could not confirm deletion of the current Tale. See the console for details.");
  }
}

function renderNarrationEntries(entries) {
  if (!Array.isArray(entries)) {
    console.error("The Bard | Saved narration is not an array.");
    ui.notifications.error("The Bard could not display saved narration.");
    return;
  }
  const snapshot = JSON.stringify(entries);
  for (const panel of document.querySelectorAll(".the-bard-tale-panel")) {
    panel.replaceChildren();
    const chapterCards = new Map();
    entries.forEach((entry, index) => {
      if (entry?.kind === "chapter") {
        const card = document.createElement("article");
        card.classList.add("the-bard-card", "the-bard-chapter");
        const heading = document.createElement("h2");
        heading.classList.add("the-bard-chapter-title");
        heading.textContent = entry.name;
        const type = document.createElement("div");
        type.classList.add("the-bard-chapter-type");
        type.textContent = `${entry.type}${entry.active ? " — Active" : ""}`;
        card.append(heading, type);
        if (game.user.isGM) {
          card.addEventListener("contextmenu", (event) => {
            if (!game.user.isGM) return;
            event.preventDefault();
            event.stopPropagation();
            showChapterMenu(card, entry.id, snapshot);
          });
        }
        chapterCards.set(entry.id, card);
        panel.append(card);
        return;
      }
      if (!entry || typeof entry.content !== "string") return;
      const chapterCard = chapterCards.get(entry.chapterId);
      const card = chapterCard ? document.createElement("div") : createNarrationCard(entry.content);
      if (chapterCard) {
        card.classList.add("the-bard-chapter-entry");
        card.append(createMarkdownContent(entry.content));
      }
      if (game.user.isGM) {
        card.addEventListener("contextmenu", (event) => {
          if (!game.user.isGM) return;
          event.preventDefault();
          event.stopPropagation();
          showDeleteMenu(card, index, snapshot);
        });
      }
      (chapterCard ?? panel).append(card);
    });
  }
}

function createNarrationCard(content) {
  const card = document.createElement("article");
  card.classList.add("the-bard-card");
  card.append(createMarkdownContent(content));
  return card;
}

function showDeleteMenu(card, index, snapshot) {
  const previous = document.querySelector(".the-bard-delete-menu");
  previous?.querySelector(":focus")?.blur();
  previous?.remove();
  const menu = document.createElement("div");
  menu.classList.add("the-bard-delete-menu");
  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.textContent = "Edit";
  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.textContent = "Delete";
  menu.append(editButton, deleteButton);
  card.append(menu);
  menu.addEventListener("focusout", (event) => {
    if (!menu.contains(event.relatedTarget)) menu.remove();
  });
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") document.activeElement.blur();
  });
  editButton.addEventListener("click", () => {
    document.activeElement.blur();
    editNarration(index, snapshot);
  });
  deleteButton.addEventListener("click", async () => {
    document.activeElement.blur();
    if (!game.user.isGM) return;
    let confirmed;
    try {
      confirmed = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Delete Bard Card?" },
        content: "<p>Permanently delete this Bard Card?</p>",
        rejectClose: false,
        modal: true
      });
    } catch (error) {
      console.error("The Bard | Could not open the delete confirmation.", error);
      ui.notifications.error("The Bard could not open the delete confirmation. See the console for details.");
      return;
    }
    if (confirmed !== true || !game.user.isGM) return;
    queueNarrationChange((entries) => {
      if (JSON.stringify(entries) !== snapshot) {
        ui.notifications.warn("Bard's Tale changed. Please select the Bard Card again before deleting it.");
        return null;
      }
      return entries.filter((_, entryIndex) => entryIndex !== index);
    });
  });
  deleteButton.focus();
}

async function editNarration(index, snapshot) {
  if (!game.user.isGM) return;
  try {
    const entries = getNarrationEntries();
    if (JSON.stringify(entries) !== snapshot || typeof entries[index]?.content !== "string") {
      ui.notifications.warn("Bard's Tale changed. Please select the Bard Card again before editing it.");
      return;
    }
    const value = entries[index].content.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const result = await foundry.applications.api.DialogV2.input({
      window: { title: "Edit Bard Card" },
      content: `<label>Bard Card content <textarea name="content" rows="10" required>${value}</textarea></label>`,
      ok: { label: "Save" },
      rejectClose: false,
      modal: true
    });
    if (!result || !game.user.isGM) return;
    const content = typeof result.content === "string" ? result.content.trim() : "";
    if (!content) {
      ui.notifications.warn("Bard Card content cannot be empty.");
      return;
    }
    queueNarrationChange((current) => {
      if (!game.user.isGM) return null;
      if (JSON.stringify(current) !== snapshot) {
        ui.notifications.warn("Bard's Tale changed. Please select the Bard Card again before editing it.");
        return null;
      }
      return current.map((entry, entryIndex) => entryIndex === index ? { ...entry, content } : entry);
    });
  } catch (error) {
    console.error("The Bard | Could not edit the Bard Card.", error);
    ui.notifications.error("The Bard could not edit the Bard Card. See the console for details.");
  }
}

function createMarkdownContent(markdown) {
  const content = document.createElement("div");
  content.classList.add("the-bard-narration-content");

  let paragraphLines = [];
  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const paragraph = document.createElement("p");
    appendInlineMarkdown(paragraph, paragraphLines.join(" "));
    content.append(paragraph);
    paragraphLines = [];
  };

  for (const line of normalizeSupportedBlockMarkup(markdown).split(/\r?\n/)) {
    if (!line.trim()) {
      flushParagraph();
      continue;
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph();
      const element = document.createElement(`h${heading[1].length}`);
      appendInlineMarkdown(element, heading[2]);
      content.append(element);
    } else {
      paragraphLines.push(line);
    }
  }

  flushParagraph();
  return content;
}

function normalizeSupportedBlockMarkup(markup) {
  return String(markup)
    .replace(/<\s*h([1-3])\s*>/gi, (_, level) => `\n\n${"#".repeat(Number(level))} `)
    .replace(/<\s*\/\s*h[1-3]\s*>/gi, "\n\n")
    .replace(/<\s*p\s*>/gi, "\n\n")
    .replace(/<\s*\/\s*p\s*>/gi, "\n\n")
    .replace(/<\s*br\s*\/?\s*>/gi, "\n");
}

function appendInlineMarkdown(parent, text) {
  const tokenPattern = /<\s*(\/?)\s*(b|strong|i|em)\s*>|\*\*\*([\s\S]+?)\*\*\*|\*\*([\s\S]+?)\*\*|\*([^*\n]+?)\*/gi;
  const parentStack = [parent];
  const openElements = [];
  let lastIndex = 0;
  for (const match of text.matchAll(tokenPattern)) {
    const currentParent = parentStack.at(-1);
    currentParent.append(document.createTextNode(text.slice(lastIndex, match.index)));

    if (match[2]) {
      const tagName = ["b", "strong"].includes(match[2].toLowerCase()) ? "strong" : "em";
      if (match[1]) {
        const openIndex = openElements.lastIndexOf(tagName);
        if (openIndex === openElements.length - 1) {
          openElements.pop();
          parentStack.pop();
        } else {
          currentParent.append(document.createTextNode(match[0]));
        }
      } else {
        const element = document.createElement(tagName);
        currentParent.append(element);
        openElements.push(tagName);
        parentStack.push(element);
      }
    } else {
      const element = document.createElement(match[3] ? "strong" : match[4] ? "strong" : "em");
      if (match[3]) {
        const emphasis = document.createElement("em");
        appendInlineMarkdown(emphasis, match[3]);
        element.append(emphasis);
      } else {
        appendInlineMarkdown(element, match[4] ?? match[5]);
      }
      currentParent.append(element);
    }
    lastIndex = match.index + match[0].length;
  }
  parentStack.at(-1).append(document.createTextNode(text.slice(lastIndex)));
}
