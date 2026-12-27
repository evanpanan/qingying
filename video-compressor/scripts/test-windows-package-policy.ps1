$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/windows-package-policy.ps1"
$hash = 'a' * 64
$cert = 'b' * 64
Assert-LightVidPackage $hash $hash unsigned NotSigned
Assert-LightVidPackage $hash $hash $cert Valid $cert.ToUpperInvariant()

function Assert-RejectedPackage {
  param($Expected, $Actual, $Policy, $Status, $Signer)
  try { Assert-LightVidPackage $Expected $Actual $Policy $Status $Signer }
  catch { return }
  throw "Incorrectly accepted $Status with policy '$Policy'"
}

Assert-RejectedPackage $hash $cert unsigned NotSigned
Assert-RejectedPackage '' '' unsigned NotSigned
Assert-RejectedPackage $hash $hash '' NotSigned
Assert-RejectedPackage $hash $hash unsigned HashMismatch
Assert-RejectedPackage $hash $hash unsigned Valid $cert
Assert-RejectedPackage $hash $hash $cert NotSigned
Assert-RejectedPackage $hash $hash $cert NotTrusted $cert
Assert-RejectedPackage $hash $hash $cert Valid $hash
Assert-RejectedPackage $hash $hash $cert Valid
Assert-RejectedPackage $hash $cert $cert Valid $cert
Write-Host 'Installer policy: 2 accepted and 10 rejected cases passed.'
