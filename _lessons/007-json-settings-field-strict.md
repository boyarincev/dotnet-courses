---
lesson_number: 7
lesson_date: '30 ноября 2026'
title: 'Чтение JSON-настроек: field и JsonSerializerOptions.Strict'
summary: 'Проверяем структуру JSON при десериализации и приводим значения настроек к нужному виду в сеттере.'
csharp_feature: 'C# 14 · field'
dotnet_feature: '.NET 10 · JsonSerializerOptions.Strict'
series: 'JSON и сегментированный ввод'
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: full-program
---

## Зачем это нужно

При загрузке конфигурации опечатка в имени настройки может пройти незаметно. Если приложение должно принимать только известный формат, `JsonSerializerOptions.Strict` помогает обнаружить неизвестные и повторяющиеся свойства прямо при чтении JSON.

Допустимое значение всё ещё может требовать обработки, например удаления лишних пробелов. С `field` правило можно поместить в сеттер свойства. Тогда оно сработает и при загрузке из JSON, и при обычном присваивании в C#.

## 1. C# 14 · Хранение значения свойства через `field`

До C# 14, чтобы изменить значение в сеттере перед сохранением, обычно объявляли поле вручную. В этом варианте `Service` хранит значение в `_service`.

~~~csharp
private string _service = "";

public string Service
{
    get => _service;
    set => _service = value.Trim();
}
~~~

У обычных автосвойств с `get; set;` поле хранения и раньше создавал компилятор. В C# 14 ключевое слово `field` позволяет использовать такое автогенерируемое поле в сеттере со своей логикой. Получается то же поведение с меньшим количеством кода. `get;` читает значение из этого поля, а `value` — это значение, переданное в сеттер.

~~~csharp
public string Service
{
    get;
    set => field = value.Trim(); // Убираем пробельные символы по краям нового значения.
} = "";
~~~

