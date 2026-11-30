# Сценарий первого урока по системному дизайну

Сценарий хранится в `001-notification-requirements.ink`. После изменения скомпилируй его из корня репозитория.

```text
npx --yes --package=inkjs@2.4.0 inkjs-compiler -o assets/data/system-design-notifications.json _system_design/001-notification-requirements.ink
```

Подними `data-scenario-version` в Markdown урока, если изменились порядок или состав вариантов. Прогресс содержит последовательность индексов, которую браузер заново проигрывает при открытии страницы.

Jekyll публикует скомпилированный JSON и копию браузерного движка. Вендорный `inkjs-2.4.0.js` соответствует `dist/ink-es2015.js` из пакета [inkjs 2.4.0](https://github.com/y-lohse/inkjs/releases/tag/v2.4.0). Лицензия лежит рядом с файлом движка.
