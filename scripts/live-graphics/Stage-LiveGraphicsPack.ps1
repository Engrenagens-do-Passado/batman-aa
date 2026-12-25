param([Parameter(Mandatory=$true)][string]$OutputRoot,[Parameter(Mandatory=$true)][string]$WorkerBuildRoot)
<# .SYNOPSIS Builds a fresh graphics-only runtime-pack candidate and isolated worker; does not install, approve or include a hook DLL. #>
$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$output = [IO.Path]::GetFullPath($OutputRoot)
$workerBuild = [IO.Path]::GetFullPath($WorkerBuildRoot)
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) { throw 'Require fresh repository output.' }
if (-not $workerBuild.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath (Join-Path $workerBuild 'CMakeCache.txt'))) { throw 'Require a repository-local configured worker build.' }
$console = Join-Path $PSScriptRoot '../Invoke-BatmanConsoleTool.ps1'
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-LiveDefinition.js'))
New-Item -ItemType Directory -Path $output | Out-Null
& (Join-Path $PSScriptRoot 'Test-ControllerRoundTrip.ps1') -OutputRoot (Join-Path $output 'gfx') -Screen
& (Join-Path $PSScriptRoot 'Stage-GraphicsPackage.ps1') -GfxRoot (Join-Path $output 'gfx') -OutputRoot (Join-Path $output 'packages')
$cmake = 'C:/Program Files/Microsoft Visual Studio/18/Community/Common7/IDE/CommonExtensions/Microsoft/CMake/CMake/bin/cmake.exe'
& $console -FilePath $cmake -Arguments @('--build',$workerBuild,'--config','Release','--target','HelenLiveWorker','--','/t:Rebuild','/m:1','/nodeReuse:false','/v:minimal')
$root = Join-Path $output 'helengamehook'
$pack = Join-Path $root 'packs/batman-aa-live-graphics'
$build = Join-Path $pack 'builds/steam-goty-1.0'
$recipeRoot = Join-Path $build 'recipes/graphics.apply'
New-Item -ItemType Directory -Path (Join-Path $build 'assets/native'),$recipeRoot,(Join-Path $pack 'scripts'),(Join-Path $root 'config/live-profiles'),(Join-Path $root 'script-runtime') | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'pack/pack.json') -Destination (Join-Path $pack 'pack.json')
foreach ($name in @('build.json','hooks.json')) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot ('pack/builds/steam-goty-1.0/'+$name)) -Destination (Join-Path $build $name) }
Copy-Item -LiteralPath (Join-Path $output 'packages/files.json') -Destination (Join-Path $build 'files.json')
Copy-Item -LiteralPath (Join-Path $output 'packages/assets/deltas') -Destination (Join-Path $build 'assets/deltas') -Recurse
$recipe = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'graphics-recipe.json') -Raw | ConvertFrom-Json
foreach ($asset in @('graphics-recipe.json') + @($recipe.assets.PSObject.Properties.Value)) {
    if ([IO.Path]::GetFileName($asset) -cne $asset) { throw 'Only flat declared graphics recipe assets may be staged.' }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $asset) -Destination (Join-Path $recipeRoot $asset)
}
[IO.File]::WriteAllBytes((Join-Path $build 'assets/native/menu-dispatch.bin'),[byte[]]@(0xBA,0,0,0,0,0xE9,0,0,0,0))
$compiler = Join-Path $repo 'tools/HelenScriptAuthoringProof/node_modules/typescript/bin/tsc'
$handler = Join-Path $pack 'scripts/handler.js'
& $console -FilePath node -Arguments @($compiler,'--strict','--target','ES2022','--lib','ES2022','--module','none','--ignoreDeprecations','6.0','--noEmitOnError','--outFile',$handler,(Join-Path $PSScriptRoot 'handler.ts'))
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-Handler.js'),$handler)
$worker = Join-Path $root 'script-runtime/HelenLiveWorker.exe'
Copy-Item -LiteralPath (Join-Path $workerBuild 'live/Release/HelenLiveWorker.exe') -Destination $worker
$workerHash = (Get-FileHash -LiteralPath $worker).Hash
$profile = Join-Path $root 'config/live-profiles/batman.graphics.live.json'
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Build-Profile.js'),$profile,$workerHash,('HelenHook.Script.'+[Guid]::NewGuid().ToString('N')))
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-Profile.js'),$profile)
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-StagedPack.js'),$root)
$inventory = @(Get-ChildItem -LiteralPath $root -Recurse -File | ForEach-Object {
    @{path=$_.FullName.Substring($root.Length+1).Replace('\','/');size=$_.Length;sha256=(Get-FileHash -LiteralPath $_.FullName).Hash}
})
$report = @{outcome='Pass';scope='Graphics runtime-pack candidate; native admission and gameplay not verified; no installation or DLL included';files=$inventory;workerSha256=$workerHash;resourceReportSha256=(Get-FileHash -LiteralPath (Join-Path $output 'packages/report.json')).Hash}
[IO.File]::WriteAllText((Join-Path $output 'report.json'),($report | ConvertTo-Json -Depth 8))
$report | ConvertTo-Json -Depth 8
