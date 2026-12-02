(() => {
  for (const note of document.querySelectorAll("[data-sd-note]")) {
    const field = note.querySelector("textarea");
    const status = note.querySelector("[data-note-status]");
    const key = "dotnet-courses:system-design:note:" + note.dataset.sdNote;
    const unavailable = "Браузер не сохранил текст. Его можно скопировать из поля.";
    let unsaved = false;

    function restore() {
      if (unsaved) return;
      try {
        field.value = localStorage.getItem(key) ?? "";
        status.textContent = "Текст сохраняется в этом браузере.";
      } catch {
        status.textContent = unavailable;
      }
    }

    restore();
    field.addEventListener("input", () => {
      try {
        if (field.value) localStorage.setItem(key, field.value);
        else localStorage.removeItem(key);
        unsaved = false;
        if (status.textContent !== "Сохранено в этом браузере.") {
          status.textContent = "Сохранено в этом браузере.";
        }
      } catch {
        unsaved = true;
        if (status.textContent !== unavailable) status.textContent = unavailable;
      }
    });
    window.addEventListener("pageshow", event => {
      if (event.persisted) restore();
    });
    window.addEventListener("storage", event => {
      if (event.key === key || event.key === null) restore();
    });
  }
})();
