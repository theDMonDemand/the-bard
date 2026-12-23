const MODULE_ID = "the-bard";
const ENABLE_BARDS_TALE_SETTING = "enableBardsTaleTab";

const activeTabs = new WeakMap();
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
const VISUAL_STYLES = [
  { id: "scroll", label: "A · Classic Scroll" },
  { id: "illuminated", label: "B · Illuminated Chronicle" },
  { id: "journal", label: "C · Adventurer's Journal" }
];

let selectedStyle = "scroll";
let testMessagePosted = false;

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
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-label", "Bard's Tale");

    if (game.user.isGM) {
      const previewControls = document.createElement("div");
      previewControls.classList.add("the-bard-preview-controls");
      previewControls.setAttribute("aria-label", "Narration style previews");
      panel.append(previewControls);

      const preview = document.createElement("div");
      preview.classList.add("the-bard-preview");
      panel.append(preview);
      renderStylePreview(previewControls, preview);

      const testButton = document.createElement("button");
      testButton.type = "button";
      testButton.classList.add("the-bard-test-button");
      testButton.textContent = "Post Test Message";
      testButton.addEventListener("click", () => {
        testMessagePosted = true;
        addTestMessage(panel);
      });
      panel.append(testButton);
      if (testMessagePosted) addTestMessage(panel);
    } else {
      renderStylePreview(null, panel);
    }

    chatScroll.after(panel);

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

  console.log("The Bard v0.3.2 loaded successfully.");
});

function renderStylePreview(controls, preview) {
  preview.className = `the-bard-preview the-bard-preview--${selectedStyle}`;
  preview.replaceChildren();

  if (controls) {
    controls.replaceChildren();
    for (const style of VISUAL_STYLES) {
      const button = document.createElement("button");
      button.type = "button";
      button.classList.add("the-bard-style-button");
      button.textContent = style.label;
      button.setAttribute("aria-pressed", String(style.id === selectedStyle));
      button.addEventListener("click", () => {
        selectedStyle = style.id;
        renderStylePreview(controls, preview);
      });
      controls.append(button);
    }
  }

  for (const sample of NARRATION_SAMPLES) {
    const card = document.createElement("article");
    card.classList.add("the-bard-card");

    const heading = document.createElement("h3");
    heading.textContent = sample.title;

    const text = document.createElement("p");
    text.textContent = sample.text;
    card.append(heading, text);
    preview.append(card);
  }
}

function addTestMessage(panel) {
  if (panel.querySelector(".the-bard-test-message")) return;

  const message = document.createElement("article");
  message.classList.add("the-bard-card", "the-bard-test-message");
  message.textContent = "And so the adventure begins...";
  panel.append(message);
}
