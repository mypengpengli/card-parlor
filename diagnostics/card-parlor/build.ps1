$ErrorActionPreference = 'Stop'
& node (Join-Path $PSScriptRoot 'build.cjs')
exit $LASTEXITCODE