При присваивании `Service = " billing "` сеттер сохраняет `"billing"`. Инициализатор `= ""` задаёт начальное значение поля напрямую. Если к одному полю нужно обращаться из нескольких свойств, объяви поле явно. [Ключевое слово `field`](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/keywords/field) · [Сигнатура `string.Trim()`](<https://learn.microsoft.com/en-us/dotnet/api/system.string.trim?view=net-10.0#system-string-trim>)

В [уроке №2]({{ '/courses/csharp-dotnet-9-11/lessons/002-aggregateby-null-conditional-assignment/' | relative_url }}) мы разбирали, когда выполняется присваивание свойству через `?.`. Здесь смотрим, что происходит внутри сеттера при выполнении присваивания.

## 2. .NET 10 · Строгая десериализация DTO

DTO в этом уроке — класс, в свойства которого `System.Text.Json` записывает значения из JSON. У `JsonSerializer.Deserialize` укажи нужный класс аргументом типа `TValue`. Параметр `json` принимает исходный текст, а `options` задаёт правила чтения.

~~~csharp
public static TValue? Deserialize<TValue>(string json, JsonSerializerOptions? options = default);
~~~

Для обычных настроек пропусти аргумент `options`. Чтобы включить строгие правила, передай `options: JsonSerializerOptions.Strict`. Это готовый набор настроек только для чтения. [Перегрузка `Deserialize` для строки](<https://learn.microsoft.com/en-us/dotnet/api/system.text.json.jsonserializer.deserialize?view=net-10.0#system-text-json-jsonserializer-deserialize-1(system-string-system-text-json-jsonserializeroptions)>) · [Свойство `Strict`](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.jsonserializeroptions.strict?view=net-10.0#definition)

В примере `Strict` отклоняет неизвестное свойство `Servcie` и два вхождения `Service`. В обоих случаях десериализация выбрасывает `JsonException`. Для формата, в котором отправитель может добавлять новые поля, выбери правила чтения с учётом этого контракта. [Строгие настройки в .NET 10](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-10/libraries#strict-json-serialization-options)

Правила чтения проверяют структуру входа. Свои требования к значениям и к наличию объекта задаёт приложение. Настройки `Strict` учитывают nullable-аннотации свойств. Если весь JSON состоит из `null`, вызов `Deserialize<HandlerSettings>` вернёт `null`. Приложение решает, допустим ли такой результат. [Проверка nullable-аннотаций](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/nullable-annotations)

## Запусти пример

Программа загружает настройки обработчика. Сначала она читает допустимый JSON с пробелами вокруг имени сервиса. Затем пробует прочитать JSON с опечаткой в имени свойства и JSON с двумя значениями `Service`.

Нажми «Запустить этот пример» под программой. Для локального запуска используй SDK .NET 10. Для `net10.0` по умолчанию используется C# 14. [Версии C# по умолчанию](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults)

~~~sh
dotnet new console -f net10.0 -o StrictSettings
cd StrictSettings
~~~

Замени содержимое `Program.cs` программой ниже и выполни `dotnet run` в каталоге `StrictSettings`.

~~~csharp
using System;
using System.Text.Json;

#nullable enable

public sealed class HandlerSettings
{
    public string Service
    {
        get;
        set => field = value.Trim();
    } = "";
}

public static class Program
{
    public static void Main()
    {
        Print(label: "Допустимые настройки", json: """{"Service":" billing "}""");
        Print(label: "Опечатка в свойстве", json: """{"Service":"billing","Servcie":"orders"}""");
        Print(label: "Повтор свойства", json: """{"Service":"billing","Service":"orders"}""");
    }

    private static void Print(string label, string json)
    {
        try
        {
            HandlerSettings? settings = JsonSerializer.Deserialize<HandlerSettings>(
                json: json,                                // Исходный текст настроек.
                options: JsonSerializerOptions.Strict);     // Строгие правила чтения.
            Console.WriteLine($"{label}: {settings?.Service}");
        }
        catch (JsonException)
        {
            Console.WriteLine($"{label}: отклонено");
        }
    }
}
~~~
{: #snippet-full-program }

Ожидаемый вывод

~~~text
Допустимые настройки: billing
Опечатка в свойстве: отклонено
Повтор свойства: отклонено
~~~
{: #output-full-program }

В [методе `Print`](#snippet-full-program) десериализатор записывает `" billing "` в `Service` через сеттер. `Trim()` убирает пробелы, поэтому при чтении `settings.Service` получаем `billing`. Для следующих двух входов выполнение переходит в `catch`.

## Напиши код сам · TASK-007 {#lesson-task}

При загрузке настроек очереди нужно вернуть объект `QueueSettings` с именем очереди в едином формате. На задание отведи до 12 минут. В заготовке измени свойство `Name` и метод `Read`. Если свойство `Name` пропущено в JSON, оно сохраняет начальное значение `""`.

- В сеттере `Name` убирай пробельные символы по краям и переводи имя в нижний регистр без учёта текущей культуры. Например, `"  IMPORT  "` должно стать `"import"`. Сохраняй значение через `field`, чтобы преобразование работало и при присваивании свойству напрямую.
- В `Read` прочитай строку JSON как `QueueSettings` с `JsonSerializerOptions.Strict`. Настройки с неизвестным или повторным свойством должны приводить к `JsonException`.
- Если десериализация вернула `null`, выбрось `JsonException`. Пустой входной текст тоже должен приводить к `JsonException`.

Для преобразования имени пригодится [сигнатура `string.ToLowerInvariant()`](https://learn.microsoft.com/en-us/dotnet/api/system.string.tolowerinvariant?view=net-10.0#definition). Перегрузка `Deserialize` показана в разделе «Строгая десериализация DTO». `Assert` проверяют результат. При ревью решения проверь, что сеттер сохраняет значение через `field` и переводит его в нижний регистр независимо от текущей культуры.

Открой заготовку, внеси правки и нажми «Запустить текущий код». Для локальной проверки скачай `Program.cs` из редактора, замени им файл проекта `StrictSettings` и выполни в нём `dotnet run`.

~~~csharp
using System;
using System.Text.Json;

#nullable enable

public sealed class QueueSettings
{
    // BEGIN TASK-007
    public string Name { get; set; } = "";

    public static QueueSettings Read(string json)
    {
        // В сеттере Name убери пробельные символы по краям и приведи имя
        // к нижнему регистру без учёта культуры. Сохрани значение через field.
        // Прочитай настройки очереди из строки JSON и верни QueueSettings.
        // Передай JsonSerializerOptions.Strict для проверки свойств.
        // Для JSON null и пустого входного текста ожидается JsonException.
        throw new NotImplementedException();
    }
    // END TASK-007
}

public static class Program
{
    public static void Main()
    {
        var settings = QueueSettings.Read("""{"Name":"  IMPORT  "}""");
        string nameFromJson = settings.Name;
        settings.Name = "  NOTIFY  ";
        Assert(nameFromJson == "import" && settings.Name == "notify",
            $"Имя не нормализовано. После JSON ожидалось «import», получено «{nameFromJson}». " +
            $"После присваивания ожидалось «notify», получено «{settings.Name}».");

        ExpectRejected("""{"Name":"import","Nmae":"notify"}""", "неизвестное свойство Nmae");
        ExpectRejected("""{"Name":"import","Name":"notify"}""", "повторное свойство Name");
        ExpectRejected("null", "значение null вместо объекта");
        ExpectRejected("", "пустой текст JSON");

        Console.WriteLine("Все проверки пройдены");
    }

    private static void ExpectRejected(string json, string reason)
    {
        try
        {
            QueueSettings.Read(json);
        }
        catch (JsonException)
        {
            return;
        }

        Assert(false, $"Вход принят ({reason}). Ожидалось исключение JsonException.");
    }

    private static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ TASK-007: " + failureMessage);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
return JsonSerializer.Deserialize<QueueSettings>(json) ?? new QueueSettings();
</script>

<details>
<summary>Подсказка</summary>
<p>Проверь сеттер отдельно: после прямого присваивания <code>Name</code> при чтении уже должно возвращаться преобразованное значение. В <code>Read</code> передай строгие настройки вторым аргументом и проверь возвращённый объект.</p>
</details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- Предположи, что разработчик перенёс нормализацию имени очереди из сеттера `Name` в метод `Read`. Какое значение теперь вернёт `settings.Name` после прямого присваивания `settings.Name = "  NOTIFY  "`? Какая проверка отличит эту версию от исходной?
- В [проверках `Main`](#practice-program) найди два JSON-документа, на которых замена `JsonSerializerOptions.Strict` настройками по умолчанию изменит результат. Что обнаружит каждый из этих входов?

</section>

После зачёта открой [квиз урока №7]({{ '/courses/csharp-dotnet-9-11/quiz/' | relative_url }}?through=7).

Здесь `Deserialize` получает весь текст сразу. В [бонусном уроке №8]({{ '/courses/csharp-dotnet-9-11/lessons/008-pipereader-advance-to/' | relative_url }}) разберём, как сохранить часть сообщения, пока остальные байты ещё поступают.
