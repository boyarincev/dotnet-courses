---
lesson_number: 12
title: 'Обработка нескольких JSON-записей в файле: AllowMultipleValues и continue с меткой'
summary: 'Читаем JSON-объекты по очереди. По служебной записи прекращаем разбор текущего файла и переходим к следующему.'
csharp_feature: 'C# 15 · continue с меткой'
dotnet_feature: '.NET 9 · JsonReaderOptions.AllowMultipleValues'
series: 'JSON и сегментированный ввод'
minutes: 30
code_framework: net11.0
browser_runtime: '11'
browser_start_snippet: full-program
---

## Зачем это нужно

Сервис может дописывать в файл по одному JSON-объекту на каждое событие. В одном файле тогда окажется несколько самостоятельных значений. С настройкой `AllowMultipleValues` один `Utf8JsonReader` прочитает их по очереди, даже если объект занимает несколько строк.

При пакетной обработке часто есть два цикла. Внешний перебирает файлы, внутренний — записи. Если одна запись даёт повод пропустить остаток файла, `continue` с меткой позволяет из внутреннего цикла сразу перейти к следующему файлу. Это особенно важно, когда после внутреннего цикла стоит код, который должен выполняться только для полностью обработанных файлов.

## 1. Где заканчивается одно значение и начинается следующее

В [уроке №11]({{ '/courses/csharp-dotnet-9-11/lessons/011-utf8jsonreader-status/' | relative_url }}) мы двигались по токенам внутри одного объекта. Теперь сравни два входа.

~~~text
[{"id":1}, {"id":2}]
{"id":1} {"id":2}
~~~

В первой строке одно значение верхнего уровня — массив. Его можно читать с обычными настройками. Во второй строке два самостоятельных объекта. По умолчанию первый объект прочитается, а при попытке прочесть начало второго `Read()` выбросит `JsonException`.

