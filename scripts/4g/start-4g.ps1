$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Join-Path $PSScriptRoot '..\..')
$compose = @('compose','--env-file','.env.docker','-f','compose.yaml','-f','scripts/4g/compose.yaml')
$ownsTunnel = $false

$lock = [Threading.Mutex]::new($false, 'Local\SmartFitnessSplit4G')
try {
    try { $acquired = $lock.WaitOne(0) }
    catch [Threading.AbandonedMutexException] { $acquired = $true }
    if (!$acquired) { throw 'CHAY-4G dang chay. Hay xem cua so da mo.' }
    Write-Host 'Dang khoi dong Docker Desktop va backend...'
    docker desktop start
    if ($LASTEXITCODE) { throw 'Hay mo Docker Desktop, doi Engine chay roi thu lai.' }
    node scripts/start-docker.js up
    if ($LASTEXITCODE) { throw 'Backend chua san sang.' }
    if (!(Test-Path mobile/node_modules/expo/bin/cli) -or !(Test-Path mobile/node_modules/toqr)) {
        npm.cmd --prefix mobile ci
        if ($LASTEXITCODE) { throw 'Khong cai duoc thu vien mobile.' }
    }
    New-Item -ItemType Directory -Force -Path mobile/.expo/phone-4g | Out-Null
    $ownsTunnel = $true
    docker @compose up -d phone-proxy phone-tunnel
    if ($LASTEXITCODE) { throw 'Khong khoi dong duoc Cloudflare Tunnel.' }
    $tunnelId = docker @compose ps -q phone-tunnel
    if (!$tunnelId) { throw 'Khong tim thay container tunnel.' }
    $started = docker inspect --format '{{.State.StartedAt}}' $tunnelId
    if ($LASTEXITCODE) { throw 'Khong doc duoc trang thai tunnel.' }
    $url = $null
    for ($i = 0; $i -lt 60 -and !$url; $i++) {
        $logs = docker @compose logs --no-color --since $started phone-tunnel | Out-String
        $url = [regex]::Match($logs, 'https://[a-z0-9-]+\.trycloudflare\.com\b').Value
        if (!$url) { Start-Sleep 2 }
    }
    if (!$url) { throw 'Cloudflare chua cap URL. Hay thu lai.' }
    Write-Host 'Dang kiem tra API qua Internet...'
    $ready = $false
    for ($i = 0; $i -lt 60 -and !$ready; $i++) {
        try {
            $health = Invoke-RestMethod "$url/health" -TimeoutSec 6
            $ready = $health.ok
        } catch { }
        if (!$ready) { Start-Sleep 2 }
    }
    if (!$ready) { throw 'Chua truy cap duoc API qua tunnel.' }
    $env:EXPO_PUBLIC_API_URL = $url
    $env:CI = '1'
    Write-Host 'Dang dong goi Expo Go Android va iOS...'
    Push-Location mobile
    try {
        node node_modules/expo/bin/cli export --platform android --platform ios --no-bytecode --output-dir .expo/phone-4g/export --max-workers 2
        if ($LASTEXITCODE) { throw 'Khong dong goi duoc Expo Go.' }
    } finally {
        Pop-Location
    }
    node scripts/4g/expo-4g.js $url
    if ($LASTEXITCODE) { throw 'Khong tai duoc ban Expo Go qua tunnel.' }
    $link = ($url -replace '^https:', 'exps:') + '/expo'
    $phoneQr = Join-Path (Get-Location).Path 'mobile/.expo/qr-4g.html'
    node scripts/4g/phone-qr.js $link $phoneQr
    if ($LASTEXITCODE) { throw 'Khong tao duoc trang QR 4G.' }
    Write-Host "Expo Go: $link" -ForegroundColor Green
    Write-Host "Ma QR chung iOS va Android: $phoneQr"
    Write-Host 'Android: Expo Go > Scan QR Code. iPhone: Camera > Expo Go. Giu cua so nay mo. Nhan Ctrl+C de dung tunnel.'
    Start-Process explorer.exe -ArgumentList ('"' + $phoneQr + '"')
    while ($true) { Start-Sleep 1 }
} finally {
    if ($ownsTunnel) { docker @compose stop phone-tunnel phone-proxy }
    if ($acquired) { $lock.ReleaseMutex() }
    $lock.Dispose()
}
