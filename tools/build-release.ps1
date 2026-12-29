# Produce unsigned Windows release candidates from a clean checkout. No credentials needed.
[CmdletBinding()]
param([string]$NodeArchive, [string]$WebViewSDK)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
if (-not [Environment]::Is64BitProcess -or $env:OS -ne 'Windows_NT') {throw 'Use Windows x64 PowerShell 7'}
$revision = git -C $root rev-parse --verify HEAD
if ($LASTEXITCODE -ne 0 -or $revision -notmatch '^[0-9a-f]{40}$') {throw 'No Git revision'}
$changes = git -C $root status --porcelain --untracked-files=all
if ($LASTEXITCODE -ne 0 -or $changes) {throw 'Build from a clean checkout of a reviewed commit'}
$version = (Get-Content -Raw -LiteralPath "$root/package.json"|ConvertFrom-Json).version
$tag = "v$version"
if ($env:GITHUB_ACTIONS -eq 'true') {
 if ($env:GITHUB_SHA -ne $revision) {throw 'Wrong commit'}
 if ($env:GITHUB_REF_TYPE -eq 'tag' -and $env:GITHUB_REF_NAME -ne $tag) {throw 'Tag does not match package.json'}
}
$dist = Join-Path $root 'dist'
$stage = Join-Path $dist ('build-'+[guid]::NewGuid().ToString('N'))
$dest = Join-Path $stage 'candidate'
[void][IO.Directory]::CreateDirectory($dest)

function Resolve-VerifiedArchive([string]$LocalFile,[string]$Uri,[string]$Name,[string]$Sha256) {
 if (!$LocalFile) {
  $LocalFile = Join-Path $stage $Name
  & curl.exe --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --retry 3 --max-time 210 --output $LocalFile $Uri
  if ($LASTEXITCODE -ne 0) {throw "Could not fetch $Name"}
 }
 $file = (Resolve-Path -LiteralPath $LocalFile).Path
 if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $Sha256) {throw "Unexpected archive hash for $Name"}
 return $file
}
$nodeZip = Resolve-VerifiedArchive $NodeArchive 'https://nodejs.org/dist/v26.15.0/node-v26.15.0-win-x64.zip' 'node.zip' '879421A4C4FC4C77A55C8E12AC1E1DADB3C4D4A52292D89D86A853468BA97F53'
$sdk = Resolve-VerifiedArchive $WebViewSDK 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3405.78/microsoft.web.webview2.1.0.3405.78.nupkg' 'webview.zip' 'D035807B2AABA871E8C014759626F566E96934E6CE6F0587056EE81D5228C373'
$z = [IO.Compression.ZipFile]::OpenRead($nodeZip)
try {
 foreach ($file in 'node.exe','LICENSE') {
  [IO.Compression.ZipFileExtensions]::ExtractToFile($z.GetEntry("node-v26.15.0-win-x64/$file"),(Join-Path $stage $file))
 }
} finally { $z.Dispose() }
$node = Join-Path $stage 'node.exe'
if ((Get-AuthenticodeSignature -LiteralPath $node).Status -ne 'Valid') {throw 'Node signature invalid'}
$env:NODE_OPTIONS = ''
$env:NODE_PATH = ''
Push-Location $root
try {
 & $node --test --test-reporter=spec
 if ($LASTEXITCODE -ne 0) {throw 'Test suite failed'}
 & $node tools/build-web.js
 if ($LASTEXITCODE -ne 0) {throw 'Web build failed'}
 Copy-Item -LiteralPath "$dist/index.html" -Destination "$dest/PinBridge.html"
 $inputs = @{Runtime=$node;License=(Join-Path $stage 'LICENSE')}
 & "$PSScriptRoot/build-desktop.ps1" @inputs -WebViewSDK $sdk -Output "$dest/PinBridge.exe"
 & "$PSScriptRoot/build-windows.ps1" @inputs -Output "$dest/PinBridge-Windows-x64.zip"
 & $node -e "const {projectZip}=require('./src/archive');for(const n of [6,8])require('fs').writeFileSync(process.argv[1]+'/PinBridge-'+n+'pin.zip',projectZip('evidence/multi/'+n+'pin'))" $dest
 if ($LASTEXITCODE -ne 0) {throw 'Example packaging failed'}
 Copy-Item -LiteralPath LICENSE -Destination $dest
 Copy-Item -LiteralPath docs/signing.md -Destination $dest
 [ordered]@{product='PinBridge';version=$version;revision=$revision;node='26.15.0';webview2='1.0.3405.78';signed=$false} |
    ConvertTo-Json | Set-Content -LiteralPath "$dest/build.json" -Encoding utf8NoBOM
 $lines = Get-ChildItem -LiteralPath $dest -File | Sort-Object Name | ForEach-Object {
  (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()+'  '+$_.Name
 }
 $lines | Set-Content -LiteralPath "$dest/SHA256SUMS.txt" -Encoding Ascii
 & "$PSScriptRoot/verify-candidate.ps1" -Folder $dest -Revision $revision
 if ($env:GITHUB_ACTIONS -eq 'true') {
  "folder=$dest" | Out-File -FilePath $env:GITHUB_OUTPUT -Encoding utf8 -Append
  "version=$version" | Out-File -FilePath $env:GITHUB_OUTPUT -Encoding utf8 -Append
 }
 Write-Output "Verified unsigned $tag candidate for $revision in $dest"
} finally { Pop-Location }
