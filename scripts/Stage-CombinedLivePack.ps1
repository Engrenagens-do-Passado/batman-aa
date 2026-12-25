param([Parameter(Mandatory=$true)][string]$OutputRoot,[Parameter(Mandatory=$true)][string]$WorkerBuildRoot,[string]$ComparisonSet)
<# .SYNOPSIS Rebuilds all component artifacts and assembles a fresh combined candidate; never installs or includes a hook DLL. #>
$ErrorActionPreference = 'Stop'
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$output = [IO.Path]::GetFullPath($OutputRoot)
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) { throw 'Require fresh repository output.' }
New-Item -ItemType Directory -Path $output | Out-Null
& (Join-Path $PSScriptRoot 'live-graphics/Stage-LiveGraphicsPack.ps1') -OutputRoot (Join-Path $output 'graphics') -WorkerBuildRoot $WorkerBuildRoot
& (Join-Path $PSScriptRoot 'live-subtitles/Stage-LiveSubtitlePack.ps1') -OutputRoot (Join-Path $output 'subtitles') -WorkerBuildRoot $WorkerBuildRoot
& (Join-Path $PSScriptRoot 'live-graphics/Test-ControllerRoundTrip.ps1') -OutputRoot (Join-Path $output 'combined-gfx') -Screen -Subtitles
& (Join-Path $PSScriptRoot 'live-graphics/Stage-GraphicsPackage.ps1') -GfxRoot (Join-Path $output 'combined-gfx') -OutputRoot (Join-Path $output 'combined-packages') -Subtitles -ComparisonSet $ComparisonSet
& (Join-Path $PSScriptRoot 'Assemble-CombinedLivePack.ps1') -ComponentsRoot $output -OutputRoot (Join-Path $output 'candidate')
