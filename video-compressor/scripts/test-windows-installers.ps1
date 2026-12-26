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
  if (!(Test-Path "$target/lightvid.exe")) {
    $defaults = @("$env:ProgramFiles/轻影","$env:LOCALAPPDATA/轻影","$env:ProgramFiles/LightVid","$env:LOCALAPPDATA/LightVid")
    $target = $defaults | Where-Object { Test-Path "$_/lightvid.exe" } | Select-Object -First 1
    if (!$target) { throw "Cannot locate installed $kind application" }
  }
  try {
    foreach ($file in 'lightvid.exe','node.exe','yt-dlp.exe','ffmpeg.exe','NODE_LICENSE','THIRD_PARTY_NOTICES.md') {
      if (!(Test-Path "$target/$file" -PathType Leaf)) { throw "Missing $file" }
    }
    Write-Host "$kind installed; starting WebView2 test"
    node "$PSScriptRoot/test-windows-app.mjs" $target $kind
    if ($LASTEXITCODE -ne 0) { throw "Installed $kind application failed" }
  } finally {
    if ($kind -eq 'exe') {
      $remove = Start-Process "$target/uninstall.exe" -ArgumentList '/S' -PassThru
    } else {
      $remove = Start-Process msiexec.exe -ArgumentList "/x `"$package`" /qn /norestart" -PassThru
    }
    if (!$remove.WaitForExit(120000) -or $remove.ExitCode -ne 0) { throw "$kind uninstall failed" }
    # NSIS starts a temporary uninstaller and the original process exits early.
    for ($i=0; $i -lt 120; $i++) {
      $remaining = @('lightvid.exe','node.exe','yt-dlp.exe','ffmpeg.exe' | Where-Object { Test-Path "$target/$_" })
      if (!$remaining.Count) { break }
      Start-Sleep -Milliseconds 500
    }
    foreach ($binary in 'lightvid.exe','node.exe','yt-dlp.exe','ffmpeg.exe') {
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
