param([Parameter(Mandatory=$true)][string]$XmlPath)
<# .SYNOPSIS Checks compiled graphics row placement and routing identities, not just source-builder intent. #>
$ErrorActionPreference = 'Stop'
[xml]$geometry = Get-Content -LiteralPath $XmlPath -Raw
$screens = $geometry.SelectNodes("/swf/tags/item[@type='DefineSpriteTag' and @spriteId='600']")
if ($screens.Count -ne 1) { throw 'Require exactly one graphics sprite 600.' }
$rows = $screens[0].SelectNodes("subTags/item[@type='PlaceObject2Tag' and @placeFlagHasCharacter='true' and @characterId='290']")
if ($rows.Count -ne 15) { throw 'Require exactly fifteen initial graphics rows.' }
for ($index = 0; $index -lt 15; $index++) {
    $depth = 141 - $index * 8
    $matches = @($rows | Where-Object depth -EQ $depth)
    if ($matches.Count -ne 1 -or $matches[0].name -cne ('GraphicsRow'+($index+1)) -or
        $matches[0].matrix.translateX -ne -1805 -or $matches[0].matrix.translateY -ne (-4452+$index*540)) {
        throw "Compiled graphics row geometry mismatch at row $($index+1)."
    }
}
$buttons = $geometry.SelectNodes("/swf/tags/item[@type='DefineSpriteTag' and @spriteId='333']/subTags/item[@type='PlaceObject2Tag' and @depth='37' and @placeFlagHasCharacter='true']")
if ($buttons.Count -ne 1 -or $buttons[0].name -cne 'Graphics' -or $buttons[0].characterId -ne 117) {
    throw 'Compiled options chooser lacks the expected Graphics button.'
}
'GRAPHICS_COMPILED_GEOMETRY_PASS'
