---
lesson_number: 8
lesson_date: '9 декабря 2026'
title: 'Подсчёт медленных запросов: сравнение аллокаций в BenchmarkDotNet'
summary: 'Переписываем счётчик медленных запросов и измеряем, сколько байтов экономит изменение на строку журнала.'
topic_id: 'ALLOC-R01'
dotnet_feature: '.NET 10 · BenchmarkDotNet'
series: 'Закрепление'
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: empty-fields
allocation_lab:
  result: 'Количество медленных запросов совпало с ожидаемым. Запусти замер своего метода или разбери готовый отчёт для контрольного решения.'
  measure: measure-batch
  report: reference-report
---

## Зачем это нужно

Сервис собирает статистику по журналу запросов. Одна строка содержит маршрут и длительность в миллисекундах, например `GET /orders|125`. Сводке нужно только количество запросов, длившихся **не меньше** заданного порога. Исходный обработчик вызывает `Split` для каждой строки. Для записи из примера он получает массив и две строки, хотя после сравнения с порогом оба поля ему больше не нужны.

Твоя задача — сократить временные выделения памяти при разборе. Сначала придётся убедиться, что сводка учитывает те же запросы, включая пограничные случаи. Затем запустишь оба варианта на одинаковом журнале и по столбцу `Allocated` определишь, сколько байтов удалось сэкономить в расчёте на одну входную строку.

## Какие записи попадут в сводку

