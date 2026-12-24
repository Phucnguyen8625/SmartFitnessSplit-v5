$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$compose = @('compose','--env-file','.env.docker','-f','compose.yaml','-f','compose.remote.yaml')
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
    $env:EXPO_PUBLIC_API_URL = $url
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
    Write-Host 'Dang cap nhat ban thu iOS va Android cua fu8625s-team...'
    Push-Location mobile
    try {
        $env:EAS_NO_VCS = '1'
        $env:EAS_PROJECT_ROOT = (Get-Location).Path
        $env:CI = '1'
        npx.cmd --yes eas-cli@28.5.0 update --branch iphone-preview --platform all --environment preview --message 'Refresh 4G team preview' --non-interactive
        if ($LASTEXITCODE) { throw 'Xuat ban iOS/Android that bai. Xem loi EAS phia tren.' }
    } finally {
        Pop-Location
    }
    $runtime = (Get-Content mobile/app.json -Raw | ConvertFrom-Json).expo.runtimeVersion
    $previewUrl = 'https://u.expo.dev/ae9a6dd3-ab9e-4314-ae2b-36aef8e3796a/branch/01a2a5fc-180f-7968-aa96-3b64845c77f4'
    foreach ($platform in @('ios', 'android')) {
        $manifest = curl.exe -fsS --max-time 15 --retry 4 -H "expo-platform: $platform" -H "expo-runtime-version: $runtime" -H 'expo-protocol-version: 1' -H 'accept: multipart/mixed' $previewUrl
        if ($LASTEXITCODE -ne 0 -or ($manifest -join '') -notmatch '"launchAsset"') {
            throw "Expo Go chua co ban $platform cho runtime $runtime."
        }
        Write-Host "Expo Go $platform da san sang."
    }
    $teamQr = Join-Path (Get-Location).Path 'iphone-team-4g.png'
    Write-Host "Ma QR chung iOS va Android: $teamQr"
    Write-Host 'Bat 4G va quet QR. Giu cua so nay mo. Nhan Ctrl+C de dung tunnel.'
    Start-Process explorer.exe -ArgumentList ('"' + $teamQr + '"')
    while ($true) { Start-Sleep 1 }
} finally {
    if ($ownsTunnel) { docker @compose stop phone-tunnel phone-proxy }
    if ($acquired) { $lock.ReleaseMutex() }
    $lock.Dispose()
}
