<# .SYNOPSIS Compiles Batman's pure policies to a fresh output directory and tests that exact bundle, without installing anything. #>
$ErrorActionPreference = 'Stop'
$repoRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$compiler = Join-Path $repoRoot 'tools/HelenScriptAuthoringProof/node_modules/typescript/bin/tsc'
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
    throw 'The repository TypeScript compiler is required; no automatic dependency download is performed.'
}
$outputRoot = Join-Path $repoRoot ('output/batman-policy-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $outputRoot | Out-Null
$bundle = Join-Path $outputRoot 'Policies.js'
& node $compiler --project (Join-Path $PSScriptRoot 'tsconfig.json') --outDir $outputRoot
if ($LASTEXITCODE -ne 0) { throw "Policy compilation failed with exit code $LASTEXITCODE" }
$sources = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'tsconfig.json') -Raw | ConvertFrom-Json).files
$compiled = foreach ($source in $sources) {
    [IO.File]::ReadAllText((Join-Path $outputRoot ([IO.Path]::ChangeExtension($source, '.js'))))
}
[IO.File]::WriteAllText($bundle, ($compiled -join "`n"), [Text.UTF8Encoding]::new($false))
& node (Join-Path $PSScriptRoot 'PolicyTests.cjs') $bundle
if ($LASTEXITCODE -ne 0) { throw "Policy tests failed with exit code $LASTEXITCODE" }
Write-Output "Verified policy bundle: $bundle"
