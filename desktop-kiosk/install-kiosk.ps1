$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

$workspaceDir = (Get-Location).Path
$installDir = Join-Path $env:LOCALAPPDATA 'HendhysPOS'
New-Item -ItemType Directory -Force -Path $installDir | Out-Null

$sourcePng = Join-Path $workspaceDir 'public\icons\pwa-512x512.png'
if (-not (Test-Path $sourcePng)) {
  throw "Ikon sumber tidak ditemukan: $sourcePng"
}

$icoPath = Join-Path $installDir 'hendhys-pos.ico'
$exePath = Join-Path $installDir "POS Hendhy's Brownies.exe"
$csPath = Join-Path $workspaceDir 'desktop-kiosk\HendhysPosKiosk.cs'
$cscPath = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'

if (-not (Test-Path $cscPath)) {
  throw "Compiler C# Windows (csc.exe) tidak ditemukan di: $cscPath"
}

# Bangun file .ico multi-resolusi (PNG-encoded)
$sizes = @(256, 64, 32, 16)
$pngBlobs = @()
$srcImg = [System.Drawing.Image]::FromFile($sourcePng)
try {
  foreach ($sz in $sizes) {
    $bmp = New-Object System.Drawing.Bitmap($sz, $sz, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
      $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
      $g.DrawImage($srcImg, 0, 0, $sz, $sz)
    } finally {
      $g.Dispose()
    }

    $ms = New-Object System.IO.MemoryStream
    try {
      $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
      $pngBlobs += ,($ms.ToArray())
    } finally {
      $ms.Dispose()
      $bmp.Dispose()
    }
  }
} finally {
  $srcImg.Dispose()
}

$fs = [System.IO.File]::Open($icoPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
$bw = New-Object System.IO.BinaryWriter($fs)
try {
  # ICONDIR header (6 bytes)
  $bw.Write([UInt16]0)
  $bw.Write([UInt16]1)
  $bw.Write([UInt16]$sizes.Count)

  $offset = 6 + (16 * $sizes.Count)
  for ($i = 0; $i -lt $sizes.Count; $i++) {
    $sz = $sizes[$i]
    $dimByte = if ($sz -ge 256) { [byte]0 } else { [byte]$sz }
    $blobLen = $pngBlobs[$i].Length

    # ICONDIRENTRY (16 bytes)
    $bw.Write($dimByte)
    $bw.Write($dimByte)
    $bw.Write([byte]0)
    $bw.Write([byte]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]32)
    $bw.Write([UInt32]$blobLen)
    $bw.Write([UInt32]$offset)

    $offset += $blobLen
  }

  for ($i = 0; $i -lt $pngBlobs.Count; $i++) {
    $bw.Write($pngBlobs[$i])
  }
} finally {
  $bw.Dispose()
  $fs.Dispose()
}

# Hentikan watcher lama jika sedang berjalan agar file .exe tidak terkunci
Get-Process -Name "POS Hendhy's Brownies" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 250

# Compile launcher native Windows tanpa jendela CMD
& $cscPath /nologo /target:winexe /optimize+ "/win32icon:$icoPath" "/out:$exePath" $csPath
if ($LASTEXITCODE -ne 0) {
  throw "Gagal meng-compile HendhysPosKiosk.cs (exit code: $LASTEXITCODE)"
}

# Simpan konfigurasi URL & workspace
$urlFile = Join-Path $installDir 'pos-url.txt'
$workspaceFile = Join-Path $installDir 'pos-workspace.txt'
[System.IO.File]::WriteAllText($urlFile, 'http://localhost:4173/?kiosk=1', (New-Object System.Text.UTF8Encoding($false)))
[System.IO.File]::WriteAllText($workspaceFile, $workspaceDir, (New-Object System.Text.UTF8Encoding($false)))

# Buat shortcut Desktop & Start Menu
$desktopShortcut = Join-Path ([Environment]::GetFolderPath('Desktop')) "POS Hendhy's Brownies.lnk"
$startMenuShortcut = Join-Path ([Environment]::GetFolderPath('Programs')) "POS Hendhy's Brownies.lnk"

$wsh = New-Object -ComObject WScript.Shell
foreach ($lnkPath in @($desktopShortcut, $startMenuShortcut)) {
  $lnk = $wsh.CreateShortcut($lnkPath)
  $lnk.TargetPath = $exePath
  $lnk.WorkingDirectory = $installDir
  $lnk.IconLocation = "$icoPath,0"
  $lnk.Description = "POS Hendhy's Brownies (Mode Kiosk Layar Penuh)"
  $lnk.Save()
}

# Backup script untuk membuat ulang shortcut Desktop jika diperlukan
$restoreCmd = Join-Path $installDir 'Pasang Ulang Shortcut Desktop.cmd'
$restoreBody = @"
@echo off
powershell -NoProfile -ExecutionPolicy Bypass -Command "`$w=New-Object -ComObject WScript.Shell; `$s=`$w.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\POS Hendhy''s Brownies.lnk'); `$s.TargetPath='$exePath'; `$s.WorkingDirectory='$installDir'; `$s.IconLocation='$icoPath,0'; `$s.Description='POS Hendhy''s Brownies (Mode Kiosk Layar Penuh)'; `$s.Save()"
echo Shortcut Desktop POS Hendhy's Brownies berhasil dibuat ulang!
pause
"@
[System.IO.File]::WriteAllText($restoreCmd, $restoreBody, [System.Text.Encoding]::ASCII)

Write-Output '--- HASIL INSTALASI KIOSK ---'
Get-Item $exePath, $icoPath, $urlFile, $workspaceFile, $desktopShortcut, $startMenuShortcut | Select-Object FullName, Length
