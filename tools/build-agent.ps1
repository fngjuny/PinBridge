param(
 [Parameter(Mandatory=$true)][string]$Runtime,
 [Parameter(Mandatory=$true)][string]$License,
 [string]$Output='dist/PinBridge-Agent-Windows-x64.zip'
)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$Runtime=(Resolve-Path -LiteralPath $Runtime).Path
$License=(Resolve-Path -LiteralPath $License).Path
# Match the pinned official Node.js Windows x64 runtime in build-windows.ps1.
if((Get-FileHash -LiteralPath $Runtime).Hash -ne '0F5ADBD4CE3862A1E2105A32F0EEEF8343CE57292547CA2E41B2F82FFB86DC73'){throw 'Unexpected runtime'}
if((Get-FileHash -LiteralPath $License).Hash -ne 'CBC91DBA25C546898544155E1C0FCE897F00E3F1DF0AFC795B8DA891D38F92D9'){throw 'Unexpected license'}
if((Get-AuthenticodeSignature -LiteralPath $Runtime).Status -ne 'Valid'){throw 'Runtime signature invalid'}
node "$root/tools/build-extension.js"
if($LASTEXITCODE){throw 'Extension build failed'}
$version=(Get-Content "$root/extension/extension.json" -Raw -Encoding utf8|ConvertFrom-Json).version
$name="PinBridge-$version.eext"
$assets=[ordered]@{'runtime/node.exe'=$Runtime;'runtime/LICENSE'=$License;'START-HERE.md'="$root/docs/extension.md";$name="$root/dist/$name"}
foreach($p in @('src/archive.js','src/core.js','src/eda.js','src/extension-agent.js','src/decision.js','src/repair.js','tools/repair.js','tools/repair-demo.js','src/discovery.js','src/generate.js',
 'src/model.js','src/llm-api.js','src/model-profiles.js','src/meter.js','src/footprints.js','src/pcb.js','src/multipin.js','src/scan.js','src/schematic.js','Start-Agent.cmd','examples/headers.json',
 'tools/check-board.js','tools/check-fit.js','docs/pcb.md','examples/NOTICE.txt','LICENSE','examples/mainboard/mainboard.enet','examples/expansion/expansion.enet')){
 $assets[$p]=Join-Path $root $p
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$dest=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
$zip=[IO.Compression.ZipFile]::Open($dest,[IO.Compression.ZipArchiveMode]::Create)
try{
 foreach($kv in $assets.GetEnumerator()){
  [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$kv.Value,('PinBridge-Agent/'+$kv.Key))
 }
}finally{$zip.Dispose()}
Get-Item $dest|Select-Object Name,Length
