# Build the supplier SKU sheet (Excel with a picture in every row) from catalog.csv and beads/.
#   powershell -ExecutionPolicy Bypass -File .\tools\export_sku.ps1
# Output: 采购\OMGem_材料SKU表_<date>.xlsx  (the 采购 folder is git-ignored: internal, never published)
param([int]$Thumb = 120)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$rows = Import-Csv (Join-Path $root 'catalog.csv') -Encoding UTF8
$beads = Join-Path $root 'beads'
$outDir = Join-Path $root '采购'; New-Item -ItemType Directory -Force $outDir | Out-Null
$tmp = Join-Path $env:TEMP ('hs_sku_' + [guid]::NewGuid().ToString('N').Substring(0, 8)); New-Item -ItemType Directory $tmp | Out-Null

# colours of every material from the site's data block (used to draw a swatch when there is no picture)
$html = [IO.File]::ReadAllText((Join-Path $root 'index.html'))
$cols = @{}
foreach ($m in [regex]::Matches($html, "(?m)^\['([^']+)',(?:'[^']*',){8}'([^']*)'")) { $cols[$m.Groups[1].Value] = $m.Groups[2].Value }
$files = @(Get-ChildItem $beads -File | Where-Object { $_.Extension -in '.png', '.jpg' } | ForEach-Object { $_.BaseName })

