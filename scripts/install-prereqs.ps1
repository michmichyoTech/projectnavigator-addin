<#
  Diagnostic installer/checker — updated for troubleshooting.

  Behavior:
  - Writes clear startup messages.
  - Starts a transcript to capture all console output to a temp file.
  - Performs WebView2 and WINPROJ checks.
  - Emits explicit diagnostic instructions on failure.
  Run from an elevated PowerShell session:
    PowerShell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-prereqs.ps1 -InstallWebView2
#>

[CmdletBinding()]
param(
    [switch]$InstallWebView2
)

$transcriptPath = Join-Path $env:TEMP ("install-prereqs-transcript-{0}.txt" -f ([guid]::NewGuid()))
try {
    Write-Host "=== install-prereqs.ps1 starting ===" -ForegroundColor Cyan
    Write-Host "Transcript file: $transcriptPath" -ForegroundColor Cyan
    Start-Transcript -Path $transcriptPath -Force -ErrorAction Stop
} catch {
    Write-Warn "Could not start transcript: $($_.Exception.Message)"
}

function Write-Okay($s) { Write-Host "[OK] $s" -ForegroundColor Green }
function Write-Warn($s) { Write-Host "[WARN] $s" -ForegroundColor Yellow }
function Write-Err($s) { Write-Host "[ERR] $s" -ForegroundColor Red }

Write-Host "Running diagnostic checks..." -ForegroundColor Cyan
Write-Host "Current working directory: $(Get-Location)" -ForegroundColor Gray
Write-Host "PowerShell executable: $($PSHOME)\powershell.exe" -ForegroundColor Gray
Write-Host "PowerShell version: $($PSVersionTable.PSVersion)" -ForegroundColor Gray

# Basic sanity: confirm script file exists and has size
$scriptPath = $MyInvocation.MyCommand.Path
if (-not (Test-Path $scriptPath)) {
    Write-Err "Script path not found: $scriptPath"
    Exit 1
}
Write-Host "Script file exists and path resolved: $scriptPath"

try {
    $content = Get-Content -Path $scriptPath -ErrorAction Stop -Raw
    if ([string]::IsNullOrWhiteSpace($content)) {
        Write-Warn "Script file is empty or whitespace. Open it in an editor to verify content."
    } else {
        Write-Okay "Script file loaded, length: $($content.Length) characters."
    }
} catch {
    Write-Err "Failed to read script file content: $($_.Exception.Message)"
}

Write-Host ""
Write-Host "Checking WebView2 runtime..."
$possiblePaths = @(
    "$env:ProgramFiles\Microsoft\EdgeWebView\Application\msedgewebview2.exe",
    "$env:ProgramFiles(x86)\Microsoft\EdgeWebView\Application\msedgewebview2.exe",
    "$env:ProgramFiles\Microsoft\EdgeWebView2\Application\msedgewebview2.exe"
)
$foundWV = $false
foreach ($p in $possiblePaths) {
    if (Test-Path $p) {
        Write-Okay "WebView2 runtime found: $p"
        $foundWV = $true
    } else {
        Write-Host "Checked: $p (not found)" -ForegroundColor DarkGray
    }
}

try {
    $proc = Get-Process -Name msedgewebview2 -ErrorAction SilentlyContinue
    if ($proc) {
        Write-Okay "msedgewebview2 process running (count: $($proc.Count))"
        $foundWV = $true
    } else {
        Write-Host "No msedgewebview2 process detected." -ForegroundColor DarkGray
    }
} catch {
    Write-Warn "Error while enumerating processes: $($_.Exception.Message)"
}

