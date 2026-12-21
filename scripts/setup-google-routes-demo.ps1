param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$envFile = Join-Path $root '.env'
$pattern = '(?m)^\s*(?:export\s+)?GOOGLE_ROUTES_API_KEY\s*='

& git -C $root check-ignore --quiet -- .env
if ($LASTEXITCODE -ne 0) {
    throw 'Stopped: the repository .env is not ignored by Git.'
}
if (-not (Test-Path -LiteralPath $envFile -PathType Leaf)) {
    throw 'Stopped: the backend .env does not exist.'
}
if ((Get-Item -LiteralPath $envFile -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw 'Stopped: the backend .env is a link.'
}
if ([IO.File]::ReadAllText($envFile) -match $pattern) {
    throw 'A Routes key is already listed in the backend .env. Nothing was overwritten.'
}
if ([Environment]::GetEnvironmentVariable('GOOGLE_ROUTES_API_KEY') -or
    [Environment]::GetEnvironmentVariable('GOOGLE_ROUTES_API_KEY','User') -or
    [Environment]::GetEnvironmentVariable('GOOGLE_ROUTES_API_KEY','Machine')) {
    throw 'A Routes key is already set in Windows. Nothing was overwritten.'
}
if ($CheckOnly) {
    Write-Host 'Ready: the backend .env is local and Git-ignored. No Routes key is set.'
    return
}

Write-Host 'Use only a no-billing Maps Demo Key from https://developers.google.com/maps/demo-key.'
Write-Host 'This checks one route between example coordinates before saving. It does not start the backend.'
$secure = Read-Host 'Paste the Maps Demo Key here (input is hidden)' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim()
    if ($key -cnotmatch '^[A-Za-z0-9_-]{20,160}$') {
        throw 'That does not look like a Google API key. Nothing was saved.'
    }
    $payload = @{
        origin = @{ location = @{ latLng = @{ latitude = 37.419734; longitude = -122.0827784 } } }
        destination = @{ location = @{ latLng = @{ latitude = 37.417670; longitude = -122.079595 } } }
        travelMode = 'DRIVE'
        routingPreference = 'TRAFFIC_UNAWARE'
        polylineQuality = 'OVERVIEW'
    } | ConvertTo-Json -Depth 7 -Compress
    try {
        $result = Invoke-RestMethod -Uri 'https://routes.googleapis.com/directions/v2:computeRoutes' -Method Post `
            -ContentType 'application/json' -TimeoutSec 20 -MaximumRedirection 0 -Headers @{
                'X-Goog-Api-Key' = $key
                'X-Goog-FieldMask' = 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline'
            } -Body $payload -ErrorAction Stop
    } catch {
        $status = $null
        if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
        if ($status) { throw "Google did not accept the demo route request (HTTP $status). Nothing was saved." }
        throw 'Could not reach Google Routes. Nothing was saved.'
    }
    if (-not $result.routes -or -not $result.routes[0].polyline.encodedPolyline -or -not $result.routes[0].duration) {
        throw 'Google did not return a road route. Nothing was saved.'
    }
    # Recheck after the network request so a setting added in the meantime is not overwritten.
    if ([IO.File]::ReadAllText($envFile) -match $pattern) {
        throw 'A Routes key was added meanwhile. Nothing was overwritten.'
    }
    [IO.File]::AppendAllText($envFile, "`r`nGOOGLE_ROUTES_API_KEY=$key`r`n", [Text.UTF8Encoding]::new($false))
    Write-Host 'Google road route verified. Demo key saved locally; the backend was not started or restarted.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $secure.Dispose()
    $key = $null
}
