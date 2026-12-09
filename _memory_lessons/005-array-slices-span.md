---
lesson_number: 5
lesson_date: '4 декабря 2026'
title: 'Обработка заполненной части буфера: Span<T> и срезы массива'
summary: 'Выбираем участок массива, меняем его на месте и проверяем, какие изменения видит владелец буфера.'
topic_id: 'ALLOC-004'
dotnet_feature: '.NET 10 · Span<T>'
series: 'Представления памяти'
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: buffer-window
---

## Зачем это нужно

Программа один раз выделяет массив и при каждом опросе передаёт датчику один и тот же участок. Датчик пишет с начала участка и сообщает, сколько показаний записал. Если в прошлый раз он записал четыре числа, а сейчас только три, в четвёртой ячейке останется старое показание.

Перед следующим опросом программе нужно ограничить слишком высокие показания текущей партии и передать исправленные числа дальше. Зная, сколько чисел записал датчик, обработчик может взять срез `Span<int>` нужной длины и исправить эти числа прямо в массиве. В задании ты выберешь границы среза и проверишь, что запись через него меняет исходный массив.

## Один диапазон, два результата

Пусть в массиве `buffer` лежат пять чисел, а `Span<int> whole = buffer;` даёт доступ ко всему массиву. Нужны три средних. В C# диапазон `1..4` включает индекс 1 и заканчивается перед индексом 4. Что получится при выборе диапазона, зависит от типа слева от квадратных скобок. [Диапазоны для массивов и срезов](https://learn.microsoft.com/en-us/dotnet/csharp/tutorials/ranges-indexes#type-support-for-indices-and-ranges)

| Выражение | Что получает обработчик | Куда попадёт запись по индексу 0 |
| --- | --- | --- |
| `int[] copy = buffer[1..4]` | Новый массив с тремя скопированными числами | В `copy[0]` |
| `Span<int> view = whole[1..4]` | Доступ к трём ячейкам исходного массива | В `buffer[1]` |

