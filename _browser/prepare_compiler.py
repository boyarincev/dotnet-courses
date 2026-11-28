"""Build the upstream MIT-licensed C# minor compiler as a reusable browser runtime.
Pinned source from MicrosoftLearning/c-sharp-minor; build for net9, net10, or net11.
Editor enhancement is shared by all runtimes; no compiler binaries are committed.
"""
from pathlib import Path
import re
import sys

runtimes = {"9": "13", "10": "14", "11": "15"}
runtime = sys.argv[1] if len(sys.argv) > 1 else ""
if runtime not in runtimes:
    raise SystemExit("Usage: prepare_compiler.py 9|10|11 <source directory>")
language_version = runtimes[runtime]
root = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("_compiler_src/CSharpCompilerWasm")
razor = root / "Pages/Compiler.razor"
html = root / "wwwroot/index.html"
csproj = root / "CSharpCompilerWasm.csproj"
# Lesson pages load their own examples. This sample is for opening the runtime directly.
sample = """using System;

public static class Program
{
    public static void Main()
    {
        Console.WriteLine("Компилятор C# готов.");
    }
}"""
literal = '@"' + sample.replace('"', '""') + '"'
source = razor.read_text(encoding="utf-8")

replacements = [
    (r'private string sourceCode = @".*?";(?=\s+private string sampleCode =)',
     "private string sourceCode = " + literal + ";"),
    (r'private string sampleCode = @".*?";(?=\s+private string output =)',
     "private string sampleCode = " + literal + ";"),
    (r'private bool showFullCode = false;', 'private bool showFullCode = true;'),
]
for pattern, value in replacements:
    source, count = re.subn(pattern, lambda _: value, source, count=1, flags=re.DOTALL)
    if count != 1:
        raise RuntimeError("Upstream source changed; cannot patch: " + pattern)

needle = "            var result = await CompileCSharpCode(sourceCode);"
if source.count(needle) != 1:
    raise RuntimeError("Upstream compilation entry changed")
source = source.replace(
    needle,
    "            // Source may have been updated programmatically by the parent lesson.\n"
    "            if (showFullCode) sourceCode = displayCode;\n"
    "            var compiledSource = sourceCode;\n"
    "            var result = await CompileCSharpCode(compiledSource);",
)
def replace_once(text, old, new):
    if text.count(old) != 1:
        raise RuntimeError("Upstream console code changed; cannot patch: " + old.splitlines()[0].strip())
    return text.replace(old, new)


# Compile the Console shim separately so diagnostic spans are relative to
# the original Program.cs, including when it has no leading using directives.
source, count = re.subn(
    r"            // Extract using statements from user code and put them at the top\n.*?"
    r"            var syntaxTree = CSharpSyntaxTree.ParseText\(combinedCode\);",
    f'''            var parseOptions = new CSharpParseOptions(LanguageVersion.CSharp{language_version});
            var syntaxTree = CSharpSyntaxTree.ParseText(code, parseOptions, path: "Program.cs");
            var consoleTree = CSharpSyntaxTree.ParseText(ConsoleCodeProvider.GetConsoleReplacementCode(), parseOptions, path: "Console.cs");''',
    source,
    flags=re.DOTALL,
)
if count != 1:
    raise RuntimeError("Upstream syntax tree preparation changed")
