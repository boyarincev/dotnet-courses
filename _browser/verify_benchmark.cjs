"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

const lesson = "_memory_lessons/002-benchmarkdotnet-memory-diagnoser.md";
const fixtureOutput = "Rows: 7, paid orders: 3, total: 1583.90\n"
    + "Rows: 896, paid orders: 384, total: 202739.20\n";

function readBenchmarkProgram() {
    const source = readFileSync(lesson, "utf8").replace(/\r\n/g, "\n");
    const fences = /^(\x60{3,}|~{3,})([a-z0-9]*)[ \t]*\n([\s\S]*?)^\1[ \t]*(?:\n\{:[ \t]+#([a-z0-9-]+)[^\n}]*\})?$/gm;
    const blocks = [...source.matchAll(fences)].filter(match => match[4] === "benchmark-program");
    assert.equal(blocks.length, 1, lesson + ": expected one #benchmark-program block");
    const [, , language, program] = blocks[0];
    assert.equal(language, "csharp", lesson + ": #benchmark-program must use csharp");
    assert.ok(program.trim(), lesson + ": #benchmark-program is empty");
    return program;
}

function enableCandidate(program) {
    const marker = /^    \/\/ \[Benchmark\]$/gm;
    const matches = [...program.matchAll(marker)];
    assert.equal(matches.length, 1, lesson + ": expected one commented [Benchmark] marker");
    const [candidate] = matches;
    const signature = "\n    public (int PaidCount, decimal Total) Candidate()";
    assert.ok(program.startsWith(signature, candidate.index + candidate[0].length),
        lesson + ": commented [Benchmark] marker must precede Candidate");
    return program.replace(marker, "    [Benchmark]");
}

function dotnet(args, cwd) {
    const run = spawnSync("dotnet", args, {
        cwd,
        encoding: "utf8",
        timeout: 120_000,
        env: { ...process.env, DOTNET_CLI_FORCE_UTF8_ENCODING: "1" },
    });
    const diagnostic = "dotnet " + args.join(" ") + "\n" + (run.stdout ?? "") + (run.stderr ?? "");
    if (run.error) throw new Error(diagnostic, { cause: run.error });
    assert.equal(run.status, 0, diagnostic);
    return run;
}

function verifyBenchmarkReport(folder, run) {
    const results = join(folder, "BenchmarkDotNet.Artifacts", "results");
    const reports = existsSync(results) ? readdirSync(results).filter(name => name.endsWith("-report-github.md")) : [];
    assert.equal(reports.length, 1, "Expected one BenchmarkDotNet report\n" + run.stdout + run.stderr);
    const report = readFileSync(join(results, reports[0]), "utf8");
    const diagnostic = "\n" + run.stdout + run.stderr + "\n" + report;

    // BenchmarkSwitcher can return normally when its benchmarks fail to validate or execute.
    assert.doesNotMatch(report, /^Benchmarks with issues:/m, "Benchmark execution failed" + diagnostic);
    assert.match(report, /^[ \t]+Dry[ \t]+:[ \t]+\S/m, "Expected BenchmarkDotNet Dry job" + diagnostic);
    const rows = report.split(/\r?\n/)
        .filter(line => line.startsWith("|"))
        .map(line => line.split("|").slice(1, -1).map(cell => cell.trim().replace(/^\*\*(.*)\*\*$/, "$1")));
    const [header = [], , ...resultsRows] = rows;
    const methodColumn = header.indexOf("Method");
    const rowCountColumn = header.indexOf("RowCount");
    const meanColumn = header.indexOf("Mean");
    const allocatedColumn = header.indexOf("Allocated");
    assert.ok([methodColumn, rowCountColumn, meanColumn, allocatedColumn].every(index => index >= 0),
        "Expected Method, RowCount, Mean and Allocated columns" + diagnostic);

    const remaining = new Set(["ViaList/7", "Candidate/7", "ViaList/896", "Candidate/896"]);
    for (const row of resultsRows) {
        if (row.every(cell => cell === "")) continue;
        const benchmark = row[methodColumn] + "/" + row[rowCountColumn];
        assert.ok(remaining.delete(benchmark), "Unexpected or duplicate result for " + benchmark + diagnostic);
        assert.match(row[meanColumn] ?? "", /^\d/, benchmark + " has no Mean result" + diagnostic);
        assert.match(row[allocatedColumn] ?? "", /^(?:\d|-$)/, benchmark + " has no Allocated result" + diagnostic);
    }
    assert.equal(remaining.size, 0, "Missing results for " + [...remaining].join(", ") + diagnostic);
}

const program = enableCandidate(readBenchmarkProgram());
const folder = mkdtempSync(join(process.env.RUNNER_TEMP || tmpdir(), "alloc002-benchmark-"));
const sdks = dotnet(["--list-sdks"], folder).stdout;
const version = [...sdks.matchAll(/^(10\.0\.\d+) \[/gm)].at(-1)?.[1];
assert.ok(version, "Missing stable .NET 10 SDK");
writeFileSync(join(folder, "global.json"), JSON.stringify({ sdk: { version, rollForward: "disable" } }));
writeFileSync(join(folder, "OrderBenchmarks.csproj"), [
    '<Project Sdk="Microsoft.NET.Sdk">',
    "  <PropertyGroup>",
    "    <OutputType>Exe</OutputType>",
    "    <TargetFramework>net10.0</TargetFramework>",
    "    <ImplicitUsings>enable</ImplicitUsings>",
    "    <Nullable>enable</Nullable>",
    "  </PropertyGroup>",
    "  <ItemGroup>",
    '    <PackageReference Include="BenchmarkDotNet" Version="[0.15.8]" />',
    "  </ItemGroup>",
    "</Project>",
    "",
].join("\n"));
writeFileSync(join(folder, "Program.cs"), program);

console.log("ALLOC-002 benchmark project: " + folder);
dotnet(["build", "-c", "Release", "--nologo", "--verbosity", "quiet"], folder);
const run = ["run", "-c", "Release", "--no-build", "--no-restore", "--"];
const check = dotnet([...run, "--check"], folder);
assert.equal(check.stdout.replace(/\r\n/g, "\n"), fixtureOutput, "ALLOC-002: fixture output differs");
console.log("ALLOC-002: verified --check output");
verifyBenchmarkReport(folder, dotnet([...run, "--filter", "*", "--job", "Dry"], folder));
console.log("ALLOC-002: verified Dry results for ViaList and Candidate at both row counts with Mean and Allocated");
