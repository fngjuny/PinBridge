param(
 [Parameter(Mandatory=$true)][string]$Runtime,
 [Parameter(Mandatory=$true)][string]$License,
 [Parameter(Mandatory=$true)][string]$WebViewSDK,
 [string]$Output='dist/PinBridge.exe'
)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$dest=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
$work=Join-Path $root 'dist\desktop'
[void][IO.Directory]::CreateDirectory($work)
[void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest))
$Runtime=(Resolve-Path -LiteralPath $Runtime).Path
$License=(Resolve-Path -LiteralPath $License).Path
$WebViewSDK=(Resolve-Path -LiteralPath $WebViewSDK).Path
if((Get-FileHash -LiteralPath $Runtime).Hash -ne '0F5ADBD4CE3862A1E2105A32F0EEEF8343CE57292547CA2E41B2F82FFB86DC73'){throw 'Unexpected runtime'}
if((Get-FileHash -LiteralPath $License).Hash -ne 'CBC91DBA25C546898544155E1C0FCE897F00E3F1DF0AFC795B8DA891D38F92D9'){throw 'Unexpected license'}
if((Get-AuthenticodeSignature -LiteralPath $Runtime).Status -ne 'Valid'){throw 'Runtime signature invalid'}
# Microsoft.Web.WebView2 1.0.3405.78 from NuGet.
if((Get-FileHash -LiteralPath $WebViewSDK).Hash -ne 'D035807B2AABA871E8C014759626F566E96934E6CE6F0587056EE81D5228C373'){throw 'Unexpected WebView2 package'}
Add-Type -AssemblyName System.IO.Compression.FileSystem,System.Drawing
$assets=[ordered]@{'runtime/node.exe'=$Runtime;'runtime/LICENSE'=$License}
$sdk=[IO.Compression.ZipFile]::OpenRead($WebViewSDK)
try{
 foreach($file in @('lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.WinForms.dll','runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt','NOTICE.txt')){
  $name=[IO.Path]::GetFileName($file)
  if($name.EndsWith('.txt')){$name='WebView2-'+$name}
  $path=Join-Path $work $name
  [IO.Compression.ZipFileExtensions]::ExtractToFile($sdk.GetEntry($file),$path,$true)
  $assets['runtime/'+$name]=$path
 }
} finally {$sdk.Dispose()}
$files=git -C $root -c core.quotepath=false ls-files -- src web examples evidence README.md package.json LICENSE docs/signing.md
if($LASTEXITCODE -ne 0 -or $files.Count -lt 10){throw 'Run in a Git checkout'}
foreach($p in $files){$assets[$p]=Join-Path $root $p}
$manifest=Join-Path $work 'files.txt'
$payload=Join-Path $work 'payload.zip'
$stream=[IO.File]::Create($payload)
$zip=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
try{
 $lines=foreach($kv in $assets.GetEnumerator()){
  [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$kv.Value,$kv.Key)
  (Get-FileHash -LiteralPath $kv.Value).Hash+' '+$kv.Key
 }
 [IO.File]::WriteAllLines($manifest,[string[]]$lines,[Text.UTF8Encoding]::new($false))
} finally {$zip.Dispose();$stream.Dispose()}
# Draw the crossed wires and pads from the PinBridge logo at each Windows icon size.
$icon=Join-Path $work 'app.ico'
$outputIcon=[IO.BinaryWriter]::new([IO.File]::Create($icon))
$sizes=@(16,24,32,48,64,128,256)
try {
 $outputIcon.Write([uint32]65536)
 $outputIcon.Write([uint16]$sizes.Count)
 $offset=6+16*$sizes.Count
 $data=[Collections.Generic.List[byte[]]]::new()
 foreach($s in $sizes){
  $bmp=[Drawing.Bitmap]::new($s,$s)
  $g=[Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode='AntiAlias'
  $g.ScaleTransform($s/128.0,$s/128.0)
  $base=[Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(16,42,63))
  $g.FillRectangle($base,20,2,88,124)
  $g.FillRectangle($base,2,20,124,88)
  foreach($x in 2,90){foreach($y in 2,90){$g.FillEllipse($base,$x,$y,36,36)}}
  $pen=[Drawing.Pen]::new([Drawing.Color]::FromArgb(81,229,192),10)
  $pen.LineJoin='Round'
  foreach($y in 36,92){
   if($y -eq 92){$pen.Color=[Drawing.Color]::White}
   $g.DrawLines($pen,[Drawing.Point[]]@([Drawing.Point]::new(23,$y),[Drawing.Point]::new(46,$y),[Drawing.Point]::new(82,(128-$y)),[Drawing.Point]::new(105,(128-$y))))
   $g.DrawEllipse($pen,16,($y-7),14,14)
   $g.DrawEllipse($pen,98,(121-$y),14,14)
  }
  $ms=[IO.MemoryStream]::new()
  $bmp.Save($ms,[Drawing.Imaging.ImageFormat]::Png)
  $data.Add($ms.ToArray())
  $outputIcon.Write([byte]($s%256));$outputIcon.Write([byte]($s%256))
  $outputIcon.Write([uint16]0);$outputIcon.Write([uint16]1);$outputIcon.Write([uint16]32)
  $outputIcon.Write([int]$ms.Length);$outputIcon.Write([int]$offset)
  $offset+=$ms.Length
  $ms.Dispose();$pen.Dispose();$base.Dispose();$g.Dispose();$bmp.Dispose()
 }
 foreach($bytes in $data){$outputIcon.Write($bytes)}
} finally {$outputIcon.Dispose()}
$csc=Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $csc /nologo /utf8output /codepage:65001 /target:winexe /platform:x64 /optimize+ "/out:$dest" "/win32icon:$icon" "/win32manifest:$root\desktop\PinBridge.manifest" "/resource:$payload,payload" "/resource:$manifest,files" /reference:System.IO.Compression.dll "/reference:$work\Microsoft.Web.WebView2.Core.dll" "/reference:$work\Microsoft.Web.WebView2.WinForms.dll" "$root\desktop\PinBridge.cs"
if($LASTEXITCODE -ne 0){throw 'Compilation failed'}
Get-Item -LiteralPath $dest|Select-Object Name,Length
