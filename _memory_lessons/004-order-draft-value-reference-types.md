---
lesson_number: 4
lesson_date: '2 декабря 2026'
title: 'Черновик заказа: значимые и ссылочные типы'
summary: 'Разбираем, какие данные разделяют исходный заказ и его копия, и создаём независимо редактируемый черновик.'
topic_id: 'ALLOC-001E'
csharp_feature: 'C# 14 · значимые и ссылочные типы'
series: 'Модель памяти и измерения'
code_framework: net10.0
browser_runtime: '10'
browser_start_snippet: order-draft
---

## Зачем это нужно

Оператор меняет сумму и позиции заказа в черновике. До подтверждения исходный заказ должен сохранить свои данные. Если черновик создать простым присваиванием переменной класса, обе переменные получат доступ к одному заказу. При присваивании структуры сумма копируется, но поле со списком позиций всё ещё может вести к общему списку. Научишься определять, какие правки затронут оригинал, и создавать черновик, который можно редактировать независимо.

В [первом уроке]({{ '/courses/memory/lessons/001-allocations-copies-retention/' | relative_url }}) копия `Order` сохраняла ссылку на строку с номером заказа. Здесь вместо одной строки у заказа есть изменяемый список кодов товаров. Добавление позиции позволяет увидеть, когда общий объект имеет значение для работы программы.

## Что копирует присваивание

