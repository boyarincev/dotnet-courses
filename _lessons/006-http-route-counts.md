---
lesson_number: 6
lesson_date: '27 ноября 2026'
title: 'Сводка по всем HTTP-маршрутам: подсчёт запросов по каталогу'
summary: 'Строим отчёт по каталогу и журналу. Самостоятельно выбираем способ учесть маршруты без запросов и сохранить порядок строк.'
dotnet_feature: '.NET 9–10 · LINQ'
series: 'Коллекции и LINQ'
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: report-review
---

## Зачем это нужно

По отчёту дежурный инженер проверяет, на какие HTTP-маршруты за интервал не пришло ни одного запроса. Каталог содержит все настроенные маршруты, а журнал — только фактические обращения. Нужно учесть оба источника, чтобы инженер увидел и маршруты с нулевой активностью.

## Напиши код сам · TASK-006 {#lesson-task}

Реализуй `CountRequests` примерно за 10–12 минут. Метод получает каталог HTTP-маршрутов и журнал запросов за один интервал. В обоих массивах маршруты уже представлены строками вроде `/orders`. Верни массив пар `(Route, Count)`, по одной для каждого маршрута каталога в исходном порядке.

- `Count` — число вхождений маршрута в журнале. Повторные запросы учитываются отдельно. Если запросов по маршруту нет, верни для него `0`.
- Маршруты сравнивай с учётом регистра. Каталог содержит уникальные имена, например `/orders` и `/ORDERS` могут быть разными маршрутами. Запросы к маршрутам вне каталога в отчёт не попадают.
- При пустом каталоге верни пустой массив. При пустом журнале верни все маршруты каталога с нулевыми счётчиками.

В первом сценарии проверки `Main` вызывает `Check` со следующими данными.

- `catalog` — `["/users", "/health", "/orders", "/ORDERS"]`.
- `requests` — `["/orders", "/unknown", "/users", "/ORDERS", "/orders", "/orders"]`.

В отчёте ожидаются `("/users", 1)`, `("/health", 0)`, `("/orders", 3)` и `("/ORDERS", 1)` в порядке каталога.

Выбери способ подсчёта сам. Перед написанием метода реши, какой вход определяет состав и порядок строк, а какой — значение счётчика. Открой заготовку, реализуй метод и нажми «Запустить текущий код». Сигнатуры изученных методов и разбор доступны под заготовкой.

~~~csharp
using System;
using System.Linq;

public static class Program
{
    // BEGIN TASK-006
    static (string Route, int Count)[] CountRequests(string[] catalog, string[] requests)
    {
        // catalog — уникальные HTTP-маршруты в порядке строк отчёта.
        // requests — маршруты запросов за один интервал, возможны повторения.
        // Верни (Route, Count) по порядку каталога. Count — число вхождений
        // в журнале, в том числе 0. Сравнивай маршруты с учётом регистра.
        // Запросы к маршрутам вне каталога игнорируй.
        throw new NotImplementedException();
    }
    // END TASK-006

    public static void Main()
    {
        string[] catalog = ["/users", "/health", "/orders", "/ORDERS"];
        string[] requests = ["/orders", "/unknown", "/users", "/ORDERS", "/orders", "/orders"];

        Check(
            catalog,
            requests,
            expected: [("/users", 1), ("/health", 0), ("/orders", 3), ("/ORDERS", 1)],
            scenario: "состав отчёта, порядок каталога, регистр и повторные запросы");
        Check(
            catalog,
            requests: [],
            expected: [("/users", 0), ("/health", 0), ("/orders", 0), ("/ORDERS", 0)],
            scenario: "пустой журнал");
        Check(
            catalog: [],
            requests,
            expected: [],
            scenario: "пустой каталог");

        Console.WriteLine("Все проверки пройдены");
    }

