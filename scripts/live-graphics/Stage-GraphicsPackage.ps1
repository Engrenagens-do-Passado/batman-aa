param([Parameter(Mandatory=$true)][string]$GfxRoot,[Parameter(Mandatory=$true)][string]$OutputRoot,[switch]$Subtitles,[string]$ComparisonSet)
<# .SYNOPSIS Stages verified graphics into an original-package copy and checks exact extraction and delta reconstruction; never installs. #>
$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$gfx = [IO.Path]::GetFullPath($GfxRoot)
$output = [IO.Path]::GetFullPath($OutputRoot)
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) { throw 'Require a fresh repository output directory.' }
if (-not $gfx.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Require repository-local GFx verification.' }
$reportPath = Join-Path $gfx 'report.json'
$verified = Get-Content -LiteralPath $reportPath -Raw | ConvertFrom-Json
$expectedScope = if ($Subtitles) { 'Combined graphics and subtitle frontend GFx round trip; not installed or game-runtime verified' } else { 'Full graphics shell GFx compiler round trip; not installed or game-runtime verified' }
if ($verified.outcome -ne 'Pass' -or $verified.scope -ne $expectedScope -or
    $verified.inputSha256 -ne '9389343FF180A04076907160C61A11AC1C592385DB5DC83EC916ABBEBAFCD956') { throw 'Require full-shell verification from the pinned retail source.' }
$expectedSources = @('Generate-Controller.js','Test-CompiledController.js','GraphicsReadMethods.as.inc','GraphicsDraftMethods.as.inc','GraphicsRowMethods.as.inc','GraphicsScreenMethods.as.inc','GraphicsCatalogMethods.as.inc','GraphicsResolutionMethods.as.inc','../policies/ResolutionPolicy.ts','../policies/ResolutionMode.ts','Test-ResolutionPolicy.js','GraphicsTimeline.as.inc','Test-LiveStructure.js','Test-Timeline.js','Test-FrontendRows.js','Test-FrontendResolution.js','Test-CompiledGeometry.ps1','Test-ControllerRoundTrip.ps1','../Invoke-BatmanConsoleTool.ps1') |
    ForEach-Object { [IO.Path]::GetFullPath((Join-Path $PSScriptRoot $_)) }
$builderRoot = Join-Path $repo 'games/HelenBatmanAA/builder'
if ($Subtitles) {
    $expectedSources += @('Test-CombinedStructure.js','../live-subtitles/handler.ts','../live-subtitles/SubtitleEvents.ts','../policies/SubtitlePolicy.ts','../live-subtitles/SubtitleMethods.as.inc','../live-subtitles/Generate-Frontend.js','../live-subtitles/Test-Handler.js','../live-subtitles/Test-Frontend.js','../live-subtitles/Test-RowAssets.js') |
        ForEach-Object { [IO.Path]::GetFullPath((Join-Path $PSScriptRoot $_)) }
}
$builder = Join-Path $builderRoot 'tools/NativeSubtitleExePatcher/SubtitleSizeModBuilder'
if ($Subtitles) {
    $expectedSources += @('../live-subtitles/Test-Accessibility.js','../live-subtitles/profile-template.json','../live-subtitles/pack/builds/steam-goty-1.0/hooks.json') |
        ForEach-Object { [IO.Path]::GetFullPath((Join-Path $PSScriptRoot $_)) }
}
$expectedSources += @(Get-ChildItem -LiteralPath $builder -File | Where-Object {$_.Extension -in @('.cs','.csproj')} | Select-Object -ExpandProperty FullName)
if (@($verified.sources).Count -ne $expectedSources.Count) { throw 'Incomplete graphics source inventory.' }
foreach ($source in $expectedSources) {
    $entry = @($verified.sources | Where-Object path -EQ $source)
    if ($entry.Count -ne 1 -or (Get-FileHash -LiteralPath $source).Hash -ne $entry[0].sha256) { throw "Missing, duplicate or stale source: $source" }
}
$expectedArtifacts = @('scripts\DefineSprite_600_ScreenOptionsGraphics\frame_1\DoAction.as','Controller.gfx','decompiled\scripts\DefineSprite_600_ScreenOptionsGraphics\frame_1\DoAction.as','resolution-policy.js','compiled.xml')
if ($Subtitles) { $expectedArtifacts += @('subtitle-handler.js','structure\MainV2-scripts\__Packages\rs\ui\ListItem.as') }
if (@($verified.artifacts).Count -ne $expectedArtifacts.Count) { throw 'Incomplete graphics artifact inventory.' }
foreach ($artifact in $expectedArtifacts) {
    $entry = @($verified.artifacts | Where-Object path -CEQ $artifact)
    $artifactPath = Join-Path $gfx $artifact
    if ($entry.Count -ne 1 -or (Get-FileHash -LiteralPath $artifactPath).Hash -ne $entry[0].sha256 -or (Get-Item -LiteralPath $artifactPath).Length -ne $entry[0].size) { throw "Stale graphics artifact: $artifact" }
}
$original = Join-Path $builderRoot 'extracted/frontend-retail/Frontend.umap'
$originalHash = '271916B888F83374122AF0FCCC5C685804F4C8286A92A772CD71E4F48A00F2CC'
if ((Get-FileHash -LiteralPath $original).Hash -ne $originalHash) { throw 'Original Frontend package identity mismatch.' }
$console = Join-Path $PSScriptRoot '../Invoke-BatmanConsoleTool.ps1'
$patcher = Join-Path $builderRoot 'tools/NativeSubtitleExePatcher/BmGameGfxPatcher'
& $console -FilePath dotnet -Arguments @('build',(Join-Path $patcher 'BmGameGfxPatcher.csproj'),'-c','Release','--no-restore','--no-incremental','--disable-build-servers','-nr:false','-p:UseSharedCompilation=false')
$patcherDll = Join-Path $patcher 'bin/Release/net8.0/BmGameGfxPatcher.dll'
New-Item -ItemType Directory -Path $output | Out-Null
$replacement = Join-Path $gfx 'Controller.gfx'
if ($ComparisonSet) {
    $set = (Resolve-Path -LiteralPath $ComparisonSet).Path
    $project = Join-Path $PSScriptRoot 'ComparisonBuilder/ComparisonBuilder.csproj'
    $compiled = Join-Path $output 'MainV2-comparisons.gfx'
    & $console -FilePath dotnet -Arguments @('build',$project,'-c','Release','-p:NuGetAudit=false','--disable-build-servers')
    $tool = Join-Path $PSScriptRoot 'ComparisonBuilder/bin/Release/net8.0-windows/ComparisonBuilder.dll'
    & $console -FilePath dotnet -Arguments @($tool,$replacement,$set,$compiled)
    $comparisonEvidence = @{manifest=(Get-FileHash -LiteralPath $set).Hash;builder=(Get-FileHash -LiteralPath $tool).Hash;movie=(Get-FileHash -LiteralPath $compiled).Hash}
    $replacement = $compiled
}
$manifest = Join-Path $output 'patch.json'
$definition = @{name='Isolated live graphics UI';patches=@(@{owner='MainMenu';exportName='MainV2';exportType='GFxMovieInfo';replacementPath=$replacement;payloadMagic='GFX'})}
[IO.File]::WriteAllText($manifest,($definition | ConvertTo-Json -Depth 6))
$target = Join-Path $output 'Frontend.umap'
& $console -FilePath dotnet -Arguments @($patcherDll,'patch','--package',$original,'--manifest',$manifest,'--output',$target)
$extracted = Join-Path $output 'MainV2-extracted.gfx'
& $console -FilePath dotnet -Arguments @($patcherDll,'extract-gfx','--package',$target,'--owner','MainMenu','--name','MainV2','--output',$extracted)
if ((Get-FileHash -LiteralPath $replacement).Hash -ne (Get-FileHash -LiteralPath $extracted).Hash) { throw 'Embedded graphics payload differs from verified GFx.' }
if ((Get-FileHash -LiteralPath $original).Hash -ne $originalHash) { throw 'Original package changed during staging.' }
$deltaPath = 'assets/deltas/Frontend.umap.hgdelta'
$delta = & (Join-Path $PSScriptRoot '../Build-Hgdelta.ps1') -BaseFile $original -TargetFile $target -OutputFile (Join-Path $output $deltaPath) -ChunkSize 65536
$resourceId = if ($Subtitles) { 'combinedFrontendPackage' } else { 'graphicsFrontendPackage' }
$files = @{virtualFiles=@(@{id=$resourceId;path='BmGame/CookedPC/Maps/Frontend/Frontend.umap';mode='delta-on-read';source=@{kind='delta-file';path=$deltaPath;chunkSize=65536;base=@{size=$delta.BaseSize;sha256=$delta.BaseSha256};target=@{size=$delta.TargetSize;sha256=$delta.TargetSha256}}})}
[IO.File]::WriteAllText((Join-Path $output 'files.json'),($files | ConvertTo-Json -Depth 8))
$deltaTestArguments = @((Join-Path $PSScriptRoot 'Test-GraphicsDelta.js'),$output)
if ($Subtitles) { $deltaTestArguments += '--subtitles' }
& $console -FilePath node -Arguments $deltaTestArguments
$resources = @('files.json',$deltaPath,'Frontend.umap','MainV2-extracted.gfx') | ForEach-Object {
    $resource = Join-Path $output $_
    @{path=$_;size=(Get-Item -LiteralPath $resource).Length;sha256=(Get-FileHash -LiteralPath $resource).Hash}
}
$report = @{outcome='Pass';scope='Graphics package injection and exact delta reconstruction; no runtime pack or installation';gfxReport=$reportPath;gfxReportSha256=(Get-FileHash -LiteralPath $reportPath).Hash;originalSha256=$originalHash;patcherSha256=(Get-FileHash -LiteralPath $patcherDll).Hash;resources=@($resources)}
if ($Subtitles) { $report.scope = 'Combined graphics and subtitle frontend injection and exact delta reconstruction; no runtime pack or installation' }
if ($ComparisonSet) { $report.comparisons = $comparisonEvidence }
[IO.File]::WriteAllText((Join-Path $output 'report.json'),($report | ConvertTo-Json -Depth 6))
$report | ConvertTo-Json -Depth 6
