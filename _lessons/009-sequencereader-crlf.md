---
lesson_number: 9
lesson_date: '2 декабря 2026'
title: 'Поиск начала тела сообщения: SequenceReader'
summary: 'Находим разделитель заголовка прямо в сегментированном буфере, даже когда его байты лежат в разных сегментах.'
dotnet_feature: '.NET Core 3.0 · SequenceReader'
series: 'JSON и сегментированный ввод'
bonus: true
minutes: 30
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: full-program
---

**Бонусный урок.** В задании [урока №10]({{ '/courses/csharp-dotnet-9-11/lessons/010-pipereader-json-async/' | relative_url }}) нужно найти конец строки заголовка, чтобы передать десериализатору JSON-тело. Здесь ты научишься находить разделитель `\r\n`, даже когда `\r` оказался в конце одного сегмента буфера, а `\n` — в начале следующего. Если уже умеешь находить начало тела с помощью `SequenceReader<byte>`, этот бонус можно пропустить.

## Зачем это нужно

Текстовый протокол может отделять заголовок от тела последовательностью байтов. При чтении из сети эта последовательность иногда попадает на границу двух участков памяти. Разборщик должен увидеть разделитель целиком, чтобы найти первый байт тела.

`SequenceReader<byte>` ищет разделитель по всему буферу. В [задании](#lesson-task) ты вернёшь позицию сразу после него, а проверка прочитает с этой позиции тело сообщения.

## 1. Позиция в сегментированном буфере

В [уроке №8]({{ '/courses/csharp-dotnet-9-11/lessons/008-pipereader-advance-to/' | relative_url }}) `PipeReader` выдавал `ReadOnlySequence<byte>`. В ней байты могут лежать в нескольких сегментах, но при чтении они образуют одну последовательность. `SequenceReader<byte>` начинает разбор с начала этой последовательности. Его свойство `Position` содержит текущую позицию типа `SequencePosition`. Позиция относится к исходному буферу. Передав её в `buffer.Slice(position)`, можно получить остаток той же последовательности. [SequenceReader в .NET Core 3.0](https://learn.microsoft.com/en-us/dotnet/standard/io/buffers#sequencereadert) · [Свойство Position](https://learn.microsoft.com/en-us/dotnet/api/system.buffers.sequencereader-1.position?view=net-10.0#definition) · [Перегрузка Slice с одной позицией](<https://learn.microsoft.com/en-us/dotnet/api/system.buffers.readonlysequence-1.slice?view=net-10.0#system-buffers-readonlysequence-1-slice(system-sequenceposition)>)

В примере и заготовке `ByteSegment.Join` соединяет два переданных участка памяти в один буфер. `RunningIndex` у второго сегмента хранит число байтов перед ним. Поэтому границу между сегментами задаёт программа и тест может положить туда разделитель. [Создание последовательности из сегментов](https://learn.microsoft.com/en-us/dotnet/standard/io/buffers)

## 2. Поиск через TryReadTo

В примере разделитель состоит из одного байта, а в задании — из нескольких. Ниже две перегрузки `TryReadTo` с выходным параметром `ReadOnlySequence<T>`. [Разделитель из одного элемента](<https://learn.microsoft.com/en-us/dotnet/api/system.buffers.sequencereader-1.tryreadto?view=net-10.0#system-buffers-sequencereader-1-tryreadto(system-buffers-readonlysequence((-0))@-0-system-boolean)>) · [Разделитель из нескольких элементов](<https://learn.microsoft.com/en-us/dotnet/api/system.buffers.sequencereader-1.tryreadto?view=net-10.0#system-buffers-sequencereader-1-tryreadto(system-buffers-readonlysequence((-0))@-system-readonlyspan((-0))-system-boolean)>)

~~~csharp
public bool TryReadTo(out ReadOnlySequence<T> sequence, T delimiter, bool advancePastDelimiter = true);

public bool TryReadTo(
    out ReadOnlySequence<T> sequence,
    scoped ReadOnlySpan<T> delimiter,
    bool advancePastDelimiter = true);
~~~

Метод начинает поиск с текущей позиции. При совпадении `sequence` содержит байты до разделителя. С `advancePastDelimiter: true` `Position` оказывается сразу после разделителя. С `false` позиция указывает на его начало. Если совпадения нет, метод возвращает `false`. В реализации .NET 10 позиция при этом остаётся прежней. [Реализация поиска разделителя в .NET 10](https://github.com/dotnet/runtime/blob/v10.0.0/src/libraries/System.Memory/src/System/Buffers/SequenceReader.Search.cs#L412-L459)

Для упражнения нужен CRLF. Это два байта подряд, `\r` и `\n`. В C# суффикс `u8` даёт `ReadOnlySpan<byte>` с UTF‑8 байтами литерала. Поэтому `"\r\n"u8` можно передать как многобайтовый `delimiter`. В `TryReadTo` байты такого разделителя должны совпасть целиком и в заданном порядке, даже если граница сегментов проходит между ними. [Литералы UTF‑8](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/reference-types#utf-8-string-literals)

## Запусти пример

Программа разбирает запись `cpu|72` из двух сегментов. Первый содержит `cp`, второй — `u|72`. В `Main` `TryReadTo` ищет байт `|` и возвращает участок с меткой. По новой позиции `Slice` берёт остаток для значения. В строках вывода `ToArray()` даёт массивы для декодирования метки и значения.

Нажми «Запустить этот пример» под программой. Для локального запуска используй SDK .NET 10. Проект `net10.0` по умолчанию использует C# 14. [Версии C# по умолчанию](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults)

~~~sh
dotnet new console -f net10.0 -o SequenceHeader
cd SequenceHeader
~~~

Замени `Program.cs` программой ниже и выполни `dotnet run` в каталоге `SequenceHeader`.

~~~csharp
using System;
using System.Buffers;
using System.Text;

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
    public static void Main()
    {
        ReadOnlySequence<byte> buffer = ByteSegment.Join(
            first: "cp"u8.ToArray(), second: "u|72"u8.ToArray());
        var reader = new SequenceReader<byte>(buffer);

        if (!reader.TryReadTo(
                out ReadOnlySequence<byte> label,  // Байты метки перед разделителем.
                delimiter: (byte)'|',                // Ищем один байт.
                advancePastDelimiter: true))         // Остаток начнётся после «|».
        {
            throw new InvalidOperationException("Разделитель не найден.");
        }

        ReadOnlySequence<byte> value = buffer.Slice(reader.Position);
        Console.WriteLine($"Метка: {Encoding.UTF8.GetString(label.ToArray())}");
        Console.WriteLine($"Значение: {Encoding.UTF8.GetString(value.ToArray())}");
    }
}
~~~
{: #snippet-full-program }

Ожидаемый вывод

~~~text
Метка: cpu
Значение: 72
~~~
{: #output-full-program }

## Напиши код сам · TASK-009 {#lesson-task}

Реализуй `TryFindBody` примерно за 10–12 минут. Метод получает байты сообщения. Найди первый CRLF через многобайтовую перегрузку `TryReadTo` и верни позицию начала тела в исходном буфере.

- Если разделитель найден, верни `true` и позицию после обоих байтов. Разделитель может оказаться на границе сегментов. Если он завершает буфер, начало тела совпадает с `buffer.End`.
- Если целого CRLF нет, верни `false` и запиши `buffer.Start`. Это относится и к пустому вводу, и к одинокому `\r` в конце.
- Передай в `SequenceReader<byte>` весь исходный `ReadOnlySequence<byte>`. Для решения достаточно позиции. Преобразовывать буфер в массив или строку не требуется.

Проверки в `Main` вызывают твой метод на готовых данных. Например, из сегментов `"ID=42\r"` и `"\nhello"` после успешного поиска должен читаться остаток `"hello"`. Проверки также используют тело с повторным CRLF, пустое тело и отсутствие разделителя. `Assert` проверяют возвращаемый результат. Использование `TryReadTo` над исходным буфером сверяй при ревью решения.

Открой заготовку, внеси правки и нажми «Запустить текущий код». Для локального запуска скачай `Program.cs` из редактора, замени им файл в проекте `SequenceHeader` и выполни в нём `dotnet run`.

~~~csharp
using System;
using System.Buffers;
using System.Text;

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
    // BEGIN TASK-009
    private static bool TryFindBody(ReadOnlySequence<byte> buffer, out SequencePosition bodyStart)
    {
        // Найди первый CRLF (\r за которым следует \n) через SequenceReader<byte>.
        // На успехе верни true и позицию после обоих байтов в исходном buffer.
        // Разделитель может пересекать границу сегментов или завершать буфер.
        // Если целого CRLF нет, верни false и запиши в bodyStart buffer.Start.
        throw new NotImplementedException();
    }
    // END TASK-009

    public static void Main()
    {
        CheckFound(ByteSegment.Join(first: "ID=42\r"u8.ToArray(), second: "\nhello"u8.ToArray()),
            expectedBody: "hello", scenario: "CRLF на границе сегментов");
        CheckFound(ByteSegment.Join(first: "ID=8\r\nx"u8.ToArray(), second: "\r\ny"u8.ToArray()),
            expectedBody: "x\r\ny", scenario: "первый CRLF отделяет заголовок");
        CheckFound(ByteSegment.Join(first: "ID=9"u8.ToArray(), second: "\r\n"u8.ToArray()),
            expectedBody: "", scenario: "разделитель в конце буфера");
        CheckMissing(ByteSegment.Join(first: "ID=7\n"u8.ToArray(), second: "x\r"u8.ToArray()),
            scenario: "LF отдельно и CR в конце");
        CheckMissing(ReadOnlySequence<byte>.Empty, scenario: "пустой ввод");

        Console.WriteLine("Все проверки пройдены");
    }

    private static void CheckFound(ReadOnlySequence<byte> buffer, string expectedBody, string scenario)
    {
        bool found = TryFindBody(buffer, out SequencePosition position);
        string? body = found ? Encoding.UTF8.GetString(buffer.Slice(position).ToArray()) : null;
        Assert(found && body == expectedBody,
            $"Не найдена верная граница ({scenario}). " +
            $"Ожидалось тело «{expectedBody}», получено «{body ?? "(не найдено)"}».");
    }

    private static void CheckMissing(ReadOnlySequence<byte> buffer, string scenario)
    {
        bool found = TryFindBody(buffer, out SequencePosition position);
        Assert(!found && position.Equals(buffer.Start),
            $"Некорректный результат без разделителя ({scenario}). " +
            $"Ожидались false и позиция начала, получены {found} и " +
            $"{(position.Equals(buffer.Start) ? "начало" : "другая позиция")}.");
    }

    private static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ TASK-009: " + failureMessage);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
var reader = new SequenceReader<byte>(new ReadOnlySequence<byte>(buffer.First));
bool found = reader.TryReadTo(out ReadOnlySequence<byte> _, "\r\n"u8);
bodyStart = buffer.GetPosition(reader.Consumed);
return found;
</script>

<details>
<summary>Подсказка</summary>
<p>Проверь, какую позицию возвращает <code>Position</code> после успешного поиска с <code>advancePastDelimiter: true</code>. Тип выходного аргумента позволяет выбрать перегрузку, возвращающую <code>ReadOnlySequence&lt;byte&gt;</code>.</p>
</details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- Почему для `buffer.Slice(position)` в `CheckFound` нужна позиция из исходного буфера? Что изменится, если получить её из `SequenceReader<byte>` над отдельной копией байтов?

</section>

После зачёта открой [квиз урока №9]({{ '/courses/csharp-dotnet-9-11/quiz/' | relative_url }}?through=9).

В [уроке №10]({{ '/courses/csharp-dotnet-9-11/lessons/010-pipereader-json-async/' | relative_url }}) используем `SequenceReader<byte>` прямо в асинхронном методе и передадим тело сообщения десериализатору.
