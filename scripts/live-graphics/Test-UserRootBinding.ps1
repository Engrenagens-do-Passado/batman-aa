param(
    [Parameter(Mandatory=$true)][string]$ExecutablePath,
    [Parameter(Mandatory=$true)][string]$NativeTestExe,
    [Parameter(Mandatory=$true)][string]$OutputRoot
)
<# .SYNOPSIS Checks the native user-root descriptor parser and offline vtable slots; never loads or launches the game. #>
$ErrorActionPreference='Stop'
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../..'))
$output=[IO.Path]::GetFullPath($OutputRoot)
$native=[IO.Path]::GetFullPath($NativeTestExe)
if (-not $output.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $output)) { throw 'Require fresh repository output.' }
if (-not $native.StartsWith($repo+'\output\',[StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($native) -cne 'HelenX86CountedWideStringBindingTests.exe') { throw 'Require the repository Win32 counted-string test.' }
$descriptor=Join-Path $PSScriptRoot 'user-root-string.json'
$document=Get-Content -LiteralPath $descriptor -Raw | ConvertFrom-Json
$image=(Get-Content -LiteralPath (Join-Path $PSScriptRoot 'engine-entrypoints.json') -Raw | ConvertFrom-Json).image
$console=Join-Path $PSScriptRoot '../Invoke-BatmanConsoleTool.ps1'
$parsed=@(& $console -FilePath $native -Arguments @($descriptor))
if ($parsed.Count -ne 2 -or $parsed[0] -cne 'COUNTED_STRING_CANDIDATE_PARSE_PASS' -or $parsed[1] -cne 'X86_COUNTED_WIDE_STRING_BINDING_PASS') { throw 'Actual descriptor did not pass the native parser and fixtures.' }
# Independent values preserve the existing backend's manager layout and three method slots.
if ($document.owner.rva -ne 36071360 -or $document.dataOffset -ne 8 -or $document.maximumCount -ne 32768 -or $document.vtable.rva -ne 32323520) { throw 'Manager layout differs from the supported backend.' }
$slots=@(@{Offset=4;Rva=1377520},@{Offset=80;Rva=1377264},@{Offset=84;Rva=1392944})
if (@($document.vtable.entries).Count -ne $slots.Count) { throw 'Manager method inventory differs.' }
$observed=(& $console -FilePath dotnet -Arguments @("$repo/output/discovery-cli/bin/HelenHook.Discovery/release/HelenHook.Discovery.dll",
    'read-rva',$ExecutablePath,'0x1ED37C0','88')) | ConvertFrom-Json
if ($image.sha256 -cne '4dac1f5e2ac6710b7378fdce74601f616f4753e3756cb5fda63c7519cc2eb028' -or $image.preferredImageBase -cne '0x400000' -or
    $observed.sha256 -cne $image.sha256 -or $observed.status -cne 'file-backed' -or $observed.rva -ne 32323520 -or $observed.length -ne 88 -or $observed.expectedBytes.Length -ne 176) { throw 'Offline table observation does not match supported image.' }
$verified=@()
foreach ($slot in $slots) {
    $entries=@($document.vtable.entries | Where-Object offset -EQ $slot.Offset)
    if ($entries.Count -ne 1 -or $entries[0].rva -ne $slot.Rva) { throw 'Manager method descriptor differs from its required role.' }
    $bytes=[byte[]]::new(4)
    for ($index=0;$index -lt 4;$index++) { $bytes[$index]=[Convert]::ToByte($observed.expectedBytes.Substring(($slot.Offset+$index)*2,2),16) }
    $pointer=[BitConverter]::ToUInt32($bytes,0)
    if ($pointer -ne (0x400000+$slot.Rva)) { throw 'Offline vtable method does not match the declared pointer.' }
    $verified += [ordered]@{offset=$slot.Offset;rva=$slot.Rva;observedPointer=$pointer}
}
New-Item -ItemType Directory -Path $output | Out-Null
$report=[ordered]@{outcome='Pass';scope='Native descriptor parsing and offline manager vtable slots, not live object or graphics integration';
    executableSha256=$observed.sha256;descriptorSha256=(Get-FileHash -LiteralPath $descriptor).Hash;
    nativeTestSha256=(Get-FileHash -LiteralPath $native).Hash;entries=$verified}
[IO.File]::WriteAllText((Join-Path $output 'report.json'),($report | ConvertTo-Json -Depth 8))
$report | ConvertTo-Json -Depth 8
