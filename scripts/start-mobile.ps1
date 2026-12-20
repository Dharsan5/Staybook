param([Parameter(Mandatory=$true)][string]$Device,[string]$Origin='http://127.0.0.1:4173')
. "$PSScriptRoot\common.ps1"
if ($Origin -eq 'http://127.0.0.1:4173') {
  Invoke-StaybookTool adb @('-s',$Device,'reverse','tcp:4173','tcp:4173')
}
Push-Location mobile
try {
  Invoke-StaybookTool flutter @('run','-d',$Device,"--dart-define=API_ORIGIN=$Origin")
} finally { Pop-Location }
