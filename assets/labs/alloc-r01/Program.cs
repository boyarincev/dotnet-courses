using System.Globalization;
using BenchmarkDotNet.Attributes;
using BenchmarkDotNet.Running;

if (args is ["--check"])
{
    foreach (var (size, expected) in new[] { (8, 2), (800, 200) })
    {
        var bench = new RouteBenchmarks { RowCount = size };
        bench.Setup();
        int viaSplit = bench.ViaSplit();
        int candidate = bench.Candidate();
        if (viaSplit != expected || candidate != expected)
            throw new InvalidOperationException(
                $"Rows: {size}, expected: {expected}, ViaSplit: {viaSplit}, Candidate: {candidate}");

        Console.WriteLine($"Rows: {size}, slow: {expected}");
    }
    return;
}

BenchmarkSwitcher.FromAssembly(typeof(RouteBenchmarks).Assembly).Run(args);

[MemoryDiagnoser]
public class RouteBenchmarks
{
    private const int ThresholdMs = 100;
    private string[] rows = [];

    [Params(8, 800)]
    public int RowCount { get; set; }

    [GlobalSetup]
    public void Setup()
    {
        string[] sample =
        [
            "GET /a|125", "GET /b|99", "|200", "GET /c|100",
            "GET /d|oops", "GET /e|150|retry", "GET /f|0", "GET /g|2147483648"
        ];
        rows = new string[RowCount];
        for (int i = 0; i < rows.Length; i++)
            rows[i] = sample[i % sample.Length];
    }

    [Benchmark(Baseline = true)]
    public int ViaSplit() => CountViaSplit(rows, ThresholdMs);

    [Benchmark]
    public int Candidate() => CandidateParser.CountSlow(rows, ThresholdMs);

    public static int CountViaSplit(string[] rows, int thresholdMs)
    {
        int count = 0;
        foreach (string row in rows)
        {
            string[] fields = row.Split('|');
            if (fields.Length == 2 && fields[0].Length > 0
                && int.TryParse(fields[1], NumberStyles.None, CultureInfo.InvariantCulture, out int ms)
                && ms >= thresholdMs)
                count++;
        }
        return count;
    }
}
