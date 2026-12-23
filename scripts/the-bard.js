const MODULE_ID = "the-bard";
const ENABLE_BARDS_TALE_SETTING = "enableBardsTaleTab";
const MESSAGE_APPEARANCE_SETTING = "messageAppearance";
const NARRATION_ENTRIES_SETTING = "narrationEntries";
const CHRONICLE_INITIALIZED_SETTING = "chronicleInitialized";
const OPENING_ENTRY_ID = "the-bard-opening-chronicle";
const STYLE_IDS = ["scroll", "illuminated", "journal", "royal", "grimoire", "ledger"];
const activeTabs = new WeakMap();
const previewListeners = new WeakMap();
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
    name: "Message Appearance",
    hint: "Choose the visual style used for Bard's Tale messages.",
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

  Hooks.on("chatMessage", (chatLog, message) => {
    if (activeTabs.get(chatLog) !== "bards-tale") return;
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
    preview.setAttribute("aria-label", "Message appearance preview");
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

  console.log("The Bard v0.4.3 loaded successfully.");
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
  queueNarrationChange((entries) => [...entries, { content }]);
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
      console.error("The Bard | Failed to initialize the Chronicle.", error);
      ui.notifications.error("The Bard could not initialize the Chronicle. See the console for details.");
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
    const entries = getNarrationEntries();
    if (entries.some((entry) => !entry || typeof entry.content !== "string")) {
      throw new Error("A saved narration entry has invalid content.");
    }
    const date = new Date().toISOString();
    const sections = entries.map((entry) => narrationToMarkdown(entry.content));
    const markdown = [`# The Bard's Tale`, `Exported: ${date}`, ...sections].join("\n\n---\n\n") + "\n";
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `the-bards-tale-${date.slice(0, 10)}.md`;
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  } catch (error) {
    console.error("The Bard | Failed to export the current Tale.", error);
    ui.notifications.error("The Bard could not export the current Tale. See the console for details.");
  }
}

function narrationToMarkdown(content) {
  const formatted = createMarkdownContent(content);
  return Array.from(formatted.children, (element) => {
    const text = Array.from(element.childNodes, inlineToMarkdown).join("");
    const heading = /^H([1-3])$/.exec(element.tagName);
    return heading ? `${"#".repeat(Number(heading[1]))} ${text}` : text;
  }).join("\n\n");
}

function inlineToMarkdown(node) {
  if (node.nodeType === 3) return node.textContent.replace(/[\\`*_[\]<>#]/g, "\\$&");
  const content = Array.from(node.childNodes, inlineToMarkdown).join("");
  if (node.tagName === "STRONG") return `**${content}**`;
  if (node.tagName === "EM") return `*${content}*`;
  return content;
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
      return [];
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
    entries.forEach((entry, index) => {
      if (!entry || typeof entry.content !== "string") return;
      const card = createNarrationCard(entry.content);
      if (game.user.isGM) {
        card.addEventListener("contextmenu", (event) => {
          if (!game.user.isGM) return;
          event.preventDefault();
          event.stopPropagation();
          showDeleteMenu(card, index, snapshot);
        });
      }
      panel.append(card);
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
  previous?.blur();
  previous?.remove();
  const button = document.createElement("button");
  button.type = "button";
  button.classList.add("the-bard-delete-menu");
  button.textContent = "Delete";
  card.append(button);
  button.addEventListener("blur", () => button.remove());
  button.addEventListener("keydown", (event) => {
    if (event.key === "Escape") button.blur();
  });
  button.addEventListener("click", async () => {
    button.blur();
    if (!game.user.isGM) return;
    let confirmed;
    try {
      confirmed = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Delete Bard's Tale entry?" },
        content: "<p>Permanently delete this Bard's Tale entry?</p>",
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
        ui.notifications.warn("Bard's Tale changed. Please select the entry again before deleting it.");
        return null;
      }
      return entries.filter((_, entryIndex) => entryIndex !== index);
    });
  });
  button.focus();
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
