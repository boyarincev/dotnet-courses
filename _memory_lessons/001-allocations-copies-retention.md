---
lesson_number: 1
lesson_date: '21 ноября 2026'
title: 'Сводка оплаченных заказов: аллокации, копирование и удержание памяти'
summary: 'Учимся замечать, где C#-код создаёт объекты, копирует значения и удерживает данные в памяти.'
topic_id: 'ALLOC-001'
csharp_feature: 'C# · значения и ссылки'
dotnet_feature: '.NET · память и GC'
series: 'Модель памяти и измерения'
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: allocations-copies-retention
---

## Зачем это нужно

Из выгрузки заказов можно получить список для просмотра отдельных заказов или сводку для отчёта. На этих двух сценариях разберём, где код выделяет память, копирует значения и удерживает данные после вызова метода.

- Учёт **аллокаций** помогает найти код, который под нагрузкой создаёт много временных объектов.
- Понимание **копирования** помогает предсказать, изменится ли исходное значение структуры, если изменить значение, полученное из коллекции.
- Анализ **удержания памяти** помогает найти, какие ссылки сохраняют объекты после обработки запроса. Например, объекты могут оставаться достижимыми через кэш.

## Аллокации, копирование и удержание

- **Аллокация** — выделение места в памяти. Разбор ниже касается управляемой кучи. Память можно выделить и на стеке. Например, `Span<byte> buffer = stackalloc byte[16];` выделяет 16 байт на время выполнения метода. [Документация stackalloc](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/stackalloc)
- **Копирование** — запись существующего значения в другое место. Вызов `source.AsSpan().CopyTo(destination);` копирует байты из `source` в уже выделенный массив `destination`. Длина `destination` должна быть как минимум равна длине `source`. [Документация Span.CopyTo](https://learn.microsoft.com/en-us/dotnet/api/system.span-1.copyto?view=net-10.0)
- **Удержание памяти** связано с тем, какие ссылки мешают сборщику мусора (GC) освободить объект. Сборщик начинает обход с известных ему ссылок, например из статических полей. Такие ссылки называют корнями GC. Если от корня к объекту ведёт цепочка обычных (сильных) ссылок, объект остаётся достижимым. [Как GC определяет достижимость](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals#memory-release)

Выделение и копирование могут идти последовательно. Если перед `CopyTo` выполнить `byte[] destination = new byte[source.Length];`, сначала будет выделена память для массива, а затем в неё скопируются байты.

## Запускаемый пример

Метод `ParsePaid` в [примере](#snippet-allocations-copies-retention) принимает строки с номером заказа, статусом и суммой. Поля разделены `;`. Из строки `ORD-1042;paid;1499.90` программа извлекает номер `ORD-1042` и сумму `1499.90` и сохраняет их в списке оплаченных заказов. После разбора `Main` меняет сумму в копии первого заказа и снова выводит сумму из списка.

Создай консольный проект с **SDK .NET 10**. Для `net10.0` SDK по умолчанию [выбирает C# 14](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults).

~~~bash
dotnet new console -n MemoryLab -f net10.0
cd MemoryLab
~~~

Полностью замени содержимое `Program.cs`:

~~~csharp
using System;
using System.Collections.Generic;
using System.Globalization;

public static class Program
{
    public static void Main()
    {
        string[] rows =
        [
            "ORD-1042;paid;1499.90",
            "ORD-1043;new;250.00",
            "ORD-1044;paid;80.00"
        ];

        List<Order> paid = ParsePaid(rows);
        Console.WriteLine($"Paid orders: {paid.Count}");
        // F2 выводит две цифры после десятичного разделителя. InvariantCulture задаёт точку.
        Console.WriteLine($"First amount: {paid[0].Amount.ToString(format: "F2", provider: CultureInfo.InvariantCulture)}");

        Order snapshot = paid[0];
        snapshot.Amount = 0m;
        Console.WriteLine($"After copy change: {paid[0].Amount.ToString(format: "F2", provider: CultureInfo.InvariantCulture)}");
    }

    private static List<Order> ParsePaid(IEnumerable<string> rows)
    {
        var result = new List<Order>();
        foreach (string row in rows)
        {
            // В этом формате поля разделены символом ';'.
            string[] fields = row.Split(separator: ';');
            if (fields.Length != 3 || fields[1] != "paid") continue;

            if (!decimal.TryParse(
                    // Третье поле содержит сумму заказа.
                    s: fields[2],
                    // Разрешаем пробелы по краям, знак, десятичный разделитель и разделитель групп разрядов.
                    style: NumberStyles.Number,
                    // InvariantCulture задаёт точку как десятичный разделитель.
                    provider: CultureInfo.InvariantCulture,
                    // При успехе разобранная сумма попадёт в amount.
                    result: out decimal amount))
            {
                continue;
            }

            result.Add(new Order(id: fields[0], amount: amount));
        }
        return result;
    }
}

internal struct Order
{
    public string Id;
    public decimal Amount;

    public Order(string id, decimal amount)
    {
        Id = id;
        Amount = amount;
    }
}
~~~
{: #snippet-allocations-copies-retention }

В [примере](#snippet-allocations-copies-retention) `ParsePaid` передаёт `CultureInfo.InvariantCulture` в `decimal.TryParse`, а `Main` передаёт ту же культуру в `paid[0].Amount.ToString(...)`. Она [задаёт точку как десятичный разделитель](https://learn.microsoft.com/en-us/dotnet/api/system.globalization.numberformatinfo.numberdecimalseparator?view=net-10.0#definition). Формат `F2` в вызове `ToString` [задаёт две цифры после точки](https://learn.microsoft.com/en-us/dotnet/standard/base-types/standard-numeric-format-strings#fixed-point-format-specifier-f).

Нажми «Запустить этот пример» под программой. Для локального запуска выполни `dotnet run` и сравни результат с ожидаемым.

~~~text
Paid orders: 2
First amount: 1499.90
After copy change: 1499.90
~~~
{: #output-allocations-copies-retention }

## Разберём три разных затраты

**Аллокации.** Найди метод [`ParsePaid` в программе](#snippet-allocations-copies-retention). Для первой строки вызов `row.Split(separator: ';')` в .NET 10 выделяет массив `string[]` и три строки для отдельных полей ([аллокации при вызове String.Split](https://learn.microsoft.com/en-us/dotnet/api/system.string.split?view=net-10.0#performance-considerations)).

В начале `ParsePaid` выражение `new List<Order>()` [создаёт список со ссылкой на общий пустой массив `Order[]`](https://github.com/dotnet/runtime/blob/60629d14374c56f1cb51819049ad1fa529307f8d/src/libraries/System.Private.CoreLib/src/System/Collections/Generic/List.cs#L27-L36). Первый вызов `result.Add(...)` [выделяет массив для элементов](<https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.list-1.add?view=net-10.0#system-collections-generic-list-1-add(-0)>).

**Копирование.** `Order` объявлен как `struct`, поэтому это значимый тип. При обычном присваивании копируется значение структуры. `List<Order>` и `string` — ссылочные типы. Если в `Main` добавить `List<Order> sameList = paid`, скопируется ссылка. Обе переменные будут указывать на один список. [Значимые и ссылочные типы в C#](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-specification/types#81-general)

Во внутреннем массиве списка каждый элемент хранит [само значение `Order`](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-specification/structs#1682-value-semantics). В [`Main`](#snippet-allocations-copies-retention) строка `Order snapshot = paid[0]` [читает значение элемента внутреннего массива](https://github.com/dotnet/runtime/blob/60629d14374c56f1cb51819049ad1fa529307f8d/src/libraries/System.Private.CoreLib/src/System/Collections/Generic/List.cs#L142-L153) и копирует его в локальную переменную. Отдельный объект в управляемой куче при этом не создаётся. Когда `Main` меняет `snapshot.Amount` на `0m`, у элемента массива сумма остаётся `1499.90m`. У поля `Id` тип `string`, поэтому вместе со структурой копируется ссылка из этого поля. [Оба поля `Id` указывают на одну и ту же строку](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/value-types).

Схема показывает состояние после `snapshot.Amount = 0m`.

~~~text
Локальные переменные              Управляемая куча

paid --------------------------> List<Order>
                                      |
                                      v
                                 Order[] (массив списка)
                                   [0].Amount = 1499.90m
                                   [0].Id ------------+
                                                      +--> "ORD-1042"
snapshot.Amount = 0m                                  |
snapshot.Id ------------------------------------------+
~~~

**Удержание.** `ParsePaid` возвращает список, чтобы вызывающий код мог обращаться к отдельным заказам. В примере `Main` читает сумму первого заказа через `paid[0].Amount`. Пока список достижим, его массив и строки `Id` остаются достижимыми по цепочке ссылок на схеме.

Если отчёту нужны только число оплаченных заказов и их общая сумма, достаточно вернуть два числа. Это сценарий [задания `SummarizePaid`](#lesson-task).

- **Удержание.** Пара чисел не хранит ссылки на строки `Id`. Созданные при разборе строки GC сможет освободить, когда они станут недостижимыми.
- **Аллокации.** Подсчёт без промежуточного списка убирает выделения под список и его внутренний массив. `Split` по-прежнему выделяет память при разборе входных строк.

По одному примеру нельзя судить о выигрыше в производительности: на следующем занятии измерим варианты с BenchmarkDotNet.

## Напиши код сам · ALLOC-TASK-001 {#lesson-task}

**Рефакторинг для сводного отчёта.** Возьми за основу [`ParsePaid` из примера](#snippet-allocations-copies-retention). В заготовке сигнатура уже изменена. Метод `SummarizePaid(IEnumerable<string> rows)` возвращает `(int PaidCount, decimal Total)`. Допиши его тело. Сохрани правила разбора строк `ID;status;amount` и отбора оплаченных заказов. Верни их количество и общую сумму без промежуточной коллекции заказов.

Сравнивай статус с `paid` с учётом регистра, как при [сравнении строк оператором `==`](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/equality-operators#string-equality). При разбиении сохраняй пустые поля на их местах. Поле `ID` в подсчёте не используется, поэтому строка `;paid;4` тоже входит в сводку. Пропускай строки, если в них не ровно три поля или [`decimal.TryParse` с числовым форматом и культурой](<https://learn.microsoft.com/en-us/dotnet/api/system.decimal.tryparse?view=net-10.0#system-decimal-tryparse(system-string-system-globalization-numberstyles-system-iformatprovider-system-decimal@)>) возвращает `false` при разборе суммы. Используй [`NumberStyles.Number`](https://learn.microsoft.com/en-us/dotnet/api/system.globalization.numberstyles?view=net-10.0#system-globalization-numberstyles-number) и `CultureInfo.InvariantCulture`. В [программе примера](#snippet-allocations-copies-retention) найди метод `ParsePaid` и посмотри аргументы `style` и `provider` в вызове `decimal.TryParse`. Для разбиения строки можно использовать [`Split(char separator, StringSplitOptions options)`](<https://learn.microsoft.com/en-us/dotnet/api/system.string.split?view=net-10.0#system-string-split(system-char-system-stringsplitoptions)>).

**Входные данные**

~~~text
ORD-1042;paid;1499.90
ORD-1043;new;250.00
ORD-1044;paid;80.00
broken
ORD-1045;paid;not-a-number
ORD-1046;PAID;30.00
;paid;4
~~~

Для этих строк метод возвращает `(3, 1583.90m)`. В результат входит запись `;paid;4` с пустым ID.

**Пограничный случай:** пустая последовательность должна вернуть `(0, 0m)`. Метод принимает `IEnumerable<string>` и проходит его только один раз.

<details><summary>Необязательная подсказка</summary><p>Достаточно двух локальных переменных: счётчика и суммы. Для каждой строки проверь длину массива полей, статус и результат TryParse. Подумай, какие данные после обработки не нужно сохранять.</p></details>

Кнопкой под заготовкой открой код задания в редакторе. Замени `throw new NotImplementedException();` в `SummarizePaid` своей реализацией и нажми «Запустить текущий код». В `Main` заготовки есть обычные и пограничные проверки `Assert`. Сценарий с `EnumerateRows()` и счётчиком `enumerations` проверяет один проход по входным строкам. Отсутствие промежуточной коллекции проверяется при ревью кода.

~~~csharp
using System;
using System.Collections.Generic;
using System.Globalization;

public static class Program
{
    // BEGIN ALLOC-TASK-001
    static (int PaidCount, decimal Total) SummarizePaid(
        IEnumerable<string> rows)
    {
        // Реализуй SummarizePaid для строк формата "ID;status;amount".
        // За один проход посчитай записи со статусом "paid" с учётом регистра
        // и сложи их поля amount. Верни (PaidCount, Total).
        // Разбирай суммы через decimal.TryParse с NumberStyles.Number
        // и CultureInfo.InvariantCulture.
        // При разбиении учитывай пустые поля. Пропускай строку, если полей не три
        // или decimal.TryParse вернул false.
        // Разобранные записи не сохраняй в коллекции.

        throw new NotImplementedException();
    }
    // END ALLOC-TASK-001

    public static void Main()
    {
        string[] rows =
        [
            "ORD-1042;paid;1499.90", "ORD-1043;new;250.00",
            "ORD-1044;paid;80.00", "broken",
            "ORD-1045;paid;not-a-number", "ORD-1046;PAID;30.00",
            ";paid;4"
        ];
        var summary = SummarizePaid(rows);
        Assert(summary.PaidCount == 3 && summary.Total == 1583.90m,
            FormattableString.Invariant(
                $"Ожидались три оплаченные записи на сумму 1583.90, включая запись с пустым ID. Получено ({summary.PaidCount}, {summary.Total})."));

        var empty = SummarizePaid(Array.Empty<string>());
        Assert(empty.PaidCount == 0 && empty.Total == 0m,
            FormattableString.Invariant(
                $"Для пустого ввода ожидалось (0, 0). Получено ({empty.PaidCount}, {empty.Total})."));

        var invalid = SummarizePaid(
            ["broken", "ORD-3;paid;not-a-number", "ORD-4;paid;4;extra", "ORD-8;paid;4;"]);
        Assert(invalid.PaidCount == 0 && invalid.Total == 0m,
            FormattableString.Invariant(
                $"Все строки некорректны, ожидалось (0, 0). Получено ({invalid.PaidCount}, {invalid.Total})."));

        int enumerations = 0;
        var previousCulture = CultureInfo.CurrentCulture;
        var commaCulture = (CultureInfo)CultureInfo.InvariantCulture.Clone();
        commaCulture.NumberFormat.NumberDecimalSeparator = ",";
        commaCulture.NumberFormat.NumberGroupSeparator = " ";

        (int PaidCount, decimal Total) mixed;
        try
        {
            CultureInfo.CurrentCulture = commaCulture;
            mixed = SummarizePaid(EnumerateRows());
        }
        finally
        {
            CultureInfo.CurrentCulture = previousCulture;
        }

        Assert(mixed.PaidCount == 2 && mixed.Total == 10.25m,
            FormattableString.Invariant(
                $"При локали с десятичной запятой ожидалось (2, 10.25). Получено ({mixed.PaidCount}, {mixed.Total})."));
        Assert(enumerations == 1,
            $"Ожидался один проход по исходной последовательности. Фактическое число проходов — {enumerations}.");

        Console.WriteLine("Все проверки пройдены");

        IEnumerable<string> EnumerateRows()
        {
            enumerations++;
            yield return "ORD-5;paid;-1,020.50";
            yield return "ORD-6;new;999.00";
            yield return "ORD-7;paid;1,030.75";
        }
    }

    private static void Assert(bool condition, string failureMessage)
    {
        if (!condition) throw new InvalidOperationException("❌ ALLOC-TASK-001: " + failureMessage);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
return (0, 0m);
</script>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- В [примере `ParsePaid`](#snippet-allocations-copies-retention) из записи извлечён номер заказа `ORD-1042`. Метод уже вернул список. По какой цепочке ссылок `Main` всё ещё может добраться от переменной `paid` до строки с этим номером?
- Какие временные объекты по-прежнему создаёт `Split`, если считать число заказов и сумму напрямую?

</section>

## Что запомнить

Перед оптимизацией разберись, где метод выделяет память, какие значения копирует и какие объекты остаются достижимыми по ссылкам после вызова. Если вызывающему коду нужны только количество и сумма, в этом примере можно обойтись без списка заказов. Эффект изменения затем проверяем измерением.

**Связь с другим курсом.** В [примере из урока о `params`]({{ '/courses/csharp-dotnet-9-11/lessons/001-params-countby/' | relative_url }}#snippet-params-span) вызов `Sum(10, 20, 30)` показывает способ избежать временного массива аргументов. Позже вернёмся к нему с измерениями.

**Следующий урок.** В [ALLOC-002 про `MemoryDiagnoser`]({{ '/courses/memory/lessons/002-benchmarkdotnet-memory-diagnoser/' | relative_url }}) сравним аллокации при разборе одних и тех же строк. Оба варианта вернут одну сводку. Первый сначала соберёт список заказов через `ParsePaid`, второй посчитает итог напрямую в `SummarizePaid`.

В [четвёртом уроке]({{ '/courses/memory/lessons/004-order-draft-value-reference-types/' | relative_url }}) разберём, что меняется, когда скопированное поле указывает на изменяемый список.

**Официальная документация:** [типы значений](https://learn.microsoft.com/dotnet/csharp/language-reference/builtin-types/value-types), [GC и управление памятью](https://learn.microsoft.com/dotnet/standard/garbage-collection/fundamentals), [оптимизация C#](https://learn.microsoft.com/dotnet/csharp/advanced-topics/performance/).
