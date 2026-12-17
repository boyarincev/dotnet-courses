---
lesson_number: 10
lesson_date: '3 декабря 2026'
title: 'Чтение заголовка и JSON-тела из канала: ref struct в async-методе и DeserializeAsync'
summary: 'Разбираем заголовок между двумя await и передаём канал десериализатору с первого байта JSON.'
csharp_feature: 'C# 13 · ref struct в async-методах'
dotnet_feature: '.NET 10 · DeserializeAsync из PipeReader'
series: 'JSON и сегментированный ввод'
minutes: 30
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: full-program
---

## Зачем это нужно

Сетевой протокол может добавлять перед JSON служебные байты, например код формата или тип сообщения. Перед чтением JSON обработчику нужно разобрать заголовок и оставить тело доступным в том же канале.

С C# 13 для разбора уже полученных байтов можно использовать локальный `SequenceReader<byte>` прямо в асинхронном методе. В .NET 10 оставшуюся часть канала можно передать `JsonSerializer.DeserializeAsync` без промежуточного потока или строки. После урока ты сможешь разделить эти два этапа и проверить результат по заголовку и полям прочитанного объекта.

## 1. Как использовать SequenceReader между двумя await

В [уроке №8]({{ '/courses/csharp-dotnet-9-11/lessons/008-pipereader-advance-to/' | relative_url }}) `await input.ReadAsync()` давал буфер канала. В [уроке №9]({{ '/courses/csharp-dotnet-9-11/lessons/009-sequencereader-crlf/' | relative_url }}) `SequenceReader<byte>` проходил по такому буферу и хранил текущую позицию. Это `ref struct`. До C# 13 для его использования приходилось выносить этот участок разбора из `async`-метода, например в синхронный вспомогательный метод.

Компилятор C# 13 разрешает локальную переменную типа `ref struct` в `async`-методе, если её значение не требуется переносить через `await`. При приостановке метода значения, нужные для продолжения, пришлось бы сохранить в его асинхронном состоянии. Для `SequenceReader<byte>` такой перенос запрещён. Удобно ограничить его обычным блоком в фигурных скобках. [Правило C# 13 для локальных переменных в async-методах](https://learn.microsoft.com/en-us/dotnet/csharp/whats-new/csharp-13#ref-and-unsafe-in-iterators-and-async-methods)

