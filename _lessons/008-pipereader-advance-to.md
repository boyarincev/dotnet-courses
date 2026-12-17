---
lesson_number: 8
lesson_date: '1 декабря 2026'
title: 'Чтение заголовка по частям: PipeReader и AdvanceTo'
summary: 'Сохраняем неполный заголовок между чтениями и сразу получаем тело, которое уже находится в буфере.'
dotnet_feature: '.NET Core 2.1 · PipeReader'
series: 'JSON и сегментированный ввод'
bonus: true
minutes: 45
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: full-program
---

**Бонусный урок · до 45 минут.** В [уроке №10]({{ '/courses/csharp-dotnet-9-11/lessons/010-pipereader-json-async/' | relative_url }}) ты прочитаешь заголовок из `PipeReader`, а затем передашь тот же канал десериализатору. Здесь разберёмся, как оставить в канале JSON-тело после чтения заголовка. Если уже умеешь это делать с помощью `AdvanceTo`, переходи к [уроку №9]({{ '/courses/csharp-dotnet-9-11/lessons/009-sequencereader-crlf/' | relative_url }}).

Дополнительное время отведено на две проверки. Сначала ты предскажешь и проверишь результат следующего чтения при неполном заголовке, затем повторишь проверку, когда в буфере есть и заголовок, и тело.

## Зачем это нужно

При чтении из сети или потока одно чтение может вернуть начало сообщения или сразу несколько его частей. Разборщик должен сохранить полученные байты, если данных пока недостаточно. Когда заголовок уже разобран, а тело сообщения лежит в том же буфере, можно сразу перейти к телу.

