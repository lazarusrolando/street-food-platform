# Read-only smoke test for the local development services. No sign-in or data writes.
[CmdletBinding()]
param([switch]$RequireMetro)

$ErrorActionPreference = 'Stop'
$checks = @(
    @{ Name = 'Customer web'; Url = 'http://127.0.0.1:5173/'; Pattern = 'id="root"'; Optional = $false },
    @{ Name = 'Customer web sign-in'; Url = 'http://127.0.0.1:5173/login'; Pattern = 'id="root"'; Optional = $false },
    @{ Name = 'Customer module'; Url = 'http://127.0.0.1:5173/src/App.jsx'; Pattern = '\bexport default\b|\bas default\b'; Optional = $false },
    @{ Name = 'Admin web'; Url = 'http://127.0.0.1:5174/'; Pattern = 'id="root"'; Optional = $false },
    @{ Name = 'API readiness'; Url = 'http://127.0.0.1:8000/ready'; Pattern = '"status"\s*:\s*"ready"'; Optional = $false },
    @{ Name = 'Metro'; Url = 'http://localhost:8082/status'; Pattern = 'packager-status:running'; Optional = !$RequireMetro }
)
$failed = 0
foreach ($check in $checks) {
    $raw = (& curl.exe --noproxy '*' --silent --fail --max-time 5 $check.Url) -join ' '
    if ($LASTEXITCODE -eq 0 -and $raw -match $check.Pattern) {
        Write-Output "PASS $($check.Name)"
    } elseif ($check.Optional) {
        Write-Output "SKIP $($check.Name) (not needed by the bundled debug APK)"
    } else {
        Write-Output "FAIL $($check.Name)"
        $failed++
    }
}
if ($failed -ne 0) { exit 1 }
