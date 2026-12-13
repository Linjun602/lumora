# Batch-render bead photos for catalog.csv rows that have a "render" prompt and no photo yet.
# Usage (key is read from an environment variable, never stored on disk):
#   $env:BEAD_API_KEY = "<your key>"
#   powershell -ExecutionPolicy Bypass -File .\tools\render_catalog.ps1            # render all missing
#   powershell -ExecutionPolicy Bypass -File .\tools\render_catalog.ps1 -Only wqp,kun   # just these ids
#   powershell -ExecutionPolicy Bypass -File .\tools\render_catalog.ps1 -DryRun     # list what would render
param([string[]]$Only, [switch]$DryRun, [int]$Parallel = 2, [string]$Model = "gpt-image-2", [int]$Size = 240)

$root  = Split-Path $PSScriptRoot -Parent
$csv   = Join-Path $root "catalog.csv"
$beads = Join-Path $root "beads"
$raw   = Join-Path $PSScriptRoot "raw"
New-Item -ItemType Directory -Force $raw, $beads | Out-Null

$rows = Import-Csv $csv -Encoding UTF8 | Where-Object { $_.render -and -not $_.photo -and -not (Test-Path (Join-Path $beads ($_.id + '.png'))) }
if ($Only) { $rows = $rows | Where-Object { $Only -contains $_.id } }
"{0} bead(s) to render" -f @($rows).Count
if ($DryRun) { $rows | ForEach-Object { "  {0,-6} {1}" -f $_.id, $_.name_zh }; return }
$key = $env:BEAD_API_KEY
if (-not $key) { throw "Set `$env:BEAD_API_KEY first." }

$gen = {
  param($id, $desc, $out, $key, $model)
  $prompt = "Studio macro product photo of exactly one loose jewelry bead: $desc. Only one bead, perfectly centered, filling about 90% of the frame, viewed straight on, drill hole not visible, soft diffused top-left lighting, natural texture and inclusions, crisp focus, photorealistic jewelry catalog quality. Transparent background, no shadow, no surface, no text, no props."
  $body = @{ model=$model; prompt=$prompt; size="1024x1024"; n=1; background="transparent"; output_format="png"; quality="medium" } | ConvertTo-Json
  $file = Join-Path $out "$id.png"
  for ($try = 1; $try -le 2; $try++) {
    try {
      $r = Invoke-RestMethod -Uri "https://api.wlzxapi.com/v1/images/generations" -Method Post -Headers @{Authorization="Bearer $key"} -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 300
      $d = $r.data[0]
      if ($d.b64_json) { [IO.File]::WriteAllBytes($file, [Convert]::FromBase64String($d.b64_json)) }
      elseif ($d.url) { Invoke-WebRequest -Uri $d.url -OutFile $file -TimeoutSec 120 }
      return "OK  $id"
    } catch { $err = $_.Exception.Message }
  }
  "ERR $id $err"
}

$jobs = @()
foreach ($r in $rows) {
  if (Test-Path (Join-Path $raw ($r.id + '.png'))) { continue }
  while (@($jobs | Where-Object State -eq 'Running').Count -ge $Parallel) { Start-Sleep 3 }
  $jobs += Start-Job -ScriptBlock $gen -ArgumentList $r.id, $r.render, $raw, $key, $Model
}
if ($jobs) { $jobs | Wait-Job | Receive-Job; $jobs | Remove-Job }

# Crop to the bead and shrink to $Size px into beads\
Add-Type -AssemblyName System.Drawing
function New-Canvas([int]$w, [int]$h) { $b = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb); $g = [System.Drawing.Graphics]::FromImage($b); $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'; $g.PixelOffsetMode = 'HighQuality'; $g.Clear([System.Drawing.Color]::Transparent); , @($b, $g) }
foreach ($r in $rows) {
  $src = Join-Path $raw ($r.id + '.png'); if (-not (Test-Path $src)) { continue }
  $img = [System.Drawing.Image]::FromFile($src)
  $s = 300; $c = New-Canvas $s $s; $c[1].DrawImage($img, 0, 0, $s, $s); $c[1].Dispose(); $sm = $c[0]
  $x0 = $s; $y0 = $s; $x1 = 0; $y1 = 0
  for ($y = 0; $y -lt $s; $y++) { for ($x = 0; $x -lt $s; $x++) { if ($sm.GetPixel($x, $y).A -gt 40) { if ($x -lt $x0) { $x0 = $x }; if ($x -gt $x1) { $x1 = $x }; if ($y -lt $y0) { $y0 = $y }; if ($y -gt $y1) { $y1 = $y } } } }
  $sm.Dispose(); if ($x1 -le $x0) { $x0 = 0; $y0 = 0; $x1 = $s - 1; $y1 = $s - 1 }
  $kx = $img.Width / $s; $ky = $img.Height / $s
  $side = [Math]::Max(($x1 - $x0 + 1) * $kx, ($y1 - $y0 + 1) * $ky)
  $cx = ($x0 + $x1 + 1) / 2 * $kx; $cy = ($y0 + $y1 + 1) / 2 * $ky
  $c = New-Canvas $Size $Size
  $c[1].DrawImage($img, (New-Object System.Drawing.RectangleF 0, 0, $Size, $Size), (New-Object System.Drawing.RectangleF ([float]($cx - $side / 2)), ([float]($cy - $side / 2)), ([float]$side), ([float]$side)), [System.Drawing.GraphicsUnit]::Pixel)
  $c[1].Dispose(); $out = Join-Path $beads ($r.id + '.png'); $c[0].Save($out, [System.Drawing.Imaging.ImageFormat]::Png); $c[0].Dispose(); $img.Dispose()
  "saved beads\{0}.png" -f $r.id
}
