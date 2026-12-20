. "$PSScriptRoot\common.ps1"
Invoke-StaybookTool node @('-e','if(parseInt(process.versions.node)<24) process.exit(1)')
Invoke-StaybookTool npm.cmd @('ci','--ignore-scripts')
Invoke-StaybookTool npm.cmd @('run','build')
Invoke-StaybookTool flutter @('doctor','-v')
Push-Location mobile
try { Invoke-StaybookTool flutter @('pub','get','--enforce-lockfile') } finally { Pop-Location }