source = replace_once(source, "new[] { syntaxTree },", "new[] { syntaxTree, consoleTree },")
# Keep the warnings above the program log, which gets replaced during
# execution and each Console.ReadLine replay.
source = replace_once(
    source,
    '        <div class="output-container">',
    '''        <div id="compiler-warnings" role="log" aria-label="Предупреждения компилятора">
            @foreach (var warning in compilerWarnings)
            {
                <div>
                    <span>Предупреждение. </span>
                    @if (showFullCode && warning.Location.SourceTree?.FilePath == "Program.cs")
                    {
                        <button type="button" class="compiler-diagnostic" data-diagnostic-run="@diagnosticRun"
                                data-source-start="@warning.Location.SourceSpan.Start"
                                data-source-end="@warning.Location.SourceSpan.End" disabled>@FormatDiagnostic(warning)</button>
                    }
                    else
                    {
                        <span>@FormatDiagnostic(warning)</span>
                    }
                </div>
            }
        </div>
        <div class="output-container">''',
)
source = replace_once(
    source,
    "    .output-container {",
    '''    #compiler-warnings:empty {
        display: none;
    }

    #compiler-warnings {
        max-height: 6rem;
        overflow: auto;
        padding: 0.375rem 0.75rem;
        background: var(--editor-console, #0d1117);
        color: var(--editor-warning, #ffc107);
        font: 0.875rem/1.5 var(--editor-font, Consolas, monospace);
        overflow-wrap: anywhere;
    }

    #compiler-warnings .compiler-diagnostic {
        padding: 0;
        border: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: start;
    }

    .output-container {''',
)
source = replace_once(
    source,
    "    private bool showSystemOutput = false;",
    '''    private bool showSystemOutput = false;
    private int diagnosticRun;
    private Diagnostic[] compilerWarnings = Array.Empty<Diagnostic>();

    private static string FormatDiagnostic(Diagnostic diagnostic)
    {
        var message = $"{diagnostic.Id}: {diagnostic.GetMessage()}";
        if (diagnostic.Location.SourceTree?.FilePath == "Program.cs")
        {
            var position = diagnostic.Location.GetLineSpan().StartLinePosition;
            return $"Строка {position.Line + 1}, столбец {position.Character + 1}. {message}";
        }
        return message;
    }''',
)
source = replace_once(
    source,
    "            var emitResult = compilation.Emit(ms);",
    '''            var emitResult = compilation.Emit(ms);
            compilerWarnings = emitResult.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Warning).ToArray();''',
)
source = replace_once(
    source,
    "            var result = await CompileCSharpCode(compiledSource);",
    '''            var result = await CompileCSharpCode(compiledSource);
            var run = ++diagnosticRun;
            if (showFullCode)
            {
                try
                {
                    await JSRuntime.InvokeVoidAsync("DotnetBrowserEditor.reportCompilationDiagnostics", compiledSource, run, !result.Success);
                }
                catch (JSException)
                {
                    // Diagnostic messages remain visible without the editor bridge.
                }
            }''',
)
source = replace_once(
    source,
    '''                foreach (var error in result.Errors)
                {
                    var lineNumber = error.Location.GetLineSpan().StartLinePosition.Line + 1;
                    AddErrorOutput($"Line {lineNumber}: {error.GetMessage()}", "error");
                }''',
    '''                foreach (var error in result.Errors)
                {
                    if (showFullCode && error.Location.SourceTree?.FilePath == "Program.cs")
                    {
                        AddErrorOutput(FormatDiagnostic(error), "error", run, error.Location.SourceSpan);
                    }
                    else
                    {
                        AddErrorOutput(FormatDiagnostic(error), "error");
                    }
                }''',
)
source = replace_once(
    source,
    "    private async Task CompileAndRun()\n    {\n        isCompiling = true;",
    '''    private async Task CompileAndRun()
    {
        if (isCompiling) return;
        isCompiling = true;
        compilerWarnings = Array.Empty<Diagnostic>();''',
)
source = replace_once(
    source,
    "    private async void ClearOutput()\n    {",
    "    private async void ClearOutput()\n    {\n        compilerWarnings = Array.Empty<Diagnostic>();",
)
source = replace_once(
    source,
    "                var executionResult = await ExecuteAssembly(result.Assembly!);",
    "                var execution = await ExecuteAssembly(result.Assembly!);",
)
source = replace_once(
    source,
    "    private async Task<string> ExecuteAssembly(Assembly assembly)",
    "    private async Task<(string? Error, string Output)> ExecuteAssembly(Assembly assembly)",
)
source = replace_once(
    source,
    "    private async Task<string> ExecuteWithInteractiveInput(Assembly assembly, MethodInfo mainMethod, Type? consoleType)",
    "    private async Task<(string? Error, string Output)> ExecuteWithInteractiveInput(Assembly assembly, MethodInfo mainMethod, Type? consoleType)",
)
for error in ("ex.Message", "innerEx.Message"):
    source = replace_once(
        source,
        f'return $"Execution error: {{{error}}}";',
        f'return ($"Execution error: {{{error}}}", "");',
    )


# ReadLine restarts the entry point. Use a dedicated signal so a program error
# with the same message cannot be mistaken for a request for input.
console = root / "ConsoleReplacementCode.cs"
console_source = replace_once(
    console.read_text(encoding="utf-8"),
    '        throw new System.InvalidOperationException(""INPUT_REQUIRED"");',
    '        throw new InputRequiredException();',
)
console_source = replace_once(
    console_source,
    "    internal static string GetCapturedOutput()",
    "    internal sealed class InputRequiredException : System.Exception { }\n\n"
    "    internal static string GetCapturedOutput()",
)