Метод `PipeReader.AdvanceTo` позволяет указать, какие байты сохранить и когда продолжить разбор. В [задании](#lesson-task) ты проверишь оба решения следующим чтением.

## 1. Что возвращает чтение

`System.IO.Pipelines` появился в .NET Core 2.1 как пакет. В примерах используем `Pipe` в памяти на .NET 10. У `Pipe` две стороны. `PipeWriter` публикует байты, а `PipeReader` отдаёт их разборщику. В упражнении порциями записи управляет сама программа, чтобы поведение можно было воспроизвести без сети. [История System.IO.Pipelines](https://devblogs.microsoft.com/dotnet/system-io-pipelines-high-performance-io-in-net/) · [Руководство Microsoft](https://learn.microsoft.com/en-us/dotnet/standard/io/pipelines)

`await reader.ReadAsync()` возвращает `ReadResult`. Его `Buffer` — это `ReadOnlySequence<byte>`, представление байтов в одном или нескольких участках памяти. Каждый такой участок называется сегментом. `Length` считает байты во всей последовательности. `GetPosition(offset)` находит позицию через `offset` байтов от её начала, переходя между сегментами при необходимости. Одна порция записи может быть частью сегмента. Границы сегментов зависят от того, как `Pipe` разместил байты в памяти. [Объявление `ReadOnlySequence<T>`](https://learn.microsoft.com/en-us/dotnet/api/system.buffers.readonlysequence-1?view=net-10.0#definition) · [Сигнатура `GetPosition(long offset)`](<https://learn.microsoft.com/en-us/dotnet/api/system.buffers.readonlysequence-1.getposition?view=net-10.0#system-buffers-readonlysequence-1-getposition(system-int64)>)

В [уроке №7]({{ '/courses/csharp-dotnet-9-11/lessons/007-json-settings-field-strict/' | relative_url }}) у десериализатора уже был весь текст JSON. Здесь разбираем этап, на котором байты сообщения ещё только поступают.

## 2. Зачем AdvanceTo нужны две позиции

Пусть заголовок заканчивается байтом перевода строки (`\n`). Пока пришли только `PI`. Ты проверил оба байта и убедился, что `\n` среди них нет. Первые две буквы ещё понадобятся, чтобы собрать заголовок целиком. Но если сразу запросить и снова получить только `PI`, цикл будет раз за разом искать `\n` в тех же двух байтах.

Как попросить канал **сохранить байты и подождать продолжения**? В конце каждого успешного чтения один раз вызови `AdvanceTo` с двумя позициями из текущего `Buffer`.

~~~csharp
public abstract void AdvanceTo(SequencePosition consumed, SequencePosition examined);
public abstract bool TryRead(out ReadResult result);
~~~

- **`consumed` задаёт начало следующего буфера.** Байты до этой позиции тебе больше не нужны. Канал может освободить занятую ими память.
- **`examined` показывает, до какой позиции ты проверил данные.** Канал сравнивает её с концом доступных данных. Если за `examined` есть хотя бы один байт, следующее чтение сразу вернёт все байты начиная с `consumed`. Если ты проверил всё, каналу нужно дождаться новых данных или завершения записи. [Параметры AdvanceTo](<https://learn.microsoft.com/en-us/dotnet/api/system.io.pipelines.pipereader.advanceto?view=net-10.0#system-io-pipelines-pipereader-advanceto(system-sequenceposition-system-sequenceposition)>)

После `AdvanceTo` есть два способа запросить следующий буфер.

- `await reader.ReadAsync()` получает результат сразу, если он готов. Иначе `await` приостанавливает выполнение метода до поступления новых байтов или завершения записи. Поток в это время может выполнять другую работу. [ReadAsync](https://learn.microsoft.com/en-us/dotnet/api/system.io.pipelines.pipereader.readasync?view=net-10.0#definition) · [Оператор await](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/await)
- `reader.TryRead(out var result)` возвращает `true` и записывает результат в `result`, если он уже доступен. Иначе сразу возвращает `false`. После `false` вызывать `AdvanceTo` не нужно. [TryRead](https://learn.microsoft.com/en-us/dotnet/api/system.io.pipelines.pipereader.tryread?view=net-10.0#definition)

Сравни три варианта для одного и того же буфера `PI`. Во всех трёх `consumed` стоит перед `P`. Запись продолжается, новых байтов пока нет. Последние два столбца показывают, что произойдёт при выборе одного из двух способов чтения.

| Позиция `examined` | `await reader.ReadAsync()` | `TryRead` |
| --- | --- | --- |
| Перед `P` | Сразу получим `PI` | `true`, буфер `PI` |
| Между `P` и `I` | Сразу получим `PI` | `true`, буфер `PI` |
| После `I` | Метод приостановится | `false` |

Во второй строке осталось проверить только `I`, но в буфере снова будут **обе буквы**. Начало буфера по-прежнему задаёт `consumed`.

В нашем примере мы уже проверили оба байта. Поэтому ставим `examined` после `I` и вызываем `await reader.ReadAsync()`. Что получим, когда выполнение метода продолжится? Рассмотрим два случая без ошибок и отмены чтения.

- **Пришло продолжение `NG\nok`.** Следующий буфер содержит `PING\nok`. В нём есть и прежние `PI`, и новые байты. Теперь можно разобрать заголовок целиком и поставить обе позиции сразу после `\n`. Тогда следующее чтение сразу вернёт тело `ok` — за `examined` остались два байта.
- **Запись завершилась без новых байтов.** Читатель снова получит `PI`, на этот раз с `IsCompleted == true`. Теперь известно, что продолжения уже не будет и заголовок остался неполным.

После `AdvanceTo` обращайся к байтам через буфер нового чтения. Память предыдущего буфера уже может использоваться повторно. [Чтение из PipeReader и срок жизни буфера](https://learn.microsoft.com/en-us/dotnet/standard/io/pipelines#pipereader)

## Запусти пример

В программе ниже `pipe.Writer` публикует три байта. Первый байт `7` — код команды. `Main` забирает только его и через `TryRead` получает два оставшихся байта. Пишущая сторона всё это время открыта.

Нажми «Запустить этот пример» под программой. Для локального запуска используй SDK .NET 10. Для `net10.0` версия языка по умолчанию — C# 14. [Версии C# по умолчанию](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults)

~~~sh
dotnet new console -f net10.0 -o PipeHeader
cd PipeHeader
~~~

Замени содержимое `Program.cs` программой ниже и выполни `dotnet run` в каталоге `PipeHeader`.

~~~csharp
using System;
using System.Buffers;
using System.IO.Pipelines;
using System.Threading.Tasks;

public static class Program
{
    public static async Task Main()
    {
        var pipe = new Pipe();
        try
        {
            await pipe.Writer.WriteAsync(new byte[] { 7, 80, 90 });
            ReadResult first = await pipe.Reader.ReadAsync();
            Console.WriteLine($"Команда: {first.Buffer.FirstSpan[0]}");

            SequencePosition afterCommand = first.Buffer.GetPosition(offset: 1);
            pipe.Reader.AdvanceTo(
                consumed: afterCommand,   // Код команды обработан.
                examined: afterCommand);  // Остальные байты ещё предстоит разобрать.

            if (pipe.Reader.TryRead(out ReadResult next))
            {
                Console.WriteLine($"Тело: {string.Join(", ", next.Buffer.ToArray())}");
                pipe.Reader.AdvanceTo(next.Buffer.End);
            }
        }
        finally
        {
            await pipe.Writer.CompleteAsync();
            await pipe.Reader.CompleteAsync();
        }
    }
}
~~~
{: #snippet-full-program }

Ожидаемый вывод

~~~text
Команда: 7
Тело: 80, 90
~~~
{: #output-full-program }

В [программе](#snippet-full-program) `WriteAsync` публикует переданные байты, а `ToArray()` копирует тело в массив только для печати. Вызов `AdvanceTo(next.Buffer.End)` после печати отмечает всё тело прочитанным и просмотренным. [Документация WriteAsync](https://learn.microsoft.com/en-us/dotnet/api/system.io.pipelines.pipewriter.writeasync?view=net-10.0#definition) · [Перегрузка AdvanceTo с одной позицией](<https://learn.microsoft.com/en-us/dotnet/api/system.io.pipelines.pipereader.advanceto?view=net-10.0#system-io-pipelines-pipereader-advanceto(system-sequenceposition)>)

Попробуй изменить только аргумент `examined` в первом вызове `AdvanceTo`. Укажи `examined: first.Buffer.End` и запусти текущий код. Строка «Тело: 80, 90» исчезнет. Оба байта остались в канале, но ты отметил их как просмотренные. Поэтому `TryRead` вернул `false` и программа пропустила вывод тела.

## Напиши код сам · TASK-008 {#lesson-task}

Исправь обработку заголовка длиной `headerLength` байтов. В исходной стратегии `AdvanceTo(buffer.End, buffer.End)` конец текущего буфера передаётся по обеим позициям. Заранее прикинь, что получится, если доступна только часть заголовка.

Реализуй `AdvanceHeader`. Вызывающий код уже получил `buffer` из `reader`. Длина заголовка всегда положительна.

- Если заголовок пришёл целиком, убери его байты из буфера и верни `true`. Если за ним уже есть тело, следующее чтение должно сразу вернуть его целиком.
- Если байтов на заголовок не хватает, сохрани все полученные байты и верни `false`. При открытом writer следующий `TryRead` должен вернуть `false` до поступления новых данных. Для пустого буфера метод тоже возвращает `false`.
- Заверши текущее чтение одним вызовом `AdvanceTo`. Позиции выбирай по длине полученной последовательности. Здесь задача только управляет буфером. Код, вызвавший метод, отвечает за завершение обеих сторон `Pipe`.

На локальном запуске замени `Program.cs` проекта `PipeHeader` заготовкой ниже и выполни `dotnet run`. В браузере открой заготовку и нажми «Запустить текущий код» после правки.

~~~csharp
using System;
using System.Buffers;
using System.IO.Pipelines;
using System.Linq;
using System.Threading.Tasks;

public static class Program
{
    // BEGIN TASK-008
    private static bool AdvanceHeader(PipeReader reader, ReadOnlySequence<byte> buffer, int headerLength)
    {
        // buffer получен из текущего чтения, headerLength — положительное число байтов.
        // Замени AdvanceTo(buffer.End, buffer.End) подходящими позициями.
        // Если buffer содержит headerLength байтов заголовка, освободи заголовок,
        // оставь тело доступным для немедленного чтения и верни true.
        // Если заголовок неполный, сохрани буфер, дождись новых байтов
        // при следующем чтении и верни false. Пустой буфер тоже даёт false.
        // В любой ветке заверши текущее чтение одним вызовом AdvanceTo.
        throw new NotImplementedException();
    }
    // END TASK-008

    public static async Task Main()
    {
        var pipe = new Pipe();
        try
        {
            const int headerLength = 3;
            await pipe.Writer.WriteAsync(new byte[] { 10 });
            ReadResult first = await pipe.Reader.ReadAsync();
            bool acceptedPartial = AdvanceHeader(pipe.Reader, first.Buffer, headerLength);
            bool readableWithoutWrite = pipe.Reader.TryRead(out _);
            Assert(!acceptedPartial && !readableWithoutWrite,
                $"Неполный заголовок должен ждать продолжения. " +
                $"Метод вернул {acceptedPartial}, TryRead вернул {readableWithoutWrite}.");

            await pipe.Writer.WriteAsync(new byte[] { 20, 30, 40, 50 });
            ReadResult second = await pipe.Reader.ReadAsync();
            byte[] arrived = second.Buffer.ToArray();
            Assert(arrived.SequenceEqual(new byte[] { 10, 20, 30, 40, 50 }),
                $"Первый байт заголовка потерян или данные изменены. " +
                $"Ожидалось [10, 20, 30, 40, 50], получено [{string.Join(", ", arrived)}].");

            bool acceptedHeader = AdvanceHeader(pipe.Reader, second.Buffer, headerLength);
            bool readableBody = pipe.Reader.TryRead(out ReadResult body);
            byte[] remaining = readableBody ? body.Buffer.ToArray() : Array.Empty<byte>();
            if (readableBody)
                pipe.Reader.AdvanceTo(body.Buffer.End);

            Assert(acceptedHeader && readableBody && remaining.SequenceEqual(new byte[] { 40, 50 }),
                $"Тело должно читаться сразу после заголовка. Ожидалось [40, 50], " +
                $"получено [{string.Join(", ", remaining)}]. " +
                $"Метод вернул {acceptedHeader}, TryRead вернул {readableBody}.");

            await pipe.Writer.WriteAsync(new byte[] { 60, 70 });
            ReadResult exact = await pipe.Reader.ReadAsync();
            bool acceptedExact = AdvanceHeader(pipe.Reader, exact.Buffer, headerLength: 2);
            Assert(acceptedExact && !pipe.Reader.TryRead(out _),
                $"Два байта должны считаться полным двухбайтовым заголовком без тела. " +
                $"Метод вернул {acceptedExact}.");
        }
        finally
        {
            await pipe.Writer.CompleteAsync();
            await pipe.Reader.CompleteAsync();
        }

        var empty = new Pipe();
        await empty.Writer.CompleteAsync();
        try
        {
            ReadResult result = await empty.Reader.ReadAsync();
            bool acceptedEmpty = AdvanceHeader(empty.Reader, result.Buffer, headerLength: 3);
            bool readAgain = empty.Reader.TryRead(out ReadResult end);
            bool emptyAndCompleted = readAgain && end.IsCompleted && end.Buffer.IsEmpty;
            if (readAgain)
                empty.Reader.AdvanceTo(end.Buffer.End);

            Assert(!acceptedEmpty && emptyAndCompleted,
                $"Пустое чтение нужно завершить и вернуть false. " +
                $"Метод вернул {acceptedEmpty}, завершённый пустой результат получен: {emptyAndCompleted}.");
        }
        finally
        {
            await empty.Reader.CompleteAsync();
        }

        Console.WriteLine("Все проверки пройдены");
    }

    private static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ TASK-008: " + failureMessage);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
bool headerReady = buffer.Length >= headerLength;
reader.AdvanceTo(buffer.End, buffer.End);
return headerReady;
</script>

<details>
<summary>Подсказка</summary>
<p>Для каждой ветки отдельно отметь на бумаге две границы. Какие байты больше не нужны читателю? До какого байта разборщик уже проверил наличие заголовка?</p>
</details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- При первом вызове `AdvanceHeader` в [задании](#practice-program) доступен только байт `10`. Почему `TryRead` пока возвращает `false`, но следующее чтение после второй записи всё же включает этот байт?
- Во втором вызове `AdvanceHeader` в буфере уже есть и заголовок, и тело. Что вернёт `TryRead`, если `consumed` оставить сразу после заголовка, а `examined` перенести в конец буфера? Пишущая сторона открыта, новых байтов нет.

</section>

После зачёта открой [квиз урока №8]({{ '/courses/csharp-dotnet-9-11/quiz/' | relative_url }}?through=8).

В [бонусном уроке №9]({{ '/courses/csharp-dotnet-9-11/lessons/009-sequencereader-crlf/' | relative_url }}) найдём границу заголовка в полученном `ReadOnlySequence<byte>`, даже если разделитель лежит на стыке сегментов.

В [уроке №10]({{ '/courses/csharp-dotnet-9-11/lessons/010-pipereader-json-async/' | relative_url }}) выберем позицию для `AdvanceTo`, с которой десериализатор начнёт читать JSON-тело.
