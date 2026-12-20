$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if (!$env:FLUTTER_ROOT -and (Test-Path '.\private\flutter\bin\flutter.bat')) {
  $env:FLUTTER_ROOT = (Resolve-Path '.\private\flutter').Path
}
if ($env:FLUTTER_ROOT) {
  $env:Path = (Join-Path $env:FLUTTER_ROOT 'bin') + ';' + $env:Path
}
function Invoke-StaybookTool([string]$Executable, [string[]]$Arguments) {
  & $Executable @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Executable returned $LASTEXITCODE" }
}
