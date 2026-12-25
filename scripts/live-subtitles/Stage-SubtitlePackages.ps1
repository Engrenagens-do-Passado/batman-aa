param(
    [Parameter(Mandatory=$true)][string]$GfxRoot,
    [Parameter(Mandatory=$true)][string]$OutputRoot
)
<# .SYNOPSIS Injects verified dedicated subtitle GFx into fresh original-package copies and verifies exact payload round trips; never installs a pack. #>
$ErrorActionPreference='Stop'
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$gfx=[IO.Path]::GetFullPath($GfxRoot)
$output=[IO.Path]::GetFullPath($OutputRoot)
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) { throw 'Require fresh package output beneath repository output.' }
if (-not $gfx.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Require a repository-local verified GFx run.' }
$verified=Get-Content -LiteralPath (Join-Path $gfx 'report.json') -Raw | ConvertFrom-Json
if ($verified.outcome -ne 'Pass' -or $verified.scope -ne 'Dedicated subtitle row GFx round trip; no game installation or pack staging' -or @($verified.sources).Count -lt 10) {
    throw 'Require dedicated-row verification with current source provenance.'
}
$expectedSources=@('handler.ts','SubtitleEvents.ts','../policies/SubtitlePolicy.ts','SubtitleMethods.as.inc','Generate-Frontend.js','Test-Handler.js','Test-Frontend.js','Test-RowAssets.js','Test-FrontendRoundTrip.ps1','../Invoke-BatmanConsoleTool.ps1') |
    ForEach-Object { [IO.Path]::GetFullPath((Join-Path $PSScriptRoot $_)) }
$sourceBuilder=Join-Path $repo 'games/HelenBatmanAA/builder/tools/NativeSubtitleExePatcher/SubtitleSizeModBuilder'
$expectedSources += @(Get-ChildItem -LiteralPath $sourceBuilder -File | Where-Object {$_.Extension -in @('.cs','.csproj')} | Select-Object -ExpandProperty FullName)
if (@($verified.sources).Count -ne $expectedSources.Count) { throw 'GFx source inventory does not cover the current build inputs.' }
foreach ($expectedSource in $expectedSources) {
    if (@($verified.sources | Where-Object path -EQ $expectedSource).Count -ne 1) { throw "Missing or duplicate GFx source provenance: $expectedSource" }
}
foreach ($source in $verified.sources) {
    $sourcePath=[IO.Path]::GetFullPath($source.path)
    if (-not $sourcePath.StartsWith($repo+'\',[StringComparison]::OrdinalIgnoreCase) -or (Get-FileHash -LiteralPath $sourcePath).Hash -ne $source.sha256) { throw 'GFx source provenance changed; rebuild the round trip.' }
}
$expectedArtifacts=@('handler.js','scripts/__Packages/rs/ui/ListItem.as','Pause.gfx','MainV2.gfx')
if (@($verified.artifacts).Count -ne $expectedArtifacts.Count) { throw 'Unexpected GFx artifact inventory.' }
foreach ($name in $expectedArtifacts) {
    $entry=@($verified.artifacts | Where-Object path -CEQ $name)
    $path=Join-Path $gfx $name
    if ($entry.Count -ne 1 -or (Get-FileHash -LiteralPath $path).Hash -ne $entry[0].sha256 -or (Get-Item -LiteralPath $path).Length -ne $entry[0].size) { throw "GFx artifact changed: $name" }
}
$builder=Join-Path $repo 'games/HelenBatmanAA/builder'
$packages=@(
    @{Name='BmGame.u';Original=(Join-Path $builder 'extracted/bmgame-retail/BmGame.u');Hash='4306148E7627EC2C0DE4144FD6AB45521B3B7E090D1028A0B685CADAFAFB89E6';Owner='PauseMenu';Movie='Pause';Id='subtitlePausePackage';GamePath='BmGame/CookedPC/BmGame.u'},
    @{Name='Frontend.umap';Original=(Join-Path $builder 'extracted/frontend-retail/Frontend.umap');Hash='271916B888F83374122AF0FCCC5C685804F4C8286A92A772CD71E4F48A00F2CC';Owner='MainMenu';Movie='MainV2';Id='subtitleFrontendPackage';GamePath='BmGame/CookedPC/Maps/Frontend/Frontend.umap'}
)
foreach ($package in $packages) {
    if ((Get-FileHash -LiteralPath $package.Original).Hash -ne $package.Hash) { throw "Original package identity mismatch: $($package.Name)" }
}
$console=Join-Path $repo 'games/HelenBatmanAA/scripts/Invoke-BatmanConsoleTool.ps1'
$patcher=Join-Path $builder 'tools/NativeSubtitleExePatcher/BmGameGfxPatcher'
& $console -FilePath dotnet -Arguments @('build',(Join-Path $patcher 'BmGameGfxPatcher.csproj'),'-c','Release','--no-restore','--no-incremental','--disable-build-servers')
$patcherDll=Join-Path $patcher 'bin/Release/net8.0/BmGameGfxPatcher.dll'
New-Item -ItemType Directory -Path $output | Out-Null
$results=@()
$virtualFiles=@()
foreach ($package in $packages) {
    $replacement=Join-Path $gfx ($package.Movie+'.gfx')
    $manifest=Join-Path $output ($package.Movie+'-patch.json')
    $definition=@{name='Isolated live subtitle UI';patches=@(@{owner=$package.Owner;exportName=$package.Movie;exportType='GFxMovieInfo';replacementPath=$replacement;payloadMagic='GFX'})}
    [IO.File]::WriteAllText($manifest,($definition | ConvertTo-Json -Depth 6))
    $target=Join-Path $output $package.Name
    & $console -FilePath dotnet -Arguments @($patcherDll,'patch','--package',$package.Original,'--manifest',$manifest,'--output',$target)
    $extracted=Join-Path $output ($package.Movie+'-extracted.gfx')
    & $console -FilePath dotnet -Arguments @($patcherDll,'extract-gfx','--package',$target,'--owner',$package.Owner,'--name',$package.Movie,'--output',$extracted)
    if ((Get-FileHash -LiteralPath $extracted).Hash -ne (Get-FileHash -LiteralPath $replacement).Hash) { throw "Embedded GFx differs from the verified input: $($package.Movie)" }
    if ((Get-FileHash -LiteralPath $package.Original).Hash -ne $package.Hash) { throw 'Original package changed during staging.' }
    $results += @{path=$package.Name;size=(Get-Item -LiteralPath $target).Length;sha256=(Get-FileHash -LiteralPath $target).Hash;originalSha256=$package.Hash;movie=$package.Movie;movieSha256=(Get-FileHash -LiteralPath $extracted).Hash}
    $deltaRelative='assets/deltas/'+$package.Name+'.hgdelta'
    $delta=& (Join-Path $PSScriptRoot '../Build-Hgdelta.ps1') -BaseFile $package.Original -TargetFile $target -OutputFile (Join-Path $output $deltaRelative) -ChunkSize 65536
    $virtualFiles += [ordered]@{
        id=$package.Id;path=$package.GamePath;mode='delta-on-read'
        source=[ordered]@{
            kind='delta-file';path=$deltaRelative;chunkSize=65536
            base=[ordered]@{size=$delta.BaseSize;sha256=$delta.BaseSha256}
            target=[ordered]@{size=$delta.TargetSize;sha256=$delta.TargetSha256}
        }
    }
}
[IO.File]::WriteAllText((Join-Path $output 'files.json'),([ordered]@{virtualFiles=$virtualFiles} | ConvertTo-Json -Depth 8))
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-SubtitleDeltas.js'),$output)
$resources=@('files.json','assets/deltas/BmGame.u.hgdelta','assets/deltas/Frontend.umap.hgdelta') | ForEach-Object {
    $resourcePath=Join-Path $output $_
    @{path=$_;size=(Get-Item -LiteralPath $resourcePath).Length;sha256=(Get-FileHash -LiteralPath $resourcePath).Hash}
}
$report=@{outcome='Pass';scope='Subtitle UI package injection and verified resource deltas; no runtime pack or game installation';gfxReport=(Join-Path $gfx 'report.json');gfxReportSha256=(Get-FileHash -LiteralPath (Join-Path $gfx 'report.json')).Hash;patcherSha256=(Get-FileHash -LiteralPath $patcherDll).Hash;packages=$results;resources=@($resources)}
[IO.File]::WriteAllText((Join-Path $output 'report.json'),($report | ConvertTo-Json -Depth 6))
$report | ConvertTo-Json -Depth 6
