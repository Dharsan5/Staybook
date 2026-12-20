# Render Staybook's house and setting sun from geometry. RGB output for Apple icons.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$mobile = Join-Path $PSScriptRoot '..\mobile'
function Write-StaybookMark([string]$Path,[int]$Size,[bool]$Splash=$false){
  $canvas = [Drawing.Bitmap]::new($Size,$Size,[Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $graphics = [Drawing.Graphics]::FromImage($canvas)
  $violet = [Drawing.ColorTranslator]::FromHtml('#5235A1')
  $ink = [Drawing.SolidBrush]::new($violet)
  $warm = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#FFBB87'))
  $ivory = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#FFFCF8'))
  try {
    $graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.ScaleTransform(($Size / 100.0),($Size / 100.0))
    if ($Splash) {
      $graphics.Clear([Drawing.Color]::White)
      $graphics.FillEllipse($ink,0,0,100,100)
    } else { $graphics.Clear($violet) }
    $graphics.FillEllipse($warm,52,20,27,27)
    $graphics.FillPolygon($ink, [Drawing.Point[]]@('15,45','44,18','77,48','77,76','15,76'))
    $graphics.FillPolygon($ivory,[Drawing.Point[]]@('20,46','44,24','68,46','68,74','20,74'))
    $graphics.FillEllipse($ink,35,47,18,18)
    $graphics.FillRectangle($ink,35,56,18,19)
    $graphics.FillPolygon($warm,[Drawing.Point[]]@('73,49','80,55','80,74','73,74'))
    $canvas.Save((Join-Path $mobile $Path),[Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $graphics.Dispose()
    $canvas.Dispose()
    $ink.Dispose()
    $warm.Dispose()
    $ivory.Dispose()
  }
}
$res = 'android\app\src\main\res'
foreach ($pair in @{mdpi=48;hdpi=72;xhdpi=96;xxhdpi=144;xxxhdpi=192}.GetEnumerator()) {
  $dir="$res\mipmap-$($pair.Key)"
  Write-StaybookMark "$dir\ic_launcher.png" $pair.Value
  Write-StaybookMark "$dir\launch_image.png" ($pair.Value * 2) $true
}
$assets='ios\Runner\Assets.xcassets'
$icons="$assets\AppIcon.appiconset"
$manifest = Get-Content -Raw -LiteralPath (Join-Path $mobile "$icons\Contents.json") | ConvertFrom-Json
foreach ($entry in $manifest.images) {
  $side = [double]($entry.size.Split('x')[0]) * [int]$entry.scale.TrimEnd('x')
  Write-StaybookMark "$icons\$($entry.filename)" $side
}
foreach ($scale in 1,2,3) {
  $suffix = if ($scale -eq 1) { '' } else { "@${scale}x" }
  Write-StaybookMark "$assets\LaunchImage.imageset\LaunchImage$suffix.png" (96*$scale) $true
}
