---
lesson_number: 2
lesson_date: '29 ноября 2026'
title: 'Сводка оплаченных заказов: замеры с BenchmarkDotNet и MemoryDiagnoser'
summary: 'Сравниваем время и аллокации двух реализаций на одинаковых данных. Готовим вход заранее и проверяем результат до замера.'
topic_id: 'ALLOC-002'
dotnet_feature: 'BenchmarkDotNet · MemoryDiagnoser'
series: 'Модель памяти и измерения'
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: benchmark-input
---

## Зачем это нужно

В [первом уроке]({{ '/courses/memory/lessons/001-allocations-copies-retention/' | relative_url }}#lesson-task) `ParsePaid` возвращал список оплаченных заказов, а в задании `SummarizePaid` нужно было вернуть сводку. Для отчёта нужны только количество оплаченных заказов и общая сумма. Теперь выясним, сколько времени и памяти тратят два способа получить эту сводку. Сохраним исходный вариант со списком и сравним его с твоим способом подсчёта. BenchmarkDotNet выполнит повторные запуски, а `MemoryDiagnoser` покажет выделенную память в расчёте на вызов.

## Что именно измеряем

В отчёте **одна операция — один вызов `ViaList` или `Candidate`** на всём массиве из `RowCount` строк. Замер охватывает этот вызов с его начала до возврата сводки `(PaidCount, Total)`. `ViaList` разбирает строки через `ParsePaid`, затем берёт количество и сумму из списка. `Candidate` выполняет твой `SummarizePaid`. Оба метода разбирают строки при каждом вызове.

- [`[Params(7, 896)]`](https://benchmarkdotnet.org/articles/features/parameterization.html#sample-introparams) задаёт два значения `RowCount`. BenchmarkDotNet измерит каждый метод при обоих размерах входа.
- `[GlobalSetup]` готовит массив до замера. При каждом размере оба метода получают одинаковые строки в одинаковом порядке. `Mean` и `Allocated` относятся к работе обработчика с готовым массивом. [Подготовка входа в BenchmarkDotNet](https://benchmarkdotnet.org/articles/features/setup-and-cleanup.html#sample-introsetupcleanupglobal)
- `[Benchmark]` отмечает методы для замера. `Baseline = true` у `ViaList` выбирает исходный вариант для относительного сравнения. [Базовый вариант в BenchmarkDotNet](https://benchmarkdotnet.org/articles/features/baselines.html#sample-introbenchmarkbaseline)
- `Mean` показывает среднее время операции, а `[MemoryDiagnoser]` добавляет `Allocated` — объём управляемой памяти, выделенной на одну операцию. В `Allocated` входят и выделения под объекты, которые успели стать недостижимыми во время вызова. [Поля отчёта](https://benchmarkdotnet.org/articles/guides/getting-started.html#step-5-view-results), [расчёт `Allocated` в версии 0.15.8](https://github.com/dotnet/BenchmarkDotNet/blob/v0.15.8/src/BenchmarkDotNet/Diagnosers/MemoryDiagnoser.cs#L35-L45)

Запускаем в [конфигурации Release](https://benchmarkdotnet.org/articles/guides/getting-started.html#step-4-run-benchmarks). Перед основными измерениями BenchmarkDotNet [делает прогрев](https://benchmarkdotnet.org/articles/guides/how-it-works.html), поэтому отчёт описывает повторные вызовы обработчика. По одному короткому прогону сравни затраты на память и время отдельно. Если средние времена (`Mean`) двух методов близки, повтори замер с тем же `RowCount` и настройками. Проверь, получается ли у одного и того же метода меньшее время в обоих прогонах.

## Входные данные и рост списка

В семи строках из ALLOC-001 есть три оплаченных заказа, включая запись с пустым `ID`. Для второго размера `Setup` повторяет пакет 128 раз. Получается 896 строк и 384 оплаченных заказа. Оба варианта получают один и тот же набор для каждого размера.

`Capacity` показывает, сколько элементов помещается во внутреннем массиве списка. При росте ёмкости список получает новый массив. Пример воспроизводит добавление 3 и 384 уже отобранных заказов и считает изменения ёмкости. Спрогнозируй число изменений и проверь себя запуском. [Как растёт `List<T>`](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.list-1.add?view=net-10.0#remarks)

~~~csharp
using System;
using System.Collections.Generic;

int[] paidCounts = [3, 384];
var order = new Order("ORD-1042", 1499.90m);

foreach (int paidCount in paidCounts)
{
    var paid = new List<Order>();
    int changes = 0;

    for (int i = 0; i < paidCount; i++)
    {
        int previousCapacity = paid.Capacity;
        paid.Add(order);
        if (paid.Capacity != previousCapacity)
            changes++;
    }

    Console.WriteLine($"Paid orders: {paid.Count}, capacity: {paid.Capacity}, capacity changes: {changes}");
}

internal readonly record struct Order(string Id, decimal Amount);
~~~
{: #snippet-benchmark-input }

~~~text
Paid orders: 3, capacity: 4, capacity changes: 1
Paid orders: 384, capacity: 512, capacity changes: 8
~~~
{: #output-benchmark-input }

## Консольный стенд

Если проходишь урок в браузере, переходи к [заданию](#lesson-task). После проверок C# ты сможешь [разобрать готовый отчёт](#lesson-self-check). Для замера своей реализации локально собери стенд ниже.

Для сборки подойдёт SDK .NET 10 или 11. Параметр `-f net10.0` задаёт целевую платформу. Для запуска нужна установленная среда выполнения .NET 10. В выводе `dotnet --list-runtimes` проверь строку `Microsoft.NETCore.App` с версией `10.0.x`. Для проекта `net10.0` по умолчанию используется C# 14. [Параметры `dotnet new console`](https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-new-sdk-templates#console) · [Выбор среды выполнения](https://learn.microsoft.com/en-us/dotnet/core/versions/selection#framework-dependent-apps-roll-forward) · [Версии C# по умолчанию](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults)

В проект добавим [BenchmarkDotNet 0.15.8](https://www.nuget.org/packages/BenchmarkDotNet/0.15.8).

~~~bash
dotnet --version
dotnet --list-runtimes
dotnet new console -n OrderBenchmarks -f net10.0
cd OrderBenchmarks
dotnet add package BenchmarkDotNet --version 0.15.8
~~~

Замени сгенерированный `Program.cs` кодом стенда. В заготовке `SummarizePaid` пока вызывает `SummarizeViaList`. Подключишь свою реализацию в задании и добавишь `Candidate` в замер.

~~~csharp
using System;
using System.Collections.Generic;
using System.Globalization;
using BenchmarkDotNet.Attributes;
using BenchmarkDotNet.Running;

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

[MemoryDiagnoser]
public class PaidOrderBenchmarks
{
    private string[] rows = [];

    [Params(7, 896)]
    public int RowCount { get; set; } = 7;

    [GlobalSetup]
    public void Setup()
    {
        string[] sample =
        [
            "ORD-1042;paid;1499.90",
            "ORD-1043;new;250.00",
            "ORD-1044;paid;80.00",
            "broken",
            "ORD-1045;paid;not-a-number",
            "ORD-1046;PAID;30.00",
            ";paid;4"
        ];

        rows = new string[RowCount];
        for (int i = 0; i < rows.Length; i++)
            rows[i] = sample[i % sample.Length];
    }

    [Benchmark(Baseline = true)]
    public (int PaidCount, decimal Total) ViaList() => SummarizeViaList(rows);

    // [Benchmark]
    public (int PaidCount, decimal Total) Candidate() => SummarizePaid(rows);

    static (int PaidCount, decimal Total) SummarizePaid(IEnumerable<string> rows)
    {
        // Вставь тело SummarizePaid, которое прошло проверки ALLOC-TASK-002.
        return SummarizeViaList(rows);
    }

    private static (int PaidCount, decimal Total) SummarizeViaList(IEnumerable<string> rows)
    {
        List<Order> paid = ParsePaid(rows);
        decimal total = 0m;
        foreach (Order order in paid)
        {
            total += order.Amount;
        }
        return (paid.Count, total);
    }

    private static List<Order> ParsePaid(IEnumerable<string> rows)
    {
        var result = new List<Order>();
        foreach (string row in rows)
        {
            string[] fields = row.Split(separator: ';');
            if (fields.Length != 3 || fields[1] != "paid")
                continue;

            if (!decimal.TryParse(
                    s: fields[2],
                    style: NumberStyles.Number,
                    provider: CultureInfo.InvariantCulture,
                    result: out decimal amount))
            {
                continue;
            }

            result.Add(new Order(id: fields[0], amount: amount));
        }
        return result;
    }

    public static void Check()
    {
        var benchmarks = new PaidOrderBenchmarks();
        benchmarks.CheckResult(expected: (0, 0m));

        (int RowCount, int PaidCount, decimal Total)[] scenarios =
        [
            (7, 3, 1583.90m),
            (896, 384, 202739.20m)
        ];

        foreach (var (rowCount, paidCount, total) in scenarios)
        {
            benchmarks.RowCount = rowCount;
            benchmarks.Setup();
            var summary = benchmarks.CheckResult(expected: (paidCount, total));
            Console.WriteLine(FormattableString.Invariant(
                $"Rows: {rowCount}, paid orders: {summary.PaidCount}, total: {summary.Total:F2}"));
        }
    }

    private (int PaidCount, decimal Total) CheckResult((int PaidCount, decimal Total) expected)
    {
        var baseline = ViaList();
        var candidate = Candidate();
        if (baseline != expected || candidate != expected)
        {
            throw new InvalidOperationException(FormattableString.Invariant(
                $"Ожидалось ({expected.PaidCount}, {expected.Total}), ViaList вернул ({baseline.PaidCount}, {baseline.Total}), Candidate вернул ({candidate.PaidCount}, {candidate.Total})."));
        }

        return baseline;
    }
}

public static class Program
{
    public static void Main(string[] args)
    {
        if (args is ["--check"])
        {
            PaidOrderBenchmarks.Check();
            return;
        }

        BenchmarkSwitcher.FromTypes([typeof(PaidOrderBenchmarks)]).Run(args);
    }
}
~~~
{: #benchmark-program }

## Напиши код сам · ALLOC-TASK-002 {#lesson-task}

Возьми свой `SummarizePaid` из [первого задания]({{ '/courses/memory/lessons/001-allocations-copies-retention/' | relative_url }}#lesson-task). Вставь тело метода в заготовку ниже. Если в решении есть дополнительные директивы `using` или вспомогательные методы, перенеси их вместе с телом. Запусти исходные `Assert`. Метод принимает `IEnumerable<string>`, проходит по нему один раз и возвращает количество оплаченных заказов и их общую сумму. Применяй [те же правила разбора]({{ '/courses/memory/lessons/001-allocations-copies-retention/' | relative_url }}#lesson-task), включая учёт регистра статуса и сохранение пустого `ID`.

Смешанный вход из семи записей даёт `(3, 1583.90m)`. Проверки также охватывают пустой ввод, суммы со знаком и разделителем групп разрядов и записи с неверным числом полей.

<details><summary>Необязательная подсказка</summary><p>Перенеси проверенную реализацию SummarizePaid в одноимённый метод стенда. Методы ViaList и Candidate должны обрабатывать подготовленные Setup строки и возвращать одну и ту же сводку.</p></details>

~~~csharp
using System;
using System.Collections.Generic;
using System.Globalization;

public static class Program
{
    // BEGIN ALLOC-TASK-002
    static (int PaidCount, decimal Total) SummarizePaid(IEnumerable<string> rows)
    {
        // Вставь сюда тело SummarizePaid из ALLOC-TASK-001.
        // В строках "ID;status;amount" посчитай число записей со статусом "paid"
        // с учётом регистра и сумму их amount. Верни (PaidCount, Total).
        // Сохраняй пустые поля. Пропускай строки с числом полей, отличным от трёх,
        // и суммы, которые не разбираются с NumberStyles.Number и CultureInfo.InvariantCulture.
        // Пройди вход один раз без промежуточной коллекции заказов.

        throw new NotImplementedException();
    }
    // END ALLOC-TASK-002

    public static void Main()
    {
        var mixed = SummarizePaid(
        [
            "ORD-1042;paid;1499.90",
            "ORD-1043;new;250.00",
            "ORD-1044;paid;80.00",
            "broken",
            "ORD-1045;paid;not-a-number",
            "ORD-1046;PAID;30.00",
            ";paid;4"
        ]);
        Assert(mixed == (3, 1583.90m), FormattableString.Invariant(
            $"Для смешанного пакета ожидалось (3, 1583.90) с учётом записи с пустым ID. Получено ({mixed.PaidCount}, {mixed.Total})."));

        var empty = SummarizePaid(Array.Empty<string>());
        Assert(empty == (0, 0m), FormattableString.Invariant(
            $"Для пустого ввода ожидалось (0, 0). Получено ({empty.PaidCount}, {empty.Total})."));

        int enumerations = 0;
        var previousCulture = CultureInfo.CurrentCulture;
        var commaCulture = (CultureInfo)CultureInfo.InvariantCulture.Clone();
        commaCulture.NumberFormat.NumberDecimalSeparator = ",";
        commaCulture.NumberFormat.NumberGroupSeparator = " ";

        (int PaidCount, decimal Total) withSignedAmounts;
        try
        {
            CultureInfo.CurrentCulture = commaCulture;
            withSignedAmounts = SummarizePaid(EnumerateRows());
        }
        finally
        {
            CultureInfo.CurrentCulture = previousCulture;
        }

        Assert(withSignedAmounts == (2, 10.25m) && enumerations == 1, FormattableString.Invariant(
            $"Для сумм со знаком и разделителями разрядов при культуре с десятичной запятой ожидалось (2, 10.25) за один проход. Получено ({withSignedAmounts.PaidCount}, {withSignedAmounts.Total}) за {enumerations} проходов."));

        Console.WriteLine("Все проверки пройдены");

        IEnumerable<string> EnumerateRows()
        {
            enumerations++;
            yield return "ORD-5;paid;-1,020.50";
            yield return "ORD-6;new;999.00";
            yield return "ORD-7;paid;1,030.75";
            yield return "ORD-8;paid;4;";
        }
    }

    private static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ ALLOC-TASK-002: " + failureMessage);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
return (0, 0m);
</script>

После успешных `Assert` [разбери результаты замера](#lesson-self-check). Чтобы получить отчёт для своей реализации, вставь это же тело в `SummarizePaid` консольного стенда. Если оно использует дополнительные директивы `using` или вспомогательные методы, перенеси и их. Над `Candidate` убери `//` перед `[Benchmark]`. Это добавит твой вариант в отчёт.

Выполняй команды в каталоге `OrderBenchmarks`. `-c Release` задаёт конфигурацию сборки и запуска. Отдельное `--` передаёт все следующие аргументы приложению. [Аргументы `dotnet run`](https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-run#forward-arguments-to-the-application)

**Проверка сводки.** `--check` включает проверку, реализованную в нашем стенде. Он проверяет результаты `ViaList` и `Candidate` на пустом входе и на входах из 7 и 896 строк. После проверки программа завершает работу.

~~~bash
dotnet run -c Release -- --check
~~~

Ожидаемый вывод `--check`.

~~~text
Rows: 7, paid orders: 3, total: 1583.90
Rows: 896, paid orders: 384, total: 202739.20
~~~

**Замер.** После успешной проверки запусти BenchmarkDotNet. `--filter "*"` выбирает все включённые бенчмарки. Здесь это `ViaList` и `Candidate` для обоих размеров входа. `--job Short` задаёт короткий прогон. [Фильтр BenchmarkDotNet](https://benchmarkdotnet.org/articles/guides/console-args.html#filter) · [Режимы прогона](https://benchmarkdotnet.org/articles/guides/console-args.html#more)

~~~bash
dotnet run -c Release -- --filter "*" --job Short
~~~

Используй двойные кавычки вокруг `*`. В `cmd.exe` одинарные кавычки попадают в сам фильтр и приводят к сообщению `0 benchmarks`. В Bash и Zsh кавычки защищают звёздочку от подстановки имён файлов. [Подстановка имён в Bash](https://www.gnu.org/software/bash/manual/html_node/Filename-Expansion.html) · [Подстановка имён в Zsh](https://zsh.sourceforge.io/Doc/Release/Expansion.html#Filename-Generation)

В отчёте найди `ViaList` и `Candidate` для каждого значения `RowCount`. Сначала сравни `Mean` и `Allocated` внутри каждого размера. Затем посмотри, как размер входа повлиял на разницу в `Allocated` между методами. Чтобы сравнить эту разницу в расчёте на одну входную строку, приведи значения к байтам, вычти `Allocated` для `Candidate` из `Allocated` для `ViaList` и раздели на `RowCount`.

Сопоставь изменение разницы в `Allocated` с числом изменений `Capacity` из [браузерного примера](#snippet-benchmark-input). Если ты изменил также разбор строк, разница в `Allocated` показывает общий эффект изменений.

Пояснения к дополнительным метрикам ищи в разделе `Legends` под таблицей в консольном выводе. [Пример легенды в отчёте](https://benchmarkdotnet.org/articles/samples/IntroStatisticalTesting.html#output)

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

В этом прогоне `ViaList` собирал оплаченные заказы в список и затем суммировал их. `Candidate` увеличивал счётчик и сумму при разборе строки. Оба варианта перечисляли один и тот же массив через `IEnumerable<string>`, делили строки через `Split` и разбирали суммы через `decimal.TryParse`. Оба прошли проверку `--check`.

[Стенд урока](#benchmark-program) запущен в Release на Windows 11 x64, .NET 10.0.15 (RyuJIT), SDK 11.0.100. BenchmarkDotNet 0.15.8 выполнил `ShortRun` с одним запуском процесса, тремя итерациями прогрева и тремя измерениями для каждого сочетания метода и размера пакета. Одна операция обрабатывает весь пакет. После знака ± указано стандартное отклонение времени (`StdDev`).

| Строк в пакете | Метод | Mean ± StdDev, нс/пакет | Allocated, Б/пакет |
| ---: | --- | ---: | ---: |
| 7 | `ViaList` | 305,0 ± 6,83 | 1 080 |
| 7 | `Candidate` | 302,1 ± 4,04 | 928 |
| 896 | `ViaList` | 41 564,1 ± 2 443,57 | 143 488 |
| 896 | `Candidate` | 36 800,2 ± 934,15 | 118 784 |

1. На сколько байт меньше выделяет `Candidate` в расчёте на одну входную строку при каждом размере пакета?
2. Коллега считает, что `Candidate` ускорит обработку заказов в сервисе при любом размере пакета. Какой вывод о времени позволяют сделать эти измерения и что ты проверишь на рабочей нагрузке?

<details markdown="1">
<summary>Сверить расчёт и вывод</summary>

Вычти аллокации `Candidate` из аллокаций `ViaList` для одного и того же пакета и раздели разницу на число входных строк.

- 7 строк — (1 080 − 928) / 7 ≈ 21,7 Б/строку.
- 896 строк — (143 488 − 118 784) / 896 ≈ 27,6 Б/строку.

При семи строках разница средних — 2,9 нс, меньше стандартного отклонения каждого метода. По такому короткому прогону трудно судить об ускорении для маленького пакета. При 896 строках у `Candidate` среднее время примерно на 4,8 мкс меньше. Повтори сравнение с характерными для сервиса размерами пакетов и долей оплаченных заказов. От этой доли зависит, сколько элементов попадёт в список.

</details>

</section>

## Что запомнить

Проверь оба метода на одних и тех же исходных строках. Каждый должен вернуть ожидаемое количество оплаченных заказов и их общую сумму. Затем сравни `Mean` и `Allocated` отдельно для каждого размера входа.

Браузерный зачёт подтверждает корректность обработчика. Практика закончена после сравнения обоих методов на каждом размере входа и объяснения разницы. Затем открой [квиз второго урока]({{ '/courses/memory/quiz/' | relative_url }}?through=2).

**Связь с курсом C#/.NET.** В [уроке о `CountBy`]({{ '/courses/csharp-dotnet-9-11/lessons/001-params-countby/' | relative_url }}#snippet-countby) похожий вопрос возникает при подсчёте частот. Какие промежуточные данные нужны `GroupBy` и `CountBy`, если результат — только счётчики?

**Следующий урок.** В [ALLOC-003 про поколения GC и LOH]({{ '/courses/memory/lessons/003-gc-generations-loh/' | relative_url }}) проследим, какие массивы байтов остаются достижимыми после вызова метода и когда GC сможет освободить их память. `Allocated` из этого урока показывает выделение памяти за операцию.
