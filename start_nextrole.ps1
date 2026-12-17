#requires -Version 5.1
<#
    NextRole launcher - scrape Ostad, then start (or reuse) the dashboard.

    Usage:
        powershell -ExecutionPolicy Bypass -File .\start_nextrole.ps1
        powershell -ExecutionPolicy Bypass -File .\start_nextrole.ps1 -Deploy
        powershell -ExecutionPolicy Bypass -File .\start_nextrole.ps1 -SkipScrape -NoBrowser
#>
[CmdletBinding()]
param(
    [switch]$Deploy,
    [switch]$SkipScrape,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = $PSScriptRoot
Set-Location -LiteralPath $root

# Make Bengali/UTF-8 output render correctly in the console and in logs.
try {
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
    $OutputEncoding = New-Object System.Text.UTF8Encoding($false)
} catch { }
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUTF8 = '1'
try { $Host.UI.RawUI.WindowTitle = 'NextRole - Scrape and Launch Dashboard' } catch { }

# Single-instance guard: two scrapers writing jobs.csv or driving the same Chrome
# profile at once would corrupt data.
$mutex = New-Object System.Threading.Mutex($false, 'Local\NextRoleLauncher')
$hasMutex = $false
try {
    $hasMutex = $mutex.WaitOne(0)
} catch [System.Threading.AbandonedMutexException] {
    $hasMutex = $true
}
if (-not $hasMutex) {
    Write-Host ''
    Write-Host '[!] Another NextRole run is already in progress. Close it and try again.' -ForegroundColor Yellow
    $mutex.Dispose()
    exit 3
}

$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$logPath = Join-Path $logDir "run-$stamp.log"

$transcriptStarted = $false
try {
    Start-Transcript -Path $logPath -Force | Out-Null
    $transcriptStarted = $true
} catch { }

function Write-Section([string]$text) {
    Write-Host ''
    Write-Host ('=' * 66) -ForegroundColor DarkCyan
    Write-Host " $text" -ForegroundColor Cyan
    Write-Host ('=' * 66) -ForegroundColor DarkCyan
}
function Write-Ok([string]$text) { Write-Host "[+] $text" -ForegroundColor Green }
function Write-Note([string]$text) { Write-Host "[*] $text" -ForegroundColor Gray }
function Write-Warn([string]$text) { Write-Host "[!] $text" -ForegroundColor Yellow }
function Write-Err([string]$text) { Write-Host "[x] $text" -ForegroundColor Red }
# Relay one line of native-program output (stdout string or stderr record).
function Write-NativeLine($line) {
    if ($line -is [System.Management.Automation.ErrorRecord]) {
        Write-Host $line.Exception.Message
    } else {
        Write-Host ([string]$line)
    }
}

function Test-PythonImports {
    param([string]$Exe, [string[]]$Prefix)
    $cli = @()
    if ($Prefix) { $cli += $Prefix }
    $cli += @('-c', 'import playwright, scrapling')
    try {
        & $Exe @cli *> $null
        return ($LASTEXITCODE -eq 0)
    } catch {
        return $false
    }
}

function Find-ScraperPython {
    $candidates = New-Object System.Collections.ArrayList

    $pyLauncher = Get-Command py.exe -ErrorAction SilentlyContinue
    if ($pyLauncher) {
        foreach ($version in @('-3.14', '-3.13', '-3.12', '-3.11', '-3')) {
            [void]$candidates.Add([pscustomobject]@{ Exe = $pyLauncher.Source; Prefix = @($version) })
        }
    }

    $pythonCmd = Get-Command python.exe -ErrorAction SilentlyContinue
    if ($pythonCmd) {
        [void]$candidates.Add([pscustomobject]@{ Exe = $pythonCmd.Source; Prefix = @() })
    }
    $python3Cmd = Get-Command python3.exe -ErrorAction SilentlyContinue
    if ($python3Cmd) {
        [void]$candidates.Add([pscustomobject]@{ Exe = $python3Cmd.Source; Prefix = @() })
    }

    $globs = @()
    if ($env:LOCALAPPDATA) {
        $globs += Join-Path $env:LOCALAPPDATA 'Python\pythoncore-*\python.exe'
        $globs += Join-Path $env:LOCALAPPDATA 'Programs\Python\Python3*\python.exe'
    }
    if ($env:ProgramFiles) {
        $globs += Join-Path $env:ProgramFiles 'Python3*\python.exe'
    }
    if ($env:USERPROFILE) {
        $globs += Join-Path $env:USERPROFILE 'AppData\Roaming\uv\python\cpython-*\python.exe'
    }
    $globs += 'C:\Python3*\python.exe'
    foreach ($pattern in $globs) {
        if (-not $pattern) { continue }
        Get-ChildItem -Path $pattern -ErrorAction SilentlyContinue |
            Sort-Object FullName -Descending |
            ForEach-Object {
                [void]$candidates.Add([pscustomobject]@{ Exe = $_.FullName; Prefix = @() })
            }
    }

    $seen = @{}
    foreach ($candidate in $candidates) {
        if (-not (Test-Path -LiteralPath $candidate.Exe)) { continue }
        $key = $candidate.Exe + '|' + ($candidate.Prefix -join ' ')
        if ($seen.ContainsKey($key)) { continue }
        $seen[$key] = $true
        if (Test-PythonImports -Exe $candidate.Exe -Prefix $candidate.Prefix) {
            return $candidate
        }
    }
    return $null
}

function Install-ScraperPython {
    Write-Warn 'No Python installation with both scrapling and playwright was found.'
    $pyLauncher = Get-Command py.exe -ErrorAction SilentlyContinue
    if ($pyLauncher) {
        $installExe = $pyLauncher.Source
        $installPrefix = @('-3.14')
    } else {
        $pythonCmd = Get-Command python.exe -ErrorAction SilentlyContinue
        if (-not $pythonCmd) {
            throw 'Python is not installed. Install Python 3.11+ and run this shortcut again.'
        }
        $installExe = $pythonCmd.Source
        $installPrefix = @()
    }

    Write-Host "    Install command: $installExe $($installPrefix -join ' ') -m pip install --user playwright scrapling"
    $answer = Read-Host 'Install scrapling + playwright now? [y/N]'
    if ($answer -notmatch '^(?i)y') {
        throw 'Missing Python packages. Install them, then run the shortcut again.'
    }

    $cli = @()
    if ($installPrefix) { $cli += $installPrefix }
    $cli += @('-m', 'pip', 'install', '--user', 'playwright', 'scrapling')
    & $installExe @cli
    if ($LASTEXITCODE -ne 0) {
        throw "pip install failed with exit code $LASTEXITCODE."
    }
    return Find-ScraperPython
}

function Get-DashboardContent {
    param([int]$Port, [int]$TimeoutSec = 2)
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:$Port/" -UseBasicParsing -TimeoutSec $TimeoutSec
        if ($response.StatusCode -eq 200) { return [string]$response.Content }
    } catch { }
    return $null
}

