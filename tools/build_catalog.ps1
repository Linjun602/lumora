# Rebuild the MATS data block inside index.html from catalog.csv.
# Run after editing catalog.csv or after render_catalog.ps1 adds new photos:
#   powershell -ExecutionPolicy Bypass -File .\tools\build_catalog.ps1
$root  = Split-Path $PSScriptRoot -Parent
$csv   = Join-Path $root "catalog.csv"
$html  = Join-Path $root "index.html"
$beads = Join-Path $root "beads"

$W='#ffffff #e4eaee #aab6bd'; $P='#ffe8ee #f4b6c6 #d0849b'; $A='#eadbff #a57ad6 #5b3790'; $C='#fff5d2 #f0cc66 #c48f22'; $SV='#ffffff #c9ced3 #7d858c'; $GD='#fff4c8 #e0b553 #9a6d17'
# look = "3 gradient colours | effect | accent"  (used when there is no photo, and for charms)
$LOOK = @{
 wq="$W|clear"; wqp='#ffffff #eef3f6 #b9c4cb|clear'; wa='#ffffff #efefeb #c9c8c0|cloud'; wqc="$W|needle|#ffffff"; wph='#ffffff #e9edf0 #b5bec5|cloud'
 pq="$P|cloud"; pqm='#ffe0ea #f39ab5 #c4607f|clear'; pqs="$P|sheen|#ffffff"; sb='#ffe6e6 #f2aaa8 #c56c6c|dots|#b42f3c'
 am="$A|clear"; lv='#f3ecff #cbb6ea #9579c0|cloud'; amu='#d9c2ff #7a3fc4 #3a1470|clear'; ame='#f1d9ff #b98ad8 #c79a3a|clear'; kun='#fbeaf6 #e2bde0 #a986b4|stripe|#ffffff'
 ct="$C|clear"; lq='#fbffd8 #e8ea78 #a8ad2a|clear'; gr='#fffdf3 #efe8d2 #c5b68a|needle|#c79a2e'; ti='#fffdf3 #ece4c8 #bba878|needle|#e0a82a'; bkr="$W|needle|#1d1e23"; gru="$W|needle|#3f8a46"
 sm='#ead9c7 #9a785b #553f2e|clear'; sml='#f4ebe0 #c8ad92 #8a6d52|clear'
 gp='#f4fbf1 #cde2c3 #8baf7c|needle|#4f8a46'; fsp='#f7fbf3 #dce9d2 #9fb68f|dots|#c0503c'; gdq='#f6f8ee #d6dfbf #8d9a6a|dots|#5d7a3a'
 ms='#ffffff #eef1f5 #c5cdd9|sheen|#8fb7ff'; rms='#ffffff #f1f3f7 #c8d0db|sheen|#4d8dff'; gms='#e3e4e6 #9fa3aa #5d6168|sheen|#e6ecff'; pms='#fff0e6 #f2c3a6 #c78b6a|sheen|#fff4e8'; lb='#a2abb4 #5d6671 #2c323a|sheen|#5fd0ff'
 ob='#5b5e68 #1d1e23 #060608|sheen|#c9a8ff'; rob='#5b5e68 #1d1e23 #060608|stripe|#9d7bff'; gob='#5b5e68 #1d1e23 #060608|sheen|#e8c26a'; ony='#4a4c52 #141518 #000000|opaque'; hem='#d8dce0 #6c7178 #2a2d31|metal'
 aq='#effaff #b4dfef #78b2cb|cloud'; lp='#5875d4 #23398f #101b4d|dots|#e0bb55'; kya='#9fc0ef #4c7ccc #24438a|stripe|#c9dcf7'; sod='#5b72b8 #2a3f86 #142250|stripe|#e8eef8'; apa='#9fe0e6 #36a7b8 #17616d|cloud'; lar='#d8f2fb #8fcfe6 #4f9ab8|stripe|#ffffff'; tqs='#b6eee6 #4fc2b8 #22857c|stripe|#7a5a3a'
 ny='#f6a07c #cf4a2b #862212|opaque'; ga='#d64a5e #7a1324 #3a060f|clear'; car='#ffb27c #e0612a #9a3110|cloud'; rho='#ffd3dc #e8899c #a8475e|stripe|#ffeef2'; rhq='#fff3f0 #f1cfc8 #c99a92|needle|#c2262c'; sun='#ffcf9e #e98a45 #a5501b|dots|#ffdf9a'
 te='#f2c97c #a96d22 #57340f|stripe|#f7d68a'; smt='#f4c99a #b06a32 #6a3812|clear'
 tq='#dcf5ee #86c8b8 #4b9282|opaque'; pr='#f3fbe2 #cfe6a5 #95b566|cloud'; nep='#5c8f5a #2e5e33 #13321a|opaque'; mal='#6fd09a #1f8a52 #0b4a2a|stripe|#0b4a2a'; ave='#cfeed6 #6bbd82 #2f7a47|dots|#e9fff0'; flu='#e8dbff #a9d8c6 #5e8f9a|stripe|#b48fe0'
 gtm='#d6f5c8 #6fbf5a #2f7a28|clear'; rtm='#ffd1e0 #b4e09a #e8c95a|clear'
 how='#ffffff #eeeeec #c3c3bd|stripe|#9a9a95'; wch='#ffffff #f2f4f6 #ccd3d9|cloud'
 sp4s="$SV|metal"; sp4g="$GD|metal"; s925="$SV|metal"; sgf="$GD|metal"; srh="$SV|rondelle|#ffffff"; cap="$GD|flower|#9a6d17"
 pd1="$GD|tassel"; pd2="$SV|heart"; bw6="$SV|bow"; pmo="$GD|charm|moon"; pst="$GD|charm|star"; pcl="$SV|charm|clover"; pbf="$SV|charm|butterfly"; pin="$GD|charm|letter"
 pl='#ffffff #f5efe8 #d5c9bc|pearl|#ffd9e3'; plb='#ffffff #f2ece4 #cfc2b2|nugget'; pls='#ffffff #f5efe8 #d5c9bc|pearl|#ffd9e3'; shp='#ffffff #f7f5f2 #d9d3cb|pearl|#fff3e0'; mop='#ffffff #e9eef2 #c3ccd6|sheen|#ffc9e6'
 nu1="$W|nugget"; nu2="$A|nugget"; nu3="$P|nugget"; nu4="$C|nugget"; nu5='#f4fbf1 #cde2c3 #8baf7c|nugget'; nu6='#effaff #b4dfef #78b2cb|nugget'; nu7='#ffffff #eef1f5 #c5cdd9|nugget'; nu8='#a2abb4 #5d6671 #2c323a|nugget'; nu9='#ffe6e6 #f2aaa8 #c56c6c|nugget'
 cfl="$P|flower|#d0849b"; fam="$A|facet"; fwq="$W|facet"; fpq="$P|facet"
 sd='#9b4b3b #5a1f17 #2a0b07|wood|#2a0904'; ag='#8b7555 #4f3f29 #251b0f|wood|#21170c'; nan='#e8c77a #b68a3a #6e4e18|wood|#fff0b8'; vgs='#9aa86a #5d6a34 #2c3416|wood|#1f2610'; san='#ecd2a6 #c49a62 #85602f|wood|#8a6533'
 bd='#fff7e4 #e9d7b0 #b59a66|dots|#7a6040'; rud='#c27a4a #7f4220 #3d1d0b|wood|#2c1406'; fen='#f0d7a8 #c79d5e #86602c|dots|#5a3c18'; wjb='#fffdf6 #f1e9d6 #c9bc9c|opaque'
}
$TONE = @{ '白'=$W; '粉'=$P; '紫'=$A; '黄'=$C; '绿'='#e8f3e2 #9cc48e #4f7f45'; '蓝'='#e6f4fb #8cc4e0 #3f7fa6'; '红'='#f6a07c #c8442b #7a1d10'; '棕'='#ead9c7 #9a785b #553f2e'; '黑'='#5b5e68 #1d1e23 #060608' }
$GOLDTONE = '黄'
$files = @(Get-ChildItem $beads -Filter *.png | ForEach-Object { $_.BaseName })
$js = { param($s) "'" + ($s -replace "\\","\\" -replace "'","\'") + "'" }
$out = @(); $missing = @()
foreach ($r in (Import-Csv $csv -Encoding UTF8)) {
  $lk = $LOOK[$r.id]
  if (-not $lk -and $r.look) {
    # rows added from the mini-program list: colours from tone, effect from the look column
    $tc = $TONE[$r.tone]; if (-not $tc) { $tc = $W }
    if ($r.look -eq 'metal') { $tc = $(if ($r.tone -eq $GOLDTONE) { $GD } else { $SV }) }
    $lk = "$tc|$($r.look)"
  }
  if (-not $lk) { $missing += $r.id; $lk = "$W|clear" }
  $p = $lk.Split('|'); $fx = $p[1]; $k = if ($p.Count -gt 2) { $p[2] } else { '' }
  # photo for this material: <id>.png, else any <id><size>.png (vector charms never use photos)
  $ph = ''
  if ($fx -notin 'tassel','heart','bow','charm') {
    if ($files -contains $r.id) { $ph = $r.id } else { $ph = ($files | Where-Object { $_ -match ('^' + [regex]::Escape($r.id) + '(_?\d+)$') } | Select-Object -First 1) }
    if (-not $ph) { $ph = '' }
  }
  $f = @($r.id,$r.category,$r.subcategory,$r.name_zh,$r.name_en,$r.name_de,$r.sizes_mm,$r.price_cny,$r.tone,$p[0],$fx,$k,$ph) | ForEach-Object { & $js $_ }
  $out += '[' + ($f -join ',') + ']'
}
if ($missing) { Write-Warning ("No look defined for: " + ($missing -join ', ') + " (using plain clear)") }
$block = "/*MATS*/const MATS=[`n" + ($out -join ",`n") + "];`nconst PHOTOS=new Set([" + (($files | ForEach-Object { & $js $_ }) -join ',') + "]);/*END MATS*/"
$text = [IO.File]::ReadAllText($html, [Text.Encoding]::UTF8)
$re = [regex]'(?s)/\*MATS\*/.*?/\*END MATS\*/'
if (-not $re.IsMatch($text)) { throw "MATS markers not found in index.html" }
$text = $re.Replace($text, { param($m) $block }, 1)
[IO.File]::WriteAllText($html, $text, (New-Object Text.UTF8Encoding $false))
"{0} materials written, {1} photo files known" -f $out.Count, $files.Count
