param(
 [Parameter(Mandatory=$true)][string]$Runtime,
 [Parameter(Mandatory=$true)][string]$License,
 [string]$Output='dist/PinBridge-Windows-x64.zip'
)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$Runtime=(Resolve-Path -LiteralPath $Runtime).Path
$License=(Resolve-Path -LiteralPath $License).Path
# Signed executable and bundled license from the official Node.js v26.15.0 Windows x64 archive.
if((Get-FileHash -LiteralPath $Runtime).Hash -ne '0F5ADBD4CE3862A1E2105A32F0EEEF8343CE57292547CA2E41B2F82FFB86DC73'){throw 'Unexpected runtime'}
if((Get-FileHash -LiteralPath $License).Hash -ne 'CBC91DBA25C546898544155E1C0FCE897F00E3F1DF0AFC795B8DA891D38F92D9'){throw 'Unexpected license'}
if((Get-AuthenticodeSignature -LiteralPath $Runtime).Status -ne 'Valid'){throw 'Runtime signature invalid'}
$files=git -C $root -c core.quotepath=false ls-files -- src web examples evidence README.md package.json LICENSE docs/signing.md
if($LASTEXITCODE -ne 0 -or $files.Count -lt 10){throw 'Run in a Git checkout'}
$assets=[ordered]@{'runtime/node.exe'=$Runtime;'runtime/LICENSE'=$License;'Start-PinBridge.cmd'="$root/tools/portable.cmd";'PinBridge.html'="$root/dist/index.html";'START-HERE.txt'="$root/tools/quickstart.txt"}
foreach($p in $files){$assets[$p]=Join-Path $root $p}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$dest=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
$zip=[IO.Compression.ZipFile]::Open($dest,[IO.Compression.ZipArchiveMode]::Create)
try{
 foreach($kv in $assets.GetEnumerator()){
  [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$kv.Value,('PinBridge/'+$kv.Key))
 }
}finally{$zip.Dispose()}
Get-Item $dest|Select-Object Name,Length
