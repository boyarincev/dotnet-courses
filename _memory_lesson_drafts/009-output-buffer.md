---
lesson_number: 9
title: 'Запись номера заказа в готовый буфер: Span<char> и Try-паттерн'
summary: 'Выясняем, как в номер 56 попадают цифры предыдущего заказа. Пишем метод, который сообщает длину результата и оставляет буфер целым при нехватке места.'
topic_id: 'ALLOC-007'
dotnet_feature: '.NET 10 · Span<char> и TryFormat'
series: 'Представления памяти'
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: written-prefix
---

## Зачем это нужно

Сервис выгружает номера заказов по одному. Для записи цифр он использует один массив `char[]` на всю выгрузку. В одной из выгрузок ожидали номера `10427` и `56`, а в файле увидели `10427` и `56427`. Откуда взялись лишние три цифры?

Через `Span<char>` вызывающий код даёт методу место для записи в своём массиве. Места может оказаться и больше, и меньше, чем нужно. В обоих случаях помогает **Try-паттерн**. Метод возвращает `bool`, чтобы сообщить, поместился ли номер целиком, а при успехе через `out` передаёт количество записанных символов. По нему сервис определяет, какую часть массива отправить.

После урока ты сможешь написать такой метод и задать, что останется в буфере, если результат не поместится.

## Что записал второй вызов

