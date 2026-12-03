---
lesson_number: 4
lesson_date: '25 ноября 2026'
title: 'Сводка по каталогу: LeftJoin и закрытые иерархии'
summary: 'Строим отчёт по каталогу сервисов и включаем в него сервисы без записей о проверках.'
csharp_feature: 'C# 15 · закрытые иерархии'
dotnet_feature: '.NET 10 · Enumerable.LeftJoin'
series: 'Коллекции и LINQ'
code_framework: net11.0
browser_runtime: '11'
browser_start_snippet: full-program
---

## Зачем это нужно

В отчёт по каталогу часто нужно включать объекты, по которым ещё нет данных. `LeftJoin` сохраняет все элементы каталога и присоединяет к ним записи с совпадающим ключом.

Когда результаты одной операции бывают разных видов, каждый вариант может хранить свои данные. Закрытая иерархия позволяет описать варианты отдельными типами. Компилятор может предупредить, если в выражении `switch` пропущен один из них.

## 1. .NET 10 · Соединение с LeftJoin

В .NET 10 появился метод `Enumerable.LeftJoin`. Раньше левое соединение записывали через `join … into` и `from … in …DefaultIfEmpty()`. В синтаксисе методов для этого сочетали `GroupJoin`, `SelectMany` и `DefaultIfEmpty()`. [Левое соединение в LINQ до .NET 10](https://learn.microsoft.com/en-us/dotnet/csharp/linq/standard-query-operators/join-operations#emulate-a-left-outer-join)

Ниже сигнатура перегрузки с пятью параметрами, которую используем в уроке. `outer` и `inner` — левая и правая последовательности. Две функции `outerKeySelector` и `innerKeySelector` определяют, по каким ключам искать совпадения. Перегрузка использует компаратор по умолчанию. [Документация Enumerable.LeftJoin](<https://learn.microsoft.com/en-us/dotnet/api/system.linq.enumerable.leftjoin?view=net-10.0#system-linq-enumerable-leftjoin-4(system-collections-generic-ienumerable((-0))-system-collections-generic-ienumerable((-1))-system-func((-0-2))-system-func((-1-2))-system-func((-0-1-3)))>)

```csharp
public static IEnumerable<TResult> LeftJoin<TOuter, TInner, TKey, TResult>(
    this IEnumerable<TOuter> outer,
    IEnumerable<TInner> inner,
    Func<TOuter, TKey> outerKeySelector,
    Func<TInner, TKey> innerKeySelector,
    Func<TOuter, TInner?, TResult> resultSelector);
```
{: #leftjoin-signature }

`resultSelector` формирует элемент результата из совпавшей пары. `LeftJoin` сохраняет каждый левый элемент. Если справа совпадений несколько, селектор вызывается для каждой пары. Если совпадений нет, он вызывается один раз с левым элементом и `default(TInner)` справа. Внутреннее соединение `Join` возвращает только пары с совпадающими ключами.

## 2. C# 15 · Закрытая иерархия

Модификатор `closed` делает базовый класс абстрактным и требует объявлять его прямых наследников в той же сборке и в том же модуле. Компилятор видит набор прямых наследников и может проверить, обрабатывает ли выражение `switch` каждый из них. Если вход допускает `null`, нужно обработать и это значение. [Модификатор closed](https://learn.microsoft.com/dotnet/csharp/language-reference/keywords/closed) В [полном примере](#snippet-full-program) найди объявление `closed Check` в конце файла и метод `Describe`.

## Запусти пример

В примере ниже `services` — каталог имён сервисов, а `checks` — результаты проведённых проверок. Программа выводит результат каждой проверки. Для сервиса без проверок она выводит строку «нет проверки». Нажми «Запустить этот пример» под программой.

```csharp
using System;
using System.Linq;

#nullable enable

public static class Program
{
    public static void Main()
    {
        string[] services = ["api", "auth", "worker"];
        Check[] checks =
        [
            new Healthy("auth"),
            new Issue("api", "тайм-аут"),
            new Healthy("api")
        ];

        var lines = services.LeftJoin(
            inner: checks,                               // Результаты проверок.
            outerKeySelector: service => service,         // Ключ — имя сервиса из каталога.
            innerKeySelector: check => check.Service,     // Ключ — имя сервиса из результата проверки.
            resultSelector: (service, check) =>           // check равен null, если у сервиса нет проверок.
                $"{service}: {Describe(check)}");

        foreach (var line in lines)
            Console.WriteLine(line);
    }

    private static string Describe(Check? check) => check switch
    {
        Healthy => "в норме",
        Issue issue => issue.Message,
        null => "нет проверки"
    };
}

public closed record class Check(string Service);
public sealed record class Healthy(string Service) : Check(Service);
public sealed record class Issue(string Service, string Message) : Check(Service);
```
{: #snippet-full-program }

Ожидаемый вывод

```text
api: тайм-аут
api: в норме
auth: в норме
worker: нет проверки
```
{: #output-full-program }

### Как получились строки отчёта

В методе [`Main` из примера](#snippet-full-program) вызов `services.LeftJoin(...)` сопоставляет имя из каталога со свойством `Check.Service`. Компаратор по умолчанию для строк учитывает регистр. `resultSelector` формирует строку из имени и результата `Describe(check)`. [Компаратор по умолчанию](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.equalitycomparer-1.default?view=net-10.0#definition) · [Сравнение через `String.Equals`](<https://learn.microsoft.com/en-us/dotnet/api/system.string.equals?view=net-10.0#system-string-equals(system-string)>)

`api` идёт первым в каталоге. У него две проверки, поэтому получаем две строки в порядке записей в `checks`. У `worker` совпадений нет, и вторым аргументом в `resultSelector` приходит `null`, значение по умолчанию для ссылочного типа `Check`. Поэтому `Describe` возвращает «нет проверки». [Порядок обхода в LeftJoin для .NET 10](https://github.com/dotnet/runtime/blob/v10.0.0/src/libraries/System.Linq/src/System/Linq/LeftJoin.cs#L241-L265)

Как и в [уроке №3]({{ '/courses/csharp-dotnet-9-11/lessons/003-ordered-dictionary-extension-indexers/' | relative_url }}), исходная коллекция задаёт порядок строк. Здесь это каталог `services`. Соединение выполняется, когда `foreach` перечисляет `lines`. [Отложенное выполнение LeftJoin](<https://learn.microsoft.com/en-us/dotnet/api/system.linq.enumerable.leftjoin?view=net-10.0#system-linq-enumerable-leftjoin-4(system-collections-generic-ienumerable((-0))-system-collections-generic-ienumerable((-1))-system-func((-0-2))-system-func((-1-2))-system-func((-0-1-3)))>)

### Как `closed` помогает проверить `switch`

`Check` — общий тип для `Healthy` и `Issue`. В методе [`Describe` из примера](#snippet-full-program) шаблон `Healthy` выбирает строку «в норме». Шаблон `Issue issue` связывает найденный объект с переменной `issue`, чтобы прочитать его сообщение. Ветка `null` описывает отсутствие проверки. [Выражение switch](https://learn.microsoft.com/dotnet/csharp/language-reference/operators/switch-expression)

`Check` объявлен с `closed`. Если добавить ещё одного прямого наследника, текущий `switch` перестанет покрывать все варианты. Roslyn выдаст предупреждение `CS8509`. Общая ветвь `_` подошла бы и для нового типа. [Проверка полноты switch для closed](https://learn.microsoft.com/dotnet/csharp/language-reference/keywords/closed#exhaustive-switch-expressions)

В браузере проверь, когда появляется `CS8509` и какие данные нужны, чтобы пропущенная ветвь повлияла на выполнение.

1. Нажми «Запустить этот пример» под [программой](#snippet-full-program). В редакторе после объявления `Issue` добавь `public sealed record class Skipped(string Service) : Check(Service);` и нажми «Запустить текущий код». В консоли появится `CS8509`. Нажми на предупреждение, чтобы перейти к выражению `switch` в `Describe`. В массиве `checks` пока нет ни одного `Skipped`, поэтому вывод отчёта останется прежним.
2. Добавь `new Skipped("worker")` в массив `checks` внутри `Main` и запусти текущий код. Теперь `Describe` получит `Skipped`. Для него в `switch` нет ветви, поэтому возникнет исключение `SwitchExpressionException`. Браузер покажет сообщение об ошибке выполнения.
3. Добавь ветвь `Skipped => "проверка пропущена",` в `switch` метода `Describe` и запусти код ещё раз. Предупреждение исчезнет, а в отчёте появится строка `worker: проверка пропущена`.

### Локальный запуск

Для запуска локально нужен SDK .NET 11 (11.0.100 или новее). В проекте `net11.0` по умолчанию используется C# 15. Создай проект, замени `Program.cs` [полным примером](#snippet-full-program) и выполни `dotnet run`. [Что нового в C# 15](https://learn.microsoft.com/dotnet/csharp/whats-new/csharp-15#closed-hierarchies)

```sh
dotnet new console -f net11.0 -o ServiceChecks
cd ServiceChecks
```

## Напиши код сам · TASK-004 {#lesson-task}

Реализуй `BuildRows`. Отчёт по каталогу клиентов должен показывать, сколько запросов зафиксировано, почему не удалось получить сводку или что записей о клиенте нет. Верни строки отчёта в массиве `ClientRow[]`.

Сопоставь имена из `clients` со свойством `Client` у записей из `summaries` через `LeftJoin`, учитывая регистр. Для каждого имени верни по строке на каждую совпавшую запись или одну строку, если совпадений нет. В селекторе результата используй выражение `switch` с отдельной ветвью для каждого варианта `ClientSummary?`:

- `ReceivedSummary` даёт `WithSummary` с именем клиента и количеством запросов из `Requests`. Ноль запросов — допустимое значение.
- `FailedSummary` даёт `WithSummaryError` с именем клиента и причиной сбоя из `Reason`.
- `null` означает, что совпавшей записи нет. Верни `WithoutSummary` с именем клиента.

Сохрани порядок имён в `clients` и порядок совпавших записей из `summaries` для каждого имени. Для пустого каталога верни пустой массив.

Открой заготовку, заполни тело метода и нажми «Запустить текущий код». `Assert` сверят строки отчёта. По своему коду проверь вызов `LeftJoin` и наличие отдельных ветвей для двух типов записей и `null`. Для локальной проверки нажми «Скачать Program.cs» под редактором, замени файл в проекте `ServiceChecks` и выполни `dotnet run` в каталоге проекта.

```csharp
using System;
using System.Linq;

#nullable enable

public closed record class ClientSummary(string Client);
public sealed record class ReceivedSummary(string Client, int Requests) : ClientSummary(Client);
public sealed record class FailedSummary(string Client, string Reason) : ClientSummary(Client);

public closed record class ClientRow(string Client);
public sealed record class WithSummary(string Client, int Requests) : ClientRow(Client);
public sealed record class WithSummaryError(string Client, string Reason) : ClientRow(Client);
public sealed record class WithoutSummary(string Client) : ClientRow(Client);

public static class Program
{
    // BEGIN TASK-004
    static ClientRow[] BuildRows(string[] clients, ClientSummary[] summaries)
    {
        // Собери строки отчёта для всех имён из clients.
        // Сопоставь имена с Client у записей из summaries через LeftJoin с учётом регистра.
        // Для каждого совпадения верни строку, для имени без совпадений — одну строку.
        // В селекторе результата используй switch по ClientSummary? с отдельными ветвями.
        // ReceivedSummary → WithSummary с именем и числом запросов из Requests. Ноль допустим.
        // FailedSummary → WithSummaryError с именем и причиной сбоя из Reason.
        // null → WithoutSummary с именем, если совпадений нет.
        // Сохрани порядок clients и совпадений из summaries для каждого имени.
        // Для пустого каталога верни пустой массив.
        throw new NotImplementedException();
    }
    // END TASK-004

    public static void Main()
    {
        string[] clients = ["north", "south", "east"];
        ClientSummary[] summaries =
        [
            new ReceivedSummary("east", 0),
            new ReceivedSummary("south", 9),
            new ReceivedSummary("NORTH", 99),
            new FailedSummary("south", "тайм-аут"),
            new ReceivedSummary("south", 3)
        ];
        ClientRow[] expected =
        [
            new WithoutSummary("north"),
            new WithSummary("south", 9),
            new WithSummaryError("south", "тайм-аут"),
            new WithSummary("south", 3),
            new WithSummary("east", 0)
        ];

        var rows = BuildRows(clients, summaries);
        Assert(rows.Any(row => row is WithoutSummary { Client: "north" }),
            "Для клиента north отсутствует строка WithoutSummary.");
        Assert(rows.Any(row => row is WithSummaryError { Client: "south", Reason: "тайм-аут" }),
            $"Для клиента south ожидалась строка об ошибке «тайм-аут». Получено: {DescribeRows(rows)}.");
        Assert(rows.SequenceEqual(expected),
            $"Строки отчёта или их порядок неверны. Ожидалось: {DescribeRows(expected)}. " +
            $"Получено: {DescribeRows(rows)}.");

        var noSummaries = BuildRows(["east"], []);
        Assert(noSummaries is [WithoutSummary { Client: "east" }],
            $"При пустом списке сводок ожидалась строка east без сводки. Получено: {DescribeRows(noSummaries)}.");

        var noClients = BuildRows([], summaries);
        Assert(noClients.Length == 0,
            $"При пустом каталоге ожидалось 0 строк, получено {noClients.Length}.");

        Console.WriteLine("Все проверки пройдены");
    }

    private static string DescribeRows(ClientRow[] rows) =>
        string.Join(", ", rows.Select(row => row switch
        {
            WithSummary found => $"{found.Client}={found.Requests}",
            WithSummaryError failed => $"{failed.Client} ошибка: {failed.Reason}",
            WithoutSummary missing => $"{missing.Client} без сводки",
            null => "(строка не заполнена)"
        }));

    private static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ TASK-004: " + failureMessage);
    }
}
```
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
return clients.LeftJoin(
    summaries,
    client => client,
    summary => summary.Client,
    (client, summary) => summary is ReceivedSummary received
        ? (ClientRow)new WithSummary(client, received.Requests)
        : new WithoutSummary(client)).ToArray();
</script>

<details>
<summary>Подсказка</summary>
<p>Селектор результата можно оформить локальной функцией <code>static ClientRow Project(string client, ClientSummary? summary)</code>. <code>LeftJoin</code> передаёт ей имя из каталога и совпавшую запись или <code>null</code>. Явный тип результата <code>ClientRow</code> позволяет вернуть любой из трёх вариантов строки. Передай <code>Project</code> в параметр <code>resultSelector</code> в <a href="#leftjoin-signature">показанной перегрузке <code>LeftJoin</code></a>.</p>
</details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- В [примере с `LeftJoin`](#snippet-full-program) из правой последовательности убрали все проверки одного сервиса, а в каталоге сервис остался. Получит ли `resultSelector` вызов для него и что придёт в аргументе `check`?
- В `Describe` выражение `switch` обрабатывает `Healthy`, `Issue` и `null`. Что заметит компилятор, если добавить третьего прямого наследника `Check`? Как изменится результат проверки полноты, если добавить ветку `_`?

</section>

В [уроке №6]({{ '/courses/csharp-dotnet-9-11/lessons/006-http-route-counts/' | relative_url }}) подготовишь сводку, в которой дежурный инженер сможет найти маршруты без запросов.
