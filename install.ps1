<#
.SYNOPSIS
    Digipaint installer for Windows.

.DESCRIPTION
    Downloads the latest Digipaint release from GitHub, extracts it to
    %LOCALAPPDATA%\Digipaint, and launches your Chromium browser with the
    extension loaded. Also prints steps for a permanent install.

.EXAMPLE
    irm https://raw.githubusercontent.com/Double77x/digipaint/master/install.ps1 | iex

.EXAMPLE
    .\install.ps1 -Browser brave   # chrome (default) | brave | edge | nolaunch
#>
param(
    [ValidateSet("chrome", "brave", "edge", "nolaunch")]
    [string]$Browser = "chrome"
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$repo = "Double77x/digipaint"
$dest = Join-Path $env:LOCALAPPDATA "Digipaint\chrome-mv3"

Write-Host "Digipaint installer" -ForegroundColor Cyan
Write-Host "-------------------"

# 1. Find the latest release asset (digipaint-chrome.zip).
Write-Host "[1/4] Looking up latest release..."
try {
    $release = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" `
        -Headers @{ "User-Agent" = "digipaint-installer" }
} catch {
    throw "Could not reach GitHub ($($_.Exception.Message)). Check your connection or install manually: https://github.com/$repo/releases"
}
$asset = $release.assets |
    Where-Object { $_.name -match "chrome.*\.zip$" } |
    Select-Object -First 1
if (-not $asset) {
    throw "No Chrome build found in release '$($release.tag_name)'. Install manually: https://github.com/$repo/releases"
}
Write-Host "      Found $($asset.name) ($([math]::Round($asset.size / 1kb)) KB)"

# 2. Download and extract.
Write-Host "[2/4] Downloading..."
$tmpZip = Join-Path $env:TEMP $asset.name
Invoke-WebRequest $asset.browser_download_url -OutFile $tmpZip `
    -Headers @{ "User-Agent" = "digipaint-installer" }

Write-Host "[3/4] Extracting to $dest"
if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
New-Item -ItemType Directory -Path $dest -Force | Out-Null
Expand-Archive $tmpZip $dest -Force
Remove-Item $tmpZip -Force

# 3. Launch the requested browser with the extension loaded.
$paths = @{
    chrome = @(
        "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
        "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
        "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
    )
    brave  = @(
        "$env:ProgramFiles\BraveSoftware\Brave-Browser\Application\brave.exe",
        "${env:ProgramFiles(x86)}\BraveSoftware\Brave-Browser\Application\brave.exe",
        "$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe"
    )
    edge   = @(
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
    )
}

if ($Browser -ne "nolaunch") {
    Write-Host "[4/4] Launching $Browser..."
    $exe = $paths[$Browser] | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($exe) {
        Start-Process $exe -ArgumentList "--load-extension=`"$dest`""
        Write-Host "      Launched with Digipaint loaded (temporary for this session)." -ForegroundColor Green
    } else {
        Write-Host "      $Browser not found — install manually (steps below)." -ForegroundColor Yellow
    }
} else {
    Write-Host "[4/4] Skipped launch."-ForegroundColor Yellow
}

# 4. Permanent install needs one manual step (browser dev-mode toggle).
Write-Host ""
Write-Host "Make it permanent (one-time, ~20 seconds):" -ForegroundColor Cyan
Write-Host "  1. Open your browser's extensions page (chrome://extensions)"
Write-Host "  2. Enable 'Developer mode' (top-right toggle)"
Write-Host "  3. Click 'Load unpacked' and select:"
Write-Host "     $dest" -ForegroundColor White
Write-Host ""
Write-Host "Files stay in that folder — don't delete it, or the extension breaks."