    static void Check(
        string[] catalog, string[] requests, (string Route, int Count)[] expected,
        string scenario)
    {
        var actual = CountRequests(catalog, requests);
        Assert(actual.SequenceEqual(expected),
            $"Неверная сводка ({scenario}). Ожидалось [{string.Join(", ", expected)}], " +
            $"получено [{string.Join(", ", actual)}].");
    }

    static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ TASK-006: " + failureMessage);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
return requests.GroupBy(route => route)
    .Select(group => (group.Key, group.Count()))
    .ToArray();
</script>

<details markdown="1">
<summary>Подсказка, если не удаётся выбрать операции</summary>

Как получить по одному счётчику на маршрут журнала? Как затем сохранить каждый маршрут каталога, даже когда соответствующего счётчика нет?

- В [уроке №1]({{ '/courses/csharp-dotnet-9-11/lessons/001-params-countby/' | relative_url }}) считали частоты через `CountBy`. Метод возвращает пары `KeyValuePair<TKey, int>`. `Key` — ключ, `Value` — число вхождений. Ключа, которого нет во входной последовательности, среди этих пар не будет. [Сигнатура CountBy](https://learn.microsoft.com/en-us/dotnet/api/system.linq.enumerable.countby?view=net-9.0#definition)
- В [уроке №4]({{ '/courses/csharp-dotnet-9-11/lessons/004-closed-hierarchies-leftjoin/' | relative_url }}) соединяли каталог с результатами проверок через `LeftJoin`. Селектор результата получает элемент слева и совпавший элемент справа. Если пары нет, второй аргумент получает `default(TInner)`. Порядок элементов слева сохраняется. [Документация LeftJoin](<https://learn.microsoft.com/en-us/dotnet/api/system.linq.enumerable.leftjoin?view=net-10.0#system-linq-enumerable-leftjoin-4(system-collections-generic-ienumerable((-0))-system-collections-generic-ienumerable((-1))-system-func((-0-2))-system-func((-1-2))-system-func((-0-1-3)))>) · [Порядок и результат без совпадения в .NET 10](https://github.com/dotnet/runtime/blob/v10.0.0/src/libraries/System.Linq/src/System/Linq/LeftJoin.cs#L241-L266)

Для подсчёта используем `CountBy` с необязательным компаратором, а для соединения — перегрузку `LeftJoin` с пятью параметрами.

~~~csharp
public static IEnumerable<KeyValuePair<TKey, int>> CountBy<TSource, TKey>(
    this IEnumerable<TSource> source,
    Func<TSource, TKey> keySelector,
    IEqualityComparer<TKey>? keyComparer = null)
    where TKey : notnull;

public static IEnumerable<TResult> LeftJoin<TOuter, TInner, TKey, TResult>(
    this IEnumerable<TOuter> outer,
    IEnumerable<TInner> inner,
    Func<TOuter, TKey> outerKeySelector,
    Func<TInner, TKey> innerKeySelector,
    Func<TOuter, TInner?, TResult> resultSelector);
~~~
{: #countby-leftjoin-signatures }

В сигнатуре `TInner?` учитывает, что совпадение может отсутствовать. Для ссылочного типа справа `default(TInner)` даёт `null`. Когда `TInner` — структура, селектор получает значение этой структуры. Например, для `int` это `0`. [Аннотация `T?` для параметров типа](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/nullable-reference-types#generics) · [Значения по умолчанию для типов C#](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/default-values)

</details>

<details markdown="1">
<summary>Разбор после попытки</summary>

Один вариант — посчитать запросы через `CountBy`, а затем сопоставить каталог с полученными счётчиками через `LeftJoin`. При повторных запросах одному маршруту соответствует одна пара с общим количеством. Каталог стоит слева, поэтому задаёт состав и порядок строк.

Для маршрута без запросов селектор результата получит справа `default(KeyValuePair<string, int>)`. Его `Value` равно нулю. Имя берём слева, где маршрут есть всегда. [Значения по умолчанию для типов C#](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/default-values)

Можно также накопить счётчики в словаре и обойти каталог в исходном порядке. Сравни свой способ с вариантом на LINQ. Где в твоём коде определяется судьба маршрута, которого нет в журнале?

В примере ниже программа строит две сводки о сервисах. В `counts` вызов `CountBy` считает перезапуски. В `contacts` вызов `LeftJoin` сопоставляет каталог с назначениями команд. У `worker` команда пока отсутствует, и в сводке об этом будет отдельная строка.

~~~csharp
using System;
using System.Linq;

public sealed record ServiceOwner(string Service, string Team);

public static class Program
{
    public static void Main()
    {
        string[] restarts = ["gateway", "worker", "gateway"];

        var counts = restarts
            .CountBy(keySelector: service => service) // Ключ — имя сервиса.
            .OrderBy(keySelector: pair => pair.Key, comparer: StringComparer.Ordinal);

        foreach (var (service, count) in counts)
            Console.WriteLine($"{service}: перезапусков {count}");

        string[] services = ["worker", "gateway"];
        ServiceOwner[] owners = [new(Service: "gateway", Team: "платформа")];

        var contacts = services.LeftJoin(
            inner: owners,                           // Справа — назначения команд.
            outerKeySelector: service => service,    // Имя сервиса из каталога.
            innerKeySelector: owner => owner.Service, // Имя из назначения команды.
            resultSelector: (service, owner) =>      // Для сервиса без команды owner равен null.
                $"{service}: {owner?.Team ?? "команда не назначена"}");

        foreach (string contact in contacts)
            Console.WriteLine(contact);
    }
}
~~~
{: #snippet-full-program }

Ожидаемый вывод

~~~text
gateway: перезапусков 2
worker: перезапусков 1
worker: команда не назначена
gateway: платформа
~~~
{: #output-full-program }

В [методе `Main`](#snippet-full-program) первые две строки вывода печатает цикл по `counts`. Вызов `OrderBy` упорядочивает счётчики по имени сервиса. Следующие две строки печатает цикл по `contacts`. Их порядок задаёт каталог `services` в вызове `LeftJoin`. `worker` остаётся в отчёте без записи справа.

</details>

## Проверь чужой отчёт

В программе ниже разработчик строит отчёт только по журналу. Для каталога `["/health", "/orders"]` и журнала `["/orders", "/orders", "/other"]` сначала предскажи вывод программы. Какая обязательная строка потеряется и какая лишняя попадёт в отчёт? Нажми «Запустить этот пример», чтобы проверить прогноз.

~~~csharp
using System;
using System.Linq;

public static class Program
{
    public static void Main()
    {
        string[] requests = ["/orders", "/orders", "/other"];
        foreach (var group in requests.GroupBy(route => route))
            Console.WriteLine($"{group.Key}: {group.Count()}");
    }
}
~~~
{: #snippet-report-review }

<details markdown="1">
<summary>Вывод программы и требуемый отчёт</summary>

~~~text
/orders: 2
/other: 1
~~~
{: #output-report-review }

В отчёте по каталогу должны быть `("/health", 0)` и `("/orders", 2)` именно в таком порядке. У `/health` нет записей в журнале, а `/other` отсутствует в каталоге.

</details>

Для локальной проверки используй SDK .NET 10. В проекте `net10.0` по умолчанию доступен C# 14. [Версии языка по умолчанию](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults)

~~~sh
dotnet new console -f net10.0 -o RouteCounts
cd RouteCounts
~~~

Замени содержимое `Program.cs` кодом примера или скачанным из редактора заданием и выполни `dotnet run`.

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- Как в твоём `CountRequests` сохраняется порядок, если первый маршрут каталога встретился в журнале последним?
- Отчёт должен вернуть по одной паре `(маршрут, число запросов)` для каждого маршрута каталога. Придумай каталог и журнал, при которых соединение каталога с отдельными запросами по имени даст две строки вместо одной. Какая пара должна попасть в отчёт?

</section>

После зачёта открой [квиз урока №6]({{ '/courses/csharp-dotnet-9-11/quiz/' | relative_url }}?through=6).