Тот же `view` можно получить прямо от массива вызовом `buffer.AsSpan(start: 1, length: 3)`. У [перегрузки для массива](<https://learn.microsoft.com/en-us/dotnet/api/system.memoryextensions.asspan?view=net-10.0#system-memoryextensions-asspan-1(-0()-system-int32-system-int32)>) сигнатура `public static Span<T> AsSpan<T>(this T[]? array, int start, int length)`. Массив передаётся слева от точки. `start` — индекс первого элемента, `length` — **число элементов**. Создание такого среза не копирует элементы массива.

У самого среза есть метод [`public Span<T> Slice(int start, int length)`](<https://learn.microsoft.com/en-us/dotnet/api/system.span-1.slice?view=net-10.0#system-span-1-slice(system-int32-system-int32)>). Здесь `start` отсчитывается от начала **текущего среза**. У `view` из таблицы выражения `view.Slice(start: 1, length: 2)` и `view[1..3]` выбирают одни и те же две ячейки исходного массива.

~~~text
индекс в buffer       0     1     2     3     4
buffer              [900] [12]  [17]  [21]  [800]
индекс в view               0     1     2
индекс в view[1..3]               0     1

copy                [12]  [17]  [21]   отдельный массив
~~~

## Проверь, куда попадёт запись

В примере обработчик дважды исправляет второе из трёх показаний. Сначала он записывает `0` в копию. Затем находит то же показание через вложенный срез и записывает `18`. Предскажи, какие два числа останутся после обеих записей.

Для локального запуска создай проект с SDK .NET 10. У проекта `net10.0` [язык по умолчанию — C# 14](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults).

~~~bash
dotnet new console -n SensorBufferLab -f net10.0
cd SensorBufferLab
~~~

Вставь пример в `Program.cs` и выполни `dotnet run` из каталога проекта. В браузере нажми «Запустить этот пример».

~~~csharp
using System;

public static class Program
{
    public static void Main()
    {
        int[] buffer = [900, 12, 17, 21, 800];
        int[] copy = buffer[1..4];
        Span<int> view = buffer.AsSpan(start: 1, length: 3);

        copy[1] = 0;
        // Пропускаем первое показание в view. В tail попадут два последних.
        Span<int> tail = view.Slice(start: 1, length: 2);
        tail[0] = 18;

        Console.WriteLine($"copy[1] = {copy[1]}");
        Console.WriteLine($"buffer[2] = {buffer[2]}");
    }
}
~~~
{: #snippet-buffer-window }

~~~text
copy[1] = 0
buffer[2] = 18
~~~
{: #output-buffer-window }

У `copy[1]` своя ячейка. А `tail[0]`, `view[1]` и `buffer[2]` — три способа обратиться к одной ячейке. Это пригодится в задании, где место для одной партии показаний само находится внутри большего массива.

## Что даёт Span по сравнению с ArraySegment {#span-or-arraysegment}

Для буфера датчика подойдут оба типа. В выражении `var part = new ArraySegment<int>(buffer, offset: 1, count: 3)` аргумент `offset` задаёт начальный индекс, а `count` — число элементов. И `part[0]`, и `view[0]` из примера выше обозначают `buffer[1]`. Оба представления позволяют менять эту ячейку без копирования элементов. [Как устроен `ArraySegment<T>`](https://learn.microsoft.com/en-us/dotnet/api/system.arraysegment-1?view=net-10.0#remarks)

Разница проявится, если для разовой калибровки понадобится тот же обработчик. При обычном опросе программа передаёт ему участок массива, куда датчик записал показания. Для калибровки вызывающий метод может выделить временный буфер у себя в стеке (`Span<int> sample = stackalloc int[4];`) и заполнить его четырьмя контрольными значениями. Обработчик с параметром `Span<int>` примет и участок массива, и `sample`. Параметру `ArraySegment<int>` нужен массив, поэтому передать ему этот стековый буфер напрямую нельзя. [Стековый буфер и `Span<T>`](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/stackalloc)

## Напиши код сам · ALLOC-TASK-005 {#lesson-task}

Реализуй `static Span<int> PrepareReadings(Span<int> slot, int written, int ceiling)`. `slot` — участок массива, который программа при каждом опросе отдаёт датчику для записи. Датчик уже записал `written` новых показаний в начало `slot`. Гарантируется `0 <= written <= slot.Length`.

Выбери срез с новыми показаниями. Внутри него замени каждое число больше `ceiling` на `ceiling` и верни этот срез. До следующего опроса вызывающий код поработает с этой партией через возвращённый срез. Если он изменит показание через срез, изменение должно быть видно в исходном массиве. Остальные ячейки должны сохранить свои значения.

Например, для участка `[84, -3, 92, 130]`, трёх записанных показаний и верхней границы `80` вернутся `[80, -3, 80]`. В самом участке останутся `[80, -3, 80, 130]`. Последнее число тоже выше границы, но оно относится к прошлому опросу.

Открой заготовку и допиши метод. Для запуска в терминале скачай её как `Program.cs` и выполни `dotnet run` из каталога `SensorBufferLab`.

~~~csharp
using System;

public static class Program
{
    // BEGIN ALLOC-TASK-005
    static Span<int> PrepareReadings(Span<int> slot, int written, int ceiling)
    {
        // В slot первые written ячеек заняты новыми показаниями (0 <= written <= slot.Length).
        // В этих ячейках замени значения выше ceiling на ceiling. Сохрани остальной буфер.
        // Верни срез новых показаний, через который можно изменять те же ячейки массива.
        throw new NotImplementedException();
    }
    // END ALLOC-TASK-005

    public static void Main()
    {
        int[] buffer = [700, 84, -3, 92, 130, 800];
        // Участок датчика лежит между двумя соседними участками буфера.
        Span<int> slot = buffer.AsSpan(start: 1, length: 4);
        Span<int> ready = PrepareReadings(slot, written: 3, ceiling: 80);
        Assert(ready.Length == 3,
            $"В срезе ожидались 3 новых показания, получено {ready.Length}.");
        Assert(ready[0] == 80 && ready[1] == -3 && ready[2] == 80,
            $"Ожидался срез [80, -3, 80], получен [{ready[0]}, {ready[1]}, {ready[2]}].");
        Assert(buffer is [700, 80, -3, 80, 130, 800],
            $"Ожидался буфер [700, 80, -3, 80, 130, 800], получен [{string.Join(", ", buffer)}].");

        ready[1] = 45;
        Assert(buffer[2] == 45,
            $"После записи через срез ожидалось buffer[2] = 45, получено {buffer[2]}.");

        int[] old = [99];
        Span<int> empty = PrepareReadings(old, written: 0, ceiling: 10);
        Assert(empty.IsEmpty && old[0] == 99,
            $"Без новых данных ожидались длина 0 и старое число 99, получены {empty.Length} и {old[0]}.");

        int[] full = [7, 11];
        Span<int> all = PrepareReadings(full, written: 2, ceiling: 9);
        Assert(all.Length == 2 && full is [7, 9] && all[0] == 7 && all[1] == 9,
            $"Для полного участка ожидались длина 2 и [7, 9], получены длина {all.Length} и буфер [{string.Join(", ", full)}].");

        Console.WriteLine("Все проверки пройдены");
    }

    private static void Assert(bool condition, string message)
    {
        if (!condition)
            throw new InvalidOperationException("❌ ALLOC-TASK-005: " + message);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
return slot;
</script>

<details><summary>Необязательная подсказка</summary><p>Сначала определи, к какой партии относится индекс 0 в <code>slot</code>. Длина среза может быть нулевой, даже когда в массиве есть старые показания.</p></details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- В `Main` проверяются и значения сразу после вызова, и запись `ready[1] = 45`. Какой дефект могла бы пропустить проверка одних только значений?
- После первого опроса у обработчика остался срез длиной 3 со значениями `[10, 20, 30]`. При втором опросе датчик записал в начало того же участка два числа, `40` и `50`. Какие три числа видны через прежний срез сразу после записи? Какие из них относятся ко второму опросу?

</section>

## Что запомнить

Если следующему этапу нужны те же ячейки буфера, передай срез заполненной части. Если понадобится сохранить показания и после следующего опроса, до перезаписи буфера можно [скопировать текущую партию в отдельный массив с помощью `ready.ToArray()`](https://learn.microsoft.com/en-us/dotnet/api/system.span-1.toarray?view=net-10.0#definition). В [уроке о черновике заказа]({{ '/courses/memory/lessons/004-order-draft-value-reference-types/' | relative_url }}) независимость копии проверяли изменением черновика. Тот же приём здесь проверяет требование общей памяти.

В [примере с `Sum` из курса C#]({{ '/courses/csharp-dotnet-9-11/lessons/001-params-countby/' | relative_url }}#snippet-params-span) обработчику достаточно читать числа из среза. В [следующем уроке курса памяти]({{ '/courses/memory/lessons/006-readonlyspan-text-fields/' | relative_url }}) возьмём срез строки и сравним текст поля с меткой без копирования символов.

После практики открой [квиз пятого урока]({{ '/courses/memory/quiz/' | relative_url }}?through=5).
