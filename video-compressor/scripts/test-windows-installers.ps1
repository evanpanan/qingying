# Run only on disposable GitHub-hosted Windows VMs. Do not run on a user's PC.
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or $env:LIGHTVID_RUNNER -ne 'github-hosted' -or $env:GITHUB_ACTIONS -ne 'true') {
  throw 'Requires an isolated GitHub Windows runner'
}
$pin = Get-Content "$PSScriptRoot/windows-release.json" -Raw | ConvertFrom-Json
$dir = Join-Path $env:RUNNER_TEMP 'LightVidPackages'
Expand-Archive installers.zip $dir
$failures = @()
foreach ($kind in 'exe','msi') {
  try {
  $files = @(Get-ChildItem $dir -File -Recurse -Filter "*.$kind")
  if ($files.Count -ne 1 -or !$files[0].Name.Contains("_$($pin.version)_x64")) { throw "Unexpected $kind package" }
  $package = $files[0].FullName
  $hash = (Get-FileHash $package -Algorithm SHA256).Hash.ToLowerInvariant()
  Write-Host "$kind SHA256 $hash; bytes $($files[0].Length); signature $((Get-AuthenticodeSignature $package).Status)"
  $target = Join-Path $env:RUNNER_TEMP "LightVid-$kind"
  if ($kind -eq 'exe') {
    $setup = Start-Process $package -ArgumentList "/S /D=$target" -PassThru
  } else {
    $setup = Start-Process msiexec.exe -ArgumentList "/i `"$package`" /qn /norestart INSTALLDIR=`"$target`" /L*v `"$dir/install.log`"" -PassThru
  }
  if (!$setup.WaitForExit(180000) -or $setup.ExitCode -ne 0) { throw "$kind install failed: $($setup.ExitCode)" }
  $binaries = @('node.exe','yt-dlp.exe','ffmpeg.exe')
  try {
    if ($kind -eq 'msi') {
      $log = Get-Content "$dir/install.log"
      $log | Select-String 'Property\(S\): INSTALLDIR =|FileCopy\(SourceName=.*?\.exe,' | Select-Object -Last 6 | ForEach-Object { Write-Host $_.Line.Substring(0,[Math]::Min(200,$_.Line.Length)) }
      $install = $log | Select-String '^Property\(S\): INSTALLDIR = (.+)$' | Select-Object -Last 1
      if ($install) { $target = $install.Matches[0].Groups[1].Value.Trim() }
    }
    Write-Host "$kind target: $target"
    $apps = @(Get-ChildItem -LiteralPath $target -File -Filter '*.exe' | Where-Object { $_.Name -notin ($binaries + 'uninstall.exe') })
    if ($apps.Count -ne 1) { throw "Expected one installed application, found $($apps.Name)" }
    $exe = $apps[0]
    $binaries += $exe.Name
    Write-Host "Installed $($exe.Name) $($exe.VersionInfo.FileVersion)"
    if ($exe.VersionInfo.FileVersion -notin @($pin.version,"$($pin.version).0")) { throw 'Unexpected executable version' }
    foreach ($file in $binaries + 'NODE_LICENSE' + 'THIRD_PARTY_NOTICES.md') {
      if (!(Test-Path "$target/$file" -PathType Leaf)) { throw "Missing $file" }
    }
    $app = Start-Process -FilePath $exe.FullName -WorkingDirectory $target -PassThru
    try {
      for ($i=0; $i -lt 60; $i++) {
        Start-Sleep -Milliseconds 500
        $app.Refresh()
        if ($app.HasExited) { throw 'Application exited during launch' }
        if ($app.MainWindowHandle -and $app.Responding -and $app.MainWindowTitle -eq 'LightVid') { break }
      }
      $web = Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe' AND ParentProcessId = $($app.Id)"
      if (!$web -or !$app.MainWindowHandle -or !$app.Responding -or $app.MainWindowTitle -notmatch '^(LightVid|轻影)$') { throw 'WebView2 window failed to start' }
      Write-Host "$kind responsive WebView2: $($app.MainWindowTitle)"
      Add-Type -AssemblyName UIAutomationClient
      Add-Type -AssemblyName UIAutomationTypes
      $window = [System.Windows.Automation.AutomationElement]::FromHandle($app.MainWindowHandle)
      $controls = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
      Write-Host "UI: $(($controls | ForEach-Object { $_.Current.Name } | Where-Object { $_ } | Select-Object -First 24) -join ', ')"
      node "$PSScriptRoot/test-windows-app.mjs" $target $kind
      if ($LASTEXITCODE -ne 0) { throw "$kind media checks failed" }
      $app.Refresh()
      if ($app.HasExited -or !$app.Responding -or !$app.CloseMainWindow() -or !$app.WaitForExit(15000)) { throw 'Application failed to close normally' }
    } finally {
      if (!$app.HasExited) { $app.Kill(); $app.WaitForExit() }
    }
  } finally {
    if ($kind -eq 'exe') {
      $remove = Start-Process "$target/uninstall.exe" -ArgumentList '/S' -PassThru
    } else {
      $remove = Start-Process msiexec.exe -ArgumentList "/x `"$package`" /qn /norestart" -PassThru
    }
    if (!$remove.WaitForExit(120000) -or $remove.ExitCode -ne 0) { throw "$kind uninstall failed" }
    # NSIS starts a temporary uninstaller and the original process exits early.
    for ($i=0; $i -lt 120; $i++) {
      $remaining = @($binaries | Where-Object { Test-Path "$target/$_" })
      if (!$remaining.Count) { break }
      Start-Sleep -Milliseconds 500
    }
    foreach ($binary in $binaries) {
      if (Test-Path "$target/$binary") { throw "$kind uninstall left $binary" }
    }
    Write-Host "$kind uninstalled"
  }
  } catch {
    Write-Host "$kind failed: $_"
    $failures += $kind
  }
}
if ($failures.Count) { throw "Installer validation failed: $failures" }