В [уроке про датчик]({{ '/courses/memory/lessons/005-array-slices-span/' | relative_url }}) размер заполненного участка сообщал датчик. Здесь за запись отвечает наш код. Можно было бы [получить номер в виде строки через `value.ToString()`](<https://learn.microsoft.com/en-us/dotnet/api/system.int32.tostring?view=net-10.0#system-int32-tostring>). Если следующий метод сразу прочитает цифры из буфера, отдельная строка для передачи номера ему не нужна.

Метод [`int.TryFormat`](<https://learn.microsoft.com/en-us/dotnet/api/system.int32.tryformat?view=net-10.0#system-int32-tryformat(system-span((system-char))-system-int32@-system-readonlyspan((system-char))-system-iformatprovider)>) записывает представление числа прямо в буфер. Вот сигнатура перегрузки для `char`.

~~~csharp
public bool TryFormat(Span<char> destination, out int charsWritten,
    ReadOnlySpan<char> format = default, IFormatProvider? provider = default);
~~~

- `destination` задаёт доступный участок массива. Его `Length` показывает, сколько элементов `char` можно записать.
- `charsWritten` сообщает, сколько элементов `char` метод записал. В примере эту величину получит переменная `written`.
- `format` задаёт формат числа. Оставим его по умолчанию. Через `provider` передадим [`InvariantCulture`](https://learn.microsoft.com/en-us/dotnet/api/system.globalization.cultureinfo.invariantculture?view=net-10.0), чтобы форматирование не зависело от региональных настроек.

Для выгрузки важно, что [при нехватке места `TryFormat` возвращает `false`](https://learn.microsoft.com/en-us/dotnet/api/system.ispanformattable.tryformat?view=net-10.0). В этой ветке пропустим отправку номера. При успехе передадим записанные цифры методу `Send`. Он принимает `ReadOnlySpan<char>` и сразу читает полученные символы. Для вывода в консоль браузерного редактора он [создаёт из них строку](<https://learn.microsoft.com/en-us/dotnet/api/system.string.-ctor?view=net-10.0#system-string-ctor(system-readonlyspan((system-char)))>).

В `Main` для всех трёх заказов выделено пять ячеек. Номер `10427` занимает их все, `56` занимает две, а для `123456` понадобится шестая.

~~~csharp
using System;
using System.Globalization;

public static class Program
{
    public static void Main()
    {
        char[] buffer = new char[5];
        WriteNumber(10427, buffer);
        WriteNumber(56, buffer);
        WriteNumber(123456, buffer);
    }

    static void WriteNumber(int value, Span<char> destination)
    {
        if (!value.TryFormat(destination, out int written,
            provider: CultureInfo.InvariantCulture))
        {
            Console.WriteLine("Мало места");
            return;
        }

        // Отправляем только цифры текущего номера.
        Send(destination[..written]);
    }

    static void Send(ReadOnlySpan<char> number)
    {
        // Вместо отправки в файл покажем номер в консоли.
        Console.WriteLine(new string(number));
    }
}
~~~
{: #snippet-written-prefix }

~~~text
10427
56
Мало места
~~~
{: #output-written-prefix }

Теперь воспроизведи ошибку. В `WriteNumber` замени `Send(destination[..written])` на `Send(destination)`. Запусти программу и сравни вторую строку со схемой.

~~~text
Индекс в массиве       0   1   2   3   4
После записи 10427    [1] [0] [4] [2] [7]
После записи 56       [5] [6] [4] [2] [7]
                       +---+   +-------+
                         |         |
                       новое    осталось от 10427
~~~

При втором вызове `destination.Length` по-прежнему равна 5, а `written` равен 2. Если передать весь буфер, получатель прочитает `56427`. Верни `[..written]`. Выражение `destination[..written]` выбирает первые `written` элементов. В `Send` попадут только цифры `56`. [Срез `Span<char>` ссылается на те же две ячейки массива](https://learn.microsoft.com/en-us/dotnet/csharp/tutorials/ranges-indexes#type-support-for-indices-and-ranges). Символы копируются позже, при создании строки для консоли.

Для локального запуска понадобится SDK .NET 10 (C# 14, `net10.0`). Создай консольный проект и перейди в его каталог.

~~~bash
dotnet new console -n OutputBufferLab -f net10.0
cd OutputBufferLab
~~~

Сохрани пример или заготовку задания в `Program.cs`. Команда `dotnet run` соберёт проект и запустит программу.

## Напиши код сам · ALLOC-TASK-009 {#lesson-task}

Другой поставщик присылает код заказа с дефисами, например `ORD-10-42`. Получатель ожидает `ORD1042`. В буфере уже может лежать предыдущий код. Если новый код не поместится, сервис должен иметь возможность повторно отправить предыдущий. Даже частичная перезапись его испортит.

Реализуй `TryWriteOrderCode`. Метод читает исходный код через `ReadOnlySpan<char> source` и пишет результат с начала `Span<char> destination`. Вызывающий код гарантирует, что эти участки не пересекаются. Обойдись без промежуточной строки и второго буфера.

- Убери только символы `'-'`. Сохрани остальные символы в исходном порядке, включая пробелы и регистр букв.
- Если результат помещается, верни `true`. В `written` запиши число записанных элементов `char`. Остаток буфера оставь как был. Для `ORD-10-42` хватит ровно семи ячеек.
- Пустой ввод и ввод из одних дефисов дают успешный результат длиной ноль. Для него подходит и пустой буфер.
- При нехватке места верни `false`, присвой `written` ноль и **сохрани весь буфер без изменений**. Это дополнительное требование нашего сервиса. Само имя `Try...` такой гарантии не даёт.

~~~csharp
using System;

public static class Program
{
    // BEGIN ALLOC-TASK-009
    static bool TryWriteOrderCode(ReadOnlySpan<char> source, Span<char> destination, out int written)
    {
        // Удали только '-' из кода заказа. Остальные символы source по порядку
        // запиши с начала destination без промежуточной строки и второго буфера.
        // Участки не пересекаются. При успехе верни true и число записанных char
        // через written (для пустого результата 0). Остаток буфера не меняй.
        // Если места мало, верни false и written = 0. Весь буфер должен уцелеть.
        throw new NotImplementedException();
    }
    // END ALLOC-TASK-009

    public static void Main()
    {
        Check("ORD-10-42", ".......", true, 7, "ORD1042");
        Check("-a-- B-", "12345", true, 3, "a B45");
        Check("A-12", "XY", false, 0, "XY");
        Check("", "old", true, 0, "old");
        Check("---", "", true, 0, "");
        Check("7", "", false, 0, "");
        Check("Id9", "....", true, 3, "Id9.");
        Check("A–B", "...", true, 3, "A–B"); // Тире сохраняется.
        Console.WriteLine("Все проверки пройдены");
    }

    static void Check(string source, string before, bool expectedOk,
        int expectedWritten, string expectedBuffer)
    {
        char[] buffer = before.ToCharArray();
        bool ok = TryWriteOrderCode(source, buffer, out int written);
        string actual = new string(buffer);
        string input = $"Код «{source}», исходный буфер «{before}».";

        Assert(ok == expectedOk, $"{input} Ожидалось {expectedOk}, получено {ok}.");
        Assert(written == expectedWritten,
            $"{input} Ожидалось written = {expectedWritten}, получено {written}.");
        Assert(actual == expectedBuffer,
            $"{input} Ожидался буфер «{expectedBuffer}», получен «{actual}».");
    }

    static void Assert(bool condition, string message)
    {
        if (!condition)
            throw new InvalidOperationException("❌ ALLOC-TASK-009: " + message);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
written = source.Length;
return written <= destination.Length;
</script>

В `Check` последние три аргумента задают ожидаемый признак успеха, длину результата и **всё содержимое** массива после вызова. Так проверка обнаружит и испорченный предыдущий код, и случайную очистку ячеек за концом результата. Отдельно проверь в своём методе, что он пишет прямо в `destination`. По содержимому массива нельзя узнать, создавал ли метод временную строку.

<details><summary>Необязательная подсказка</summary><p>Сравни <code>A-1</code> и <code>A12</code> для буфера из двух ячеек. Что нужно узнать о коде до первой записи, чтобы не пришлось восстанавливать старое содержимое?</p></details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

Сервис хранит длину предыдущего кода в переменной `lastLength`. Что произойдёт с этой длиной, если передать в `TryWriteOrderCode` сразу `out lastLength` и места не хватит? Как обновлять длину, чтобы после отказа можно было повторить отправку?

</section>

## Что запомнить

`destination.Length` задаёт доступное место. После успешной записи передавай получателю только `destination[..written]`. При отказе следуй правилам конкретного метода. В нашем задании прежний код всё ещё можно отправить, если сохранить и его длину.

Если получатель сразу ищет код [в словаре по `ReadOnlySpan<char>`]({{ '/courses/csharp-dotnet-9-11/lessons/005-dictionary-alternate-lookup/' | relative_url }}#snippet-full-program), ему достаточно среза. Если код нужно хранить и после следующей записи, до перезаписи массива можно создать строку из среза вызовом `new string(destination[..written])`.

[Пройти квиз девятого урока]({{ page.url | split: '/lessons/' | first | append: '/quiz/' | relative_url }}?through={{ page.lesson_number }}).
