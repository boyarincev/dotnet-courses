(() => {
  "use strict";
  const copy = async text => {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    const el=document.createElement("textarea"); el.value=text; el.style.position="fixed"; el.style.left="-9999px";
    document.body.appendChild(el); el.select(); const ok=document.execCommand("copy"); el.remove();
    if(!ok) throw Error("Copy failed");
  };
  const download=(name,text)=> {
    const blob=new Blob([text],{type:"text/plain;charset=utf-8"}); const url=URL.createObjectURL(blob);
    const a=document.createElement("a"); a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  document.querySelectorAll("pre").forEach(pre=>{
    const div=document.createElement("div"); div.className="code-wrap"; pre.parentNode.insertBefore(div,pre); div.appendChild(pre);
    const b=document.createElement("button");b.type="button";b.className="copy-code";b.textContent="Копировать";div.appendChild(b);
    b.addEventListener("click",async()=>{try{await copy(pre.textContent.replace(/\n$/,""));b.textContent="Готово ✓";}catch{b.textContent="Выдели код вручную";}setTimeout(()=>b.textContent="Копировать",2300);});
  });

  const disclosureNav = document.querySelector("[data-disclosure-nav]");
  if (disclosureNav) {
    function openSection(hash) {
      const summary = document.getElementById(hash.slice(1));
      if (!summary?.matches(".page-disclosure > summary") || summary.parentElement.open) return;
      summary.parentElement.open = true;
      return summary;
    }

    disclosureNav.addEventListener("click", event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const link = event.target.closest('a[href^="#"]');
      if (link) openSection(link.hash);
    });
    window.addEventListener("hashchange", () => {
      openSection(location.hash)?.scrollIntoView({block: "start"});
    });
    openSection(location.hash);
  }

  const progressPrefix = "dotnet-courses:progress:";
  const progressKey = (kind, course, lesson) => progressPrefix + kind + ":" + course + ":" + lesson;
  const progress = {
    get(kind, course, lesson) {
      try {
        return localStorage.getItem(progressKey(kind, course, lesson)) === "1";
      } catch {
        return null;
      }
    },
    mark(kind, course, lesson) {
      try {
        localStorage.setItem(progressKey(kind, course, lesson), "1");
      } catch {
        return false;
      }
      refreshProgress();
      window.dispatchEvent(new CustomEvent("dotnet-courses:progress-changed", {
        detail: {kind, course, lesson}
      }));
      return true;
    }
  };

  const lessonStatus = document.getElementById("lesson-completion-status");
  const lessonQuizLink = document.querySelector("[data-lesson-quiz-link]");
  const lessonInstructions = document.querySelector("[data-lesson-practice-instructions]");
  const allocationLab = document.querySelector(".allocation-lab");
  const lessonBadges = document.querySelectorAll("[data-lesson-completion-badge]");
  const courseStart = document.querySelector("[data-course-start]");

  function refreshProgress() {
    if (lessonStatus) {
      const completed = progress.get("lesson", lessonStatus.dataset.course, lessonStatus.dataset.lesson);
      const success = allocationLab ? "✓ Код прошёл проверки" : "Урок пройден.";
      const message = completed === null ? "Не удалось прочитать прогресс в этом браузере."
        : completed ? success : "Урок ещё не пройден.";
      if (lessonStatus.textContent !== message) lessonStatus.textContent = message;
      if (lessonQuizLink) lessonQuizLink.hidden = completed !== true;
      if (lessonInstructions) lessonInstructions.hidden = completed !== false;
      if (allocationLab) allocationLab.hidden = completed !== true;
    }

    lessonBadges.forEach(badge => {
      const completed = progress.get("lesson", badge.dataset.course, badge.dataset.lesson);
      const label = completed === null ? "Прогресс недоступен" : completed ? "Пройден" : "Не пройден";
      if (badge.textContent !== label) badge.textContent = label;
      badge.toggleAttribute("data-completed", completed === true);
    });

    if (courseStart) {
      const courseBadges = [...lessonBadges].filter(badge => badge.dataset.course === courseStart.dataset.courseStart);
      const lastCompleted = courseBadges.findLastIndex(badge => badge.hasAttribute("data-completed"));
      const nextLesson = courseBadges.find((badge, index) => !badge.hasAttribute("data-completed") &&
        (index > lastCompleted || !badge.closest(".lesson-card").hasAttribute("data-bonus")));
      const nextCard = nextLesson?.closest(".lesson-card");
      courseStart.setAttribute("href", nextCard?.getAttribute("href") ?? "#course-lessons");
      courseStart.textContent = lastCompleted < 0 ? "Начать с первого урока"
        : nextLesson ? `Продолжить с урока ${nextLesson.dataset.lesson}` : "К списку уроков";
    }
  }

  window.DotnetLearning = {copy, download, progress, refreshProgress};
  if (lessonStatus || lessonBadges.length) {
    refreshProgress();
    window.addEventListener("pageshow", refreshProgress);
    window.addEventListener("storage", event => {
      if (event.key === null || event.key.startsWith(progressPrefix)) refreshProgress();
    });
  }
})();
