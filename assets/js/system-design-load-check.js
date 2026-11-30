(() => {
  for (const form of document.querySelectorAll("[data-sd-load-check]")) {
    const fields = Array.from(form.querySelectorAll("[data-sd-number]"), group => ({
      input: group.querySelector("input[data-expected]"),
      result: group.querySelector("[data-sd-check-result]")
    }));
    const summary = form.querySelector("[data-sd-check-summary]");

    form.addEventListener("submit", event => {
      event.preventDefault();
      let firstWrong;
      let correct = 0;

      for (const { input, result } of fields) {
        const matches = input.valueAsNumber === Number(input.dataset.expected);
        if (matches) {
          correct++;
          input.removeAttribute("aria-invalid");
          result.textContent = "Верно.";
        } else {
          firstWrong ??= input;
          input.setAttribute("aria-invalid", "true");
          result.textContent = input.dataset.hint;
        }
      }

      summary.textContent = firstWrong
        ? "Верных ответов: " + correct + " из " + fields.length + ". Сверь расчёт с подсказками."
        : "Все числа верны. Сравни число опозданий с суточным допуском и переходи к диалогу.";
      if (firstWrong) firstWrong.focus();
    });

    for (const { input, result } of fields) {
      input.addEventListener("input", () => {
        input.removeAttribute("aria-invalid");
        result.textContent = "";
        summary.textContent = "";
      });
    }
  }
})();
