param(
    [Parameter(Mandatory=$true)][string]$CandidateRoot,
    [Parameter(Mandatory=$true)][string]$HostBuildRoot,
    [Parameter(Mandatory=$true)][string]$OutputRoot,
    [switch]$IncludeSkipVideos
)
<# .SYNOPSIS Tests an unchanged staged Batman pack with actual native loading and a temporary LPAC worker; redirects Documents only in the test resolver. #>
$ErrorActionPreference='Stop'
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$candidate=[IO.Path]::GetFullPath($CandidateRoot)
$hostBuild=[IO.Path]::GetFullPath($HostBuildRoot)
$output=[IO.Path]::GetFullPath($OutputRoot)
foreach ($inputRoot in @($candidate,$hostBuild)) {
    if (-not $inputRoot.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $inputRoot)) { throw 'Require repository-local candidate and host inputs.' }
}
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) { throw 'Require fresh repository fixture output.' }
$candidateHelen=Join-Path $candidate 'helengamehook'
$console=Join-Path $PSScriptRoot '../Invoke-BatmanConsoleTool.ps1'
& $console -FilePath node -Arguments @((Join-Path $PSScriptRoot 'Test-StagedPack.js'),$candidateHelen)
$inventory=Get-Content -LiteralPath (Join-Path $candidate 'report.json') -Raw | ConvertFrom-Json
if ($inventory.outcome -ne 'Pass' -or @($inventory.files).Count -ne 13) { throw 'Require a passed pack-only staging report.' }
foreach ($file in $inventory.files) {
    $filePath=[IO.Path]::GetFullPath((Join-Path $candidateHelen $file.path))
    if (-not $filePath.StartsWith($candidateHelen+'\',[StringComparison]::OrdinalIgnoreCase) -or
        (Get-FileHash -LiteralPath $filePath).Hash -ne $file.sha256 -or (Get-Item -LiteralPath $filePath).Length -ne $file.size) { throw 'Candidate inventory differs from staged bytes.' }
}
. (Join-Path $repo 'tools/ConsoleProcessPolicy.ps1')
$previousMode=[HelenConsoleProcessPolicy]::SetErrorMode(0x8003)
$process=$null
$recovery=$null
$installed=$false
$started=$false
$cleanup=$false
$failure=$null
try {
    $game=Join-Path $output 'game'
    New-Item -ItemType Directory -Path $game | Out-Null
    $helen=Join-Path $game 'helengamehook'
    Copy-Item -LiteralPath $candidateHelen -Destination $helen -Recurse
    if ($IncludeSkipVideos) {
        $skip=Join-Path $helen 'packs/batman-aa-skip-videos'
        New-Item -ItemType Directory -Path (Join-Path $skip 'builds/steam-goty-1.0') | Out-Null
        foreach ($relative in @('pack.json','builds/steam-goty-1.0/build.json')) {
            Copy-Item -LiteralPath (Join-Path $PSScriptRoot ('../skip-videos/pack/'+$relative)) -Destination (Join-Path $skip $relative)
        }
    }
    $worker=Join-Path $helen 'script-runtime/HelenLiveWorker.exe'
    $workerHash=(Get-FileHash -LiteralPath $worker).Hash
    $originalAcl=(Get-Acl -LiteralPath $worker).Sddl
    $config=Join-Path $output 'documents/Square Enix/Batman Arkham Asylum GOTY/BmGame/Config'
    New-Item -ItemType Directory -Path $config | Out-Null
    [IO.File]::WriteAllText((Join-Path $config 'BmEngine.ini'),"[Engine.HUD]`r`nConsoleFontSize=7`r`nOther=keep`r`n")
    [IO.File]::WriteAllText((Join-Path $config 'BmGame.ini'),"[Engine.HUD]`r`nConsoleFontSize=6`r`n")
    $profilePath=Join-Path $helen 'config/live-profiles/batman.subtitle.live.json'
    $profile=Get-Content -LiteralPath $profilePath -Raw | ConvertFrom-Json
    $profile.containerName='HelenHook.Script.'+[Guid]::NewGuid().ToString('N')
    [IO.File]::WriteAllText($profilePath,($profile | ConvertTo-Json -Depth 12))
    $hostPath=Join-Path $output 'BatmanLiveSubtitlePackTests.exe'
    Copy-Item -LiteralPath (Join-Path $hostBuild 'Release/BatmanLiveSubtitlePackTests.exe') -Destination $hostPath
    Add-Type -Path (Join-Path $repo 'tools/HelenSandboxProof/FixtureRecoveryOwner.cs')
    $recovery=[FixtureRecoveryOwner]::new($worker)
    & (Join-Path $repo 'tools/HelenScriptRuntime/Set-StartupScriptInstallation.ps1') -HelenRoot $helen -ProfileId batman.subtitle.live -Kind Live -Action Install
    $installed=$true
    $start=[Diagnostics.ProcessStartInfo]::new($hostPath)
    $start.UseShellExecute=$false
    $start.CreateNoWindow=$true
    $start.RedirectStandardOutput=$true
    $start.RedirectStandardError=$true
    $start.Arguments='"'+$output+'"'
    if ($IncludeSkipVideos) { $start.Arguments+=' --with-skip' }
    $process=[Diagnostics.Process]::new()
    $process.StartInfo=$start
    if (-not $process.Start()) { throw 'Staged pack fixture did not start.' }
    $started=$true
    $stdout=$process.StandardOutput.ReadToEndAsync()
    $stderr=$process.StandardError.ReadToEndAsync()
    if (-not $process.WaitForExit(45000)) { throw 'Staged pack fixture exceeded its outer deadline.' }
    if (-not [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout,$stderr),5000)) { throw 'Fixture output capture exceeded its deadline.' }
    [IO.File]::WriteAllText((Join-Path $output 'stdout.txt'),$stdout.Result)
    [IO.File]::WriteAllText((Join-Path $output 'stderr.txt'),$stderr.Result)
    if ($process.ExitCode -ne 0 -or $stderr.Result.Length -ne 0 -or $stdout.Result.Trim() -cne 'BATMAN_STAGED_LIVE_PACK_PASS') { throw 'Staged native pack fixture failed; inspect stdout.txt and stderr.txt.' }
} catch { $failure=$_.ToString() }
finally {
    try {
        if ($started -and -not $process.HasExited) {
            $process.Kill()
            if (-not $process.WaitForExit(5000)) { throw 'Owned subtitle fixture remains alive.' }
        }
        if ($null -ne $recovery) { $recovery.Recover((Join-Path $output 'ownership.log')) }
        if ($installed) {
            & (Join-Path $repo 'tools/HelenScriptRuntime/Set-StartupScriptInstallation.ps1') -HelenRoot $helen -ProfileId batman.subtitle.live -Kind Live -Action Remove
            $receipt=Get-Content -LiteralPath (Join-Path $helen 'config/live-profiles/batman.subtitle.live.installation.json') -Raw | ConvertFrom-Json
            if ($receipt.phase -cne 'Removed' -or (Get-Acl -LiteralPath $worker).Sddl -cne $originalAcl -or (Get-FileHash -LiteralPath $worker).Hash -cne $workerHash) { throw 'Fixture cleanup changed worker bytes or permissions.' }
        }
        $cleanup=$true
    } catch { $failure=([string]$failure)+"`nCLEANUP_FAILURE: "+$_.ToString() }
    finally {
        if ($null -ne $recovery) { $recovery.Dispose() }
        if ($null -ne $process) { $process.Dispose() }
        [void][HelenConsoleProcessPolicy]::SetErrorMode($previousMode)
    }
}
$report=@{outcome=$(if ($failure) {'Fail'} else {'Pass'});cleanup=$cleanup;failure=$failure;scope='Actual staged Batman subtitle pack with fixture Documents and temporary installed worker approval; no game or machine-code hook execution';candidateReportSha256=(Get-FileHash -LiteralPath (Join-Path $candidate 'report.json')).Hash}
$report.includeSkipVideos=[bool]$IncludeSkipVideos
if ($workerHash) { $report.workerSha256=$workerHash }
if ($hostPath -and (Test-Path -LiteralPath $hostPath)) { $report.hostSha256=(Get-FileHash -LiteralPath $hostPath).Hash }
[IO.File]::WriteAllText((Join-Path $output 'report.json'),($report | ConvertTo-Json -Depth 6))
$report | ConvertTo-Json -Depth 6
if ($failure) { exit 1 }
