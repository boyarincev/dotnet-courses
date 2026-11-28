---
lesson_number: 5
lesson_date: '26 ноября 2026'
title: 'Поиск маршрута по срезу строки: allows ref struct и Dictionary.GetAlternateLookup'
summary: 'Находим лимит для HTTP-маршрута по срезу строки запроса и переносим поиск в обобщённый метод.'
csharp_feature: 'C# 13 · allows ref struct'
dotnet_feature: '.NET 9 · Dictionary.GetAlternateLookup'
series: 'Коллекции и LINQ'
code_framework: net9.0
browser_runtime: '9'
browser_start_snippet: full-program
---

## Зачем это нужно

При разборе сообщения идентификатор для поиска может уже лежать в буфере, а словарь хранит ключи другого типа. `GetAlternateLookup` позволяет сразу использовать имеющееся представление ключа, если компаратор умеет сопоставить его с хранимым. Например, можно взять срез строки запроса и найти запись без создания временной строки.

Если одна логика поиска нужна для нескольких типов входных ключей, её можно вынести в обобщённый метод. `allows ref struct` позволяет использовать в таком методе и типы `ref struct`, к которым относятся срезы `ReadOnlySpan<T>`.

## 1. Срез строки как ключ поиска

В [полном примере](#snippet-full-program) словарь `limits` хранит лимит `120` для `/orders` и сравнивает ключи без учёта регистра. Строка запроса `GET /ORDERS HTTP/1.1` хранится в переменной `line`, а срез пути — в переменной `route`.

`ReadOnlySpan<T>` объявлен как `readonly ref struct`. В [уроке №1]({{ '/courses/csharp-dotnet-9-11/lessons/001-params-countby/' | relative_url }}) элементом среза был `int`. Здесь элемент — `char`, потому что путь состоит из символов исходной строки. Срез `ReadOnlySpan<char>` указывает на эти символы. [Объявление `ReadOnlySpan<T>`](https://learn.microsoft.com/en-us/dotnet/api/system.readonlyspan-1?view=net-9.0)

В `line.AsSpan(start: 4, length: 7)` отсчёт начинается с нуля. Позиция 4 указывает на `/`, а длина 7 захватывает `/ORDERS` целиком. [Перегрузка AsSpan с начальной позицией и длиной](<https://learn.microsoft.com/en-us/dotnet/api/system.memoryextensions.asspan?view=net-9.0#system-memoryextensions-asspan(system-string-system-int32-system-int32)>)

## 2. .NET 9 · Поиск по ключу другого типа

Метод `Dictionary<TKey, TValue>.GetAlternateLookup<TAlternateKey>()` возвращает структуру `AlternateLookup<TAlternateKey>`. Через неё можно искать в том же словаре. `TKey` задан типом словаря и определяет, какие ключи в нём хранятся. `TAlternateKey` задаём при вызове `GetAlternateLookup`. Это тип входного ключа для поиска. [Документация GetAlternateLookup](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.dictionary-2.getalternatelookup?view=net-9.0)

Компаратор словаря должен реализовывать `IAlternateEqualityComparer<TAlternateKey, TKey>` для нужной пары типов. Например, в `Dictionary<Guid, int>` можно искать по двоичному идентификатору, представленному срезом из 16 байтов. Для этого нужен собственный компаратор, который реализует `IEqualityComparer<Guid>` и `IAlternateEqualityComparer<ReadOnlySpan<byte>, Guid>`. `Equals` должен считать байты и соответствующий `Guid` одним ключом. Для них `GetHashCode` должен возвращать одинаковый хеш-код. [Документация IAlternateEqualityComparer](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.ialternateequalitycomparer-2?view=net-9.0) · [Требование к хеш-коду](<https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.ialternateequalitycomparer-2.gethashcode?view=net-9.0#system-collections-generic-ialternateequalitycomparer-2-gethashcode(-0)>)

Ниже сигнатуры двух методов из примера. Ограничение `notnull` у `GetAlternateLookup` можно сверить в [исходниках .NET 9](https://github.com/dotnet/runtime/blob/v9.0.0/src/libraries/System.Collections/ref/System.Collections.cs#L674).

~~~csharp
public AlternateLookup<TAlternateKey> GetAlternateLookup<TAlternateKey>()
    where TAlternateKey : notnull, allows ref struct;

// Метод возвращённого AlternateLookup<TAlternateKey>.
public bool TryGetValue(TAlternateKey key, out TValue value);
~~~

`TryGetValue` возвращает `true`, если ключ найден, и записывает значение в `value`. При отсутствии ключа получаем `false` и значение по умолчанию, для `int` это `0`. Значение `0` само по себе не сообщает, был ли ключ найден. [Документация TryGetValue](<https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.dictionary-2.alternatelookup-1.trygetvalue?view=net-9.0#system-collections-generic-dictionary-2-alternatelookup-1-trygetvalue(-2-1@)>)

В примере хранимые ключи имеют тип `string`, а путь поступает в поиск как `ReadOnlySpan<char>`. Встроенный `StringComparer.OrdinalIgnoreCase` поддерживает эту пару типов и сравнивает без учёта регистра. Когда ключ уже имеет тип `string`, вызывай обычный `Dictionary.TryGetValue`. При несовместимом компараторе вызов `GetAlternateLookup` выбросит `InvalidOperationException`. Если совместимость заранее неизвестна, её можно проверить через `TryGetAlternateLookup`. [Поиск по срезу в .NET 9](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-9/libraries#collection-lookups-with-spans) · [Документация TryGetAlternateLookup](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.dictionary-2.trygetalternatelookup?view=net-9.0)

## 3. C# 13 · Срез как аргумент обобщённого метода

В [полном примере](#snippet-full-program) метод `TryReadRoute<TAlternateKey>` принимает словарь `Dictionary<string, int>` и входной ключ типа `TAlternateKey`. Метод обобщает только тип входного ключа. В вызове `TryReadRoute(limits, route, out int limit)` компилятор выводит `TAlternateKey` из аргумента `route`. Получается `ReadOnlySpan<char>`.

Если убрать `allows ref struct` из объявления `TryReadRoute`, компилятор отклонит этот вызов. `ReadOnlySpan<char>` — это `ref struct`, а для такого аргумента типа требуется `allows ref struct`. Когда все вызовы передают один тип входного ключа, достаточно обычного параметра `ReadOnlySpan<char> route`. Такой метод может вызвать `limits.GetAlternateLookup<ReadOnlySpan<char>>()`, поскольку сигнатура самого `GetAlternateLookup` допускает `ref struct`.

`allows ref struct` допускает и другие `ref struct`, например `ReadOnlySpan<byte>`, при соблюдении остальных ограничений. Это правило компилятора. При получении `GetAlternateLookup<TAlternateKey>()` словарь отдельно проверяет, поддерживает ли его компаратор выбранный тип входного ключа. В примере `StringComparer.OrdinalIgnoreCase` поддерживает символьный срез. Вызов `TryReadRoute` с `ReadOnlySpan<byte>` скомпилируется, а `GetAlternateLookup` внутри него выбросит `InvalidOperationException`, поскольку компаратор этой пары не поддерживает.

`notnull` указывает, что ожидается тип ключа, который не допускает `null`. При включённом nullable-анализе компилятор предупреждает о нарушении этого ограничения ([документация `notnull`](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/generics/constraints-on-type-parameters#notnull-constraint)).

По синтаксису C# `allows ref struct` пишется после остальных ограничений. В сигнатуре `TryReadRoute` оно идёт после `notnull`. Правила безопасности ссылок действуют и внутри обобщённого метода. Например, значение потенциального типа `ref struct` нельзя упаковать в `object` ([документация `allows ref struct`](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/generics/constraints-on-type-parameters#allows-ref-struct)).

## Запусти пример

В программе два поиска. Для `/ORDERS` ожидаем лимит 120, а ключа `/status` в словаре нет.

Нажми «Запустить этот пример» под программой. Для локального запуска нужен SDK .NET 9. Проект `net9.0` по умолчанию использует C# 13. [Версии языка по умолчанию](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults)

~~~sh
dotnet new console -f net9.0 -o RouteLookup
cd RouteLookup
~~~

Замени `Program.cs` программой ниже и выполни `dotnet run`.

~~~csharp
using System;
using System.Collections.Generic;

string line = "GET /ORDERS HTTP/1.1";
ReadOnlySpan<char> route = line.AsSpan(start: 4, length: 7);

var limits = new Dictionary<string, int>(comparer: StringComparer.OrdinalIgnoreCase)
{
    ["/orders"] = 120
};

// При вызове со срезом компилятор выводит TAlternateKey как ReadOnlySpan<char>.
bool found = TryReadRoute(limits, route, out int limit);

Console.WriteLine($"Маршрут найден: {found}");
Console.WriteLine($"Лимит: {limit}");

ReadOnlySpan<char> unknown = "/status";
bool unknownFound = TryReadRoute(limits, unknown, out int unknownLimit);
Console.WriteLine($"Поиск /status: {unknownFound}, лимит {unknownLimit}");

static bool TryReadRoute<TAlternateKey>(
    Dictionary<string, int> limits, TAlternateKey route, out int limit)
    where TAlternateKey : notnull, allows ref struct
{
    var lookup = limits.GetAlternateLookup<TAlternateKey>();
    return lookup.TryGetValue(key: route, out limit);
}
~~~
{: #snippet-full-program }

Ожидаемый вывод

~~~text
Маршрут найден: True
Лимит: 120
Поиск /status: False, лимит 0
~~~
{: #output-full-program }

## Напиши код сам · TASK-005 {#lesson-task}

У тебя есть словарь лимитов и два ключа для одного запроса — маршрут и резервный маршрут. Реализуй `TryReadLimit` примерно за 10–12 минут. В одном вызове оба ключа имеют один тип `TAlternateKey`. В проверках это `ReadOnlySpan<char>`.

- Сначала ищи `route`. Если он найден, верни `true` и его лимит через `limit`. Нулевой лимит тоже считается найденным.
- Если `route` отсутствует, ищи `fallback`. При совпадении верни `true` и его лимит.
- Если в словаре нет ни одного из ключей, верни `false` и установи `limit` в `0`.

Возьми за ориентир метод [`TryReadRoute` в примере](#snippet-full-program). Получи `lookup` вызовом `limits.GetAlternateLookup<TAlternateKey>()`. Чтобы поискать ключ, вызови `lookup.TryGetValue(key: route, out limit)`. Правила сравнения задаёт готовый словарь, его компаратор совместим с типом обоих ключей. `Assert` проверяют результат поиска. При ревью кода проверь, что резервный ключ запрашивается только при отсутствии основного.

Открой заготовку, заполни метод и нажми «Запустить текущий код». Для локальной проверки нажми «Скачать Program.cs» под редактором, замени файл в проекте `RouteLookup` и выполни `dotnet run`.

~~~csharp
using System;
using System.Collections.Generic;

public static class Program
{
    // BEGIN TASK-005
    static bool TryReadLimit<TAlternateKey>(
        Dictionary<string, int> limits, TAlternateKey route, TAlternateKey fallback, out int limit)
        where TAlternateKey : notnull, allows ref struct
    {
        // Найди лимит по route через GetAlternateLookup и TryGetValue.
        // Компаратор словаря совместим с типом ключа.
        // Ищи fallback только при отсутствии route. Нулевой лимит считается найденным.
        // Верни true и найденный лимит. Если оба ключа отсутствуют, верни false и 0.
        throw new NotImplementedException();
    }
    // END TASK-005

    public static void Main()
    {
        var limits = new Dictionary<string, int>(comparer: StringComparer.OrdinalIgnoreCase)
        {
            ["/orders"] = 120,
            ["/health"] = 0
        };

        ReadOnlySpan<char> orders = "GET /ORDERS HTTP/1.1".AsSpan(start: 4, length: 7);
        ReadOnlySpan<char> health = "/HEALTH";
        ReadOnlySpan<char> missing = "/unknown";

        Check(limits, orders, health, expectedFound: true, expectedLimit: 120, context: "основной маршрут в другом регистре");
        Check(limits, missing, orders, expectedFound: true, expectedLimit: 120, context: "найден только резервный маршрут");
        Check(limits, health, orders, expectedFound: true, expectedLimit: 0, context: "найден основной маршрут с нулевым лимитом");
        var caseSensitive = new Dictionary<string, int>(comparer: StringComparer.Ordinal)
        {
            ["/orders"] = 120
        };
        Check(caseSensitive, orders, ReadOnlySpan<char>.Empty,
            expectedFound: false, expectedLimit: 0, context: "словарь с учётом регистра и пустой резервный ключ");

        var empty = new Dictionary<string, int>(comparer: StringComparer.OrdinalIgnoreCase);
        Check(empty, orders, health, expectedFound: false, expectedLimit: 0, context: "пустой словарь");

        Console.WriteLine("Все проверки пройдены");
    }

    static void Check(
        Dictionary<string, int> limits, ReadOnlySpan<char> route, ReadOnlySpan<char> fallback,
        bool expectedFound, int expectedLimit, string context)
    {
        bool found = TryReadLimit(limits, route, fallback, out int limit);
        Assert(found == expectedFound && limit == expectedLimit,
            $"{context}. Ожидалось ({expectedFound}, {expectedLimit}), получено ({found}, {limit}).");
    }

    static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ TASK-005: " + failureMessage);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
return limits.GetAlternateLookup<TAlternateKey>().TryGetValue(route, out limit);
</script>

<details><summary>Подсказка</summary><p>Выбирай, переходить ли к резервному ключу, по значению <code>bool</code> от первого поиска.</p></details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- В [программе из примера](#snippet-full-program) какого типа ключи хранятся в словаре и какого типа аргумент `key` у `lookup.TryGetValue`, когда `TryReadRoute` вызывается со срезом `route`?
- Основной маршрут найден с лимитом `0`, резервный — с лимитом `120`. Какие `bool` и `limit` вернёт `TryReadLimit`, если считать первый поиск успешным по условию `limit != 0`?

</section>