Контракт журнала прост. Разделитель `|` должен встретиться ровно один раз, а с обеих сторон должны быть данные. Маршрут берём как есть. Для длительности берём правила [`int.TryParse` с заданными стилем и культурой](<https://learn.microsoft.com/en-us/dotnet/api/system.int32.tryparse?view=net-10.0#system-int32-tryparse(system-string-system-globalization-numberstyles-system-iformatprovider-system-int32@)>): `NumberStyles.None` и `CultureInfo.InvariantCulture`. При пороге 100 запись `GET /a|100` уже входит в счётчик. Строки с неверным форматом пропускаем.

Вот исходный способ проверки. В примере один параметр `Split` меняет судьбу повреждённой записи. Даст ли `GET /a||125` вклад в сводку при каждом из двух вызовов?

~~~csharp
using System;
using System.Globalization;

public static class Program
{
    public static void Main()
    {
        const string row = "GET /a||125";
        Console.WriteLine(CountsAsSlow(row, 100, StringSplitOptions.None));
        Console.WriteLine(CountsAsSlow(row, 100, StringSplitOptions.RemoveEmptyEntries));
    }

    static bool CountsAsSlow(string row, int thresholdMs, StringSplitOptions options)
    {
        string[] fields = row.Split('|', options);
        return fields.Length == 2 && fields[0].Length > 0
            && int.TryParse(fields[1], NumberStyles.None, CultureInfo.InvariantCulture, out int ms)
            && ms >= thresholdMs;
    }
}
~~~
{: #snippet-empty-fields }

~~~text
False
True
~~~
{: #output-empty-fields }

Между соседними разделителями есть пустое поле. [`RemoveEmptyEntries`](https://learn.microsoft.com/en-us/dotnet/api/system.stringsplitoptions?view=net-10.0#system-stringsplitoptions-removeemptyentries) убирает его до проверки длины массива. Повреждённая запись тогда выглядит как корректная пара. В исходном обработчике стенда выбран `StringSplitOptions.None`. Число читаем с [`NumberStyles.None`](https://learn.microsoft.com/en-us/dotnet/api/system.globalization.numberstyles?view=net-10.0#system-globalization-numberstyles-none), поэтому знак, пробелы и разделители групп в поле длительности недопустимы.

~~~text
"GET /b|100"      -> ["GET /b", "100"]      -> +1 к счётчику
"GET /b||100"     -> ["GET /b", "", "100"]  -> +0
                       массив и строки        результат для сводки
~~~

В браузере нажми «Запустить этот пример». Для локального запуска с SDK .NET 10 создай консольный проект и перейди в его каталог.

~~~bash
dotnet new console -n SlowRequestsLab -f net10.0
cd SlowRequestsLab
~~~

Помести пример или заготовку задания в `Program.cs` и выполни `dotnet run`.

## Напиши код сам · ALLOC-TASK-008 {#lesson-task}

Переработай счётчик медленных запросов. Метод `CountSlow(string[] rows, int thresholdMs)` получает пакет строк журнала и порог в миллисекундах. Выбери, какие промежуточные объекты можно убрать. Результат для каждой записи должен совпадать с результатом исходной версии.

В записи `route|ms` ровно два поля. Маршрут должен содержать хотя бы один символ. Пробел в маршруте считается символом. Длительность — неотрицательное значение `int` по правилам `NumberStyles.None` и `CultureInfo.InvariantCulture`. Например, поле `"005"` означает 5 мс, а `"+5"` и `"5 "` недопустимы. Массив и его элементы отличны от `null`. Порог неотрицательный.

Верни число корректных записей с длительностью **не меньше порога**. Считай каждое вхождение, даже если строка повторяется. Пропускай ошибочные записи и продолжай подсчёт. Для пакета `["/in|49", "/in|50", "/out|+70", "/in|50"]` при пороге 50 ожидается **2**.

~~~csharp
using System;
using System.Globalization;

public static class Program
{
    // BEGIN ALLOC-TASK-008
    public static int CountSlow(string[] rows, int thresholdMs)
    {
        // Уменьши выделение памяти при подсчёте строк route|ms.
        // В записи ровно два поля, длина маршрута больше нуля. Пробелы сохраняются.
        // Длительность в миллисекундах читается как int с NumberStyles.None и InvariantCulture.
        // Пропускай ошибочные записи. Сосчитай все вхождения с длительностью >= thresholdMs.
        throw new NotImplementedException();
    }
    // END ALLOC-TASK-008

    public static void Main()
    {
        Check([], 50, 0, "Пустой пакет");
        Check(["/in|49", "/in|50", "/out|+70", "/in|50", "/out|81"],
            50, 3, "Пакет с повтором, записью на границе и ошибкой в середине");

        Check([" |000"], 0, 1, "Маршрут из пробела и нулевая длительность");
        Check(["/api|2147483647"], int.MaxValue, 1, "Максимальная длительность");

        foreach (string row in new[]
        {
            "", "200", "|200", "/api|", "/api||200", "/api|200|",
            "/api|+200", "/api|-0", "/api| 200", "/api|200 ", "/api|2.5", "/api|2147483648"
        })
        {
            Check([row], 0, 0, $"Ошибочная запись «{row}» при нулевом пороге");
        }

        Console.WriteLine("Все проверки пройдены");
    }

    private static void Check(string[] rows, int thresholdMs, int expected, string scenario)
    {
        int actual = CountSlow(rows, thresholdMs);
        Assert(actual == expected, $"{scenario}. Ожидалось {expected}, получено {actual}.");
    }

    private static void Assert(bool condition, string message)
    {
        if (!condition)
            throw new InvalidOperationException("❌ ALLOC-TASK-008: " + message);
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
int slow = 0;
foreach (string row in rows)
{
    string[] fields = row.Split('|', StringSplitOptions.RemoveEmptyEntries);
    if (fields.Length == 2 && int.TryParse(fields[1], out int ms) && ms >= thresholdMs)
        slow++;
}
return slow;
</script>

Если все `Assert` прошли, счётчик вернул ожидаемые результаты на тестовых данных. Чтобы узнать, сколько памяти выделяет твой метод, [сравни обе версии](#measure-batch) на одинаковых данных. Если сейчас нет возможности запустить BenchmarkDotNet, [разбери готовый отчёт](#reference-report) для контрольного решения.

<details><summary>Необязательная подсказка</summary><p>Посмотри на запись <code>/in|005</code>. Что счётчику нужно знать о первом поле? На какой срок ему нужны символы второго поля?</p></details>

## Измерь стоимость одного пакета {#measure-batch}

[Скачай готовый проект BenchmarkDotNet]({{ '/assets/labs/alloc-r01.zip' | relative_url }}). Распакуй его в отдельный каталог. В `CandidateParser.cs` перенеси **свой метод `CountSlow`** из браузерного задания, заменив заготовку. В терминале открой каталог с `AllocR01.csproj`. Проект рассчитан на .NET 10, версия BenchmarkDotNet закреплена.

Сначала запусти проверку. При первом запуске SDK восстановит NuGet-пакет.

~~~bash
dotnet run -c Release -- --check
~~~

`--check` запускает оба обработчика и сверяет их с ожидаемыми результатами. При пороге 100 в каждом блоке из восьми строк подходят две, а пакет из 800 строк содержит сто таких блоков. Ты увидишь две строки.

~~~text
Rows: 8, slow: 2
Rows: 800, slow: 200
~~~

После успешной проверки запусти замер.

~~~bash
dotnet run -c Release -- --filter "*" --job Short --inProcess
~~~

`--filter "*"` выбирает оба метода, `--job Short` задаёт короткий прогон, а `--inProcess` выполняет измерения в процессе стенда. В `ViaSplit` остаётся исходный разбор через `Split`, а `Candidate` вызывает твою реализацию. Одна операция в таблице BenchmarkDotNet — обработка **всего массива из `RowCount` строк**. Строки создаются заранее в [`GlobalSetup`](https://benchmarkdotnet.org/articles/features/setup-and-cleanup.html#sample-introsetupcleanupglobal), поэтому их подготовка в операцию не входит. [`MemoryDiagnoser`](https://benchmarkdotnet.org/articles/configs/diagnosers.html) добавляет показатель `Allocated` — сколько байтов управляемой памяти в среднем выделено за операцию.

Для одного и того же `RowCount` вычти `Allocated` своего метода из `Allocated` исходного. Приведи оба значения к байтам (в отчёте `1 KB = 1024 B`) и раздели разницу на число входных строк. В знаменатель входят и повреждённые записи: метод получил и проверил каждую из них. Сравни результат для 8 и 800 строк.

## Разбор контрольного замера {#reference-report}

Один прогон на Windows 11 x64, .NET 10.0.15, RyuJIT, SDK 11.0.100 и BenchmarkDotNet 0.15.8. Код собран с оптимизациями. В режиме `Short` с `--inProcess` было три итерации прогрева и три итерации измерения. Контрольный вариант проверял поля непосредственно в исходной строке. Обе реализации дали 2 и 200 медленных запросов при соответствующих размерах пакета.

| Строк в пакете | `ViaSplit`, Б/пакет | `Candidate`, Б/пакет |
| ---: | ---: | ---: |
| 8 | 904 | — |
| 800 | 90 400 | — |

Посчитай экономию на входную строку для каждой строки таблицы. Как изменился бы твой вывод, если бы ты сравнил только байты на пакет?

<details markdown="1">
<summary>Сверить расчёт</summary>

На восьми строках исходный метод выделил `904 / 8 = 113` байт на строку. На восьмистах получилось `90 400 / 800 = 113`. Прочерк у `Candidate` означает, что при точности этой таблицы выделений на пакет не видно. Экономия в этом прогоне — около **113 байт на входную строку**. Когда строк стало в сто раз больше, во столько же раз выросла и суммарная экономия за пакет.

</details>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- Оба обработчика вернули одно и то же количество для большого журнала. Как на маленьком входе проверить две ошибки, которые могли компенсировать друг друга: пропущенный запрос ровно на пороге и ошибочно принятая повреждённая запись?
- Размер пакета вырос в сто раз. Какие числа в отчёте покажут, что расход исходного метода на одну строку остался примерно таким же?

</section>

## Что запомнить

Сохрани два результата своей проверки: какие записи учитывает метод и сколько байтов выделяет на одну строку журнала при заданной нагрузке. Первый помогает проверить корректность следующей версии, второй даёт точку отсчёта для следующего замера. К настройке измерений можно вернуться в [уроке про `MemoryDiagnoser`]({{ '/courses/memory/lessons/002-benchmarkdotnet-memory-diagnoser/' | relative_url }}). [Прошлый урок про сумму заказа]({{ '/courses/memory/lessons/007-parse-order-amount/' | relative_url }}#lesson-task) показывает, как отдельно задать допустимый формат числового поля.

В [задании про сводку по HTTP-маршрутам]({{ '/courses/csharp-dotnet-9-11/lessons/006-http-route-counts/' | relative_url }}#lesson-task) по журналу нужно посчитать обращения к каждому маршруту. Такой вариант меняет требования к первому полю: понадобится различать имена маршрутов.

[Пройти квиз восьмого урока]({{ '/courses/memory/quiz/' | relative_url }}?through=8).