source = replace_once(
    source,
    '                AddOutput(".NET WebAssembly execution completed successfully!", "success");',
    '''                if (execution.Error is null)
                {
                    AddOutput(".NET WebAssembly execution completed successfully!", "success");
                    try
                    {
                        await JSRuntime.InvokeVoidAsync("DotnetBrowserEditor.reportSuccessfulRun", compiledSource, execution.Output);
                    }
                    catch (JSException)
                    {
                        // The editor bridge is optional and does not affect execution.
                    }
                }
                else if (!showSystemOutput)
                {
                    await DisplayErrorsViaJavaScript(clearPreviousOutput: false);
                }''',
)
source = replace_once(
    source,
    '                return "Error: No suitable Main method found";',
    '                AddErrorOutput("Error: No suitable Main method found", "error");\n'
    '                return ("Error: No suitable Main method found", "");',
)
source = replace_once(
    source,
    "        // We need to use the restart-based approach, but we'll optimize it to minimize visual issues",
    '''        // We need to use the restart-based approach, but we'll optimize it to minimize visual issues
        var getOutputMethod = consoleType?.GetMethod("GetCapturedOutput", BindingFlags.Static | BindingFlags.NonPublic);
        var inputRequiredType = consoleType?.GetNestedType("InputRequiredException", BindingFlags.NonPublic);
        string GetCapturedOutput() => getOutputMethod?.Invoke(null, null) as string ?? "";
        var outputBeforeExecution = output;''',
)
source = replace_once(
    source,
    "                // Clear and reset the console for this execution attempt",
    '''                // Replace the previous attempt's preview when replaying input.
                if (showSystemOutput)
                {
                    output = outputBeforeExecution;
                }

                // Clear and reset the console for this execution attempt''',
)
for name, comment, display in (
    (
        "finalOutput",
        "the final output",
        "                    var finalOutput = GetCapturedOutput();\n"
        "                    await DisplayOutput(finalOutput);",
    ),
    ("outputSoFar", "current output", "                    await DisplayOutput(GetCapturedOutput());"),
):
    source = replace_once(
        source,
        f'''                    string {name} = "";
                    if (consoleType != null)
                    {{
                        var getOutputMethod = consoleType.GetMethod("GetCapturedOutput", BindingFlags.Static | BindingFlags.NonPublic);
                        {name} = getOutputMethod?.Invoke(null, null) as string ?? "";
                    }}''' + "\n                    \n" + f'''                    // Display {comment}
                    await DisplayOutput({name});''',
        display,
    )
source = replace_once(
    source,
    '                    await DisplayOutput(finalOutput);\n                    \n                    return "";',
    '                    await DisplayOutput(finalOutput);\n                    return (null, finalOutput);',
)
source = replace_once(
    source,
    'catch (TargetInvocationException ex) when (ex.InnerException?.Message == "INPUT_REQUIRED")',
    'catch (TargetInvocationException ex) when (inputRequiredType != null && ex.InnerException?.GetType() == inputRequiredType)',
)
source = replace_once(
    source,
    "            var innerEx = ex.InnerException ?? ex;",
    '''            await DisplayOutput(GetCapturedOutput());
            var innerEx = ex is TargetInvocationException { InnerException: { } cause } ? cause : ex;''',
)

# Keep the two renderers in order: DisplayOutput replaces the previous run,
# while the error renderer can append to the current run's console.
source = replace_once(
    source,
    "    private async Task DisplayErrorsViaJavaScript()",
    "    private async Task DisplayErrorsViaJavaScript(bool clearPreviousOutput = true)",
)
source = replace_once(
    source,
    '''            // Clear previous output first
            await JSRuntime.InvokeVoidAsync("clearAllOutput");''',
    '''            if (clearPreviousOutput)
            {
                await JSRuntime.InvokeVoidAsync("clearAllOutput");
            }''',
)
source = replace_once(
    source,
    "    private void AddErrorOutput(string text, string cssClass)",
    "    private void AddErrorOutput(string text, string cssClass, int? run = null, Microsoft.CodeAnalysis.Text.TextSpan span = default)",
)
source = replace_once(
    source,
    "        var line = $\"<span class='{cssClass}'>[{timestamp}] {text.Replace(\"\\n\", \"<br/>\")}</span><br/>\";\n"
    "        errorOutput += line;",
    "        var escaped = System.Net.WebUtility.HtmlEncode(text).Replace(\"\\n\", \"<br/>\");\n"
    "        var content = run is int id\n"
    "            ? $\"<button type='button' class='compiler-diagnostic' data-diagnostic-run='{id}' data-source-start='{span.Start}' data-source-end='{span.End}' disabled>{escaped}</button>\"\n"
    "            : escaped;\n"
    "        var line = $\"<span class='{cssClass}'>[{timestamp}] {content}</span><br/>\";\n"
    "        errorOutput += line;",
)

