# Runs on an ephemeral Windows CI runner after the current-user NSIS installers
# are built. A unique user-data sentinel proves uninstall leaves the library.
[CmdletBinding()]
param([Parameter(Mandatory = $true)][string]$InstallerDirectory)

$ErrorActionPreference = 'Stop'
$installers = (Resolve-Path -LiteralPath $InstallerDirectory).Path
$data = Join-Path $env:LOCALAPPDATA 'AvtoHmver'
$viewerProfile = Join-Path $env:APPDATA 'AvtoHmver\viewer\hosts.json'
if (Test-Path -LiteralPath $viewerProfile) {
    throw 'Run this smoke test with a disposable Windows profile. Viewer preferences already exist.'
}
New-Item -ItemType Directory -Force -Path $data | Out-Null
$sentinel = Join-Path $data ("ci-preserve-" + [guid]::NewGuid().ToString('N') + '.txt')
Set-Content -LiteralPath $sentinel -Value 'preserve on uninstall'
$viewerProfileHash = $null

function Invoke-NSIS([string]$Executable) {
    $process = Start-Process -FilePath $Executable -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "NSIS failed with exit code $($process.ExitCode): $Executable" }
}

try {
    foreach ($edition in @(
        @{ Name = 'host'; Exe = 'AvtoHmver.exe'; Folder = 'AvtoHmver'; Tool = 'ffmpeg.exe' },
        @{ Name = 'viewer'; Exe = 'avtohmver-viewer.exe'; Folder = 'AvtoHmver Viewer'; Tool = 'libmpv-2.dll' }
    )) {
        $installer = Get-ChildItem -LiteralPath $installers -Filter "avtohmver-$($edition.Name)-*-windows-current-user-setup.exe" -File |
            Select-Object -First 1
        if (-not $installer) { throw "Missing $($edition.Name) current-user installer" }
        $installed = Join-Path (Join-Path $env:LOCALAPPDATA 'Programs') $edition.Folder
        Invoke-NSIS $installer.FullName
        foreach ($required in @($edition.Exe, 'LICENSE', "tools\$($edition.Tool)", "Uninstall AvtoHmver $($edition.Name.Substring(0,1).ToUpper() + $edition.Name.Substring(1)).exe")) {
            if (-not (Test-Path -LiteralPath (Join-Path $installed $required) -PathType Leaf)) {
                throw "Missing installed $($edition.Name) file: $required"
            }
        }
        if ($edition.Name -eq 'viewer') {
            New-Item -ItemType Directory -Force -Path (Split-Path -Parent $viewerProfile) | Out-Null
            [IO.File]::WriteAllText($viewerProfile, @'
{"hosts":[{"name":"Windows installer fixture","endpoint":"http://100.64.0.1:42168","instance_id":"ci-fixture","future_host_preference":true}],"future_profile_preference":true}
'@)
            $viewerProfileHash = (Get-FileHash -LiteralPath $viewerProfile).Hash
        }
        Invoke-NSIS $installer.FullName # same-version in-place upgrade
        if (-not (Test-Path -LiteralPath (Join-Path $installed $edition.Exe) -PathType Leaf)) {
            throw "$($edition.Name) upgrade removed its executable"
        }
        if ($edition.Name -eq 'viewer' -and (Get-FileHash -LiteralPath $viewerProfile).Hash -ne $viewerProfileHash) {
            throw 'Viewer upgrade modified the saved Host profile.'
        }
        $uninstaller = Join-Path $installed ("Uninstall AvtoHmver " + $edition.Name.Substring(0,1).ToUpper() + $edition.Name.Substring(1) + '.exe')
        Invoke-NSIS $uninstaller
        if (Test-Path -LiteralPath (Join-Path $installed $edition.Exe)) {
            throw "$($edition.Name) uninstall left its executable"
        }
        if (-not (Test-Path -LiteralPath $sentinel -PathType Leaf)) {
            throw "$($edition.Name) uninstall removed the user data sentinel"
        }
        if ($edition.Name -eq 'viewer' -and (Get-FileHash -LiteralPath $viewerProfile).Hash -ne $viewerProfileHash) {
            throw 'Viewer uninstall modified the saved Host profile.'
        }
    }
} finally {
    if ($viewerProfileHash -and (Test-Path -LiteralPath $viewerProfile -PathType Leaf) -and
        (Get-FileHash -LiteralPath $viewerProfile).Hash -eq $viewerProfileHash) {
        Remove-Item -LiteralPath $viewerProfile
    }
    Remove-Item -LiteralPath $sentinel -ErrorAction SilentlyContinue
}
