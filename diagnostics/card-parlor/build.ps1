$ErrorActionPreference = 'Stop'
$workspace = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$source = Join-Path $workspace 'card-parlor'
$dist = Join-Path $workspace 'card-parlor-dist-v2.4.0'
$delivery = Join-Path $workspace 'submission\牌局小馆-v2.4.0'
$packagePath = Join-Path $delivery '牌局小馆-v2.4.0.zip'
$files = @('battle.js','fighters.webp','index.html','styles.css','polish.css','landscape.css','platform.js','stage.js','sound.js','voice-data.js','voice.js','effects.js','engine.js','feel.js','app.js','icon.svg','icon.png','teahouse.webp','celestial.webp','fx-collision.webp','fx-ascension.webp','spell-pair.webp','spell-two-pairs.webp','spell-triple.webp','spell-straight.webp','spell-flush.webp','spell-fullhouse.webp','spell-four.webp','spell-straight-flush.webp')
$utf8 = [Text.UTF8Encoding]::new($false)
$files += @('battle.css','shrine.css','arena.css','study.css','vista.css','realms.webp','save.js','study.js','rank.js','landlord.js','voice-dd.js')
$files = $files -replace '^fx-ascension\.webp$', 'fx-ascent-small.webp'
$files += @('portrait-you.webp','portrait-alan.webp','portrait-laolu.webp','portrait-qinghe.webp')
$files += @('voice-realm-data.js','portrait-you-proud.webp','portrait-you-surprised.webp','portrait-alan-proud.webp','portrait-alan-surprised.webp','portrait-laolu-proud.webp','portrait-laolu-surprised.webp','portrait-qinghe-proud.webp','portrait-qinghe-surprised.webp')
New-Item -ItemType Directory -Path $dist -Force | Out-Null
New-Item -ItemType Directory -Path $delivery -Force | Out-Null
$resolvedDist = (Resolve-Path -LiteralPath $dist).Path
if (-not $resolvedDist.StartsWith($workspace + [IO.Path]::DirectorySeparatorChar)) { throw 'Invalid build path' }
foreach ($name in $files) { Copy-Item -LiteralPath (Join-Path $source $name) -Destination (Join-Path $dist $name) -Force }
foreach ($name in ($files | Where-Object { $_.EndsWith('.js') -and $_ -ne 'voice-dd.js' -and $_ -ne 'voice-data.js' -and $_ -ne 'voice-realm-data.js' })) { $outputArg='--outfile='+(Join-Path $dist $name); & npx --yes esbuild@0.28.2 (Join-Path $source $name) --minify --target=chrome61 --charset=utf8 $outputArg; if($LASTEXITCODE -ne 0) { throw "Compatibility transform failed: $name" } }
$html = Get-Content -LiteralPath (Join-Path $dist 'index.html') -Raw -Encoding utf8
$scripts = ($files | Where-Object { $_.EndsWith('.js') } | ForEach-Object { Get-Content -LiteralPath (Join-Path $dist $_) -Raw -Encoding utf8 }) -join "`n"
$styles = ($files | Where-Object { $_.EndsWith('.css') } | ForEach-Object { Get-Content -LiteralPath (Join-Path $dist $_) -Raw -Encoding utf8 }) -join "`n"
if ($html -notmatch '<!doctype html>' -or $html -notmatch 'viewport-fit=cover') { throw 'Missing document setup' }
if ($html -match '<script(?![^>]*\bsrc=)[^>]*>' -or $html -match '\son[a-z]+\s*=|type="module"|<iframe|<object|<base') { throw 'Invalid HTML capability' }
$forbidden = @('\bfetch\s*\(','XMLHttpRequest','new\s+WebSocket','new\s+EventSource','new\s+RTCPeerConnection','navigator\.(geolocation|clipboard|serviceWorker|bluetooth|usb|hid|serial|credentials|locks)','new\s+(Shared)?Worker','\beval\s*\(','new\s+Function','WebAssembly','window\.(open|prompt)\s*\(','location\.(href\s*=|assign\s*\()','\.download\s*=','https?://')
foreach ($pattern in $forbidden) { if (($scripts+$styles+$html) -match $pattern) { throw "Forbidden capability: $pattern" } }
foreach ($m in [regex]::Matches($html,'(?:src|href)="([^"]+)"')) { $p=$m.Groups[1].Value; if(-not $p.StartsWith('./') -or -not(Test-Path -LiteralPath (Join-Path $dist $p))) { throw "Missing local reference: $p" } }
foreach ($m in [regex]::Matches($styles,'url\(["'']?([^"'')]+)')) { $p=$m.Groups[1].Value; if(-not $p.StartsWith('./') -or -not(Test-Path -LiteralPath (Join-Path $dist $p))) { throw "Missing style reference: $p" } }
foreach ($name in ($files | Where-Object { $_.EndsWith('.js') })) { & node --check (Join-Path $dist $name); if($LASTEXITCODE -ne 0) { throw "JS check failed: $name" } }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$stream = [IO.File]::Open($packagePath,[IO.FileMode]::Create)
try {
  $zip = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$false,$utf8)
  try { foreach ($name in $files) { [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $dist $name),$name,[IO.Compression.CompressionLevel]::Optimal) | Out-Null } } finally { $zip.Dispose() }
} finally { $stream.Dispose() }
$read = [IO.Compression.ZipFile]::OpenRead($packagePath)
try { if($read.Entries.Count -ne $files.Count -or -not($read.Entries.FullName -contains 'index.html')) { throw 'Invalid ZIP structure' }; foreach($entry in $read.Entries) { if($entry.FullName.Contains('\') -or $entry.FullName.Contains('/')) { throw 'Unexpected archive path' } } } finally { $read.Dispose() }
if((Get-Item -LiteralPath $packagePath).Length -gt 10MB) { throw 'Package exceeds 10 MB' }
Copy-Item -LiteralPath (Join-Path $source 'icon.png') -Destination (Join-Path $delivery '图标.png') -Force
[PSCustomObject]@{Package=$packagePath;Bytes=(Get-Item -LiteralPath $packagePath).Length;Entries=$files.Count;SHA256=(Get-FileHash -LiteralPath $packagePath -Algorithm SHA256).Hash} | ConvertTo-Json




