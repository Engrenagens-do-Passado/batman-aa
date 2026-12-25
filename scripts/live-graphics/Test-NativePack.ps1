param(
    [Parameter(Mandatory=$true)][string]$CandidateRoot,
    [Parameter(Mandatory=$true)][string]$HostBuildRoot,
    [Parameter(Mandatory=$true)][string]$OutputRoot,
    [string]$ComponentsRoot
)
<# .SYNOPSIS Verifies an unchanged graphics candidate with production native declaration parsers; never launches a worker or installs hooks. #>
$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$candidate = [IO.Path]::GetFullPath($CandidateRoot)
$hostBuild = [IO.Path]::GetFullPath($HostBuildRoot)
$output = [IO.Path]::GetFullPath($OutputRoot)
foreach ($inputRoot in @($candidate,$hostBuild)) {
    if (-not $inputRoot.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $inputRoot)) { throw 'Require existing repository-local candidate and host build inputs.' }
}
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) { throw 'Require a fresh repository-local result directory.' }
$root = Join-Path $candidate 'helengamehook'
$inventoryPath = Join-Path $candidate 'report.json'
$inventory = Get-Content -LiteralPath $inventoryPath -Raw | ConvertFrom-Json
$expectedScope = if ($ComponentsRoot) { 'Combined three-pack candidate with exclusive frontend ownership; native combined admission and gameplay unverified; no installation or DLL' } else { 'Graphics runtime-pack candidate; native admission and gameplay not verified; no installation or DLL included' }
if ($inventory.outcome -ne 'Pass' -or $inventory.scope -ne $expectedScope) { throw 'Require a matching staging report.' }
$actualFiles = @(Get-ChildItem -LiteralPath $root -Recurse -File | ForEach-Object { $_.FullName.Substring($root.Length+1).Replace('\','/') })
if ($actualFiles.Count -ne @($inventory.files).Count) { throw 'Staged file inventory count changed.' }
foreach ($relative in $actualFiles) {
    $entry = @($inventory.files | Where-Object path -CEQ $relative)
    $file = Join-Path $root $relative
    if ($entry.Count -ne 1 -or (Get-FileHash -LiteralPath $file).Hash -ne $entry[0].sha256 -or (Get-Item -LiteralPath $file).Length -ne $entry[0].size) { throw "Changed or unrecorded staged file: $relative" }
}
$console = Join-Path $PSScriptRoot '../Invoke-BatmanConsoleTool.ps1'
if ($ComponentsRoot) {
    $components = [IO.Path]::GetFullPath($ComponentsRoot)
    if (-not $components.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Require repository-local component provenance.' }
    & $console -FilePath node -Arguments @((Join-Path $PSScriptRoot '../Test-CombinedLivePack.js'),$candidate,$components)
} else {
    & $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-StagedPack.js'),$root)
}
$cmake = 'C:/Program Files/Microsoft Visual Studio/18/Community/Common7/IDE/CommonExtensions/Microsoft/CMake/CMake/bin/cmake.exe'
& $console -FilePath $cmake -Arguments @('--build',$hostBuild,'--config','Release','--target','BatmanLiveGraphicsPackTests','--','/m:1','/nodeReuse:false','/v:minimal')
$hostImage = Join-Path $hostBuild 'Release/BatmanLiveGraphicsPackTests.exe'
$hostArguments = @($root)
$marker = 'GRAPHICS_NATIVE_PACK_DECLARATIONS_PASS'
if ($ComponentsRoot) { $hostArguments += '--combined'; $marker = 'BATMAN_COMBINED_NATIVE_DECLARATIONS_PASS' }
$transcript = @(& $console -FilePath $hostImage -Arguments $hostArguments)
if ($transcript -notcontains $marker) { throw 'Native pack verification did not report its completion marker.' }
foreach ($entry in $inventory.files) {
    if ((Get-FileHash -LiteralPath (Join-Path $root $entry.path)).Hash -ne $entry.sha256) { throw 'Native declaration check changed candidate bytes.' }
}
New-Item -ItemType Directory -Path $output | Out-Null
[IO.File]::WriteAllText((Join-Path $output 'stdout.txt'),($transcript -join [Environment]::NewLine))
$report = @{outcome='Pass';scope='Native graphics pack/profile/recipe declaration loading and executable rejection; no worker, hooks or engine calls';candidateReportSha256=(Get-FileHash -LiteralPath $inventoryPath).Hash;hostSha256=(Get-FileHash -LiteralPath $hostImage).Hash;candidateUnchanged=$true}
if ($ComponentsRoot) { $report.scope = 'Native combined three-pack declaration loading, shared ownership and executable rejection; no worker, hooks or engine calls' }
[IO.File]::WriteAllText((Join-Path $output 'report.json'),($report | ConvertTo-Json -Depth 5))
$report | ConvertTo-Json -Depth 5
