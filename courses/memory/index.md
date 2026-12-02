---
layout: default
title: Память и аллокации в .NET
permalink: /courses/memory/
---
<div class="eyebrow"><a href="{{ '/' | relative_url }}">Все курсы</a> / Курс 02</div>
<h1>Память и аллокации в .NET</h1>
<p class="lead">Как уменьшать лишние выделения памяти, копирование и удержание данных в реальном C#-коде. Изучаем GC, Span, readonly, буферы, пулы, строки, коллекции и асинхронность.</p>
{% capture course_overview %}
<div class="course-overview">
  <h2>Первая практическая цель</h2>
  <p>Разобрать строку заказа <code>ORD-1042;paid;1499.90</code> без промежуточных строк, сохранить правила обработки ошибок и измерить разницу в байтах на операцию. Для начала <a href="{{ '/courses/memory/lessons/001-allocations-copies-retention/' | relative_url }}#lesson-task">собери сводку оплаченных заказов</a> и <a href="{{ '/courses/memory/lessons/002-benchmarkdotnet-memory-diagnoser/' | relative_url }}">сравни два обработчика в BenchmarkDotNet</a>. К тому же стенду ты вернёшься после темы ALLOC-006, когда напишешь парсер на срезах.</p>
  <div class="features">
    <div><b>До 30 минут</b><p>Одна идея на занятие вместе с практикой и повторением.</p></div>
    <div><b>Свой код</b><p>Небольшая задача на реальном примере.</p></div>
    <div><b>Цепочки тем</b><p>Возвращаемся к знакомому коду в новых условиях.</p></div>
    <div><b>Измерения</b><p>Проверяем, что оптимизация действительно полезна.</p></div>
  </div>
  <details class="page-disclosure">
    <summary><h2>Как курс помогает работать с ИИ-агентом</h2></summary>
    <div class="page-disclosure-body prose" id="ai-agent-skills">
      <p>Когда ИИ-агент предлагает оптимизацию, ты сможешь проверить, какие объекты создаёт код, где копируются данные и что удерживает объекты в памяти. Это поможет понять, уменьшает ли предложенная правка выделения памяти и какие издержки остаются.</p>
      <p>В практических задачах ты сначала определишь, какое поведение нужно сохранить. Затем научишься сравнивать исходный и новый варианты на одинаковых данных и проверять по измерениям, изменились ли время выполнения и объём выделенной памяти.</p>
      <p>В эксперименте Anthropic 52 разработчика осваивали незнакомую им библиотеку Trio для Python. Сразу после задания группа с ИИ-помощником набрала в среднем 50% баллов, а группа без него — 67%. Самая большая разница была в вопросах на поиск и объяснение ошибок. Среди тех, кто работал с ИИ, более высокие баллы наблюдали у участников, которые обращались к нему за объяснениями, чтобы самим разобраться в коде. <a href="https://www.anthropic.com/research/AI-assistance-coding-skills">Исследование Anthropic</a>.</p>
    </div>
  </details>
  <details class="page-disclosure">
    <summary><h2>Как курс помогает на собеседованиях</h2></summary>
    <div class="page-disclosure-body prose">
      <p>На курсе ты тренируешься объяснять, как решения в C# влияют на расход памяти и производительность. На собеседовании это помогает обосновать оптимизацию, обсудить её компромиссы и объяснить, какими измерениями можно проверить эффект.</p>
    </div>
  </details>
</div>
{% endcapture %}
{% include course-lessons.html lessons=site.memory_lessons questions=site.data.memory_questions course="memory" quiz="/courses/memory/quiz/" related="/courses/csharp-dotnet-9-11/" related_label="Связанный курс: новинки .NET" overview=course_overview %}
{% include course-backup.html lessons=site.memory_lessons %}