С .NET 9 можно разрешить несколько значений верхнего уровня, разделённых пробельными символами. Подойдут и пробел, и перевод строки. Для этого установи `AllowMultipleValues = true` и передай настройки в конструктор вместе с байтами UTF-8. [Чтение нескольких JSON-документов](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/use-utf8jsonreader#read-multiple-json-documents)

~~~csharp
// Свойство JsonReaderOptions
public bool AllowMultipleValues { get; set; }

// Конструктор и метод Utf8JsonReader
public Utf8JsonReader(ReadOnlySpan<byte> jsonData, JsonReaderOptions options = default);
public bool Read();
~~~

`jsonData` содержит весь файл, `options` задаёт правила чтения. При `AllowMultipleValues = true` можно прочитать любое число значений. Если вход пуст или до конца остались только пробельные символы, `Read()` вернёт `false`. [AllowMultipleValues](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.jsonreaderoptions.allowmultiplevalues?view=net-9.0#definition) · [Конструктор для байтов UTF-8](<https://learn.microsoft.com/en-us/dotnet/api/system.text.json.utf8jsonreader.-ctor?view=net-11.0#system-text-json-utf8jsonreader-ctor(system-readonlyspan((system-byte))-system-text-json-jsonreaderoptions)>) · [Read](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.utf8jsonreader.read?view=net-11.0#definition)

**Один успешный вызов `Read()` по-прежнему читает один токен.** Для числа `120` этого достаточно. Для `{"id":1}` первый вызов приведёт только к `StartObject`. К следующему объекту можно перейти, когда текущий прочитан до `EndObject`.

## 2. Как перейти к следующей итерации внешнего цикла

Начиная с C# 15 в `continue` можно указать метку внешнего цикла. Например, если внешний цикл начинается с `products: foreach (...)`, то из вложенного цикла можно выполнить `continue products;`. Метка должна стоять непосредственно перед тем циклом, к следующей итерации которого нужно перейти. [Синтаксис continue с меткой](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/jump-statements#the-continue-statement)

## Запусти пример

В примере ниже для каждого товара заданы цены поставщиков в порядке приоритета. Каждая цена — отдельное JSON-число в рублях. Ноль означает, что у поставщика нет предложения. Нужно вывести первую доступную цену, а если все цены нулевые — «нет цены».

Попробуй предсказать, что программа выведет для первого товара с ценами `0 120 90`. В `Main` обрати внимание на два разных `continue` и на строку после `while`.

Для запуска всей программы нужен SDK .NET 11. В проекте `net11.0` по умолчанию используется C# 15. Обе возможности доступны в стабильном выпуске. [Версия языка для .NET 11](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults) · [Возможности C# 15](https://learn.microsoft.com/en-us/dotnet/csharp/whats-new/csharp-15#labeled-break-and-continue)

~~~sh
dotnet new console -f net11.0 -o JsonBatches
cd JsonBatches
~~~

Замени `Program.cs` программой ниже и выполни `dotnet run`. Суффикс `u8` задаёт байты UTF-8, а `ToArray()` копирует их в массив для одного товара. Метод `GetInt32()` возвращает текущее число как `int`. [Сигнатура GetInt32](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.utf8jsonreader.getint32?view=net-11.0#definition)

~~~csharp
using System;
using System.Text.Json;

public static class Program
{
    public static void Main()
    {
        byte[][] offers =
        [
            "0 120 90"u8.ToArray(),
            "0 0"u8.ToArray(),
            "70 60"u8.ToArray()
        ];
        var options = new JsonReaderOptions { AllowMultipleValues = true };

        products:
        foreach (byte[] prices in offers)
        {
            var reader = new Utf8JsonReader(jsonData: prices, options: options);
            while (reader.Read())
            {
                int price = reader.GetInt32();
                if (price == 0)
                    continue;

                Console.WriteLine(price);
                continue products;
            }

            Console.WriteLine("нет цены");
        }
    }
}
~~~
{: #snippet-full-program }

Ожидаемый вывод

~~~text
120
нет цены
70
~~~
{: #output-full-program }

На нуле обычный `continue` возвращает управление к условию `while`. Читатель переходит к числу `120`. После вывода цены `continue products;` начинает следующую итерацию `foreach`. Поэтому программа пропускает и цену `90`, и вывод «нет цены» для первого товара.

Если заменить `continue products;` на `break;`, программа выйдет из `while` и напечатает «нет цены» сразу после `120`. Если после внутреннего цикла больше нет действий, для перехода к следующему товару достаточно `break;`. [Как работает break](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/jump-statements#the-break-statement)

## Напиши код сам · TASK-012 {#lesson-task}

За 10–12 минут реализуй `Summarize`. Сервис выгружает события в файлы. Запись `{"kind":"data"}` — одно событие. Запись `{"kind":"stop"}` означает, что выгрузку прервали. События до маркера учитывай в общем результате. Остаток файла разбирать нельзя. Следующий файл обрабатывай с начала.

Каждый элемент `byte[][] files` — содержимое одного файла в UTF-8. До первого маркера или до конца файла идут корректные JSON-объекты, разделённые пробельными символами. После маркера могут идти произвольные байты.

В каждом объекте на верхнем уровне ровно одно поле `kind` со значением `data` или `stop`. Вложенные поля `kind` игнорируй. Глубина объектов укладывается в стандартный предел в 64 уровня, оба счётчика помещаются в `int`. [JsonReaderOptions.MaxDepth](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.jsonreaderoptions.maxdepth?view=net-11.0#definition)

Верни пару чисел.

- `Records` — общее число событий `data`. В каждом файле учитывай все события до первого `stop`, а если маркера нет — все события файла.
- `CompletedFiles` — сколько файлов прочитано до конца без `stop`. Пустой файл и файл из одних пробельных символов считаются завершёнными. Если файлов нет, оба числа равны нулю.

Например, первый файл содержит `data stop data`, второй — `data data`. Получится `(3, 1)` — одно событие из первого файла и два из второго. Полностью обработан только второй файл.

В своём методе настрой `AllowMultipleValues` и используй `continue` с меткой внешнего цикла при встрече `stop`. Вызовы конструктора и `Read()` показаны в примере выше. Проверки сравнивают оба счётчика. При разборе кода отдельно проверь, что переход к следующему файлу выполнен через метку.

**Как прочитать одну запись.** В заготовке уже есть метод `static bool IsStopRecord(ref Utf8JsonReader reader)`. Вызывай его, когда `Read()` остановился на `StartObject`. Метод читает объект целиком и возвращает `true` для маркера. Благодаря `ref` твой читатель после вызова стоит на `EndObject`. Следующий `Read()` перейдёт к началу следующей записи, если она есть. [JsonDocument.ParseValue](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.jsondocument.parsevalue?view=net-11.0#definition)

Для локальной проверки замени `Program.cs` этой заготовкой, допиши метод и выполни `dotnet run`.

~~~csharp
using System;
using System.Text.Json;

public static class Program
{
    // BEGIN TASK-012
    private static (int Records, int CompletedFiles) Summarize(byte[][] files)
    {
        // Каждый файл содержит JSON-объекты в UTF-8 или пуст. В корне записи
        // одно поле kind (data или stop). Вложенные поля kind на результат не влияют.
        // Через Utf8JsonReader с AllowMultipleValues прочитай записи по порядку.
        // На StartObject вызови IsStopRecord(ref reader). Он прочитает весь объект.
        // Считай записи data до первого stop в каждом файле. Учитывай события из всех файлов.
        // На stop перейди к следующему файлу через continue с меткой.
        // Хвост после stop может быть повреждён. Не читай его.
        // Верни число записей data и число файлов без stop, включая пустые файлы.
        throw new NotImplementedException();
    }
    // END TASK-012

    public static void Main()
    {
        Check([
            """{"kind":"data"} {"kind":"stop"} {"kind":"data"}"""u8.ToArray(),
            """{"kind":"data"} {"kind":"data"}"""u8.ToArray()
        ], (3, 1), "маркер в середине первого файла");

        Check([
            """{"kind":"stop"} !"""u8.ToArray(),
            """{"kind":"data"}"""u8.ToArray()
        ], (1, 1), "повреждённые данные сразу после маркера");

        Check([
            """{"kind":"data","meta":{"kind":"stop"}}"""u8.ToArray(),
            """
            {"kind":"data"}
            {"kind":"stop"}
            """u8.ToArray()
        ], (2, 1), "вложенное свойство и маркер в конце файла");

        Check([[], " \r\n\t"u8.ToArray()], (0, 2), "пустой файл и файл из пробельных символов");
        Check([], (0, 0), "нет файлов");

        Console.WriteLine("Все проверки пройдены");
    }

    private static bool IsStopRecord(ref Utf8JsonReader reader)
    {
        using var record = JsonDocument.ParseValue(ref reader);
        return record.RootElement.GetProperty("kind").ValueEquals("stop");
    }

    private static void Check(byte[][] files, (int Records, int CompletedFiles) expected, string scenario)
    {
        var actual = Summarize(files);
        Assert(actual == expected,
            $"{scenario}. Ожидалось (Records, CompletedFiles) = {expected}, получено {actual}.");
    }

    private static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ TASK-012: " + failureMessage);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
int records = 0;
foreach (byte[] file in files)
{
    var reader = new Utf8JsonReader(file);
    if (reader.Read() && !IsStopRecord(ref reader))
        records++;
}
return (records, files.Length);
</script>

<details>
<summary>Подсказка</summary>
<p>В каком месте кода ты уже знаешь, что прочитал весь файл до конца? Проверь, попадёт ли туда программа, если маркер встретился в самом начале файла.</p>
</details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- Представь, что в `Summarize` вместо `continue` с меткой ты написал обычный `continue`. Какие записи программа прочитает в первом файле из первой проверки? Предскажи оба счётчика и проверь прогноз запуском.

</section>

После зачёта открой [квиз урока №12]({{ page.url | split: '/lessons/' | first | append: '/quiz/' | relative_url }}?through={{ page.lesson_number }}).
