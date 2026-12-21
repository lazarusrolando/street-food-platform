param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$relative = 'apps/web/.env.development.local'
$path = Join-Path $root $relative
$setting = 'VITE_GOOGLE_MAPS_JS_KEY'
$pattern = '(?m)^[ \t]*(?:export[ \t]+)?VITE_GOOGLE_MAPS_JS_KEY[ \t]*='
function Assert-SafePath {
    & git -C $root check-ignore --quiet -- $relative
    if ($LASTEXITCODE -ne 0) { throw 'Stopped: the browser .env file is not ignored by Git.' }
    foreach ($p in @((Join-Path $root 'apps'), (Join-Path $root 'apps/web'), $path)) {
        if ((Test-Path -LiteralPath $p) -and ((Get-Item -LiteralPath $p -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Stopped: the browser environment file or its parent is a link.'
        }
    }
    if (Test-Path -LiteralPath $path) {
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw 'Stopped: expected a regular environment file.' }
        if ([IO.File]::ReadAllText($path) -match $pattern) { throw 'A browser Maps key is already listed; nothing was overwritten.' }
    }
    foreach ($scope in @('Process','User','Machine')) {
        if ([Environment]::GetEnvironmentVariable($setting,$scope)) { throw 'A browser Maps key is already set in Windows; nothing was overwritten.' }
    }
}
Assert-SafePath
if ($CheckOnly) { Write-Host 'Ready: the browser environment file is Git-ignored and has no Maps JavaScript key.'; return }
Write-Host 'Get a browser-safe Maps Demo Key: https://developers.google.com/maps/documentation/javascript/demo-key'
Write-Host 'This is for local testing only. Do not paste the server-only Routes key, and do not enable billing.'
$secure = Read-Host 'Paste the browser Maps key here (input hidden)' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim()
    if ($key -cnotmatch '^[A-Za-z0-9_-]{20,160}$') { throw 'That does not look like a Google API key. Nothing was saved.' }
    $rootEnv = Join-Path $root '.env'
    if (Test-Path -LiteralPath $rootEnv -PathType Leaf) {
        $routes = [regex]::Match([IO.File]::ReadAllText($rootEnv),'(?m)^[ \t]*(?:export[ \t]+)?GOOGLE_ROUTES_API_KEY[ \t]*=[ \t]*["'']?([A-Za-z0-9_-]+)')
        if ($routes.Success -and $routes.Groups[1].Value -ceq $key) { throw 'Stopped: the server-only Routes key cannot be exposed in the browser.' }
    }
    Assert-SafePath
    [IO.File]::AppendAllText($path, ([Environment]::NewLine + $setting + '=' + $key + [Environment]::NewLine), [Text.UTF8Encoding]::new($false))
    Write-Host 'Browser key saved locally. Restart only the customer website dev server to load it.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $secure.Dispose()
    $key = $null
}