function New-Thumb([string]$src, [string]$dst) {
  $im = [Drawing.Image]::FromFile($src)
  try {
    $bmp = New-Object Drawing.Bitmap $Thumb, $Thumb; $g = [Drawing.Graphics]::FromImage($bmp)
    $g.Clear([Drawing.Color]::White); $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'
    $k = [Math]::Min($Thumb / $im.Width, $Thumb / $im.Height); $w = $im.Width * $k; $h = $im.Height * $k
    $g.DrawImage($im, ($Thumb - $w) / 2, ($Thumb - $h) / 2, $w, $h); $g.Dispose(); $bmp.Save($dst, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
  } finally { $im.Dispose() }
}
function New-Swatch([string]$colours, [string]$dst) {
  $c = @($colours.Split(' ') | Where-Object { $_ }); if ($c.Count -lt 3) { $c = '#ffffff', '#e4eaee', '#aab6bd' }
  $bmp = New-Object Drawing.Bitmap $Thumb, $Thumb; $g = [Drawing.Graphics]::FromImage($bmp); $g.Clear([Drawing.Color]::White); $g.SmoothingMode = 'AntiAlias'
  $r = New-Object Drawing.RectangleF 14, 14, ($Thumb - 28), ($Thumb - 28)
  $path = New-Object Drawing.Drawing2D.GraphicsPath; $path.AddEllipse($r)
  $br = New-Object Drawing.Drawing2D.PathGradientBrush $path
  $br.CenterPoint = New-Object Drawing.PointF ($Thumb * .4), ($Thumb * .36)
  $br.CenterColor = [Drawing.ColorTranslator]::FromHtml($c[0]); $br.SurroundColors = @([Drawing.ColorTranslator]::FromHtml($c[2]))
  $blend = New-Object Drawing.Drawing2D.ColorBlend 3
  $blend.Colors = @([Drawing.ColorTranslator]::FromHtml($c[2]), [Drawing.ColorTranslator]::FromHtml($c[1]), [Drawing.ColorTranslator]::FromHtml($c[0])); $blend.Positions = @(0, .5, 1)
  $br.InterpolationColors = $blend
  $g.FillPath($br, $path); $g.DrawEllipse((New-Object Drawing.Pen ([Drawing.Color]::FromArgb(90, 0, 0, 0)), 1), $r)
  $g.Dispose(); $bmp.Save($dst, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}

$code = @{ '水晶' = 'CR'; '天然石' = 'ST'; '配饰' = 'AC'; '随型' = 'FR'; '文玩' = 'WD' }
$srcName = @{ '有' = '实拍图'; 'mp' = '参考截图'; 'lgs' = '灵感石同款渲染'; '矢量' = '示意图' }
$data = New-Object System.Collections.Generic.List[object]
$n = 0
foreach ($r in $rows) {
  $sizes = $r.sizes_mm.Split('/') | Where-Object { $_ }
  foreach ($s in $sizes) {
    $n++
    $sz = if ($s -match '^\d+$') { '{0:00}' -f [int]$s } else { $s.Replace('.', 'P') }
    $sku = 'OMG-{0}-{1}-{2}' -f $code[$r.category], $r.id.ToUpper(), $sz
    # same picture rule as the site: a size-specific photo first, then the material's own
    $pic = @("$($r.id)$s", "$($r.id)_$s", $r.id) | Where-Object { $files -contains $_ } | Select-Object -First 1
    if (-not $pic) { $pic = $files | Where-Object { $_ -match ('^' + [regex]::Escape($r.id) + '(_?\d+)$') } | Select-Object -First 1 }
    $tpath = Join-Path $tmp "$n.png"
    if ($pic) {
      $f = Get-ChildItem $beads -File | Where-Object { $_.BaseName -eq $pic } | Select-Object -First 1
      New-Thumb $f.FullName $tpath
      $src = if ($srcName[$r.photo]) { $srcName[$r.photo] } else { 'AI效果图' }
    } else { New-Swatch $cols[$r.id] $tpath; $src = '示意色块' }
    $note = if ($r.note -and $r.note -notmatch 'mini-program') { $r.note } else { '' }
    if ($r.category -in '配饰', '随型') { $note = ('暂不采购（网站显示即将上架） ' + $note).Trim() }
    $data.Add([pscustomobject]@{ No = $n; Sku = $sku; Cat = $r.category; Sub = $r.subcategory; Name = $r.name_zh; Size = $s; Tone = $r.tone; Src = $src; Note = $note; En = $r.name_en; Thumb = $tpath; First = ($s -eq $sizes[0]) })
  }
}
"{0} materials, {1} SKUs; pictures ready" -f $rows.Count, $data.Count

$xl = New-Object -ComObject Excel.Application; $xl.Visible = $false; $xl.DisplayAlerts = $false; $xl.ScreenUpdating = $false
try {
  $wb = $xl.Workbooks.Add(); while ($wb.Worksheets.Count -gt 1) { $wb.Worksheets.Item(2).Delete() }
  $ws = $wb.Worksheets.Item(1); $ws.Name = 'SKU清单'
  $head = '序号', 'SKU编码', '图片', '大类', '小类', '品名', '尺寸(mm)', '色系', '图片来源', '要求/备注', '英文名', '供应商报价(元/颗)', '起订量', '货期(天)', '供应商备注'
  $R = $data.Count + 1; $arr = New-Object 'object[,]' $R, $head.Count
  for ($j = 0; $j -lt $head.Count; $j++) { $arr[0, $j] = [string]$head[$j] }
  for ($i = 0; $i -lt $data.Count; $i++) {
    $d = $data[$i]; $v = $d.No, $d.Sku, '', $d.Cat, $d.Sub, $d.Name, $d.Size, $d.Tone, $d.Src, $d.Note, $d.En, '', '', '', ''
    for ($j = 0; $j -lt $v.Count; $j++) { $x = $v[$j]; $arr[($i + 1), $j] = $(if ($x -is [int]) { [double]$x } else { [string]$x }) }   # plain .NET values: Excel COM cannot take PowerShell wrappers
  }
  $ws.Range($ws.Cells(1, 1), $ws.Cells($R, $head.Count)).Value2 = $arr
  $ws.Range('G:G').NumberFormat = '@'
  $widths = 6, 20, 11, 8, 10, 18, 9, 6, 10, 26, 24, 14, 9, 9, 20
  for ($j = 0; $j -lt $widths.Count; $j++) { $ws.Columns($j + 1).ColumnWidth = $widths[$j] }
  $all = $ws.Range($ws.Cells(1, 1), $ws.Cells($R, $head.Count))
  $all.Font.Name = 'Microsoft YaHei'; $all.Font.Size = 10; $all.VerticalAlignment = -4108; $all.WrapText = $true
  $all.Borders.LineStyle = 1; $all.Borders.Color = 0xD9D9D9
  $ws.Range($ws.Cells(2, 1), $ws.Cells($R, 1)).HorizontalAlignment = -4108
  $ws.Range($ws.Cells(2, 7), $ws.Cells($R, 9)).HorizontalAlignment = -4108
  $hd = $ws.Range($ws.Cells(1, 1), $ws.Cells(1, $head.Count)); $hd.Font.Bold = $true; $hd.Font.Color = 0xFFFFFF; $hd.Interior.Color = 0x3F1124; $hd.HorizontalAlignment = -4108; $ws.Rows(1).RowHeight = 30
  $ws.Range($ws.Cells(1, 12), $ws.Cells($R, 15)).Interior.Color = 0xE0F7FF   # supplier fills these (light yellow)
  $ws.Range($ws.Cells(1, 12), $ws.Cells(1, 15)).Interior.Color = 0x2F8FD9
  $ws.Range($ws.Cells(2, 1), $ws.Cells($R, 1)).EntireRow.RowHeight = 64
  for ($i = 0; $i -lt $data.Count; $i++) {
    $c = $ws.Cells($i + 2, 3)
    $p = $ws.Shapes.AddPicture($data[$i].Thumb, 0, 1, $c.Left + 4, $c.Top + 4, 56, 56)
    $p.Placement = 1   # move and size with the cell, so sorting and filtering keep pictures on their row
    if ($data[$i].First -and $i -gt 0) { $ws.Range($ws.Cells($i + 2, 1), $ws.Cells($i + 2, $head.Count)).Borders.Item(8).Color = 0x9C9C9C }
  }
  $ws.Activate(); $xl.ActiveWindow.SplitRow = 1; $xl.ActiveWindow.SplitColumn = 3; $xl.ActiveWindow.FreezePanes = $true
  $all.AutoFilter() | Out-Null
  $ps = $ws.PageSetup; $ps.Orientation = 2; $ps.Zoom = $false; $ps.FitToPagesWide = 1; $ps.FitToPagesTall = $false; $ps.PrintTitleRows = '$1:$1'

  # notes sheet
  $ns = $wb.Worksheets.Add([Type]::Missing, $ws); $ns.Name = '说明'
  $cnt = $data | Group-Object Cat | ForEach-Object { "$($_.Name) $($_.Count) 个" }
  $srcCnt = $data | Group-Object Src | ForEach-Object { "$($_.Name) $($_.Count)" }
  $lines = @(
    'OMGem! / 噢！我的水晶！ · 手串 DIY 材料 SKU 表',
    ('生成日期：' + (Get-Date -Format 'yyyy-MM-dd') + '　材料 ' + $rows.Count + ' 种，SKU ' + $data.Count + ' 个（同一材料不同尺寸各算一个 SKU）'),
    ('分类：' + ($cnt -join '，')),
    '',
    '请供应商填写右侧蓝色表头的四列：报价（元/颗）、起订量、货期、备注（如有替代品、等级、产地请写在备注里）。',
    '尺寸指珠子直径（毫米）；配饰、随型、雕件为大约尺寸，以实物为准，请注明实际规格。',
    '配饰和随型目前暂不采购（网站上显示为即将上架），备注列已标出，可先不报价。',
    '',
    ('图片来源（' + ($srcCnt -join '，') + '）：'),
    '　实拍图 / 参考截图：可直接作为找货参考。',
    '　灵感石同款渲染：按灵感石小程序商品图 1:1 重新渲染的高清图，品名和价格与灵感石一致，可按灵感石货号配货。',
    '　AI效果图：电脑生成的外观示意，颜色和纹理仅供参考，请按品名和描述找货。',
    '　示意色块：暂无图片，只表示大致颜色。',
    '',
    '特别注意：',
    '　925 银、14K 包金配件需明确标注材质；',
    '　沉香、小叶紫檀属 CITES 附录 II 物种，出口欧洲需确认是否需要许可证。'
  )
  for ($i = 0; $i -lt $lines.Count; $i++) { $ns.Cells($i + 1, 1).Value2 = $lines[$i] }
  $ns.Columns(1).ColumnWidth = 110; $ns.Range('A:A').Font.Name = 'Microsoft YaHei'; $ns.Range('A:A').Font.Size = 11
  $ns.Cells(1, 1).Font.Size = 16; $ns.Cells(1, 1).Font.Bold = $true; $ns.Cells(13, 1).Font.Bold = $true
  $ws.Activate()
  $out = Join-Path $outDir ('OMGem_材料SKU表_' + (Get-Date -Format 'yyyyMMdd') + '.xlsx')
  if (Test-Path $out) { Remove-Item $out }
  $wb.SaveAs($out, 51); $wb.Close($false)
  "saved $out ({0:N1} MB)" -f ((Get-Item $out).Length / 1MB)
} finally {
  $xl.ScreenUpdating = $true; $xl.Quit(); [Runtime.InteropServices.Marshal]::ReleaseComObject($xl) | Out-Null
  Remove-Item $tmp -Recurse -Force
}
