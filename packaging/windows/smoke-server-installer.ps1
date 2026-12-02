# Exercises a Server installer on an ephemeral Windows runner. The Server
# registers and starts a scheduled task or service during install, so
# refuse to run if any existing AvtoHmver/Curator installation could be touched.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$InstallerDirectory,
    [ValidateSet('CurrentUser', 'AllUsers')][string]$Scope = 'CurrentUser'
)

$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'The Server installer smoke may run only on an ephemeral GitHub-hosted Actions runner.'
}
$installerRoot = (Resolve-Path -LiteralPath $InstallerDirectory).Path
$machine = $Scope -eq 'AllUsers'
$variant = if ($machine) { 'all-users' } else { 'current-user' }
if ($machine) {
    $principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'The all-users Server installer smoke requires an elevated runner.'
    }
}
$installerMatches = @(Get-ChildItem -LiteralPath $installerRoot -Filter "avtohmver-server-*-windows-$variant-setup.exe" -File)
if ($installerMatches.Count -ne 1) {
    throw "Expected exactly one $variant AvtoHmver Server installer; found $($installerMatches.Count)."
}
$installer = $installerMatches[0].FullName

$taskName = 'AvtoHmver Server (Current User)'
$legacyTaskName = 'Curator Server (Current User)'
$dataParent = if ($machine) { $env:ProgramData } else { $env:LOCALAPPDATA }
$installParent = if ($machine) { [Environment]::GetFolderPath('ProgramFilesX86') } else { $env:LOCALAPPDATA }
$dataParent = [System.IO.Path]::GetFullPath($dataParent)
$installParent = [System.IO.Path]::GetFullPath($installParent)
$serverData = Join-Path $dataParent 'AvtoHmver'
$legacyData = Join-Path $dataParent 'Curator'
$installPath = Join-Path $installParent 'AvtoHmver Server'
$legacyInstallPath = Join-Path $installParent 'Curator Server'
$sentinel = Join-Path $serverData 'ci-server-preserve.txt'
$installOwnerMarker = Join-Path $installPath '.ci-server-installer-smoke-owner'
$fixtureToken = [guid]::NewGuid().ToString('N')
$port = 42168
$unregisterScript = Join-Path $PSScriptRoot 'Unregister-AvtoHmverServer.ps1'
$registrationCreated = $false
$dataCreated = $false
$installStarted = $false

function Get-Task([string]$Name) {
    Get-ScheduledTask -TaskName $Name -ErrorAction SilentlyContinue
}

function Test-LocalPort([int]$Port) {
    $client = [System.Net.Sockets.TcpClient]::new()
    $pending = $null
    try {
        $pending = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
        if (-not $pending.AsyncWaitHandle.WaitOne(600)) { return $false }
        $client.EndConnect($pending)
        return $client.Connected
    } catch {
        return $false
    } finally {
        if ($pending) { $pending.AsyncWaitHandle.Dispose() }
        $client.Dispose()
    }
}

function Get-Registration {
    if ($machine) {
        $service = Get-CimInstance Win32_Service -Filter "Name='AvtoHmverServer'"
        if ($service) {
            $target = [regex]::Match($service.PathName, '^"([^"]+)" --background --windows-service --install-scope all-users$')
            return @{ Execute = $target.Groups[1].Value; State = $service.State }
        }
    } else {
        $task = Get-Task $taskName
        if ($task) { return @{ Execute = $task.Actions[0].Execute; State = $task.State } }
    }
}

function Get-CheckedRegistration([string]$ExpectedExecutable) {
    $registration = Get-Registration
    if (-not $registration) { throw 'The Server background registration was not created.' }
    $actual = $registration.Execute
    if (-not [string]::Equals($actual, $ExpectedExecutable, [StringComparison]::OrdinalIgnoreCase)) {
        throw "The Server registration targets an unexpected executable: $actual"
    }
    $registration
}

function Get-SmokeServerProcesses([string]$ExpectedExecutable) {
    @(Get-Process -Name 'avtohmver-server' -ErrorAction SilentlyContinue | Where-Object {
        try { [string]::Equals([System.IO.Path]::GetFullPath($_.Path), $ExpectedExecutable, [StringComparison]::OrdinalIgnoreCase) }
        catch { $false }
    })
}

function Stop-SmokeServerProcesses([string]$ExpectedExecutable) {
    foreach ($process in (Get-SmokeServerProcesses $ExpectedExecutable)) {
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    }
}

function Wait-ServerReady([string]$ExpectedExecutable) {
    $deadline = [DateTime]::UtcNow.AddSeconds(45)
    do {
        $registration = Get-CheckedRegistration $ExpectedExecutable
        if ($registration.State -eq 'Running' -and (Test-LocalPort $port)) {
            try {
                $response = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri "http://127.0.0.1:$port/api/system/info"
                $info = $response.Content | ConvertFrom-Json
                if ($response.StatusCode -eq 200 -and $info.edition -eq 'server') { return }
            } catch {
                # Startup is asynchronous; continue polling until the deadline.
            }
        }
        Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $deadline)
    throw 'The installed Server did not expose its loopback system-info endpoint within 45 seconds.'
}