if (-not $foundWV) {
    Write-Warn "WebView2 runtime not detected on the scanned locations or processes."
    Write-Host "If you want the script to attempt installation, re-run with -InstallWebView2" -ForegroundColor Yellow

    if ($InstallWebView2) {
        Write-Host "Downloading WebView2 Evergreen Bootstrapper..."
        $tmp = Join-Path $env:TEMP "MicrosoftEdgeWebView2RuntimeInstallerX64.exe"
        $url = "https://go.microsoft.com/fwlink/p/?LinkId=2124703" # Evergreen bootstrapper (may change)
        try {
            # ensure TLS 1.2
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            Invoke-WebRequest -Uri $url -OutFile $tmp -UseBasicParsing -ErrorAction Stop
            Write-Host "Running installer (elevated)..."
            Start-Process -FilePath $tmp -ArgumentList "/silent" -Wait -Verb RunAs
            Write-Okay "Installer finished. Re-run this script (without -InstallWebView2) to verify installation."
            try { Stop-Transcript } catch {}
            Exit 0
        } catch {
            Write-Err "Failed to download/run installer: $($_.Exception.Message)"
        }
    }
} else {
    Write-Okay "WebView2 runtime appears available."
}

Write-Host ""
Write-Host "Locating WINPROJ.EXE to infer Project installation and bitness..."
$pathsToCheck = @(
    "$env:ProgramFiles\Microsoft Office\root\Office*\WINPROJ.EXE",
    "$env:ProgramFiles(x86)\Microsoft Office\root\Office*\WINPROJ.EXE",
    "$env:ProgramFiles\Microsoft Office\Office*\WINPROJ.EXE",
    "$env:ProgramFiles(x86)\Microsoft Office\Office*\WINPROJ.EXE"
)
$projPath = $null
foreach ($p in $pathsToCheck) {
    $found = Get-ChildItem -Path $p -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found) { $projPath = $found.FullName; break }
}

# prefer running process if present
try {
    $running = Get-Process -Name WINPROJ -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($running -and $running.Path) {
        $projPath = $running.Path
    }
} catch {
    Write-Host "Could not query running WINPROJ process." -ForegroundColor DarkGray
}

if ($projPath) {
    Write-Okay "Found WINPROJ.EXE: $projPath"
    if ($projPath -like "*Program Files (x86)*") {
        Write-Okay "Inferred Project bitness: 32-bit (x86)"
    } elseif ($projPath -like "*Program Files*") {
        Write-Okay "Inferred Project bitness: 64-bit (x64)"
    } else {
        Write-Warn "Project path found but bitness inference ambiguous."
    }
} else {
    Write-Warn "WINPROJ.EXE not found. Ensure Microsoft Project is installed on this machine."
}

Write-Host ""
Write-Host "Basic environment checks:"
Write-Host "Execution policy: $(Get-ExecutionPolicy -List | Format-Table -AutoSize | Out-String)" -ForegroundColor Gray
Write-Host "Get-Location: $(Get-Location)" -ForegroundColor Gray
Write-Host "Script path: $scriptPath" -ForegroundColor Gray

Write-Host ""
Write-Host "If this script produced no output previously, please do the following before we resume:"
Write-Host "  1) Open this file in Visual Studio and confirm it contains the diagnostic text at the top." -ForegroundColor Yellow
Write-Host "  2) Run a tiny test script to ensure PowerShell executes: `Write-Host \"hello\"` saved to `test-hello.ps1`, then `PowerShell -NoProfile -ExecutionPolicy Bypass -File .\\test-hello.ps1`." -ForegroundColor Yellow
Write-Host "  3) Re-run this script with: `PowerShell -NoProfile -ExecutionPolicy Bypass -File .\\scripts\\install-prereqs.ps1 -InstallWebView2 -Verbose` and paste the transcript file content from: $transcriptPath" -ForegroundColor Yellow
Write-Host "  4) If nothing prints, try running `powershell.exe` (Windows PowerShell) vs `pwsh.exe` (PowerShell Core) from a terminal and run the script inside the same shell." -ForegroundColor Yellow
Write-Host "  5) If using OneDrive-synced folder, consider copying the repo to a short path without special characters or OneDrive syncing and run there." -ForegroundColor Yellow

try { Stop-Transcript } catch {}
Write-Host "=== install-prereqs.ps1 finished ===" -ForegroundColor Cyan