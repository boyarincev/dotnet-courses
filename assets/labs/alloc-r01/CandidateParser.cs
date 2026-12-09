using System.Globalization;

public static class CandidateParser
{
    public static int CountSlow(string[] rows, int thresholdMs)
    {
        // Перенеси сюда тело своего метода из браузера.
        // Посчитай записи route|ms ровно из двух полей с ms >= thresholdMs.
        // Маршрут должен быть непустым, пробелы в нём сохраняются.
        // Для ms используй правила Int32.TryParse с NumberStyles.None и InvariantCulture.
        // Пропускай неверные записи. Избегай выделения памяти на каждую строку.
        throw new NotImplementedException();
    }
}
