. "$PSScriptRoot\common.ps1"
Invoke-StaybookTool npm.cmd @('run','format:check')
Invoke-StaybookTool npm.cmd @('test')
Push-Location mobile
try {
  Invoke-StaybookTool dart @('format','--output=none','--set-exit-if-changed','lib','test')
  Invoke-StaybookTool flutter @('analyze')
  Invoke-StaybookTool flutter @('test')
} finally { Pop-Location }