Переменная ссылочного типа `OrderClass` содержит ссылку на объект. Когда присваиваем её другой переменной, копируется эта ссылка. Если через вторую переменную поменять поле `Amount`, то первая прочитает новое значение из того же объекта. [Значимые и ссылочные типы в C#](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-specification/types#81-general)

Переменная значимого типа `Order` содержит значение структуры. При присваивании копируются оба поля. У каждой копии теперь своё значение `Amount`. Поле `ItemIds` хранит ссылку на `List<string>`, поэтому после копирования оба поля указывают на один список. Вызов `Add` меняет этот список. Присваивание другого списка полю `ItemIds` поменяло бы только ссылку в той копии, которой присваиваем. [Копирование структуры со ссылочным полем](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/builtin-types/value-types)

## Сравни изменения заказа

В примере у обоих заказов есть сумма и одна позиция. Программа присваивает каждый заказ переменной черновика, меняет сумму и добавляет позицию через черновик. Затем выводит обе суммы и список позиций исходного заказа. Сопоставь две строки вывода. В какой из них сумма осталась прежней и почему в обеих стало по две позиции?

Для запуска в терминале создай проект под `net10.0` с SDK .NET 10. Для этого TFM по умолчанию используется C# 14. [Версия языка по умолчанию](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-versioning#defaults)

~~~bash
dotnet new console -n OrderDraftLab -f net10.0
cd OrderDraftLab
~~~

Вставь пример в `Program.cs` и выполни `dotnet run` из каталога `OrderDraftLab`. В браузере нажми «Запустить этот пример».

~~~csharp
using System;
using System.Collections.Generic;

internal sealed class OrderClass
{
    public decimal Amount;
    public List<string> ItemIds;

    public OrderClass(decimal amount, List<string> itemIds)
    {
        Amount = amount;
        ItemIds = itemIds;
    }
}

internal struct Order
{
    public decimal Amount;
    public List<string> ItemIds;

    public Order(decimal amount, List<string> itemIds)
    {
        Amount = amount;
        ItemIds = itemIds;
    }
}

public static class Program
{
    public static void Main()
    {
        var originalClass = new OrderClass(amount: 150m, itemIds: ["SKU-1"]);
        OrderClass draftClass = originalClass;
        draftClass.Amount = 120m;
        draftClass.ItemIds.Add("SKU-2");

        var originalStruct = new Order(amount: 150m, itemIds: ["SKU-1"]);
        Order draftStruct = originalStruct;
        draftStruct.Amount = 120m;
        draftStruct.ItemIds.Add("SKU-2");

        Console.WriteLine(FormattableString.Invariant(
            $"class: original amount = {originalClass.Amount}, draft amount = {draftClass.Amount}, original IDs = [{string.Join(", ", originalClass.ItemIds)}]"));
        Console.WriteLine(FormattableString.Invariant(
            $"struct: original amount = {originalStruct.Amount}, draft amount = {draftStruct.Amount}, original IDs = [{string.Join(", ", originalStruct.ItemIds)}]"));
    }
}
~~~
{: #snippet-order-draft }

~~~text
class: original amount = 120, draft amount = 120, original IDs = [SKU-1, SKU-2]
struct: original amount = 150, draft amount = 120, original IDs = [SKU-1, SKU-2]
~~~
{: #output-order-draft }

После правок у двух переменных `OrderClass` по-прежнему один объект заказа. У двух переменных `Order` отдельные значения суммы и две ссылки на один список.

~~~text
Класс
оригинал --+
черновик --+--> объект OrderClass [новая сумма | ItemIds] --> список из 2 позиций

Структура
оригинал [исходная сумма | ItemIds] --+
черновик [новая сумма    | ItemIds] --+--> список из 2 позиций
~~~

Если сохранить исходное значение `Order` в элементе массива или в поле объекта класса, место для полей структуры будет частью массива или содержащего объекта. Список по-прежнему достижим через поле `ItemIds`. Схема показывает, что получится, если оба места заполнить из одного исходного заказа. [Семантика полей и элементов массива](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-specification/variables#92-variable-categories) · [Семантика значимых типов](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-specification/structs#1682-value-semantics)

~~~text
orders  --> объект Order[]   [0]    [Amount | ItemIds] --+
request --> объект OrderForm  Order [Amount | ItemIds] --+--> общий List<string>
~~~
{: #order-storage }

## Напиши код сам · ALLOC-TASK-004 {#lesson-task}

Реализуй `static Order CreateDraft(Order original)`. `original.ItemIds` всегда содержит список, в том числе пустой. Верни заказ с исходной суммой и отдельным изменяемым списком. Сохрани все коды товаров в исходном порядке. Один код может встречаться в нескольких позициях. Когда в черновике меняют сумму, заменяют код или добавляют позицию, исходный заказ должен сохранить свои данные.

У нового списка могут быть те же строки. Их [содержимое после создания неизменно](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/strings/#immutability-of-strings).

<details><summary>Необязательная подсказка</summary><p>Перегрузка <code>List(IEnumerable&lt;T&gt; collection)</code> создаёт список с элементами переданной коллекции. <a href="https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.list-1.-ctor?view=net-10.0#overloads">Конструкторы List&lt;T&gt;</a></p></details>

Открой заготовку, допиши метод и нажми «Запустить текущий код». Для локального запуска скачай файл из редактора, замени им `Program.cs` и выполни `dotnet run` в проекте `OrderDraftLab`.

~~~csharp
using System;
using System.Collections.Generic;
using System.Linq;

internal struct Order
{
    public decimal Amount;
    public List<string> ItemIds;

    public Order(decimal amount, List<string> itemIds)
    {
        Amount = amount;
        ItemIds = itemIds;
    }
}

public static class Program
{
    // BEGIN ALLOC-TASK-004
    static Order CreateDraft(Order original)
    {
        // Вход: заказ с суммой Amount и инициализированным списком ItemIds.
        // Верни черновик с той же суммой и идентификаторами в том же порядке, включая повторы.
        // У черновика должен быть отдельный список, в том числе при пустом входном списке.
        // Изменения суммы и списка черновика должны оставлять исходный заказ прежним.

        throw new NotImplementedException();
    }
    // END ALLOC-TASK-004

    public static void Main()
    {
        var original = new Order(amount: 150m, itemIds: ["SKU-2", "SKU-1", "SKU-2"]);
        var draft = CreateDraft(original);
        string[] expectedIds = ["SKU-2", "SKU-1", "SKU-2"];

        Assert(HasData(draft, 150m, expectedIds),
            $"До правок черновик должен содержать сумму 150 и позиции [SKU-2, SKU-1, SKU-2]. " +
            $"Получено {Describe(draft)}.");

        bool sharesList = ReferenceEquals(draft.ItemIds, original.ItemIds);
        Assert(!sharesList,
            $"Список черновика должен быть отдельным. Совпадение ссылок: {sharesList}.");

        draft.Amount = 120m;
        draft.ItemIds.Add("SKU-3");

        Assert(HasData(original, 150m, expectedIds),
            $"После правок черновика исходный заказ должен содержать сумму 150 и позиции [SKU-2, SKU-1, SKU-2]. " +
            $"Получено {Describe(original)}.");

        var empty = new Order(amount: 7m, itemIds: []);
        var emptyDraft = CreateDraft(empty);
        bool sharesEmptyList = ReferenceEquals(emptyDraft.ItemIds, empty.ItemIds);
        Assert(HasData(emptyDraft, 7m, []) && !sharesEmptyList,
            $"Для заказа без позиций ожидались сумма 7 и отдельный пустой список. " +
            $"Получено {Describe(emptyDraft)}. Совпадение ссылок: {sharesEmptyList}.");

        Console.WriteLine("Все проверки пройдены");
    }

    private static void Assert(bool condition, string failureMessage)
    {
        if (!condition)
            throw new InvalidOperationException("❌ ALLOC-TASK-004: " + failureMessage);
    }

    private static bool HasData(Order order, decimal amount, string[] itemIds)
    {
        return order.Amount == amount && order.ItemIds is not null
            && order.ItemIds.SequenceEqual(itemIds);
    }

    private static string Describe(Order order)
    {
        string itemIds = order.ItemIds is null ? "нет списка" : $"[{string.Join(", ", order.ItemIds)}]";
        return FormattableString.Invariant($"сумма {order.Amount}, позиции {itemIds}");
    }
}
~~~
{: #practice-program }

<script type="text/plain" id="practice-wrong-body">
return original;
</script>

<section aria-labelledby="lesson-self-check" markdown="1">

## Проверь себя после задания {#lesson-self-check}

- Один `Order` сохранили в `orders[0]` и в поле `request.Order`, как [на схеме](#order-storage). Что увидит код, читающий `request.Order`, после изменения `orders[0].Amount` и вызова `orders[0].ItemIds.Add("SKU-3")`?
- Список содержит изменяемые объекты позиций вместо строк. Что произойдёт с оригиналом, если создать новый список из тех же элементов и изменить поле объекта внутри черновика?

</section>

## Что запомнить

При копировании заказа проверь отдельно, у каких полей появляется своё значение и к каким изменяемым объектам ещё ведут общие ссылки. Для независимого редактирования нужен отдельный экземпляр каждого объекта, который черновик собирается менять.

После зачёта задания открой [квиз четвёртого урока]({{ '/courses/memory/quiz/' | relative_url }}?through=4).

**Следующий урок** — `Span<T>` и срезы массивов.
