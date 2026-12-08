---
lesson_number: 6
lesson_date: '8 декабря 2026'
title: 'Чтение метки и номера заказа: ReadOnlySpan<char>'
summary: 'Находим поле в строке импорта, сравниваем его с меткой и передаём номер заказа дальше без копирования символов.'
topic_id: 'ALLOC-005'
dotnet_feature: '.NET 10 · ReadOnlySpan<char>'
series: 'Представления памяти'
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: paid-field
---

## Зачем это нужно

Импортёр получает строки из файла. Чтобы решить, обрабатывать ли запись `pAiD;ORD-42`, ему достаточно узнать, равен ли текст до первой точки с запятой метке `paid`. Регистр букв в метке по правилам файла может различаться. Создавать отдельную строку для четырёх символов здесь незачем. После сравнения импортёру нужен только ответ `true` или `false`.

Через `ReadOnlySpan<char>` можно выбрать участок исходной строки и сравнить его символы прямо на месте. В задании разберёшь другой формат, `order:ORD-42;paid`, и передашь номер заказа следующему методу без копирования символов.

## Как выделить и сравнить поле

Вызов `row.AsSpan()` даёт доступ для чтения к символам строки `row`. Сигнатура этой перегрузки — [`public static ReadOnlySpan<char> AsSpan(this string? text)`](<https://learn.microsoft.com/en-us/dotnet/api/system.memoryextensions.asspan?view=net-10.0#system-memoryextensions-asspan(system-string)>). В [прошлом уроке]({{ '/courses/memory/lessons/005-array-slices-span/' | relative_url }}#snippet-buffer-window) запись через `Span<int>` меняла массив. Здесь писать через срез нельзя. Если источником служит изменяемый массив `char[]`, его владелец всё ещё может изменить символы, и это будет видно через срез. В задании ты проверишь именно этот случай.

Можно ли использовать `ArraySegment<char>`? Для датчика из прошлого урока [`ArraySegment<int>`](https://learn.microsoft.com/en-us/dotnet/api/system.arraysegment-1?view=net-10.0#remarks) тоже подошёл бы. Сегмент задаёт участок массива без копирования элементов. Здесь исходные данные уже лежат в `string`. Чтобы передать их как `ArraySegment<char>`, пришлось бы скопировать символы в `char[]`. Параметр `ReadOnlySpan<char>` принимает и срез строки, и участок массива символов.

`ReadOnlySpan<char>` — [тип `ref struct`](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/ref-struct). Для нашего импортёра это означает, что срез можно передать следующему методу, а сохранить его в поле обычного класса компилятор не позволит. Сами символы при этом остаются в строке.

~~~text
строка         p  A  i  D  ;  O  R  D  -  4  2
индекс         0  1  2  3  4  5  6  7  8  9 10
поле статуса  [p  A  i  D]                      те же символы
~~~

[`text.IndexOf(';')`](<https://learn.microsoft.com/en-us/dotnet/api/system.memoryextensions.indexof?view=net-10.0#system-memoryextensions-indexof-1(system-readonlyspan((-0))-0)>) возвращает индекс первой точки с запятой относительно начала `text` или `-1`, если её нет. В примере это `4`. Диапазон `text[..4]` охватывает символы с индексами от 0 до 3. Порядок действий здесь важен. Для строки `row = "pAiD;ORD-42"` выражение `row[..4]` создаёт отдельную строку `"pAiD"`. В выражении `row.AsSpan()[..4]` диапазон выбирает четыре символа исходной строки без копирования. [Как диапазоны работают со строками и срезами](https://learn.microsoft.com/en-us/dotnet/csharp/tutorials/ranges-indexes#type-support-for-indices-and-ranges)

Чтобы сравнить **всё поле**, используй [`status.Equals("paid", StringComparison.OrdinalIgnoreCase)`](<https://learn.microsoft.com/en-us/dotnet/api/system.memoryextensions.equals?view=net-10.0#system-memoryextensions-equals(system-readonlyspan((system-char))-system-readonlyspan((system-char))-system-stringcomparison)>). Первый аргумент задаёт искомый текст, второй — порядковое сравнение без учёта регистра, подходящее для этой служебной метки. `pAiD` совпадёт, `paidLater` — нет. Когда по формату требуется только определённое **начало записи**, для этого есть [`StartsWith(ReadOnlySpan<char> value, StringComparison comparisonType)`](<https://learn.microsoft.com/en-us/dotnet/api/system.memoryextensions.startswith?view=net-10.0#system-memoryextensions-startswith(system-readonlyspan((system-char))-system-readonlyspan((system-char))-system-stringcomparison)>), например `text.StartsWith("order:", StringComparison.OrdinalIgnoreCase)`.

## Распознай статус платежа

В примере ниже только записи с разделителем могут содержать поле статуса. Предскажи результаты для всех трёх входов. Затем в браузерном редакторе попробуй заменить `Equals` на `StartsWith` в методе `IsPaid`. Для какой записи решение импортёра изменится?

~~~csharp
using System;

public static class Program
{
    public static void Main()
    {
        foreach (string row in new[] { "pAiD;ORD-42", "paidLater;ORD-17", "paid" })
            Console.WriteLine($"{row} -> {IsPaid(row.AsSpan())}");
    }

    static bool IsPaid(ReadOnlySpan<char> text)
    {
        int separator = text.IndexOf(';');
        if (separator < 0)
            return false;

        ReadOnlySpan<char> status = text[..separator];
        return status.Equals("paid", StringComparison.OrdinalIgnoreCase);
    }
}
~~~
{: #snippet-paid-field }

~~~text
pAiD;ORD-42 -> True
paidLater;ORD-17 -> False
paid -> False
~~~
{: #output-paid-field }

В первом случае совпали все четыре символа с учётом выбранного правила сравнения. Во втором у поля есть продолжение `Later`. В третьем до сравнения дело не дошло, потому что метод не нашёл разделитель.

Для локального запуска нужен SDK .NET 10. Создай проект и перейди в его каталог.

~~~bash
dotnet new console -n OrderTextLab -f net10.0
cd OrderTextLab
~~~

Помести пример в `Program.cs` и выполни `dotnet run`. Чтобы там же проверить задание, замени содержимое `Program.cs` заготовкой из следующего раздела и повтори `dotnet run`.

## Напиши код сам · ALLOC-TASK-006 {#lesson-task}

Реализуй `static ReadOnlySpan<char> ReadOrderId(ReadOnlySpan<char> record)`. Запись должна начинаться с префикса `order:` в любом регистре. Идентификатор — все символы между префиксом и первой точкой с запятой. Верни срез этих символов в исходной записи, сохранив их регистр и пробелы. Текст после разделителя может быть любым, в том числе пустым.

Например, из `ORDER:aB7;paid;12` должен получиться `aB7`. Если префикс неверный, разделитель отсутствует или идентификатор пуст, верни пустой срез.

~~~csharp
using System;

public static class Program
{
    // BEGIN ALLOC-TASK-006
    static ReadOnlySpan<char> ReadOrderId(ReadOnlySpan<char> record)
    {
        // Прими запись с префиксом "order:" в любом регистре (OrdinalIgnoreCase).
        // Верни исходные символы непустого ID до первой обязательной ';' без копирования.
        // При неверном префиксе, пустом ID или отсутствии ';' верни пустой срез.
        throw new NotImplementedException();
    }
    // END ALLOC-TASK-006

    public static void Main()
    {
        char[] buffer = "OrDeR:aB7;paid;12".ToCharArray();
        ReadOnlySpan<char> id = ReadOrderId(buffer);
        Assert(id.SequenceEqual("aB7"), $"Ожидался номер «aB7», получен «{id}».");
        buffer[6] = 'X';
        Assert(id.SequenceEqual("XB7"), $"После изменения буфера ожидалось «XB7», получено «{id}».");

        ReadOnlySpan<char> spaced = ReadOrderId("order: x ;");
        Assert(spaced.SequenceEqual(" x "), $"Ожидался номер с пробелами « x », получен «{spaced}».");
        foreach (string bad in new[] { "", "order:;paid", "order:abc", "xorder:A;", "orde:A;", "orderX:a;" })
        {
            ReadOnlySpan<char> absent = ReadOrderId(bad);
            Assert(absent.IsEmpty, $"Для «{bad}» ожидался пустой срез, получено «{absent}».");
        }
        Console.WriteLine("Все проверки пройдены");
    }

    private static void Assert(bool condition, string message)
    {
        if (!condition)
            throw new InvalidOperationException("❌ ALLOC-TASK-006: " + message);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
return record;
</script>

<details><summary>Необязательная подсказка</summary><p>Выпиши индексы для короткой записи <code>ORDER:A;</code>. Какая позиция должна войти в результат последней?</p></details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- В `ReadOrderId` регистр букв неважен для префикса `order:`. Почему перевод всей записи `ORDER:aB7;paid` в верхний регистр может испортить результат?
- Что доказывает проверка, которая меняет символ в исходном массиве уже после возврата из `ReadOrderId`? Прошла бы она, если бы метод вернул срез отдельной строки с тем же номером?

</section>

## Что запомнить

Сначала установи границы поля. Для целой метки сравни всё поле, для служебного префикса проверь только начало записи. Правило сравнения можно применить прямо к срезу, сохранив исходное написание номера заказа.

В [примере с `params ReadOnlySpan<int>`]({{ '/courses/csharp-dotnet-9-11/lessons/001-params-countby/' | relative_url }}#snippet-params-span) метод получает готовый диапазон чисел. Здесь тот же способ передачи данных позволяет следующему методу прочитать выбранные символы. В следующем уроке разберём, как прочитать из такого поля числовую сумму.

[Пройти квиз шестого урока]({{ '/courses/memory/quiz/' | relative_url }}?through=6).
