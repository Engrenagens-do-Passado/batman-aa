param([Parameter(Mandatory=$true)][string]$ComponentsRoot,[Parameter(Mandatory=$true)][string]$OutputRoot)
<# .SYNOPSIS Composes verified components with one explicit worker image and exclusive frontend ownership; never installs. #>
$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$output = [IO.Path]::GetFullPath($OutputRoot)
$components = [IO.Path]::GetFullPath($ComponentsRoot)
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) { throw 'Require fresh repository output.' }
if (-not $components.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Require repository-local verified components.' }
foreach ($component in @('graphics','subtitles','combined-packages')) {
    $componentRoot = Join-Path $components $component
    $evidence = Get-Content -LiteralPath (Join-Path $componentRoot 'report.json') -Raw | ConvertFrom-Json
    if ($evidence.outcome -ne 'Pass') { throw "Component verification failed: $component" }
    $entries = if ($component -eq 'combined-packages') { @($evidence.resources) } else { @($evidence.files) }
    $payloadRoot = if ($component -eq 'combined-packages') { $componentRoot } else { Join-Path $componentRoot 'helengamehook' }
    if ($entries.Count -eq 0) { throw 'Component inventory is empty.' }
    foreach ($entry in $entries) {
        $file = [IO.Path]::GetFullPath((Join-Path $payloadRoot $entry.path))
        if (-not $file.StartsWith($payloadRoot+'\',[StringComparison]::OrdinalIgnoreCase) -or (Get-FileHash -LiteralPath $file).Hash -ne $entry.sha256 -or (Get-Item -LiteralPath $file).Length -ne $entry.size) { throw 'Component bytes changed since verification.' }
    }
}
foreach ($relative in @('graphics/gfx','subtitles/gfx','combined-gfx')) {
    $evidence = Get-Content -LiteralPath (Join-Path $components ($relative+'/report.json')) -Raw | ConvertFrom-Json
    if ($evidence.outcome -ne 'Pass') { throw 'Frontend verification failed.' }
    foreach ($source in $evidence.sources) {
        $file = [IO.Path]::GetFullPath($source.path)
        if (-not $file.StartsWith($repo+'\',[StringComparison]::OrdinalIgnoreCase) -or (Get-FileHash -LiteralPath $file).Hash -ne $source.sha256) { throw 'Frontend source changed; rebuild components.' }
    }
}
$console = Join-Path $PSScriptRoot 'Invoke-BatmanConsoleTool.ps1'
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'live-graphics/Test-StagedPack.js'),(Join-Path $components 'graphics/helengamehook'))
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'live-subtitles/Test-StagedPack.js'),(Join-Path $components 'subtitles/helengamehook'))
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'live-graphics/Test-GraphicsDelta.js'),(Join-Path $components 'combined-packages'),'--subtitles')
$root = Join-Path $output 'helengamehook'
$graphicsPrefix = 'packs/batman-aa-live-graphics/builds/steam-goty-1.0/'
$subtitlePrefix = 'packs/batman-aa-live-subtitles/builds/steam-goty-1.0/'
$excluded = @(($graphicsPrefix+'files.json'),($graphicsPrefix+'assets/deltas/Frontend.umap.hgdelta'),($subtitlePrefix+'files.json'),($subtitlePrefix+'assets/deltas/Frontend.umap.hgdelta'))
$excluded += @('script-runtime/HelenLiveWorker.exe','config/live-profiles/batman.graphics.live.json','config/live-profiles/batman.subtitle.live.json')
foreach ($component in @('graphics','subtitles')) {
    $source = Join-Path $components ($component+'/helengamehook')
    foreach ($file in Get-ChildItem -LiteralPath $source -Recurse -File) {
        if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Staged pack files must not be links.' }
        $relative = $file.FullName.Substring($source.Length+1).Replace('\','/')
        if ($relative -in $excluded) { continue }
        $destination = Join-Path $root $relative
        if (Test-Path -LiteralPath $destination) {
            throw "Conflicting combined payload: $relative"
        } else {
            New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
            Copy-Item -LiteralPath $file.FullName -Destination $destination
        }
    }
}
$commonWorker = Join-Path $root 'script-runtime/HelenLiveWorker.exe'
New-Item -ItemType Directory -Path (Split-Path -Parent $commonWorker),(Join-Path $root 'config/live-profiles') -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $components 'graphics/helengamehook/script-runtime/HelenLiveWorker.exe') -Destination $commonWorker
$commonHash = (Get-FileHash -LiteralPath $commonWorker).Hash
[IO.File]::WriteAllText((Join-Path $root 'config/packs.json'),'{"enabledPacksByExecutable":{"ShippingPC-BmGame.exe":["batman-aa-live-graphics","batman-aa-live-subtitles","batman-aa-skip-videos"]}}')
foreach ($component in @('graphics','subtitles')) {
    $profileName = if ($component -eq 'graphics') { 'batman.graphics.live.json' } else { 'batman.subtitle.live.json' }
    $profile = Get-Content -LiteralPath (Join-Path $components ($component+'/helengamehook/config/live-profiles/'+$profileName)) -Raw | ConvertFrom-Json
    $profile.workerSha256 = $commonHash
    $profile.containerName = 'HelenHook.Script.'+[Guid]::NewGuid().ToString('N')
    [IO.File]::WriteAllText((Join-Path $root ('config/live-profiles/'+$profileName)),($profile | ConvertTo-Json -Depth 16))
}
foreach ($relative in @('files.json','assets/deltas/Frontend.umap.hgdelta')) {
    $destination = Join-Path $root ($graphicsPrefix+$relative)
    New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $components ('combined-packages/'+$relative)) -Destination $destination
}
$subtitleFiles = Get-Content -LiteralPath (Join-Path $components ('subtitles/helengamehook/'+$subtitlePrefix+'files.json')) -Raw | ConvertFrom-Json
$pause = @($subtitleFiles.virtualFiles | Where-Object id -CEQ 'subtitlePausePackage')
if ($pause.Count -ne 1) { throw 'Require exactly one verified pause resource.' }
[IO.File]::WriteAllText((Join-Path $root ($subtitlePrefix+'files.json')),(@{virtualFiles=$pause} | ConvertTo-Json -Depth 10))
foreach ($relative in @('pack.json','builds/steam-goty-1.0/build.json')) {
    $destination = Join-Path $root ('packs/batman-aa-skip-videos/'+$relative)
    New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot ('skip-videos/pack/'+$relative)) -Destination $destination
}
& (Join-Path $PSScriptRoot 'Invoke-BatmanConsoleTool.ps1') -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-CombinedLivePack.js'),$output,$components)
$inventory = @(Get-ChildItem -LiteralPath $root -Recurse -File | ForEach-Object { @{path=$_.FullName.Substring($root.Length+1).Replace('\','/');size=$_.Length;sha256=(Get-FileHash -LiteralPath $_.FullName).Hash} })
$componentReports = @('graphics/report.json','subtitles/report.json','combined-gfx/report.json','combined-packages/report.json') | ForEach-Object {
    @{path=(Join-Path $components $_);sha256=(Get-FileHash -LiteralPath (Join-Path $components $_)).Hash}
}
$report = @{outcome='Pass';scope='Combined three-pack candidate with exclusive frontend ownership; native combined admission and gameplay unverified; no installation or DLL';files=$inventory;componentReports=@($componentReports)}
[IO.File]::WriteAllText((Join-Path $output 'report.json'),($report | ConvertTo-Json -Depth 8))
$report | ConvertTo-Json -Depth 8
