(() => {
  const stageLabels = {
    clarify: "Уточнение требований",
    requirement: "Формулировка требований",
    change: "Изменение условий",
    load: "Расчёт нагрузки",
    compare: "Сравнение вариантов",
    review: "Разбор диалога"
  };

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function readStory(story, session) {
    while (story.canContinue) {
      const text = story.Continue().trim();
      const tags = story.currentTags || [];
      const stage = tags.find(tag => tag.startsWith("stage:"));
      const review = tags.find(tag => tag.startsWith("review:"));

      if (stage) session.stage = stage.slice("stage:".length);
      if (!text) continue;

      if (review) {
        session.review.push({ text, kind: review.slice("review:".length) });
      } else {
        session.turns.push({ text, role: "interviewer" });
      }
    }
  }

  function choose(session, index) {
    const choice = session.story.currentChoices[index];
    if (!choice) throw new Error("Ink choice is no longer available");

    session.turns.push({ text: choice.text, role: "player" });
    session.story.ChooseChoiceIndex(index);
    session.choices.push(index);
    readStory(session.story, session);
  }

  function startSession(source, choices) {
    const story = new window.inkjs.Story(source);
    const session = { story, stage: "clarify", turns: [], review: [], choices: [] };
    readStory(story, session);
    for (const index of choices) choose(session, index);
    return session;
  }

  async function mountDialogue(root) {
    const mount = root.querySelector("[data-sd-mount]");
    if (!mount) return;

    const sourceUrl = new URL(root.dataset.scenarioUrl, document.baseURI);
    const storageKey = "dotnet-courses:system-design:" + sourceUrl.pathname + ":" + root.dataset.scenarioVersion;
    const loading = element("p", "sd-dialogue-status", "Загружаем диалог…");
    loading.setAttribute("role", "status");
    mount.replaceChildren(loading);

    let source;
    try {
      const response = await fetch(sourceUrl);
      if (!response.ok) throw new Error("Ink story request failed");
      source = await response.json();
    } catch {
      showLoadError();
      return;
    }

    let session;
    let storageAvailable = true;
    try {
      const data = localStorage.getItem(storageKey);
      const saved = data ? JSON.parse(data) : [];
      if (!Array.isArray(saved) || !saved.every(index => Number.isSafeInteger(index) && index >= 0)) {
        throw new Error("Invalid saved choices");
      }
      session = startSession(source, saved);
    } catch {
      try {
        localStorage.removeItem(storageKey);
      } catch {
        storageAvailable = false;
      }
      try {
        session = startSession(source, []);
      } catch {
        showLoadError();
        return;
      }
    }

    const dialogue = element("div", "sd-dialogue");
    const status = element("p", "sd-dialogue-status");
    const log = element("ol", "sd-dialogue-log");
    log.setAttribute("aria-label", "Переписка");
    log.setAttribute("role", "list");
    const controls = element("div");
    const actions = element("div", "sd-actions");
    const reset = element("button", "sd-button sd-button--secondary", "Начать заново");
    reset.type = "button";
    const saveNote = element("p", "sd-alert");
    saveNote.setAttribute("role", "status");
    actions.append(reset);
    dialogue.append(status, log, controls, actions, saveNote);
    mount.replaceChildren(dialogue);

    reset.addEventListener("click", () => {
      if (!window.confirm("Стереть текущую переписку и начать диалог заново?")) return;
      session = startSession(source, []);
      save();
      render(true);
    });

    render(false);

    function showLoadError() {
      const error = element("p", "sd-alert", "Не удалось загрузить диалог.");
      error.setAttribute("role", "alert");
      const retry = element("button", "sd-button", "Повторить загрузку");
      retry.type = "button";
      retry.addEventListener("click", () => mountDialogue(root));
      mount.replaceChildren(error, retry);
    }

    function save() {
      try {
        localStorage.setItem(storageKey, JSON.stringify(session.choices));
        storageAvailable = true;
      } catch {
        storageAvailable = false;
      }
    }

    function render(moveFocus, responseStart) {
      status.textContent = stageLabels[session.stage] || "";
      log.replaceChildren();
      for (const turn of session.turns) {
        const item = element("li", "sd-turn sd-turn--" + turn.role);
        const speaker = turn.role === "player" ? "Ты" : "Интервьюер";
        item.tabIndex = -1;
        item.append(element("span", "sd-speaker", speaker), element("p", "", turn.text));
        log.append(item);
      }

      controls.replaceChildren();
      const choices = session.story.currentChoices;
      let focusTarget = log.lastElementChild;
      if (choices.length) {
        const options = element("fieldset", "sd-choices");
        const label = session.stage === "clarify" ? "Выбери реплику" : "Выбери ответ";
        options.append(element("legend", "", label));
        choices.forEach((choice, index) => {
          const button = element("button", "sd-choice", choice.text);
          button.type = "button";
          button.addEventListener("click", () => {
            const responseIndex = session.turns.length + 1;
            choose(session, index);
            save();
            render(true, responseIndex);
          });
          options.append(button);
        });
        controls.append(options);
      } else if (session.review.length) {
        const review = element("section", "sd-decision-review");
        const heading = element("h3", "", "Разбор твоих решений");
        heading.tabIndex = -1;
        const list = element("ul", "sd-review-list");
        for (const note of session.review) {
          const item = element("li", "sd-review-item sd-review-item--" + note.kind);
          const label = note.kind === "good" ? "Удалось" : "Что уточнить";
          item.append(element("strong", "", label), element("p", "", note.text));
          list.append(item);
        }
        review.append(heading, list);
        controls.append(review);
        focusTarget = heading;
      }
      reset.hidden = session.choices.length === 0;
      saveNote.hidden = storageAvailable;
      saveNote.textContent = storageAvailable ? "" : "Браузер не сохраняет прогресс. Диалог можно продолжить на этой странице.";
      const reply = log.children[responseStart];
      if (moveFocus && (reply || focusTarget)) {
        const target = reply || focusTarget;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "nearest" });
      } else {
        log.scrollTop = log.scrollHeight;
      }
    }
  }

  document.querySelectorAll("[data-system-design-dialogue]").forEach(mountDialogue);
})();
