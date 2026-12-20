param(
    [string]$Apk = "$PSScriptRoot\..\mobile\build\app\outputs\flutter-apk\app-debug.apk",
    [string]$Sdk = $env:ANDROID_HOME
)
$ErrorActionPreference='Stop'
$target = (Resolve-Path -LiteralPath $Apk).Path
$platform = Get-ChildItem -Directory -LiteralPath (Join-Path $Sdk 'build-tools') |
    Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (!$platform) { throw 'Android SDK build-tools required' }
& (Join-Path $platform.FullName 'apksigner.bat') verify --verbose $target
if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed' }
$details = & (Join-Path $platform.FullName 'aapt.exe') dump badging $target
if ($LASTEXITCODE -ne 0) { throw 'Could not inspect APK' }
$package = $details | Select-String "^package: name='([^']+)'"
if (!$package) { throw 'Missing Android package' }
$id = $package.Matches[0].Groups[1].Value
$expected = @('android.permission.INTERNET','android.permission.ACCESS_NETWORK_STATE',"$id.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION")
$permissions = @($details | Select-String "^uses-permission[^:]*: name='([^']+)'" | ForEach-Object { $_.Matches[0].Groups[1].Value })
if ($permissions -notcontains 'android.permission.INTERNET') { throw 'Internet access is required' }
foreach ($permission in $permissions) {
    if ($expected -notcontains $permission) { throw "Review unexpected APK permission $permission" }
}
$details | Select-String '^(package:|native-code:|uses-permission|application-label:|sdkVersion:|targetSdkVersion:)'
Get-FileHash -LiteralPath $target -Algorithm SHA256 | Select-Object -ExpandProperty Hash
