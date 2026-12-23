const MODULE_ID = "the-bard";
const ENABLE_BARDS_TALE_SETTING = "enableBardsTaleTab";
const MESSAGE_APPEARANCE_SETTING = "messageAppearance";
const NARRATION_ENTRIES_SETTING = "narrationEntries";
const STYLE_IDS = ["scroll", "illuminated", "journal", "royal", "grimoire", "ledger"];
const activeTabs = new WeakMap();
let narrationSaveQueue = Promise.resolve();
const NARRATION_SAMPLES = [
  {
    title: "A Road Through the Pines",
    text: "The old road wound beneath towering pines, where the afternoon light broke into silver threads. Beyond the next hill, a bell rang once—and fell silent."
  },
  {
    title: "A Door Left Ajar",
    text: "The inn was warm, the stew was hot, and every traveler had a different account of the storm. At the end of the bar, an empty chair rocked gently on its own."
  },
  {
    title: "The First Footprint",
    text: "At dawn, the party found a line of fresh footprints crossing the frost. They came from the dark mouth of the cave and stopped at the edge of the campfire's ash."
  }
];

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

    const entries = document.createElement("div");
    entries.classList.add("the-bard-entries");
    panel.append(entries);

    for (const sample of NARRATION_SAMPLES) {
      const card = document.createElement("article");
      card.classList.add("the-bard-card");

      const heading = document.createElement("h3");
      heading.textContent = sample.title;

      const text = document.createElement("p");
      text.textContent = sample.text;
      card.append(heading, text);
      panel.append(card);
    }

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

  console.log("The Bard v0.4.0 loaded successfully.");
});

function getMessageAppearance() {
  const style = game.settings.get(MODULE_ID, MESSAGE_APPEARANCE_SETTING);
  return STYLE_IDS.includes(style) ? style : "journal";
}

function applyMessageAppearance(style) {
  const selectedStyle = STYLE_IDS.includes(style) ? style : "journal";
  for (const panel of document.querySelectorAll(".the-bard-tale-panel")) {
    panel.classList.remove(...STYLE_IDS.map((id) => `the-bard-tale-panel--${id}`));
    panel.classList.add(`the-bard-tale-panel--${selectedStyle}`);
  }
}

function getNarrationEntries() {
  const entries = game.settings.get(MODULE_ID, NARRATION_ENTRIES_SETTING);
  return Array.isArray(entries)
    ? entries.filter((entry) => entry && typeof entry.content === "string")
    : [];
}

function queueNarration(content) {
  narrationSaveQueue = narrationSaveQueue
    .then(async () => {
      const entries = getNarrationEntries();
      const entry = { content };
      await game.settings.set(MODULE_ID, NARRATION_ENTRIES_SETTING, [...entries, entry]);
      renderNarrationEntries(getNarrationEntries());
    })
    .catch((error) => {
      console.error("The Bard | Failed to save Bard's Tale narration.", error);
      ui.notifications.error("The Bard could not save this narration. See the console for details.");
    });
}

function renderNarrationEntries(entries) {
  for (const container of document.querySelectorAll(".the-bard-entries")) {
    container.replaceChildren();
    for (const entry of Array.isArray(entries) ? entries : []) {
      if (!entry || typeof entry.content !== "string") continue;
      const card = document.createElement("article");
      card.classList.add("the-bard-card", "the-bard-narration-card");
      card.append(createMarkdownContent(entry.content));
      container.append(card);
    }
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

  for (const line of markdown.split(/\r?\n/)) {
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

function appendInlineMarkdown(parent, text) {
  const tokenPattern = /\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|\*(.+?)\*/g;
  let lastIndex = 0;
  for (const match of text.matchAll(tokenPattern)) {
    parent.append(document.createTextNode(text.slice(lastIndex, match.index)));

    const element = document.createElement(match[1] ? "strong" : match[2] ? "strong" : "em");
    if (match[1]) {
      const emphasis = document.createElement("em");
      emphasis.textContent = match[1];
      element.append(emphasis);
    } else {
      element.textContent = match[2] ?? match[3];
    }
    parent.append(element);
    lastIndex = match.index + match[0].length;
  }
  parent.append(document.createTextNode(text.slice(lastIndex)));
}
