param([Parameter(Mandatory=$true)][string]$OutputRoot,[switch]$DedicatedRows)
<# .SYNOPSIS Compiles the real subtitle entry and menu class, round-trips original GFx copies, and tests emitted behavior without installing a game pack. #>
$ErrorActionPreference='Stop'
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$output=[IO.Path]::GetFullPath($OutputRoot)
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) {
    throw 'Require a fresh directory beneath repository output.'
}
$extracted=Join-Path $repo 'games/HelenBatmanAA/builder/extracted'
$originalClass=Join-Path $extracted 'pause/pause-ffdec-export/scripts/__Packages/rs/ui/ListItem.as'
$inputs=@(
    @{Name='Pause';Sprite='394';Character='322';Y='5850';Path=(Join-Path $extracted 'pause/Pause-extracted.gfx');Hash='0426443F03642194D888199D7BB190DE48E3F7C7EB589FB9E8D732728330A630'},
    @{Name='MainV2';Sprite='359';Character='290';Y='5310';Path=(Join-Path $extracted 'frontend/mainv2/frontend-mainv2.gfx');Hash='9389343FF180A04076907160C61A11AC1C592385DB5DC83EC916ABBEBAFCD956'}
)
foreach ($inputAsset in $inputs) {
    if ((Get-FileHash -LiteralPath $inputAsset.Path).Hash -ne $inputAsset.Hash) {
        throw "Original GFx identity mismatch: $($inputAsset.Name)"
    }
}
$console=Join-Path $repo 'games/HelenBatmanAA/scripts/Invoke-BatmanConsoleTool.ps1'
$compiler=Join-Path $repo 'tools/HelenScriptAuthoringProof/node_modules/typescript/bin/tsc'
$ffdec=Join-Path $extracted 'ffdec/ffdec-cli.exe'
$bundle=Join-Path $output 'handler.js'
$scripts=Join-Path $output 'scripts'
$generatedClass=Join-Path $scripts '__Packages/rs/ui/ListItem.as'
New-Item -ItemType Directory -Path $output,(Join-Path $output 'ffdec-profile') | Out-Null
& $console -FilePath node -Arguments @($compiler,'--strict','--target','ES2022','--lib','ES2022','--module','none','--ignoreDeprecations','6.0','--outFile',$bundle,(Join-Path $PSScriptRoot 'handler.ts'))
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-Handler.js'),$bundle)
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Generate-Frontend.js'),$originalClass,$bundle,$generatedClass)
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-Frontend.js'),$generatedClass)
$structure=Join-Path $output 'structure'
if ($DedicatedRows) {
    $builder=Join-Path $repo 'games/HelenBatmanAA/builder/tools/NativeSubtitleExePatcher/SubtitleSizeModBuilder'
    & $console -FilePath dotnet -Arguments @('build',(Join-Path $builder 'SubtitleSizeModBuilder.csproj'),'-c','Release','--no-restore','--no-incremental','--disable-build-servers')
    & $console -FilePath dotnet -Arguments @((Join-Path $builder 'bin/Release/net8.0/SubtitleSizeModBuilder.dll'),'build-live-subtitle-structure','--root',(Join-Path $repo 'games/HelenBatmanAA/builder'),'--output-dir',$structure)
}
$taskOriginalAppData=[Environment]::GetEnvironmentVariable('APPDATA','Process')
try {
    # FFDec's AppDirectoryProvider explicitly uses APPDATA on Windows. Scope it to these compiler children only.
    [Environment]::SetEnvironmentVariable('APPDATA',(Join-Path $output 'ffdec-profile'),'Process')
    foreach ($inputAsset in $inputs) {
        $compiled=Join-Path $output ($inputAsset.Name+'.gfx')
        $decompiled=Join-Path $output ($inputAsset.Name+'-decompiled')
        $sourceGfx=$inputAsset.Path
        $scriptSource=$scripts
        if ($DedicatedRows) {
            $sourceGfx=Join-Path $output ($inputAsset.Name+'-structural.gfx')
            $scriptSource=Join-Path $structure ($inputAsset.Name+'-scripts')
            $classDirectory=Join-Path $scriptSource '__Packages/rs/ui'
            New-Item -ItemType Directory -Path $classDirectory | Out-Null
            Copy-Item -LiteralPath $generatedClass -Destination (Join-Path $classDirectory 'ListItem.as')
            & $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-RowAssets.js'),$scriptSource,$inputAsset.Sprite,$inputAsset.Character)
            & $console -FilePath $ffdec -Arguments @('-xml2swf',(Join-Path $structure ($inputAsset.Name+'.xml')),$sourceGfx)
        }
        & $console -FilePath $ffdec -Arguments @('-importScript',$sourceGfx,$compiled,$scriptSource)
        & $console -FilePath $ffdec -Arguments @('-export','script',$decompiled,$compiled) | Select-Object -Last 3
        & $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-Frontend.js'),(Join-Path $decompiled 'scripts/__Packages/rs/ui/ListItem.as'))
        if ($DedicatedRows) {
            & $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-RowAssets.js'),(Join-Path $decompiled 'scripts'),$inputAsset.Sprite,$inputAsset.Character)
            $finalXml=Join-Path $output ($inputAsset.Name+'-final.xml')
            & $console -FilePath $ffdec -Arguments @('-swf2xml',$compiled,$finalXml)
            [xml]$geometry=Get-Content -LiteralPath $finalXml -Raw
            $rows=$geometry.SelectNodes("//item[@type='DefineSpriteTag' and @spriteId='$($inputAsset.Sprite)']/subTags/item[@type='PlaceObject2Tag' and @depth='61' and @placeFlagHasCharacter='true']")
            if ($rows.Count -ne 1 -or $rows[0].name -ne 'SubtitleSize' -or $rows[0].characterId -ne $inputAsset.Character -or $rows[0].matrix.translateY -ne $inputAsset.Y) {
                throw "Compiled dedicated row geometry mismatch: $($inputAsset.Name)"
            }
        }
    }
} finally {
    [Environment]::SetEnvironmentVariable('APPDATA',$taskOriginalAppData,'Process')
}
$artifacts=@()
foreach ($artifact in @($bundle,$generatedClass,(Join-Path $output 'Pause.gfx'),(Join-Path $output 'MainV2.gfx'))) {
    $artifacts += @{path=$artifact.Substring($output.Length+1).Replace('\','/');sha256=(Get-FileHash -LiteralPath $artifact).Hash;size=(Get-Item -LiteralPath $artifact).Length}
}
$scope=if($DedicatedRows){'Dedicated subtitle row GFx round trip; no game installation or pack staging'}else{'Class-only subtitle GFx round trip; no dedicated row or game installation'}
$sourcePaths=@(
    (Join-Path $PSScriptRoot 'handler.ts'),(Join-Path $PSScriptRoot 'SubtitleEvents.ts'),
    (Join-Path $PSScriptRoot '../policies/SubtitlePolicy.ts'),(Join-Path $PSScriptRoot 'SubtitleMethods.as.inc'),
    (Join-Path $PSScriptRoot 'Generate-Frontend.js'),(Join-Path $PSScriptRoot 'Test-Handler.js'),
    (Join-Path $PSScriptRoot 'Test-Frontend.js'),(Join-Path $PSScriptRoot 'Test-RowAssets.js'),$PSCommandPath,$console
)
if($DedicatedRows){$sourcePaths += @(Get-ChildItem -LiteralPath $builder -File | Where-Object {$_.Extension -in @('.cs','.csproj')} | Select-Object -ExpandProperty FullName)}
$sources=@($sourcePaths | ForEach-Object { @{path=[IO.Path]::GetFullPath($_);sha256=(Get-FileHash -LiteralPath $_).Hash} })
$report=@{outcome='Pass';scope=$scope;inputs=$inputs;artifacts=$artifacts;sources=$sources}
[IO.File]::WriteAllText((Join-Path $output 'report.json'),($report | ConvertTo-Json -Depth 6))
$report | ConvertTo-Json -Depth 6
