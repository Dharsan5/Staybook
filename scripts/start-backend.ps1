param([switch]$Temporary)
. "$PSScriptRoot\common.ps1"
Invoke-StaybookTool npm.cmd @('run','build')
if ($Temporary) { Invoke-StaybookTool node @('pilot.mjs') }
else {
  if (!$env:STAYBOOK_KEY) { throw 'Inject STAYBOOK_KEY from your development secret store.' }
  Invoke-StaybookTool node @('server.mjs')
}
