param(
    [Parameter(Mandatory=$true)][string]$ExecutablePath,
    [Parameter(Mandatory=$true)][string]$NativeTestExe,
    [Parameter(Mandatory=$true)][string]$OutputRoot
)
<# .SYNOPSIS Verifies pack entry-point data through the native parser and offline PE observations; never loads the selected game executable. #>
$ErrorActionPreference='Stop'
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$output=[IO.Path]::GetFullPath($OutputRoot)
$native=[IO.Path]::GetFullPath($NativeTestExe)
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) { throw 'Require fresh repository output.' }
if (-not $native.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($native) -cne 'HelenMainImageCodeBindingTests.exe') { throw 'Require the built repository native binding test.' }
$descriptorPath=Join-Path $PSScriptRoot 'engine-entrypoints.json'
$document=Get-Content -LiteralPath $descriptorPath -Raw | ConvertFrom-Json
if ($document.schemaVersion -ne 1 -or @($document.PSObject.Properties).Count -ne 3 -or @($document.image.PSObject.Properties).Count -ne 4) { throw 'Unexpected entry-point document schema.' }
$console=Join-Path $PSScriptRoot '../Invoke-BatmanConsoleTool.ps1'
$inspection=(& "$repo/tools/HelenHook.Discovery/Invoke-Discovery.ps1" -Arguments @('inspect',$ExecutablePath)) | ConvertFrom-Json
if ($inspection.sha256 -cne $document.image.sha256 -or $inspection.fileSize -ne $document.image.fileSize -or
    $inspection.architecture -cne $document.image.architecture -or $inspection.preferredImageBase -cne $document.image.preferredImageBase) { throw 'Selected executable does not match entry-point data.' }
# These independent role addresses come from the current verified session backend, not from discovery output.
$roles=[ordered]@{isOwnerThread=3233920;flushRendering=3314320;getBoolean=2245840;getInteger=2245120;findConfigFile=2236704;readConfigFile=2229408;applySettings=8650896;resizeViewport=11243984}
if (@($document.entryPoints).Count -ne $roles.Count) { throw 'Incomplete entry-point role inventory.' }
$seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
New-Item -ItemType Directory -Path $output | Out-Null
$observations=@()
foreach ($entry in $document.entryPoints) {
    if (@($entry.PSObject.Properties).Count -ne 2 -or -not ($roles.Keys -ccontains $entry.role) -or -not $seen.Add($entry.role) -or
        $entry.binding.rva -ne $roles[$entry.role]) { throw 'Unknown, duplicate or incorrectly mapped entry-point role.' }
    $candidate=Join-Path $output ($entry.role+'.json')
    [IO.File]::WriteAllText($candidate,($entry.binding | ConvertTo-Json -Depth 4))
    $parsed=@(& $console -FilePath $native -Arguments @($candidate))
    if ($parsed.Count -ne 2 -or $parsed[0] -cne ('MAIN_IMAGE_CODE_CANDIDATE_PASS '+$roles[$entry.role]) -or $parsed[1] -cne 'MAIN_IMAGE_CODE_BINDING_PASS') { throw 'Native descriptor parser did not validate the actual candidate.' }
    if ($entry.binding.expectedBytes.Length -ne 64) { throw 'Each current entry point requires its full 32-byte observation.' }
    $observed=(& $console -FilePath dotnet -Arguments @("$repo/output/discovery-cli/bin/HelenHook.Discovery/release/HelenHook.Discovery.dll",
        'read-rva',$ExecutablePath,('0x{0:X}' -f $roles[$entry.role]),'32')) | ConvertFrom-Json
    if ($observed.sha256 -cne $inspection.sha256 -or $observed.status -cne 'file-backed' -or
        $observed.rva -ne $roles[$entry.role] -or $observed.expectedBytes -cne $entry.binding.expectedBytes) { throw 'Offline code bytes differ from the pack descriptor.' }
    $observations += [ordered]@{role=$entry.role;rva=$observed.rva;expectedBytes=$observed.expectedBytes}
}
$report=[ordered]@{outcome='Pass';scope='Offline Batman entry-point bytes and native descriptor parsing; no game execution, memory writes or ABI approval';
    executableSha256=$inspection.sha256;descriptorSha256=(Get-FileHash -LiteralPath $descriptorPath).Hash;
    nativeTestSha256=(Get-FileHash -LiteralPath $native).Hash;entryPoints=$observations}
[IO.File]::WriteAllText((Join-Path $output 'report.json'),($report | ConvertTo-Json -Depth 8))
$report | ConvertTo-Json -Depth 8
