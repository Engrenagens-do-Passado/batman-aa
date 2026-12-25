param(
    [Parameter(Mandatory=$true)][string]$OutputRoot,
    [Parameter(Mandatory=$true)][string]$WorkerBuildRoot
)
<# .SYNOPSIS Rebuilds subtitle resources, native recipes and the isolated worker into a fresh pack-only candidate; does not install, approve, or include a game-hook DLL. #>
$ErrorActionPreference='Stop'
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$output=[IO.Path]::GetFullPath($OutputRoot)
$workerBuild=[IO.Path]::GetFullPath($WorkerBuildRoot)
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) { throw 'Require fresh repository output.' }
if (-not $workerBuild.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath (Join-Path $workerBuild 'CMakeCache.txt'))) { throw 'Require an existing repository worker build tree.' }
$startup=$env:HELEN_ASYLUM_STARTUP
if ([string]::IsNullOrWhiteSpace($startup) -or !(Test-Path -LiteralPath $startup -PathType Leaf)) {
    throw 'Set HELEN_ASYLUM_STARTUP to the original BmGame/CookedPC/Startup_INT.upk.'
}
$atlas=Join-Path $repo 'games/HelenBatmanAA/builder/tools/SubtitleAtlas/SubtitleAtlas.csproj'
$console=Join-Path $PSScriptRoot '../Invoke-BatmanConsoleTool.ps1'
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-LiveDefinition.js'),(Join-Path $PSScriptRoot 'pack'),(Join-Path $PSScriptRoot 'profile-template.json'))
New-Item -ItemType Directory -Path $output | Out-Null
$texture=Join-Path $output 'subtitle_scaled.dds'
& $console -FilePath dotnet -Arguments @('run','--project',$atlas,'-c','Release','--',$startup,$texture)
if ((Get-FileHash -LiteralPath $texture).Hash -ne 'E45B95CA58EA2F5424D4F91BEB56868BA51226502BEEFAC39E91EC92568CA29F') { throw 'Generated font texture identity changed.' }
& (Join-Path $PSScriptRoot 'Test-FrontendRoundTrip.ps1') -OutputRoot (Join-Path $output 'gfx') -DedicatedRows
& (Join-Path $PSScriptRoot 'Stage-SubtitlePackages.ps1') -GfxRoot (Join-Path $output 'gfx') -OutputRoot (Join-Path $output 'packages')
$cmake='C:/Program Files/Microsoft Visual Studio/18/Community/Common7/IDE/CommonExtensions/Microsoft/CMake/CMake/bin/cmake.exe'
& $console -FilePath $cmake -Arguments @('--build',$workerBuild,'--config','Release','--target','HelenLiveWorker','--','/t:Rebuild','/m:1','/nodeReuse:false','/v:minimal')
$exporter=Join-Path $repo 'games/HelenBatmanAA/builder/tools/NativeSubtitleExePatcher'
& $console -FilePath dotnet -Arguments @('build',(Join-Path $exporter 'NativeSubtitleExePatcher.csproj'),'-c','Release','--no-restore','--no-incremental','--disable-build-servers')
$root=Join-Path $output 'helengamehook'
$pack=Join-Path $root 'packs/batman-aa-live-subtitles'
$build=Join-Path $pack 'builds/steam-goty-1.0'
New-Item -ItemType Directory -Path (Join-Path $build 'assets/native'),(Join-Path $build 'assets/textures'),(Join-Path $pack 'scripts'),(Join-Path $root 'config/live-profiles'),(Join-Path $root 'script-runtime') | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'pack/pack.json') -Destination (Join-Path $pack 'pack.json')
foreach ($name in @('build.json','hooks.json','textures.json')) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot ('pack/builds/steam-goty-1.0/'+$name)) -Destination (Join-Path $build $name)
}
Copy-Item -LiteralPath (Join-Path $output 'packages/files.json') -Destination (Join-Path $build 'files.json')
Copy-Item -LiteralPath (Join-Path $output 'packages/assets/deltas') -Destination (Join-Path $build 'assets/deltas') -Recurse
Copy-Item -LiteralPath (Join-Path $output 'gfx/handler.js') -Destination (Join-Path $pack 'scripts/handler.js')
Copy-Item -LiteralPath $texture -Destination (Join-Path $build 'assets/textures/subtitle_scaled.dds')
$exporterDll=Join-Path $exporter 'bin/Release/net8.0/NativeSubtitleExePatcher.dll'
& $console -FilePath dotnet -Arguments @($exporterDll,'export-global-text-scale-blob','--output',(Join-Path $build 'assets/native/batman-global-text-scale.bin'),'--scale-multiplier','4')
[IO.File]::WriteAllBytes((Join-Path $build 'assets/native/menu-dispatch.bin'),[byte[]]@(0xBA,0,0,0,0,0xE9,0,0,0,0))
$worker=Join-Path $root 'script-runtime/HelenLiveWorker.exe'
Copy-Item -LiteralPath (Join-Path $workerBuild 'live/Release/HelenLiveWorker.exe') -Destination $worker
$profile=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'profile-template.json') -Raw | ConvertFrom-Json
$profile.workerSha256=(Get-FileHash -LiteralPath $worker).Hash
$profile.containerName='HelenHook.Script.'+[Guid]::NewGuid().ToString('N')
[IO.File]::WriteAllText((Join-Path $root 'config/live-profiles/batman.subtitle.live.json'),($profile | ConvertTo-Json -Depth 12))
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-StagedPack.js'),$root)
$inventory=@(Get-ChildItem -LiteralPath $root -Recurse -File | ForEach-Object {
    @{path=$_.FullName.Substring($root.Length+1).Replace('\','/');size=$_.Length;sha256=(Get-FileHash -LiteralPath $_.FullName).Hash}
})
$report=@{
    outcome='Pass';scope='Live subtitle pack-only staging; native admission and gameplay not verified; no installation or DLL included'
    files=$inventory;workerSha256=$profile.workerSha256;recipeExporterSha256=(Get-FileHash -LiteralPath $exporterDll).Hash
    resourceReportSha256=(Get-FileHash -LiteralPath (Join-Path $output 'packages/report.json')).Hash
}
[IO.File]::WriteAllText((Join-Path $output 'report.json'),($report | ConvertTo-Json -Depth 8))
$report | ConvertTo-Json -Depth 8
