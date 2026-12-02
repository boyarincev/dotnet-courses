---
layout: default
title: Системный дизайн для собеседований
description: 'Практика системного дизайна для backend-разработчиков. Уточняй требования и проверяй решения в диалоге с интервьюером.'
permalink: /courses/system-design/
---

<link rel="stylesheet" href="{{ '/assets/css/system-design.css' | relative_url }}?v={{ site.data.build.revision | default: 'dev' }}">

<div class="sd-course">
  <div class="sd-hero">
    <p class="sd-kicker">Курс для backend-разработчиков</p>
    <h1>Системный дизайн для собеседований</h1>
    <p class="sd-lead">Тренируй ход собеседования на одном проекте. Собери требования к сервису уведомлений, оцени нагрузку и объясни, как система поведёт себя при сбое.</p>
  </div>

  <section aria-labelledby="system-design-lessons">
    <h2 id="system-design-lessons">Уроки</h2>
    <a class="sd-course-card" href="{{ '/courses/system-design/lessons/001-notification-requirements/' | relative_url }}">
      <span class="sd-card-number">Урок 1 · до 30 минут</span>
      <strong class="sd-card-title">Уведомления об оплате заказа: требования и границы системы</strong>
      <span class="sd-card-copy">Выбери, что спросить у интервьюера, собери измеримую цель и пересмотри её после изменения условий.</span>
    </a>
    <a class="sd-course-card" href="{{ '/courses/system-design/lessons/002-notification-peak-load/' | relative_url }}">
      <span class="sd-card-number">Урок 2 · до 30 минут</span>
      <strong class="sd-card-title">Уведомления об оплате заказа: пиковая нагрузка и очередь</strong>
      <span class="sd-card-copy">Посчитай очередь и опоздания при пиковом потоке, затем проверь цель из первого урока.</span>
    </a>
    <a class="sd-course-card" href="{{ '/courses/system-design/lessons/003-notification-contract/' | relative_url }}">
      <span class="sd-card-number">Урок 3 · до 30 минут</span>
      <strong class="sd-card-title">Путь оплаченного заказа: контракт события и состояние уведомления</strong>
      <span class="sd-card-copy">Спроектируй вход сервиса и проверь, попадёт ли потерянное письмо в отчёт о сроках.</span>
    </a>
  </section>

  <section class="sd-lesson-copy" aria-labelledby="system-design-program">
    <h2 id="system-design-program">Следующие темы</h2>
    <ol start="4">
      <li>Найти первое узкое место и сравнить варианты масштабирования.</li>
      <li>Разобрать очередь, повторы и идемпотентность.</li>
      <li>Спланировать работу при сбоях и выбрать сигналы для мониторинга.</li>
    </ol>
  </section>
</div>