В этом фрагменте `cursor` читает один байт из полученного буфера. `TryRead` записывает его в `marker` и сдвигает позицию. Если байтов нет, метод возвращает `false`. Число можно сохранить для дальнейшей работы. Курсор понадобится только внутри блока. [Сигнатура `TryRead(out T value)`](https://learn.microsoft.com/en-us/dotnet/api/system.buffers.sequencereader-1.tryread?view=net-10.0#definition)

~~~csharp
byte marker;
{
    var cursor = new SequenceReader<byte>(read.Buffer);
    if (!cursor.TryRead(out marker))
        throw new FormatException("В сообщении отсутствует код формата.");
    // cursor.Position теперь указывает на начало тела.
}
~~~

## 2. Где начинается и заканчивается JSON

В конце блока, пока доступен `cursor`, заверши своё чтение вызовом `input.AdvanceTo(cursor.Position)`. Перегрузка с одной позицией отмечает байты до неё как обработанные и просмотренные. Следующее чтение начнётся с этой позиции. Все нужные значения из прежнего буфера получи до вызова `AdvanceTo`, после него память буфера может быть использована повторно. [Сигнатура `AdvanceTo(SequencePosition consumed)`](<https://learn.microsoft.com/en-us/dotnet/api/system.io.pipelines.pipereader.advanceto?view=net-10.0#system-io-pipelines-pipereader-advanceto(system-sequenceposition)>) · [Срок жизни буфера PipeReader](https://learn.microsoft.com/en-us/dotnet/standard/io/pipelines#pipereader)

~~~csharp
public static ValueTask<TValue?> DeserializeAsync<TValue>(
    PipeReader utf8Json,
    JsonSerializerOptions? options = default,
    CancellationToken cancellationToken = default);
~~~

`TValue` задаёт тип результата. В `utf8Json` передай канал с телом в UTF-8. В уроке достаточно стандартных настроек `options` и токена отмены по умолчанию. Вызов читает **одно JSON-значение до конца канала**. Если писатель отправил число, но оставил канал открытым, операция может продолжать ждать данных. Если одно соединение передаёт несколько сообщений, сначала выдели тело одного сообщения по правилам протокола. [Перегрузка `DeserializeAsync<TValue>` для PipeReader](<https://learn.microsoft.com/en-us/dotnet/api/system.text.json.jsonserializer.deserializeasync?view=net-10.0#system-text-json-jsonserializer-deserializeasync-1(system-io-pipelines-pipereader-system-text-json-jsonserializeroptions-system-threading-cancellationtoken)>) · [Поддержка PipeReader в .NET 10](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-10/libraries#pipereader-support-for-json-serializer)

## Запусти пример

Формат сообщения в программе ниже состоит из однобайтового заголовка и JSON-числа. Во входе `N42` символ `N` означает числовое показание. В `ReadNumberAsync` проследи, какие байты остаются к моменту вызова `DeserializeAsync<int>`.

Для локального запуска нужен SDK .NET 10. У `net10.0` язык по умолчанию C# 14, он поддерживает показанную возможность C# 13. Обе возможности стабильны. [Версия C# по умолчанию](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults)

~~~sh
dotnet new console -f net10.0 -o PipeJson
cd PipeJson
~~~

Замени `Program.cs` программой ниже и выполни `dotnet run`.

~~~csharp
using System;
using System.Buffers;
using System.IO.Pipelines;
using System.Text.Json;
using System.Threading.Tasks;

public static class Program
{
    public static async Task Main()
    {
        var pipe = new Pipe();
        await pipe.Writer.WriteAsync("N42"u8.ToArray());
        await pipe.Writer.CompleteAsync();
        try
        {
            int value = await ReadNumberAsync(pipe.Reader);
            Console.WriteLine($"Показание: {value}");
        }
        finally
        {
            await pipe.Reader.CompleteAsync();
        }
    }

    private static async Task<int> ReadNumberAsync(PipeReader input)
    {
        ReadResult read = await input.ReadAsync();
        {
            var cursor = new SequenceReader<byte>(read.Buffer);
            if (!cursor.TryRead(out byte marker) || marker != (byte)'N')
            {
                input.AdvanceTo(read.Buffer.End);
                throw new FormatException("Ожидался код числового показания N.");
            }

            input.AdvanceTo(cursor.Position);
        }

        return await JsonSerializer.DeserializeAsync<int>(utf8Json: input);
    }
}
~~~
{: #snippet-full-program }

Ожидаемый вывод

~~~text
Показание: 42
~~~
{: #output-full-program }

`TryRead` забрал `N`, а `AdvanceTo` оставил десериализатору байты `42`. Если по ошибке передать `read.Buffer.End`, читатель получит пустое тело и десериализация завершится исключением `JsonException`. В примере и задании писатель заранее поместил в канал всё сообщение и завершил запись. Если заголовок ещё поступает частями, дождись его целиком, как в уроке №8.

## Напиши код сам · TASK-010 {#lesson-task}

Шлюз передаёт тип сообщения отдельной строкой перед показанием датчика. Например, из записи `Sample\r\n{"Sensor":"roof","Celsius":-4}` нужно получить тип `Sample` и показание датчика `roof`, −4 °C. Здесь `\r\n` обозначает два байта CRLF.

Реализуй `ReadMessageAsync` за 10–12 минут. К моменту вызова все байты уже в канале, пишущая сторона завершила работу. Если заголовок и разделитель на месте, за ними гарантированно идёт один корректный JSON-объект в UTF‑8 с полями `Sensor` и `Celsius`. Тип сообщения может быть любой длины и состоит из букв ASCII. Сохрани их регистр.

- В заготовке первое чтение уже выполнено. В том же асинхронном методе создай `SequenceReader<byte>` над полученным буфером `result.Buffer`. Найди первый CRLF и декодируй байты заголовка в строку. [Поиск многобайтового разделителя](<https://learn.microsoft.com/en-us/dotnet/api/system.buffers.sequencereader-1.tryreadto?view=net-10.0#system-buffers-sequencereader-1-tryreadto(system-buffers-readonlysequence((-0))@-system-readonlyspan((-0))-system-boolean)>) · [Декодирование `ReadOnlySequence<byte>`](https://learn.microsoft.com/en-us/dotnet/api/system.text.encodingextensions.getstring?view=net-10.0#definition)
- Если ввод пуст, заголовок пуст или CRLF отсутствует, заверши чтение, отметив весь буфер обработанным, и верни `null`.
- На успехе заверши первое чтение на границе тела. Закончи работу с `SequenceReader<byte>` до следующего `await`. Передай тот же `PipeReader` в `JsonSerializer.DeserializeAsync<Temperature>` и верни `TelemetryMessage` с типом из заголовка и показанием из JSON. За закрытие `PipeReader` отвечает вызывающий код. [`AdvanceTo` с одной позицией](<https://learn.microsoft.com/en-us/dotnet/api/system.io.pipelines.pipereader.advanceto?view=net-10.0#system-io-pipelines-pipereader-advanceto(system-sequenceposition)>)

В первой проверке граница сегментов проходит внутри слова `Sample`. В первом сегменте лежит `Sam`, во втором — `ple\r\n` и JSON. Метод должен вернуть тип `Sample` целиком. Для этого примера `ByteSegment.Join` из [урока №9]({{ '/courses/csharp-dotnet-9-11/lessons/009-sequencereader-crlf/' | relative_url }}#lesson-task) соединяет два сегмента в одну последовательность, а [`PipeReader.Create`](<https://learn.microsoft.com/en-us/dotnet/api/system.io.pipelines.pipereader.create?view=net-10.0#system-io-pipelines-pipereader-create(system-buffers-readonlysequence((system-byte)))>) открывает её для чтения.

`Assert` сравнивают результат и проверяют, сколько байтов осталось в канале. При ревью кода проверь, что поиск выполняется локальным `SequenceReader<byte>` внутри `ReadMessageAsync`, а десериализатор читает тело прямо из канала.

Открой заготовку и после правки нажми «Запустить текущий код». Для локальной проверки замени `Program.cs` проекта из примера этой программой и выполни `dotnet run`.

~~~csharp
using System;
using System.Buffers;
using System.IO.Pipelines;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

#nullable enable

public readonly record struct Temperature(string Sensor, int Celsius);
public sealed record TelemetryMessage(string Kind, Temperature Body);

public sealed class ByteSegment : ReadOnlySequenceSegment<byte>
{
    private ByteSegment(ReadOnlyMemory<byte> bytes) => Memory = bytes;

    public static ReadOnlySequence<byte> Join(ReadOnlyMemory<byte> first, ReadOnlyMemory<byte> second)
    {
        var start = new ByteSegment(first);
        var end = new ByteSegment(second) { RunningIndex = first.Length };
        start.Next = end;
        return new ReadOnlySequence<byte>(
            startSegment: start, startIndex: 0,
            endSegment: end, endIndex: second.Length);
    }
}

public static class Program
{
    // BEGIN TASK-010
    private static async Task<TelemetryMessage?> ReadMessageAsync(PipeReader input)
    {
        // Все байты уже доступны, writer завершён. Формат: тип из букв ASCII, CRLF, JSON.
        // Найди CRLF локальным SequenceReader<byte>. Прочитай заголовок целиком
        // с учётом регистра, даже если его буквы лежат в разных сегментах.
        // При пустом вводе, пустом заголовке или отсутствии CRLF отбрось весь буфер и верни null.
        // Заверши чтение вызовом AdvanceTo. На успехе тело должно остаться в канале.
        // Закончи работу с SequenceReader до await и вызови DeserializeAsync<Temperature>
        // на том же input. Верни Kind из заголовка и Body с именем датчика и градусами Цельсия.
        ReadResult result = await input.ReadAsync();
        throw new NotImplementedException();
    }
    // END TASK-010

    public static async Task Main()
    {
        var message = ByteSegment.Join(
            first: "Sam"u8.ToArray(),
            second: "ple\r\n{\"Sensor\":\"roof\",\"Celsius\":-4}"u8.ToArray());
        await CheckAsync(PipeReader.Create(message),
            new TelemetryMessage("Sample", new Temperature("roof", -4)), "заголовок из «Sam» и «ple»");
        await CheckAsync("T\r\n{\"Celsius\":0,\"Sensor\":\"пол\"}",
            new TelemetryMessage("T", new Temperature("пол", 0)), "тип из одной буквы");
        await CheckAsync("Sample\r \n{\"Sensor\":\"roof\",\"Celsius\":-4}", null, "между CR и LF стоит пробел");
        await CheckAsync("\r\n{}", null, "пустой заголовок");
        await CheckAsync("", null, "пустой канал");

        Console.WriteLine("Все проверки пройдены");
    }

    private static async Task CheckAsync(string wire, TelemetryMessage? expected, string scenario)
    {
        var pipe = new Pipe();
        await pipe.Writer.WriteAsync(Encoding.UTF8.GetBytes(wire));
        await pipe.Writer.CompleteAsync();
        await CheckAsync(pipe.Reader, expected, scenario);
    }

    private static async Task CheckAsync(PipeReader input, TelemetryMessage? expected, string scenario)
    {
        try
        {
            TelemetryMessage? actual = await ReadMessageAsync(input);
            if (expected is not null && actual is not null)
                Assert(actual.Kind == expected.Kind,
                    $"{scenario}. Ожидался тип «{expected.Kind}», получен «{actual.Kind}».");
            Assert(actual == expected,
                $"{scenario}. Ожидалось {expected?.ToString() ?? "null"}, " +
                $"получено {actual?.ToString() ?? "null"}.");

            ReadResult tail = await input.ReadAsync();
            long remaining = tail.Buffer.Length;
            input.AdvanceTo(tail.Buffer.End);
            Assert(remaining == 0, $"{scenario}. После разбора ожидалось 0 байтов, осталось {remaining}.");
        }
        finally
        {
            await input.CompleteAsync();
        }
    }

    private static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ TASK-010: " + failureMessage);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
input.AdvanceTo(result.Buffer.End);
return null;
</script>

<details>
<summary>Подсказка</summary>
<p>Отметь первый байт JSON и вспомни, где окажется <code>Position</code> после успешного поиска CRLF. Какой тип значения позволит использовать заголовок после освобождения буфера?</p>
</details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- Как в `ReadMessageAsync` сохранить тип сообщения после `AdvanceTo`? Почему опасно сохранить для этого срез прежнего буфера?
- В [примере `ReadNumberAsync`](#snippet-full-program) на входе `N42` байт `N` — заголовок. Какие байты получит `DeserializeAsync<int>`, если завершить первое чтение на `read.Buffer.Start`? Чем завершится десериализация?

</section>

После зачёта открой [квиз урока №10]({{ '/courses/csharp-dotnet-9-11/quiz/' | relative_url }}?through=10).

В [бонусном уроке №11]({{ '/courses/csharp-dotnet-9-11/lessons/011-utf8jsonreader-status/' | relative_url }}) прочитаем из готового JSON-тела одно свойство по имени и уровню вложенности.