function Test-PortInUse {
    param([int]$Port)
    # Reading the listener table is instant; a refused TCP connect costs ~2s on Windows.
    $listeners = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
    return [bool]($listeners | Where-Object { $_.Port -eq $Port })
}

# A port with no listener can still be unusable: Hyper-V / WinNAT reserve whole
# ranges (netsh interface ipv4 show excludedportrange protocol=tcp) and binding
# there fails with EACCES. Vite listens on "localhost", so try both loopbacks.
function Test-PortBindable {
    param([int]$Port)
    foreach ($address in @([System.Net.IPAddress]::Loopback, [System.Net.IPAddress]::IPv6Loopback)) {
        $listener = New-Object System.Net.Sockets.TcpListener($address, $Port)
        try {
            $listener.Start()
        } catch {
            return $false
        } finally {
            $listener.Stop()
        }
    }
    return $true
}

$exitCode = 0
$deployResult = 'not run'
$scrapeOk = $true
$scrapeSkipped = $false
$dashboardUrl = $null

try {
    Write-Host ''
    Write-Host '  NextRole - Scrape Fresh Listings & Launch Dashboard' -ForegroundColor White
    Write-Host "  Project: $root"
    Write-Host "  Log:     $logPath"

    # ---------------------------------------------------------------- Python
    Write-Section 'Step 1/4 - Locating a working Python environment'
    $python = Find-ScraperPython
    if (-not $python) {
        $python = Install-ScraperPython
    }
    if (-not $python) {
        throw 'Could not find a Python installation with scrapling and playwright.'
    }
    $pyLabel = $python.Exe
    if ($python.Prefix) { $pyLabel += ' ' + ($python.Prefix -join ' ') }
    Write-Ok "Using $pyLabel"

    # ---------------------------------------------------------------- Scrape
    Write-Section 'Step 2/4 - Scraping Ostad job board'
    if ($SkipScrape) {
        $scrapeSkipped = $true
        Write-Warn 'Scrape skipped (-SkipScrape). Using existing data.'
    } else {
        $scrapeCli = @()
        if ($python.Prefix) { $scrapeCli += $python.Prefix }
        $scrapeCli += 'scrape.py'
        Write-Note 'Chrome will open if needed. If Ostad asks you to sign in, do it in that window.'
        # Windows PowerShell's transcript misses native-program output, so relay
        # every scraper line through Write-Host. Stderr arrives as error records:
        # keep them non-terminating while the scraper runs.
        $prevPreference = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try {
            & $python.Exe @scrapeCli 2>&1 | ForEach-Object { Write-NativeLine $_ }
            $scrapeExit = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevPreference
        }
        if ($scrapeExit -eq 0) {
            Write-Ok 'Scrape completed.'
        } else {
            $scrapeOk = $false
            Write-Warn "Scraper exited with code $scrapeExit. The dashboard will use the last good data."
            Write-Warn 'See the log above for the exact reason.'
        }
    }

    # ---------------------------------------------------------------- Deploy
    if ($Deploy -and -not $scrapeOk) {
        Write-Section 'Step 3/4 - Deployment'
        Write-Warn 'Skipped: the scrape failed, so there is no fresh data to publish.'
        $deployResult = 'skipped (scrape failed)'
    } elseif ($Deploy) {
        Write-Section 'Step 3/4 - Deploying to Vercel production'
        $npx = Get-Command npx.cmd -ErrorAction SilentlyContinue
        if (-not $npx) {
            Write-Warn 'npx was not found; skipping deployment.'
            $deployResult = 'skipped (npx not found)'
        } else {
            $prevPreference = $ErrorActionPreference
            $ErrorActionPreference = 'Continue'
            try {
                & $npx.Source --no-install vercel --prod --yes 2>&1 | ForEach-Object { Write-NativeLine $_ }
                $deployExit = $LASTEXITCODE
            } finally {
                $ErrorActionPreference = $prevPreference
            }
            if ($deployExit -eq 0) {
                Write-Ok 'Production deployment completed: https://rolenext.vercel.app'
                $deployResult = 'published to https://rolenext.vercel.app'
            } else {
                Write-Warn "Vercel deployment failed with exit code $deployExit; continuing locally."
                $deployResult = "failed (exit $deployExit)"
            }
        }
    } else {
        Write-Section 'Step 3/4 - Deployment'
        Write-Note 'Skipped. Pass -Deploy to publish to Vercel.'
        $deployResult = 'skipped (use -Deploy to publish)'
    }

    # ---------------------------------------------------------------- Server
    Write-Section 'Step 4/4 - Launching the dashboard'

    # Vite's usual range first; the others cover machines where Windows reserved it.
    $portCandidates = @(5173..5190) + @(3000..3017) + @(17300..17317)

    $existingPort = $null
    foreach ($port in $portCandidates) {
        if (-not (Test-PortInUse -Port $port)) { continue }
        $content = Get-DashboardContent -Port $port -TimeoutSec 2
        if ($content -and $content -match 'NextRole') {
            $existingPort = $port
            break
        }
    }

    if ($existingPort) {
        $dashboardUrl = "http://localhost:$existingPort/"
        Write-Ok "Dashboard already running at $dashboardUrl"
    } else {
        $port = $null
        foreach ($candidatePort in $portCandidates) {
            if ((-not (Test-PortInUse -Port $candidatePort)) -and (Test-PortBindable -Port $candidatePort)) {
                $port = $candidatePort
                break
            }
        }
        if (-not $port) {
            throw 'No usable port found. Check: netsh interface ipv4 show excludedportrange protocol=tcp'
        }
        if ($port -ne 5173) {
            Write-Warn "Port 5173 is busy or reserved by Windows; using $port."
        }

        if (-not (Test-Path -LiteralPath (Join-Path $root 'node_modules'))) {
            Write-Note 'node_modules is missing; running npm install...'
            & npm.cmd install
            if ($LASTEXITCODE -ne 0) { throw "npm install failed with exit code $LASTEXITCODE." }
        }

        $devCommand = "title NextRole Dev Server && npm run dev -- --port $port --strictPort"
        Write-Note "Starting Vite on port $port in a separate window..."
        $devProcess = Start-Process -FilePath $env:ComSpec `
            -ArgumentList @('/k', $devCommand) `
            -WorkingDirectory $root `
            -WindowStyle Minimized `
            -PassThru

        $ready = $false
        for ($attempt = 1; $attempt -le 60; $attempt++) {
            Start-Sleep -Seconds 1
            $content = Get-DashboardContent -Port $port -TimeoutSec 1
            if ($content -and $content -match 'NextRole') {
                $ready = $true
                break
            }
        }

        if (-not $ready) {
            throw "Vite did not become ready on port $port within 60 seconds. Restore the 'NextRole Dev Server' window to see the error."
        }

        $dashboardUrl = "http://localhost:$port/"
        Write-Ok "Dashboard ready at $dashboardUrl"
    }

    if (-not $NoBrowser) {
        Start-Process $dashboardUrl
        Write-Ok 'Opened the dashboard in your default browser.'
    }

    Write-Section 'Run summary'
    if ($scrapeSkipped) {
        Write-Note 'Scrape:    skipped'
    } elseif ($scrapeOk) {
        Write-Ok 'Scrape:    completed'
    } else {
        Write-Warn 'Scrape:    failed (previous data kept)'
    }
    Write-Ok  "Dashboard: $dashboardUrl"
    Write-Ok  "Log:       $logPath"
    Write-Note "Deploy:    $deployResult"

    if (-not $scrapeOk) { $exitCode = 2 }
} catch {
    $exitCode = 1
    Write-Err $_.Exception.Message
    Write-Note "Full log: $logPath"
} finally {
    if ($transcriptStarted) {
        try { Stop-Transcript | Out-Null } catch { }
    }
    if ($hasMutex) {
        try { $mutex.ReleaseMutex() } catch { }
        $mutex.Dispose()
    }
}

exit $exitCode