function Wait-ServerStopped([string]$ExpectedExecutable) {
    $deadline = [DateTime]::UtcNow.AddSeconds(30)
    do {
        $serverProcesses = Get-SmokeServerProcesses $ExpectedExecutable
        if (-not (Test-LocalPort $port) -and $serverProcesses.Count -eq 0) { return }
        Start-Sleep -Milliseconds 300
    } while ([DateTime]::UtcNow -lt $deadline)
    throw 'The Server kept its loopback listener after the task was stopped or uninstalled.'
}

function Invoke-Installer([string]$Executable) {
    $process = Start-Process -FilePath $Executable -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "Server NSIS installer failed with exit code $($process.ExitCode)." }
}

function Assert-DataSentinel {
    if (-not (Test-Path -LiteralPath $sentinel -PathType Leaf) -or (Get-Content -LiteralPath $sentinel -Raw) -ne $fixtureToken) {
        throw 'Server install, upgrade, or uninstall removed the current-user data sentinel.'
    }
}

# Do not replace/remove any registration, data, install, or listener that may
# belong to an existing user installation. These guards are required because
# the production current-user registration script replaces its named task.
foreach ($environmentName in @(
    'CURATOR_CONFIG_DIR', 'CURATOR_DATA_DIR', 'CURATOR_INSTALL_SCOPE',
    'AVTOHMVER_CONFIG_DIR', 'AVTOHMVER_DATA_DIR', 'AVTOHMVER_INSTALL_SCOPE'
)) {
    if (-not [string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($environmentName))) {
        throw "Refusing the Server installer smoke because $environmentName changes the data or install scope."
    }
}
if (Get-Task $taskName) { throw "Refusing to replace existing task '$taskName'." }
if (Get-Task $legacyTaskName) { throw "Refusing to replace existing task '$legacyTaskName'." }
foreach ($serviceName in @('AvtoHmverServer', 'CuratorServer')) {
    if (Get-Service -Name $serviceName -ErrorAction SilentlyContinue) {
        throw "Refusing the current-user smoke while service '$serviceName' exists."
    }
}
if (Test-Path -LiteralPath $installPath) { throw "Refusing to use existing install directory '$installPath'." }
if (Test-Path -LiteralPath $legacyInstallPath) { throw "Refusing to run beside legacy install directory '$legacyInstallPath'." }
if (Test-Path -LiteralPath $serverData) { throw "Refusing to use existing user data directory '$serverData'." }
if (Test-Path -LiteralPath $legacyData) { throw "Refusing to use legacy user data directory '$legacyData'." }
if (Test-LocalPort $port) { throw "Refusing to start the smoke Server because loopback port $port is already occupied." }

