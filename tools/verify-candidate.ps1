# Check the complete unsigned pre-signing bundle. Never load a candidate assembly into PowerShell.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Folder,[Parameter(Mandatory)][string]$Revision)
$ErrorActionPreference='Stop'
$dir=(Resolve-Path -LiteralPath $Folder).Path
$files=@('PinBridge.exe','PinBridge.html','PinBridge-Windows-x64.zip','PinBridge-6pin.zip','PinBridge-8pin.zip','LICENSE','signing.md','build.json')
$actual=@(Get-ChildItem -LiteralPath $dir -Force)
if ($actual.Count -ne $files.Count+1 -or ($actual|Where-Object {$_.PSIsContainer -or $_.LinkType -or $_.Name -cnotin ($files+'SHA256SUMS.txt')})) {
 throw 'Unexpected release contents'
}
$checks=@(Get-Content -LiteralPath "$dir/SHA256SUMS.txt")
if ($checks.Count -ne $files.Count) {throw 'Incomplete digest list'}
foreach ($name in $files) {
 $sum=(Get-FileHash -LiteralPath (Join-Path $dir $name) -Algorithm SHA256).Hash.ToLowerInvariant()
 if ($checks -cnotcontains "$sum  $name") {throw "Digest mismatch for $name"}
}
$info=Get-Content -LiteralPath "$dir/build.json" -Raw | ConvertFrom-Json
if ($info.revision -cne $Revision -or $Revision -cnotmatch '^[a-f0-9]{40}$' -or $info.product -cne 'PinBridge' -or $info.signed -isnot [bool] -or $info.signed) {throw 'Wrong candidate metadata'}
$version=(Get-Content -LiteralPath "$PSScriptRoot/../package.json" -Raw|ConvertFrom-Json).version
$exe=Get-Item -LiteralPath "$dir/PinBridge.exe"
if ($info.version -cne $version -or $exe.VersionInfo.ProductName -cne 'PinBridge' -or $exe.VersionInfo.FileVersion -cne "$version.0" -or $exe.VersionInfo.ProductVersion -cne "$version.0") {throw 'Product or version mismatch'}
if ((Get-AuthenticodeSignature -LiteralPath $exe.FullName).Status -ne 'NotSigned') {throw 'Candidate must be unsigned before signing'}
foreach($n in 'PinBridge-Windows-x64.zip','PinBridge-6pin.zip','PinBridge-8pin.zip'){
 $z=[IO.Compression.ZipFile]::OpenRead((Join-Path $dir $n))
 try {
  $portable=$n -eq 'PinBridge-Windows-x64.zip'
  $required=if($portable){'PinBridge/Start-PinBridge.cmd','PinBridge/PinBridge.html','PinBridge/runtime/node.exe','PinBridge/runtime/LICENSE','PinBridge/LICENSE','PinBridge/docs/signing.md','PinBridge/examples/NOTICE.txt','PinBridge/src/server.js','PinBridge/examples/headers.json'}else{'adapter/PinBridge.eprj3','adapter/sch/Schematic1/P1.esch2','adapter/sch/Schematic1/Schematic1.ecfg','adapter/sch/Schematic1/Schematic1.evar','routes.json'}
  foreach($key in $required){if(!$z.GetEntry($key)){throw "$key missing in $n"}}
  $names=@($z.Entries.FullName)
  if(@($names|Sort-Object -Unique).Count -ne $names.Count){throw "Duplicate entries in $n"}
  foreach ($key in $names){
   if ($key -match '\\|:|(^|/)(\.{1,2}|\.env[^/]*|runs|private)(/|$)|\.(pfx|p12|pem|key|cer)$') {throw "Forbidden entry $key"}
   if ($portable -and !$key.StartsWith('PinBridge/')) {throw "Invalid path $key"}
   if (!$portable -and $key -cnotin $required) {throw "Unexpected example entry $key"}
  }
  if ($portable) {
   foreach ($item in 'PinBridge.html','LICENSE') {
    $inputStream=$z.GetEntry("PinBridge/$item").Open()
    try {if ((Get-FileHash -InputStream $inputStream).Hash -ne (Get-FileHash -LiteralPath "$dir/$item").Hash) {throw "Inconsistent $item"}} finally {$inputStream.Dispose()}
   }
  } else {
   $reader=[IO.StreamReader]::new($z.GetEntry('routes.json').Open())
   try {$plan=$reader.ReadToEnd()|ConvertFrom-Json} finally {$reader.Dispose()}
   if ($plan.size -ne [int]($n -replace '\D','') -or $plan.paths.Count -ne $plan.size){throw "Wrong pin count in $n"}
  }
 } finally {$z.Dispose()}
}
Write-Output "Validated $($files.Count) files, release metadata, licenses and project archives."
