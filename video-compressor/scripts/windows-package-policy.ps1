# Check both the pinned bytes and the explicit Authenticode policy before running an installer.
function Assert-LightVidPackage {
  param([string]$ExpectedHash, [string]$ActualHash, [string]$Policy, [string]$Status, [string]$Fingerprint)
  if ($ExpectedHash -notmatch '\A[0-9a-f]{64}\z' -or $ActualHash -ne $ExpectedHash) {
    throw 'Installer SHA-256 mismatch'
  }
  if ($Policy -ceq 'unsigned') {
    if ($Status -ne 'NotSigned' -or $Fingerprint) { throw 'Unexpected Authenticode signature' }
    return
  }
  if ($Policy -notmatch '\A[0-9a-f]{64}\z') { throw 'Missing or invalid Authenticode policy' }
  if ($Status -ne 'Valid' -or $Fingerprint -ne $Policy) {
    throw 'Untrusted or unexpected Authenticode signer'
  }
}