try {
    New-Item -ItemType Directory -Path $serverData | Out-Null
    $dataCreated = $true
    Set-Content -LiteralPath $sentinel -Value $fixtureToken -NoNewline

    $installStarted = $true
    Invoke-Installer $installer
    $serverExecutable = Join-Path $installPath 'avtohmver-server.exe'
    foreach ($required in @(
        $serverExecutable,
        (Join-Path $installPath 'static\index.html'),
        (Join-Path $installPath 'Uninstall AvtoHmver Server.exe')
    )) {
        if (-not (Test-Path -LiteralPath $required -PathType Leaf)) {
            throw "Server install is missing required file '$required'."
        }
    }
    Set-Content -LiteralPath $installOwnerMarker -Value $fixtureToken -NoNewline
    $registrationCreated = $true
    Wait-ServerReady $serverExecutable
    Assert-DataSentinel

    # Reapply the same package while the Server is running, so the installer
    # must stop its own registration before trying to replace the executable.
    $beforeReinstall = @(Get-SmokeServerProcesses $serverExecutable)
    if ($beforeReinstall.Count -ne 1) { throw 'Expected one running Server before reinstall.' }
    Invoke-Installer $installer
    Wait-ServerReady $serverExecutable
    $afterReinstall = @(Get-SmokeServerProcesses $serverExecutable)
    if ($afterReinstall.Count -ne 1 -or $afterReinstall[0].Id -eq $beforeReinstall[0].Id) {
        throw 'The installer did not restart the running Server during reinstall.'
    }
    Assert-DataSentinel

    $uninstaller = Join-Path $installPath 'Uninstall AvtoHmver Server.exe'
    Invoke-Installer $uninstaller
    Wait-ServerStopped $serverExecutable
    if (Get-Registration) { throw 'Server uninstall left its background registration.' }
    if (Test-Path -LiteralPath $serverExecutable) { throw 'Server uninstall left its executable installed.' }
    Assert-DataSentinel
    if (-not (Test-Path -LiteralPath $installOwnerMarker -PathType Leaf) -or (Get-Content -LiteralPath $installOwnerMarker -Raw) -ne $fixtureToken) {
        throw 'The Server installer smoke lost its install ownership marker.'
    }
    $leftoverFiles = @(Get-ChildItem -LiteralPath $installPath -Force | Where-Object { $_.FullName -ne $installOwnerMarker })
    if ($leftoverFiles.Count -ne 0) { throw 'Server uninstall left files in the install directory.' }
    Remove-Item -LiteralPath $installOwnerMarker
    Remove-Item -LiteralPath $installPath
} finally {
    if ($registrationCreated -or (Get-Registration)) {
        $installedUnregister = Join-Path $installPath 'Unregister-AvtoHmverServer.ps1'
        $cleanupRegistration = if (Test-Path -LiteralPath $installedUnregister -PathType Leaf) { $installedUnregister } else { $unregisterScript }
        if (Test-Path -LiteralPath $cleanupRegistration -PathType Leaf) {
            try {
                & "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File $cleanupRegistration -Scope $Scope
            } catch {
                Write-Warning "Could not clean the smoke-owned Server task: $($_.Exception.Message)"
            }
        }
        try { Wait-ServerStopped (Join-Path $installPath 'avtohmver-server.exe') } catch { Write-Warning $_.Exception.Message }
    }

    # Both paths were required to be absent before the smoke. Preserve them if
    # registration cleanup did not stop the Server or if either path became
    # a reparse point unexpectedly.
    if ($installStarted -and (Test-Path -LiteralPath $installPath)) {
        $uninstaller = Join-Path $installPath 'Uninstall AvtoHmver Server.exe'
        if (Test-Path -LiteralPath $uninstaller -PathType Leaf) {
            try { Invoke-Installer $uninstaller } catch { Write-Warning "Could not finish smoke uninstallation: $($_.Exception.Message)" }
        }
    }
    Stop-SmokeServerProcesses (Join-Path $installPath 'avtohmver-server.exe')
    try { Wait-ServerStopped (Join-Path $installPath 'avtohmver-server.exe') } catch { Write-Warning $_.Exception.Message }
    if (Test-Path -LiteralPath $installPath) {
        $item = Get-Item -LiteralPath $installPath -Force
        $isDirectChild = [string]::Equals([System.IO.Path]::GetDirectoryName([System.IO.Path]::GetFullPath($installPath)), $installParent, [StringComparison]::OrdinalIgnoreCase)
        $smokeProcesses = Get-SmokeServerProcesses (Join-Path $installPath 'avtohmver-server.exe')
        $ownerMatches = Test-Path -LiteralPath $installOwnerMarker -PathType Leaf
        if ($ownerMatches) { $ownerMatches = (Get-Content -LiteralPath $installOwnerMarker -Raw) -eq $fixtureToken }
        if ($isDirectChild -and $ownerMatches -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0 -and -not (Get-Registration) -and -not (Test-LocalPort $port) -and $smokeProcesses.Count -eq 0) {
            $leftoverFiles = @(Get-ChildItem -LiteralPath $installPath -Force | Where-Object { $_.FullName -ne $installOwnerMarker })
            if ($leftoverFiles.Count -eq 0) {
                Remove-Item -LiteralPath $installOwnerMarker -Force
                try { Remove-Item -LiteralPath $installPath -Force } catch { Write-Warning 'Kept the Server install directory because it was not empty.' }
            } else {
                Write-Warning 'Kept the Server install directory because files remained after the uninstaller.'
            }
        } else {
            Write-Warning 'Kept the Server install directory because cleanup could not prove it was safe to remove.'
        }
    }
    if ($dataCreated -and (Test-Path -LiteralPath $serverData)) {
        $item = Get-Item -LiteralPath $serverData -Force
        $isDirectChild = [string]::Equals([System.IO.Path]::GetDirectoryName([System.IO.Path]::GetFullPath($serverData)), $dataParent, [StringComparison]::OrdinalIgnoreCase)
        $smokeProcesses = Get-SmokeServerProcesses (Join-Path $installPath 'avtohmver-server.exe')
        $ownerMatches = Test-Path -LiteralPath $sentinel -PathType Leaf
        if ($ownerMatches) { $ownerMatches = (Get-Content -LiteralPath $sentinel -Raw) -eq $fixtureToken }
        if ($isDirectChild -and $ownerMatches -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0 -and -not (Get-Registration) -and -not (Test-LocalPort $port) -and $smokeProcesses.Count -eq 0) {
            Remove-Item -LiteralPath $serverData -Recurse -Force
        } else {
            Write-Warning 'Kept the smoke-owned data directory because cleanup could not prove it was safe to remove.'
        }
    }
}
