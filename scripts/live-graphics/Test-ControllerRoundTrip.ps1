param([Parameter(Mandatory=$true)][string]$OutputRoot,[switch]$Screen,[switch]$Subtitles)
<# .SYNOPSIS Compiles and decompiles a fresh controller fixture or full graphics shell; never installs or launches the game. #>
$ErrorActionPreference = 'Stop'
if ($Subtitles -and -not $Screen) { throw 'Subtitle composition requires the full graphics screen.' }
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$output = [IO.Path]::GetFullPath($OutputRoot)
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) {
    throw 'Require a fresh output directory beneath repository output.'
}
$inputGfx = Join-Path $repo 'games/HelenBatmanAA/builder/extracted/frontend/mainv2/frontend-mainv2.gfx'
if ((Get-FileHash -LiteralPath $inputGfx).Hash -ne '9389343FF180A04076907160C61A11AC1C592385DB5DC83EC916ABBEBAFCD956') {
    throw 'Original GFx identity mismatch.'
}
$console = Join-Path $PSScriptRoot '../Invoke-BatmanConsoleTool.ps1'
$ffdec = Join-Path $repo 'games/HelenBatmanAA/builder/extracted/ffdec/ffdec-cli.exe'
# This existing action slot is a compiler fixture only. Replacing it does not assemble a usable graphics screen.
$slot = 'DefineSprite_359_ScreenOptionsAudio/frame_1/DoAction.as'
if ($Screen) { $slot = 'DefineSprite_600_ScreenOptionsGraphics/frame_1/DoAction.as' }
$scripts = Join-Path $output 'scripts'
$source = Join-Path $scripts $slot
$compiled = Join-Path $output 'Controller.gfx'
$decompiled = Join-Path $output 'decompiled'
$finalXml = Join-Path $output 'compiled.xml'
$policy = Join-Path $output 'resolution-policy.js'
$compiler = Join-Path $repo 'tools/HelenScriptAuthoringProof/node_modules/typescript/bin/tsc'
& $console -FilePath node -Arguments @($compiler,'--strict','--target','ES5','--lib','ES2022','--module','none','--ignoreDeprecations','6.0','--noEmitOnError','--outFile',$policy,(Join-Path $PSScriptRoot '../policies/ResolutionPolicy.ts'))
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-ResolutionPolicy.js'),$policy)
$generatorArguments = @((Join-Path $PSScriptRoot 'Generate-Controller.js'),$source,$policy)
if ($Screen) { $generatorArguments += '--screen' }
& $console -FilePath node -Arguments $generatorArguments
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-CompiledController.js'),$source)
$structure = Join-Path $output 'structure'
if ($Screen) {
    & $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-Timeline.js'),$policy)
    $builder = Join-Path $repo 'games/HelenBatmanAA/builder/tools/NativeSubtitleExePatcher/SubtitleSizeModBuilder'
    & $console -FilePath dotnet -Arguments @('build',(Join-Path $builder 'SubtitleSizeModBuilder.csproj'),'-c','Release','--no-restore','--no-incremental','--disable-build-servers','-nr:false','-p:UseSharedCompilation=false')
    $structureCommand = if ($Subtitles) { 'build-live-combined-structure' } else { 'build-live-graphics-structure' }
    & $console -FilePath dotnet -Arguments @((Join-Path $builder 'bin/Release/net8.0/SubtitleSizeModBuilder.dll'),$structureCommand,'--root',(Join-Path $repo 'games/HelenBatmanAA/builder'),'--output-dir',$structure,'--frame-script',$source)
    & $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-LiveStructure.js'),$structure)
}
if ($Subtitles) {
    $subtitleRoot = Join-Path $PSScriptRoot '../live-subtitles'
    $subtitleBundle = Join-Path $output 'subtitle-handler.js'
    $subtitleClass = Join-Path $structure 'MainV2-scripts/__Packages/rs/ui/ListItem.as'
    $originalClass = Join-Path $repo 'games/HelenBatmanAA/builder/extracted/pause/pause-ffdec-export/scripts/__Packages/rs/ui/ListItem.as'
    & $console -FilePath node -Arguments @($compiler,'--strict','--target','ES2022','--lib','ES2022','--module','none','--ignoreDeprecations','6.0','--noEmitOnError','--outFile',$subtitleBundle,(Join-Path $subtitleRoot 'handler.ts'))
    & $console -FilePath node -Arguments @((Join-Path $subtitleRoot 'Test-Handler.js'),$subtitleBundle)
    & $console -FilePath node -Arguments @((Join-Path $subtitleRoot 'Generate-Frontend.js'),$originalClass,$subtitleBundle,$subtitleClass)
    & $console -FilePath node -Arguments @((Join-Path $subtitleRoot 'Test-Frontend.js'),$subtitleClass)
    & $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-CombinedStructure.js'),$structure)
    & $console -FilePath node -Arguments @((Join-Path $subtitleRoot 'Test-RowAssets.js'),(Join-Path $structure 'MainV2-scripts'),'359','290')
}
$profile = Join-Path $output 'ffdec-profile'
New-Item -ItemType Directory -Path $profile | Out-Null
$taskPreviousAppData = [Environment]::GetEnvironmentVariable('APPDATA','Process')
try {
    [Environment]::SetEnvironmentVariable('APPDATA',$profile,'Process')
    $importBase = $inputGfx
    $importScripts = $scripts
    if ($Screen) {
        $importBase = Join-Path $output 'structural.gfx'
        $importScripts = Join-Path $structure 'MainV2-scripts'
        & $console -FilePath $ffdec -Arguments @('-xml2swf',(Join-Path $structure 'MainV2.xml'),$importBase) | Select-Object -Last 3
    }
    & $console -FilePath $ffdec -Arguments @('-importScript',$importBase,$compiled,$importScripts) | Select-Object -Last 3
    & $console -FilePath $ffdec -Arguments @('-export','script',$decompiled,$compiled) | Select-Object -Last 3
    if ($Screen) { & $console -FilePath $ffdec -Arguments @('-swf2xml',$compiled,$finalXml) | Select-Object -Last 3 }
} finally {
    [Environment]::SetEnvironmentVariable('APPDATA',$taskPreviousAppData,'Process')
}
$recovered = Join-Path (Join-Path $decompiled 'scripts') $slot
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-CompiledController.js'),$recovered)
if ($Screen) {
    & $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-Timeline.js'),$policy,$recovered)
    & $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-FrontendRows.js'),$policy,(Join-Path $decompiled 'scripts'))
    & $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-FrontendResolution.js'),$policy,(Join-Path $decompiled 'scripts'))
    & (Join-Path $PSScriptRoot 'Test-CompiledGeometry.ps1') -XmlPath $finalXml
}
if ($Subtitles) {
    & $console -FilePath node -Arguments @((Join-Path $subtitleRoot 'Test-Frontend.js'),(Join-Path $decompiled 'scripts/__Packages/rs/ui/ListItem.as'))
    & $console -FilePath node -Arguments @((Join-Path $subtitleRoot 'Test-RowAssets.js'),(Join-Path $decompiled 'scripts'),'359','290')
    & $console -FilePath node -Arguments @((Join-Path $subtitleRoot 'Test-Accessibility.js'),(Join-Path $decompiled 'scripts'),$subtitleBundle)
    [xml]$combinedGeometry = Get-Content -LiteralPath $finalXml -Raw
    $subtitleRows = $combinedGeometry.SelectNodes("/swf/tags/item[@type='DefineSpriteTag' and @spriteId='359']/subTags/item[@type='PlaceObject2Tag' and @depth='61' and @placeFlagHasCharacter='true']")
    if ($subtitleRows.Count -ne 1 -or $subtitleRows[0].name -cne 'SubtitleSize' -or $subtitleRows[0].characterId -ne 290 -or $subtitleRows[0].matrix.translateY -ne 5310) { throw 'Combined GFx subtitle row geometry mismatch.' }
}
$artifactPaths = @($source,$compiled,$recovered,$policy)
if ($Screen) { $artifactPaths += $finalXml }
if ($Subtitles) { $artifactPaths += @($subtitleBundle,$subtitleClass) }
$artifacts = $artifactPaths | ForEach-Object {
    @{path=$_.Substring($output.Length+1);sha256=(Get-FileHash -LiteralPath $_).Hash;size=(Get-Item -LiteralPath $_).Length}
}
$sourcePaths = @('Generate-Controller.js','Test-CompiledController.js','GraphicsReadMethods.as.inc','GraphicsDraftMethods.as.inc','GraphicsRowMethods.as.inc','GraphicsScreenMethods.as.inc','GraphicsCatalogMethods.as.inc','GraphicsResolutionMethods.as.inc','../policies/ResolutionPolicy.ts','../policies/ResolutionMode.ts','Test-ResolutionPolicy.js')
if ($Screen) {
    $sourcePaths += @('GraphicsTimeline.as.inc','Test-LiveStructure.js','Test-Timeline.js','Test-FrontendRows.js','Test-FrontendResolution.js','Test-CompiledGeometry.ps1')
}
$sourcePaths += @('Test-ControllerRoundTrip.ps1','../Invoke-BatmanConsoleTool.ps1')
if ($Subtitles) { $sourcePaths += @('Test-CombinedStructure.js','../live-subtitles/handler.ts','../live-subtitles/SubtitleEvents.ts','../policies/SubtitlePolicy.ts','../live-subtitles/SubtitleMethods.as.inc','../live-subtitles/Generate-Frontend.js','../live-subtitles/Test-Handler.js','../live-subtitles/Test-Frontend.js','../live-subtitles/Test-RowAssets.js') }
if ($Subtitles) { $sourcePaths += @('../live-subtitles/Test-Accessibility.js','../live-subtitles/profile-template.json','../live-subtitles/pack/builds/steam-goty-1.0/hooks.json') }
$sources = $sourcePaths | ForEach-Object {
    $sourcePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot $_))
    @{path=$sourcePath;sha256=(Get-FileHash -LiteralPath $sourcePath).Hash}
}
if ($Screen) {
    $sources += @(Get-ChildItem -LiteralPath $builder -File | Where-Object {$_.Extension -in @('.cs','.csproj')} | ForEach-Object {
        @{path=$_.FullName;sha256=(Get-FileHash -LiteralPath $_.FullName).Hash}
    })
}
$report = @{outcome='Pass';scope='Controller-only GFx compiler fixture; not an installable or playable menu';inputSha256=(Get-FileHash -LiteralPath $inputGfx).Hash;artifacts=@($artifacts);sources=@($sources)}
if ($Screen) { $report.scope = 'Full graphics shell GFx compiler round trip; not installed or game-runtime verified' }
if ($Subtitles) { $report.scope = 'Combined graphics and subtitle frontend GFx round trip; not installed or game-runtime verified' }
[IO.File]::WriteAllText((Join-Path $output 'report.json'),($report | ConvertTo-Json -Depth 6))
$report | ConvertTo-Json -Depth 6
