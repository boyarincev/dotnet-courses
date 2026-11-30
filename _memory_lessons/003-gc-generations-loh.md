---
lesson_number: 3
lesson_date: '30 ноября 2026'
title: 'Повторная отправка отчётов: время жизни буферов, поколения GC и LOH'
summary: 'Прослеживаем ссылки на буферы, разбираем поколения сборщика мусора и сравниваем два режима обработки.'
topic_id: 'ALLOC-003'
dotnet_feature: '.NET 10 · GC и LOH'
series: 'Модель памяти и измерения'
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: retry-queue
---

## Зачем это нужно

Сервис формирует отчёты и отправляет их в виде массивов байтов. При немедленной отправке буфер нужен только на время обработки. Если отчёт придётся отправить повторно, буфер сохраняется в очереди. Чтобы понять, почему память остаётся занятой после обработки, нужно найти ссылки, по которым код ещё может получить буфер.

В [предыдущем уроке]({{ '/courses/memory/lessons/002-benchmarkdotnet-memory-diagnoser/' | relative_url }}#lesson-task) мы измеряли, сколько управляемой памяти выделено за вызов. Здесь проследим, какие массивы остаются доступны после вызова. Если большой буфер больше никому не нужен, его сможет освободить только сборка определённого поколения. Разберём, как поколение связано с размером буфера.

## Что удерживает объект

GC начинает обход с корней. Это, например, ссылки из статических полей и локальные ссылки, которые ещё нужны выполняющемуся коду. Сборщик идёт от корней по обычным ссылкам между объектами. Если такой путь ведёт к массиву, массив достижим. Когда исчезнет последний путь, GC сможет освободить массив при подходящей сборке. [Корни и достижимость](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals#what-happens-during-a-garbage-collection)

## Поколения и большие буферы

Поколения помогают GC чаще собирать молодую часть кучи. В CoreCLR обычный небольшой объект начинает в поколении 0. Пережив сборку, он обычно переходит в следующее поколение. Объекты, пережившие сборку поколения 2, остаются в поколении 2. [Поколения и продвижение объектов](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals#generations)

| Сборка CoreCLR | Что охватывает из поколений 0–2 и LOH |
| --- | --- |
| Поколение 0 | Поколение 0 |
| Поколение 1 | Поколения 0 и 1 |
| Поколение 2 | Все три поколения и большие объекты в LOH |

LOH (Large Object Heap) — часть управляемой кучи для крупных объектов. В CoreCLR порог по умолчанию составляет **85 000 байт включительно**. Учитывается размер всего объекта, в том числе служебная часть массива. При этом пороге `new byte[100_000]` попадает в LOH сразу. Освободить недостижимый массив оттуда может сборка поколения 2. [Как объекты попадают в LOH](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/large-object-heap#how-an-object-ends-up-on-the-loh) · [Настройка порога](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/garbage-collector#large-object-heap-threshold)

В стенде из предыдущего урока BenchmarkDotNet считает операцией один вызов `ViaList` или `Candidate` на всём массиве строк. В замерах CoreCLR столбцы `Gen0` и `Gen1` показывают, сколько сборок затронуло соответствующее поколение в пересчёте на 1000 таких вызовов. Сборка поколения 1 затрагивает и поколение 0, поэтому одна сборка может учитываться в обоих столбцах. [Как BenchmarkDotNet считает операции](https://benchmarkdotnet.org/articles/guides/how-it-works.html) · [Поля MemoryDiagnoser](https://benchmarkdotnet.org/articles/configs/diagnosers.html#usage) · [Как CoreCLR обновляет счётчики](https://github.com/dotnet/runtime/blob/v10.0.0/src/coreclr/gc/gc.cpp#L22180-L22188)

## Куда переходит ссылка при отправке

Очередь хранит один буфер отчёта. `Queue<T>.Dequeue()` удаляет первый элемент очереди и возвращает его. В примере ссылка на буфер, которую вернул метод, сохраняется в `sending`. [Метод `Queue<T>.Dequeue`](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.queue-1.dequeue?view=net-10.0#definition)

Команды ниже рассчитаны на SDK .NET 10. С SDK .NET 11 они тоже подойдут, если `dotnet new console --help` показывает `net10.0` и установлена среда выполнения .NET 10. Для `net10.0` по умолчанию используется C# 14. [Параметры шаблона](https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-new-sdk-templates#console) · [Версии C# по умолчанию](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults)

~~~bash
dotnet new console -n PayloadLifetimeLab -f net10.0
cd PayloadLifetimeLab
~~~

Замени сгенерированный `Program.cs` следующим примером. Затем выполни `dotnet run` в каталоге `PayloadLifetimeLab`.

~~~csharp
using System;
using System.Collections.Generic;

public static class Program
{
    public static void Main()
    {
        var retryQueue = new Queue<byte[]>();
        retryQueue.Enqueue(new byte[100_000]);
        Console.WriteLine($"Queue before dequeue: {retryQueue.Count}");

        // Dequeue удаляет элемент из очереди и возвращает ссылку на массив.
        byte[] sending = retryQueue.Dequeue();
        Console.WriteLine($"Queue after dequeue: {retryQueue.Count}, sending bytes: {sending.Length}");
    }
}
~~~
{: #snippet-retry-queue }

~~~text
Queue before dequeue: 1
Queue after dequeue: 0, sending bytes: 100000
~~~
{: #output-retry-queue }

Связи в программе до и после `Dequeue`.

~~~text
После Enqueue
retryQueue --> очередь --> byte[100_000]

После Dequeue, пока sending нужен для отправки
retryQueue --> пустая очередь
sending -----------------> byte[100_000]
~~~

Очередь уже пуста, а через `sending` код всё ещё читает длину буфера. У `byte[]` число элементов в `Length` совпадает с числом байтов данных. Браузерный пример показывает состояние очереди и длину массива. Порог LOH и поколения выше относятся к CoreCLR. [Свойство `Array.Length`](https://learn.microsoft.com/en-us/dotnet/api/system.array.length?view=net-10.0#definition)

## Напиши код сам · ALLOC-TASK-003 {#lesson-task}

Реализуй `ProcessPayloads(IEnumerable<byte[]> payloads, bool keepForRetry)`. Метод получает последовательность буферов, сформированных для отправки. Размер каждого буфера уже известен из длины его массива. Обойди вход один раз и верни пару `(long TotalBytes, IReadOnlyList<byte[]> Pending)`.

- `TotalBytes` — сумма длин в байтах по всем элементам входа в обоих режимах. Если один массив встречается несколько раз, его длина учитывается за каждое вхождение.
- При `keepForRetry = false` обработка идёт без сохранения буферов для повтора. Верни пустой `Pending`.
- При `keepForRetry = true` положи в `Pending` исходные массивы в порядке входа. Проверь, что результат сохраняет именно ссылки на эти массивы.

Таблица показывает ожидаемые результаты для двух входных буферов длиной 100 000 и 4 байта. После проверок программа выведет фактические значения.

| Режим | `TotalBytes` | Массивов в `Pending` | Байт данных в `Pending` |
| --- | ---: | ---: | ---: |
| Немедленная отправка | 100 004 | 0 | 0 |
| Сохранение для повтора | 100 004 | 2 | 100 004 |

Для пустого входа верни `(0, пустой Pending)` в обоих режимах. В заготовке `Assert` проверяют сумму, в том числе за пределами `int`, число перечислений, порядок и совпадение ссылок.

<details><summary>Необязательная подсказка</summary><p>Условие keepForRetry определяет, какие ссылки попадут в результат. Подсчёт длин нужен в обоих режимах.</p></details>

Открой заготовку, допиши метод и нажми «Запустить текущий код». Для локальной проверки скачай `Program.cs` под редактором, замени файл проекта и выполни `dotnet run` в каталоге `PayloadLifetimeLab`.

~~~csharp
using System;
using System.Collections.Generic;

public static class Program
{
    // BEGIN ALLOC-TASK-003
    static (long TotalBytes, IReadOnlyList<byte[]> Pending) ProcessPayloads(
        IEnumerable<byte[]> payloads, bool keepForRetry)
    {
        // Пройди последовательность массивов payloads один раз.
        // TotalBytes — сумма длин всех элементов входа в байтах в обоих режимах.
        // Если ссылка на массив встречается повторно, учти его длину снова.
        // При keepForRetry == true верни в Pending ссылки на исходные массивы в порядке входа.
        // При keepForRetry == false верни пустой Pending.

        throw new NotImplementedException();
    }
    // END ALLOC-TASK-003

    public static void Main()
    {
        byte[] small = new byte[4];
        byte[] large = new byte[100_000];
        const long expectedBytes = 100_004;
        int enumerations = 0;

        var temporary = ProcessPayloads(EnumeratePayloads(), keepForRetry: false);
        Assert(temporary.TotalBytes == expectedBytes && temporary.Pending.Count == 0 && enumerations == 1,
            $"Без повтора ожидалось: {expectedBytes} байт, 0 элементов в Pending, 1 перечисление. " +
            $"Получено: {temporary.TotalBytes} байт, {temporary.Pending.Count} элементов, {enumerations} перечислений.");

        enumerations = 0;

        var retry = ProcessPayloads(EnumeratePayloads(), keepForRetry: true);
        Assert(retry.TotalBytes == expectedBytes && retry.Pending.Count == 2 && enumerations == 1,
            $"С повтором ожидалось: {expectedBytes} байт, 2 элемента в Pending, 1 перечисление. " +
            $"Получено: {retry.TotalBytes} байт, {retry.Pending.Count} элементов, {enumerations} перечислений.");

        bool firstMatches = ReferenceEquals(retry.Pending[0], large);
        bool secondMatches = ReferenceEquals(retry.Pending[1], small);
        Assert(firstMatches && secondMatches,
            $"Ожидались исходные ссылки в порядке входа. " +
            $"Совпадение на первой позиции: {firstMatches}, на второй: {secondMatches}.");

        // Повторяем ссылку, чтобы проверить большую сумму без выделения новых буферов.
        var repeated = System.Linq.Enumerable.Repeat(large, 21_475);
        var largeTotal = ProcessPayloads(repeated, keepForRetry: false);
        Assert(largeTotal.TotalBytes == 2_147_500_000L && largeTotal.Pending.Count == 0,
            $"Ожидалось 2147500000 байт и пустой Pending. " +
            $"Получено: {largeTotal.TotalBytes} байт и {largeTotal.Pending.Count} элементов.");

        var empty = Array.Empty<byte[]>();
        var emptyTemporary = ProcessPayloads(empty, keepForRetry: false);
        var emptyRetry = ProcessPayloads(empty, keepForRetry: true);
        Assert(emptyTemporary.TotalBytes == 0 && emptyTemporary.Pending.Count == 0
            && emptyRetry.TotalBytes == 0 && emptyRetry.Pending.Count == 0,
            $"Для пустого ввода ожидалось (TotalBytes = 0, Pending.Count = 0) в обоих режимах. " +
            $"Получены пары ({emptyTemporary.TotalBytes}, {emptyTemporary.Pending.Count}) без повторной отправки " +
            $"и ({emptyRetry.TotalBytes}, {emptyRetry.Pending.Count}) с повторной отправкой.");

        PrintResult("Немедленная отправка", temporary);
        PrintResult("Сохранение для повтора", retry);
        Console.WriteLine("Все проверки пройдены");

        IEnumerable<byte[]> EnumeratePayloads()
        {
            enumerations++;
            yield return large;
            yield return small;
        }
    }

    private static void PrintResult(string mode, (long TotalBytes, IReadOnlyList<byte[]> Pending) result)
    {
        long pendingBytes = System.Linq.Enumerable.Sum(result.Pending, payload => (long)payload.Length);
        Console.WriteLine($"{mode} — обработано {result.TotalBytes} байт. " +
            $"В Pending массивов — {result.Pending.Count}, байт данных — {pendingBytes}.");
    }

    private static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ ALLOC-TASK-003: " + failureMessage);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
return (System.Linq.Enumerable.Sum(payloads, payload => (long)payload.Length), Array.Empty<byte[]>());
</script>

После прохождения `Assert` найди в выводе строки «Немедленная отправка» и «Сохранение для повтора». Сверь каждую строку с таблицей. В обоих режимах обработано 100 004 байта. Проверь, в каком из них эти байты доступны через `Pending`.

Для этого сравнения достаточно обычного запуска программы. Число байтов данных в `Pending` получается из длин массивов в результате. `Allocated` в BenchmarkDotNet из предыдущего урока показывает объём управляемых выделений за вызов. Если вызывающий код сохранил свою ссылку на буфер, он всё ещё может получить этот буфер через неё.

### Проверь поколение большого буфера

После зачёта задания добавь в `Main` два вывода через `GC.GetGeneration(object obj)`. Вызови метод для `large` сразу после создания массива и для `retry.Pending[0]` после проверки ссылок. В обоих местах ты читаешь поколение одного и того же объекта. [Перегрузка `GC.GetGeneration(object)`](https://learn.microsoft.com/en-us/dotnet/api/system.gc.getgeneration?view=net-10.0#system-gc-getgeneration(system-object))

**В браузере** оба вызова вернут `1`. Редактор работает на Mono/WebAssembly. Mono сразу размещает этот большой массив вне области молодых объектов. Для объектов вне этой области `GC.GetGeneration` возвращает `1`. [Выделение крупных объектов в Mono](https://github.com/dotnet/runtime/blob/v10.0.13/src/mono/mono/sgen/sgen-alloc.c#L183-L188) · [Как Mono определяет поколение](https://github.com/dotnet/runtime/blob/v10.0.13/src/mono/mono/metadata/sgen-mono.c#L2286-L2292)

**На CoreCLR** внеси те же правки в локальную копию `Program.cs` и запусти `dotnet run` в каталоге `PayloadLifetimeLab`. При пороге LOH по умолчанию оба вызова вернут `2`. В этом примере размещение на LOH следует из размера массива. Небольшие объекты тоже могут попасть в поколение 2 после сборок. [Поколения и LOH](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/large-object-heap#how-an-object-ends-up-on-the-loh)

Если переход между поколениями в CoreCLR пока незнаком, см. [что происходит с объектами, которые пережили сборку](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals#survival-and-promotions).

Когда последний путь к массиву от корней исчезнет, какая сборка CoreCLR сможет его освободить? Как это отразилось бы на счётчиках `Gen0` и `Gen1`, если бы такая сборка произошла в замере из прошлого урока?

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- Какой путь к массиву остаётся после `Dequeue` в [примере](#snippet-retry-queue)?
- `ProcessPayloads` вернул пустой `Pending`. Что удерживает большой массив, если вызывающий код всё ещё использует `large`?

</section>

## Что запомнить

Чтобы понять, почему буфер остаётся в памяти, найди путь к нему от корня GC. Недостижимый буфер на LOH может освободить сборка поколения 2.

После зачёта задания открой [квиз третьего урока]({{ '/courses/memory/quiz/' | relative_url }}?through=3).

**Связь с курсом C#/.NET.** В [уроке об `AggregateBy`]({{ '/courses/csharp-dotnet-9-11/lessons/002-aggregateby-null-conditional-assignment/' | relative_url }}) мы тоже выбирали, какие данные сохранять для итогового отчёта.

**Следующий урок** — значимые и ссылочные типы.
