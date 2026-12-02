[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('CurrentUser', 'AllUsers')]
    [string]$Scope,

    [Parameter(Mandatory = $true)]
    [string]$ServerPath,

    [switch]$EnablePhar,

    [switch]$PrepareUpgrade
)

$ErrorActionPreference = 'Stop'
$resolvedServer = (Resolve-Path -LiteralPath $ServerPath).Path
if (-not (Test-Path -LiteralPath $resolvedServer -PathType Leaf)) {
    throw "AvtoHmver Server executable was not found: $ServerPath"
}

$taskName = 'AvtoHmver Server (Current User)'
if ($PrepareUpgrade) {
    # Stop only the registration that owns the executable being replaced.
    # Keep the registration in place until the new payload has been installed.
    if ($Scope -eq 'AllUsers') {
        $service = Get-CimInstance Win32_Service -Filter "Name='AvtoHmverServer'"
        if ($service) {
            $command = [regex]::Match($service.PathName, '^\s*(?:"([^"]+)"|(\S+))')
            $target = if ($command.Groups[1].Success) { $command.Groups[1].Value } else { $command.Groups[2].Value }
            if ($target -ine $resolvedServer) { throw 'The installed Server service points to a different executable.' }
            if ($service.State -ne 'Stopped') { Stop-Service -Name $service.Name -ErrorAction Stop }
        }
    } else {
        $task = Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue
        if ($task) {
            if (@($task.Actions).Count -ne 1 -or $task.Actions[0].Execute -ine $resolvedServer) {
                throw 'The installed Server task points to a different executable.'
            }
            if ($task.State -eq 'Running') { Stop-ScheduledTask -InputObject $task -ErrorAction Stop }
        }
    }

    # Windows can hold the image open briefly after the stop command returns.
    $deadline = [DateTime]::UtcNow.AddSeconds(15)
    do {
        try {
            $handle = [IO.File]::Open($resolvedServer, 'Open', 'ReadWrite', 'None')
            $handle.Dispose()
            return
        } catch [IO.IOException] {
            if ([DateTime]::UtcNow -ge $deadline) { throw }
            Start-Sleep -Milliseconds 250
        }
    } while ($true)
}

if ($Scope -eq 'AllUsers') {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = [Security.Principal.WindowsPrincipal]::new($identity)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'All-users AvtoHmver Server installation requires elevation.'
    }
    foreach ($legacyName in @('CuratorServer', 'AvtoHmverServer')) {
        if (Get-Service -Name $legacyName -ErrorAction SilentlyContinue) {
            Stop-Service -Name $legacyName -Force -ErrorAction Stop
            & sc.exe delete $legacyName
            if ($LASTEXITCODE -ne 0) { throw "Could not remove previous service $legacyName" }
        }
    }
    if (Get-Service -Name 'AvtoHmverServer'  -ErrorAction SilentlyContinue) {
        throw 'The AvtoHmver Server Windows service already exists. Uninstall or stop it before registering another server.'
    }
    $binPath = '"{0}" --background --windows-service --install-scope all-users' -f $resolvedServer
    & sc.exe create AvtoHmverServer binPath= $binPath start= auto DisplayName= 'AvtoHmver Server'
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the AvtoHmver Server Windows service.' }
    & sc.exe description AvtoHmverServer 'AvtoHmver Server local and Tailnet media backend'
    $scopeArgument = 'all-users'
    $startServer = {
        Start-Service -Name 'AvtoHmverServer' -ErrorAction Stop
        $serverService = Get-Service -Name 'AvtoHmverServer'
        $serverService.WaitForStatus([System.ServiceProcess.ServiceControllerStatus]::Running, (New-TimeSpan -Seconds 45))
    }
} else {
    $legacyTask = Get-ScheduledTask -TaskName 'Curator Server (Current User)' -ErrorAction SilentlyContinue
    if ($legacyTask) {
        Stop-ScheduledTask -InputObject $legacyTask
        Unregister-ScheduledTask -InputObject $legacyTask -Confirm:$false
    }
    $taskAction = New-ScheduledTaskAction -Execute $resolvedServer -Argument '--background --install-scope current-user'
    $taskTrigger = New-ScheduledTaskTrigger -AtLogOn
    $taskSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Days 0)
    Register-ScheduledTask -TaskName $taskName -Action $taskAction -Trigger $taskTrigger -Settings $taskSettings -Description 'AvtoHmver Server local and Tailnet backend' -Force | Out-Null
    $scopeArgument = 'current-user'
    $startServer = { Start-ScheduledTask -TaskName $taskName }
}

# This records only consent/intent before the service/task first launches.
# The Server then evaluates managed P-HAR setup after it starts, so model
# downloads cannot break the OS installation transaction.
if ($EnablePhar) {
    & $resolvedServer phar-intent --enabled true --install-scope $scopeArgument
    if ($LASTEXITCODE -ne 0) { throw 'AvtoHmver Server was installed, but P-HAR intent could not be recorded.' }
}

& $startServer
