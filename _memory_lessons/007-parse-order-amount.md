---
lesson_number: 7
lesson_date: '9 декабря 2026'
title: 'Чтение суммы из строки импорта: ReadOnlySpan<char> и decimal.TryParse'
summary: 'Находим поле суммы без разбиения строки и задаём правила, по которым импортёр принимает или отклоняет число.'
topic_id: 'ALLOC-006'
dotnet_feature: '.NET 10 · decimal.TryParse'
series: 'Представления памяти'
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: amount-format
---

## Зачем это нужно

Сервис получает записи вида `ORD-1042;paid;1499.90` и передаёт сумму в расчёт. Ему нужен один `decimal`. Вариант с `Split` из [первого урока]({{ '/courses/memory/lessons/001-allocations-copies-retention/' | relative_url }}#snippet-allocations-copies-retention) создаёт для такой записи массив и три строки с текстом полей. Здесь достаточно найти границы суммы и передать символы из исходной строки прямо в `decimal.TryParse`.

У формата есть ещё одно условие. Дробная часть отделяется точкой, разделители групп разрядов запрещены. Если поставщик пришлёт `12,50`, импортёр должен отклонить запись. Иначе в расчёт может попасть `1250`. После занятия ты сможешь написать метод, который извлекает поле без промежуточных строк и отличает ошибку формата от корректной нулевой суммы.

## Откуда отсчитывается индекс

В [предыдущем уроке]({{ '/courses/memory/lessons/006-readonlyspan-text-fields/' | relative_url }}#snippet-paid-field) обработчик находил первый разделитель. Чтобы найти следующий, можно продолжить поиск в срезе после первого. [`IndexOf(';')`](<https://learn.microsoft.com/en-us/dotnet/api/system.memoryextensions.indexof?view=net-10.0#system-memoryextensions-indexof-1(system-readonlyspan((-0))-0)>) возвращает индекс относительно **начала того среза, в котором вызван**. При отсутствии символа результат равен `-1`.

~~~text
исходная строка        A ; p a i d ; 1 2 . 5 0
индекс в строке        0 1 2 3 4 5 6 7 8 9 …
срез после первого ;       p a i d ; 1 2 . 5 0
индекс в срезе             0 1 2 3 4 5 6 7 8 9
~~~

Вторая точка с запятой имеет индекс 6 в строке и 4 в срезе. Если искать её в срезе, то и начало поля суммы удобно отсчитывать в нём. После выбора диапазона символы `12.50` по-прежнему лежат в исходной строке.

## Почему 12,50 может превратиться в 1250

У перегрузки [`decimal.TryParse(ReadOnlySpan<char> s, NumberStyles style, IFormatProvider? provider, out decimal result)`](<https://learn.microsoft.com/en-us/dotnet/api/system.decimal.tryparse?view=net-10.0#system-decimal-tryparse(system-readonlyspan((system-char))-system-globalization-numberstyles-system-iformatprovider-system-decimal@)>) первый аргумент — символы поля. `style` определяет, какие элементы записи допустимы, а `provider` задаёт в том числе символы разделителей. Метод возвращает `true` при успехе и записывает число в `result`. При отказе он возвращает `false` и записывает ноль.

В примере обе проверки получают один срез и одну культуру — `InvariantCulture`. Различаются только флаги. [`NumberStyles.Number`](https://learn.microsoft.com/en-us/dotnet/api/system.globalization.numberstyles?view=net-10.0#system-globalization-numberstyles-number) разрешает в том числе разделитель групп. В инвариантной культуре это запятая. Для нашего файла нужны только `AllowLeadingSign` (знак перед числом) и `AllowDecimalPoint` (десятичная точка). Оператор `|` объединяет эти разрешения.

~~~csharp
using System;
using System.Globalization;

public static class Program
{
    public static void Main()
    {
        // В этой константе разделитель гарантирован. На входе из файла нужно проверить результат поиска.
        ReadOnlySpan<char> row = "delivery;12,50";
        int separator = row.IndexOf(';');
        ReadOnlySpan<char> field = row[(separator + 1)..];

        Check(field, NumberStyles.Number);
        Check(field, NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint);
    }

    static void Check(ReadOnlySpan<char> field, NumberStyles style)
    {
        bool ok = decimal.TryParse(field, style, CultureInfo.InvariantCulture, out decimal amount);
        Console.WriteLine(ok ? amount.ToString(CultureInfo.InvariantCulture) : "отклонено");
    }
}
~~~
{: #snippet-amount-format }

~~~text
1250
отклонено
~~~
{: #output-amount-format }

Поменяй в браузерном редакторе `12,50` на `12.50` и запусти пример ещё раз. Теперь оба вызова прочитают одну и ту же сумму. Поменяй её на `0` — результатом в обоих случаях будет успешный разбор. По одному значению `amount` отличить нулевую сумму от ошибки нельзя.

Для локального запуска создай консольный проект с SDK .NET 10 и перейди в его каталог.

~~~bash
dotnet new console -n OrderAmountLab -f net10.0
cd OrderAmountLab
~~~

Сохрани пример или заготовку задания в `Program.cs` и выполни `dotnet run` из этого каталога.

## Напиши код сам · ALLOC-TASK-007 {#lesson-task}

Импортёр получает запись вида `id;status;amount`. Реализуй `static bool TryReadAmount(ReadOnlySpan<char> row, out decimal amount)`, чтобы следующий этап мог отличить заказ с нулевой суммой от ошибки импорта. В записи должно быть ровно три непустых поля. Идентификатор и статус могут содержать любые символы, кроме разделителя `;`. Пробелы в этих двух полях считаются обычными символами.

Передай срез третьего поля в `decimal.TryParse(ReadOnlySpan<char>, NumberStyles, IFormatProvider?, out decimal)`. Используй `NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint` и `CultureInfo.InvariantCulture`. Сумма может начинаться с `+` или `-`, дробная часть отделяется точкой. Пробелы, разделители тысяч и экспонента недопустимы.

Для `A7;refund;-12.50` верни `true` и запиши в `amount` значение `-12.50m`. Для `A7;;0` верни `false` и запиши `0m`, как при любой ошибке формата. Разбери запись без `Split`, `Substring` и `ToString`.

~~~csharp
using System;
using System.Globalization;

public static class Program
{
    // BEGIN ALLOC-TASK-007
    static bool TryReadAmount(ReadOnlySpan<char> row, out decimal amount)
    {
        // В записи id;status;amount нужны ровно три непустых поля. ID и статус проверяй по длине.
        // Разбери срез суммы через decimal.TryParse с InvariantCulture и стилями
        // AllowLeadingSign | AllowDecimalPoint. Обойдись без Split, Substring и ToString.
        // При успехе верни true и сумму через out, при любой ошибке верни false и 0m.
        throw new NotImplementedException();
    }
    // END ALLOC-TASK-007

    public static void Main()
    {
        // Даже если в текущей культуре десятичный разделитель — запятая, в файле используется точка.
        var previousCulture = CultureInfo.CurrentCulture;
        var commaCulture = (CultureInfo)CultureInfo.InvariantCulture.Clone();
        commaCulture.NumberFormat.NumberDecimalSeparator = ",";
        commaCulture.NumberFormat.NumberGroupSeparator = " ";
        try
        {
            CultureInfo.CurrentCulture = commaCulture;
            CheckRows();
        }
        finally
        {
            CultureInfo.CurrentCulture = previousCulture;
        }
        Console.WriteLine("Все проверки пройдены");
    }

    private static void CheckRows()
    {
        foreach (var (row, expected) in new[]
        {
            ("ORD-1042;paid;1499.90", 1499.90m), ("A7;refund;-12.50", -12.50m),
            ("x;new;0", 0m), (" ; ;+4.25", 4.25m)
        })
        {
            bool ok = TryReadAmount(row, out decimal amount);
            Assert(ok && amount == expected,
                $"Для «{row}» ожидались true и {expected}, получены {ok} и {amount}.");
        }

        foreach (string row in new[]
        {
            "", "A7;12", ";paid;12", "A7;;12", "A7;paid;", "A7;paid;12;34",
            "A7;paid;abc", "A7;paid; 12", "A7;paid;12 ", "A7;paid;1,234", "A7;paid;1e2"
        })
        {
            bool ok = TryReadAmount(row, out decimal amount);
            Assert(!ok && amount == 0m,
                $"Для «{row}» ожидались false и 0, получены {ok} и {amount}.");
        }
    }

    private static void Assert(bool condition, string message)
    {
        if (!condition)
            throw new InvalidOperationException("❌ ALLOC-TASK-007: " + message);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
int lastSeparator = row.LastIndexOf(';');
return decimal.TryParse(row[(lastSeparator + 1)..], NumberStyles.Number, CultureInfo.InvariantCulture, out amount);
</script>

<details><summary>Необязательная подсказка</summary><p>Отметь обе точки с запятой в <code>A7;paid;0</code> и в <code>A7;;0</code>. Если искать вторую точку с запятой уже в срезе после первой, какой индекс выдаст поиск для пустого статуса?</p></details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- В `TryReadAmount` второй разделитель нашли в срезе `paid;12.50`. Что произойдёт с границей поля, если применить найденный индекс прямо к исходной строке `A;paid;12.50`?
- Завтра импортёру понадобятся и число для расчёта, и точный исходный текст суммы для журнала. Что вернёт разбор `12.50`, а в какой момент потребуется сохранить символы, если журнал принимает `string`?

</section>

## Что запомнить

Пока следующий метод принимает `ReadOnlySpan<char>`, ему можно передать выбранные символы исходной строки. `decimal.TryParse` сразу возвращает результат разбора через `out decimal`. Если журналу нужна самостоятельная строка с исходным написанием суммы, [`field.ToString()` создаст строку из символов этого среза](https://learn.microsoft.com/en-us/dotnet/api/system.readonlyspan-1.tostring?view=net-10.0). Такую же границу полезно замечать в других API. Например, при [поиске пути в словаре]({{ '/courses/csharp-dotnet-9-11/lessons/005-dictionary-alternate-lookup/' | relative_url }}#snippet-full-program) ключ для поиска тоже можно передать срезом.

В задании `Assert` проверяют значения и обработку ошибок. При проверке собственного решения отдельно посмотри, не появились ли `Split`, `Substring` или `ToString` на пути от входной записи до `TryParse`. В [уроке закрепления]({{ '/courses/memory/lessons/008-import-allocation-lab/' | relative_url }}#measure-batch) сравним варианты разбора по числу выделенных байтов.

[Пройти квиз седьмого урока]({{ '/courses/memory/quiz/' | relative_url }}?through=7).
