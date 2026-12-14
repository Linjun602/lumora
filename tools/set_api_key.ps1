# Saves the image/3D API key as the user environment variable BEAD_API_KEY.
# The key is typed into a hidden prompt, so it never appears on screen or in any chat.
$s = Read-Host -AsSecureString 'Paste the API key, then press Enter'
$k = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)).Trim()
if (-not $k) { Write-Host 'Nothing entered - nothing saved.'; return }
[Environment]::SetEnvironmentVariable('BEAD_API_KEY', $k, 'User')
Write-Host "Saved BEAD_API_KEY ($($k.Length) characters). You can close this tab."