# Preserve blank lines too. The HTML parser consumes the first newline in
# a <pre> element, so add one before the escaped text in the Razor renderer.
trim_leading = r"""                    var lines = outputText.Split('\n');
                    int firstNonEmptyLine = 0;
                    for (int i = 0; i < lines.Length; i++)
                    {
                        if (!string.IsNullOrWhiteSpace(lines[i]))
                        {
                            firstNonEmptyLine = i;
                            break;
                        }
                    }
                    var trimmedOutput = string.Join("\n", lines.Skip(firstNonEmptyLine));
""" + "                    \n"
if source.count(trim_leading) != 2 or source.count("trimmedOutput") != 4:
    raise RuntimeError("Upstream console output formatting changed")
source = source.replace(trim_leading, "").replace("trimmedOutput", "outputText")
source = replace_once(source, ";'>{escaped}</pre>", r";'>\n{escaped}</pre>")

console.write_text(console_source, encoding="utf-8")

if runtime != "9":
    reference_assemblies = f"Basic.Reference.Assemblies.Net{runtime}0"
    blazor_version = "10.0.13" if runtime == "10" else "11.0.0"
    source = source.replace("Basic.Reference.Assemblies.Net90", reference_assemblies)
    project = csproj.read_text(encoding="utf-8")
    versions = {
        "<TargetFramework>net9.0</TargetFramework>": f"<TargetFramework>net{runtime}.0</TargetFramework>",
        'Basic.Reference.Assemblies.Net90" Version="1.8.3"': f'{reference_assemblies}" Version="1.8.15"',
        'Microsoft.AspNetCore.Components.WebAssembly" Version="9.0.10"': f'Microsoft.AspNetCore.Components.WebAssembly" Version="{blazor_version}"',
        'Microsoft.CodeAnalysis.Common" Version="4.14.0"': 'Microsoft.CodeAnalysis.Common" Version="5.12.0"',
        'Microsoft.CodeAnalysis.CSharp" Version="4.14.0"': 'Microsoft.CodeAnalysis.CSharp" Version="5.12.0"',
    }
    if runtime == "10":
        versions['Microsoft.AspNetCore.Components.WebAssembly.DevServer" Version="9.0.10"'] = (
            'Microsoft.AspNetCore.Components.WebAssembly.DevServer" Version="10.0.13"'
        )
    else:
        # The .NET 11 DevServer package is deprecated. The published app is served as static files.
        versions['    <PackageReference Include="Microsoft.AspNetCore.Components.WebAssembly.DevServer" Version="9.0.10" PrivateAssets="all" />\n'] = ""
    for old, new in versions.items():
        if project.count(old) != 1:
            raise RuntimeError("Cannot upgrade unknown csproj token: " + old)
        project = project.replace(old, new)
    csproj.write_text(project, encoding="utf-8")

razor.write_text(source, encoding="utf-8")
index = html.read_text(encoding="utf-8")
if '<base href="/" />' not in index:
    raise RuntimeError("Unexpected upstream <base>")
index = index.replace('<base href="/" />', '<base href="./" />')
in_head = '''<link rel="stylesheet" href="../assets/vendor/codemirror/lib/codemirror.css" />
<link rel="stylesheet" href="../assets/vendor/codemirror/addon/hint/show-hint.css" />'''
before_framework = '''<script src="../assets/vendor/codemirror/lib/codemirror.js"></script>
<script src="../assets/vendor/codemirror/mode/clike/clike.js"></script>
<script src="../assets/vendor/codemirror/addon/hint/show-hint.js"></script>
<script src="../assets/vendor/codemirror/addon/edit/matchbrackets.js"></script>
<script src="../assets/vendor/codemirror/addon/edit/closebrackets.js"></script>
<script src="../assets/js/compiler-editor.js"></script>'''
if "</head>" not in index or '<script src="_framework/blazor.webassembly.js"></script>' not in index:
    raise RuntimeError("Unexpected upstream index.html")
index = index.replace("</head>", in_head + "\n</head>")
index = index.replace('<script src="_framework/blazor.webassembly.js"></script>', before_framework + '\n<script src="_framework/blazor.webassembly.js"></script>')
html.write_text(index, encoding="utf-8")
print(f"Prepared C# {language_version} / .NET {runtime} compiler.")
