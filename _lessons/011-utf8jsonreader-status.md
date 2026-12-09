---
lesson_number: 11
lesson_date: '9 декабря 2026'
title: 'Поиск свойства в JSON по имени и уровню вложенности: Utf8JsonReader'
summary: 'Читаем JSON прямо из байтов UTF-8 и различаем одноимённые свойства корневого и вложенного объектов.'
dotnet_feature: '.NET Core 3.0 · Utf8JsonReader'
series: 'JSON и сегментированный ввод'
bonus: true
minutes: 30
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: full-program
---

{% assign next_json_lesson = site.lessons | where: 'lesson_number', 12 | first %}
**Бонусный урок.** В {% if next_json_lesson %}[уроке №12]({{ next_json_lesson.url | relative_url }}){% else %}уроке №12{% endif %} предстоит читать несколько JSON-записей подряд и по содержимому записи решать, продолжать ли обработку файла. Здесь потренируемся на одном объекте. Если уже умеешь находить свойство в байтах UTF-8 с помощью `Utf8JsonReader` и учитывать его вложенность, этот урок можно пропустить.

## Зачем это нужно

Иногда обработчику достаточно одного поля, чтобы решить, куда передать сообщение. Например, статус всей операции и статус последней попытки могут называться одинаково, но приводить к разным решениям. Поиск слова `status` в тексте не подскажет, какому объекту принадлежит свойство.

`Utf8JsonReader` позволяет последовательно просматривать JSON в том виде, в котором он пришёл по сети, — в байтах UTF-8. Если нужен только один признак, можно остановиться сразу после его чтения. Если дальше понадобятся почти все поля известной модели, удобна десериализация целого объекта, как в [уроке №10]({{ '/courses/csharp-dotnet-9-11/lessons/010-pipereader-json-async/' | relative_url }}). [Руководство по Utf8JsonReader](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/use-utf8jsonreader)

## 1. Что читает один вызов Read

Читатель движется по **токенам** — отдельным элементам JSON. Например, для `{"kind":"created"}` он последовательно увидит начало объекта, имя свойства `kind`, строковое значение `created` и конец объекта. Имя и значение — два отдельных шага. При создании читатель стоит перед первым токеном.

~~~csharp
public Utf8JsonReader(ReadOnlySpan<byte> jsonData, JsonReaderOptions options = default);
public bool Read();
public string? GetString();
~~~

В `jsonData` передай байты всего сообщения. Необязательный `options` задаёт правила разбора. Каждый успешный `Read()` переходит на следующий токен. `TokenType` сообщает, на чём остановился читатель. На токене `PropertyName` вызов `GetString()` вернёт имя, а на `String` — строковое значение. [Конструктор для UTF-8 в памяти](<https://learn.microsoft.com/en-us/dotnet/api/system.text.json.utf8jsonreader.-ctor?view=net-10.0#system-text-json-utf8jsonreader-ctor(system-readonlyspan((system-byte))-system-text-json-jsonreaderoptions)>) · [Read](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.utf8jsonreader.read?view=net-10.0#definition) · [GetString](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.utf8jsonreader.getstring?view=net-10.0#definition)

## 2. Как отличить свойства на разных уровнях

Возьмём `{"source":{"kind":"timer"},"kind":"alert"}`. Оба имени `kind` имеют тип `PropertyName`. На имени внутри `source` свойство `CurrentDepth` равно 2, на имени в корневом объекте — 1. Поэтому глубину удобно проверять в тот момент, когда читатель указывает на **имя**. [CurrentDepth](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.utf8jsonreader.currentdepth?view=net-10.0#definition)

Если требуется сравнить имя с известным текстом, у читателя есть перегрузка для UTF-8.

~~~csharp
public bool ValueTextEquals(ReadOnlySpan<byte> utf8Text);
~~~

Вместо получения строки для каждого имени можно вызвать `reader.ValueTextEquals("kind"u8)` на токене `PropertyName`. Суффикс `u8` задаёт байты UTF-8. Метод учитывает JSON-экранирование: имя `"\u006Bind"` тоже означает `kind`. Регистр букв при сравнении учитывается. [Перегрузка ValueTextEquals для байтов](<https://learn.microsoft.com/en-us/dotnet/api/system.text.json.utf8jsonreader.valuetextequals?view=net-10.0#system-text-json-utf8jsonreader-valuetextequals(system-readonlyspan((system-byte)))>) · [Сравнение имён свойств](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/use-utf8jsonreader#property-name-lookups)

## Запусти пример

Программа покажет, в каком порядке встречаются имена и строковые значения во входящем сообщении. Перед запуском попробуй предсказать, на какой строке вывода впервые появится `kind` и какая глубина будет у его значения.

`System.Text.Json` входит в .NET начиная с .NET Core 3.0. Для примера и задания используем SDK .NET 10 и стандартную для `net10.0` версию языка C# 14. [JSON в .NET Core 3.0](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-core-3-0#fast-built-in-json-support) · [Версия C# по умолчанию](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults)

~~~sh
dotnet new console -f net10.0 -o JsonFields
cd JsonFields
~~~

Замени `Program.cs` программой ниже и выполни `dotnet run`.

~~~csharp
using System;
using System.Text.Json;

public static class Program
{
    public static void Main()
    {
        ReadOnlySpan<byte> json = """{"source":{"kind":"timer"},"kind":"alert"}"""u8;
        var reader = new Utf8JsonReader(jsonData: json);

        while (reader.Read())
        {
            if (reader.TokenType is JsonTokenType.PropertyName or JsonTokenType.String)
                Console.WriteLine($"{reader.CurrentDepth} {reader.TokenType} {reader.GetString()}");
        }
    }
}
~~~
{: #snippet-full-program }

Ожидаемый вывод

~~~text
1 PropertyName source
2 PropertyName kind
2 String timer
1 PropertyName kind
1 String alert
~~~
{: #output-full-program }

Строка `2 PropertyName kind` относится к объекту `source`. Только после его закрытия читатель доходит до `1 PropertyName kind`. Чтобы получить тип самого сообщения, на этом месте нужен ещё один `Read()`: тогда `GetString()` вернёт `alert`.

## Напиши код сам · TASK-011 {#lesson-task}

Шлюз присылает JSON со своим состоянием и состояниями отдельных датчиков. В сообщении `{"sensor":{"status":"offline"},"status":"ready"}` датчик недоступен, а сам шлюз готов к работе. Метод `ReadStatus` должен вернуть `"ready"`.

Реализуй за 10–12 минут метод `string? ReadStatus(ReadOnlySpan<byte> json)`. Пустой буфер даёт `null`. В остальных случаях во входе ровно один корректный JSON-объект в UTF-8. В пределах каждого объекта имена свойств уникальны. Вход укладывается в стандартный лимит вложенности читателя (64). [JsonReaderOptions.MaxDepth](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.jsonreaderoptions.maxdepth?view=net-10.0#definition)

- Ищи свойство `status` непосредственно в корневом объекте. Учитывай регистр и сравнивай имя после обработки экранирования JSON. Например, `"st\u0061tus"` означает `"status"`.
- Верни строковое значение как есть, включая пустую строку. Если свойство отсутствует или у него другой тип значения, верни `null`.

Пройди по исходным байтам с помощью `Utf8JsonReader`. При ревью проверь, что `Read()` переводит читатель к следующему токену, `TokenType` и `CurrentDepth` помогают распознать свойство корня, `ValueTextEquals("status"u8)` сравнивает его имя, а `GetString()` вызывается для найденного строкового значения. `Assert` проверяют возвращённый результат. [Read](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.utf8jsonreader.read?view=net-10.0#definition) · [Сравнение имени с байтами UTF-8](<https://learn.microsoft.com/en-us/dotnet/api/system.text.json.utf8jsonreader.valuetextequals?view=net-10.0#system-text-json-utf8jsonreader-valuetextequals(system-readonlyspan((system-byte)))>) · [GetString](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.utf8jsonreader.getstring?view=net-10.0#definition)

Открой заготовку и после правки нажми «Запустить текущий код». Для локальной проверки замени `Program.cs` в проекте из примера этой программой и выполни `dotnet run`.

~~~csharp
using System;
using System.Text.Json;

#nullable enable

public static class Program
{
    // BEGIN TASK-011
    private static string? ReadStatus(ReadOnlySpan<byte> json)
    {
        // Пустой ввод даёт null. Иначе json содержит один объект в UTF-8.
        // Имена свойств внутри каждого объекта уникальны, глубина вложенности не превышает 64.
        // Прочитай токены через Utf8JsonReader. Найди status среди свойств корня,
        // сравнив имя через ValueTextEquals с учётом регистра и экранирования JSON.
        // Верни строковое значение, включая "". При отсутствии или другом типе верни null.
        throw new NotImplementedException();
    }
    // END TASK-011

    public static void Main()
    {
        Check("""{"note":"status","sensor":{"status":"offline"},"status":"ready"}"""u8,
            "ready", "датчик и шлюз передают разные статусы");
        Check("""{"Status":"active","note":"status","sensor":{"status":"offline"}}"""u8,
            null, "у шлюза нет свойства с точным именем status");
        Check("""{"st\u0061tus":""}"""u8, "", "пустая строка и экранированное имя");
        Check("""{"status":17,"unit":"ms"}"""u8, null, "числовое значение");
        Check(ReadOnlySpan<byte>.Empty, null, "пустой буфер");

        Console.WriteLine("Все проверки пройдены");
    }

    private static void Check(ReadOnlySpan<byte> json, string? expected, string scenario)
    {
        string? actual = ReadStatus(json);
        Assert(actual == expected,
            $"{scenario}. Ожидалось {Show(expected)}, получено {Show(actual)}.");
    }

    private static string Show(string? value) => value is null ? "null" : $"«{value}»";

    private static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ TASK-011: " + failureMessage);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
if (json.IsEmpty)
    return null;

var reader = new Utf8JsonReader(json);
while (reader.Read())
{
    if (reader.TokenType == JsonTokenType.String)
        return reader.GetString();
}
return null;
</script>

<details>
<summary>Подсказка</summary>
<p>Для сообщения со шлюзом и датчиком выпиши оба токена <code>PropertyName</code> с именем <code>status</code>. На какой глубине встречается каждый из них? Какой токен нужно прочитать, чтобы узнать тип значения свойства?</p>
</details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- В `ReadStatus` ты нашёл нужный токен `PropertyName`. Что вернёт `GetString()`, если вызвать его прямо сейчас? Когда можно узнать, строка ли значение этого свойства?

</section>

После зачёта открой [квиз урока №11]({{ '/courses/csharp-dotnet-9-11/quiz/' | relative_url }}?through=11).
