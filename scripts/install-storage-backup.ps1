# Executar no Windows com o usuário que fará o backup.
# Não instala dependências, não solicita chaves e não apaga documentos.
$ErrorActionPreference = 'Stop'
$base = Join-Path $env:LOCALAPPDATA 'EstudeProBackup'
$settings = Join-Path $base 'settings.json'
$config = Join-Path $base 'rclone.conf'
if (!(Test-Path -LiteralPath $settings) -or !(Test-Path -LiteralPath $config)) { throw 'Inicialize o HD e configure o rclone primeiro.' }
if (!(Test-Path -LiteralPath 'D:\EstudeProBackup\.estudepro-volume.json')) { throw 'Conecte o HD cadastrado.' }
$node = (Get-Command node.exe -ErrorAction Stop).Source
$rclone = (Get-Command rclone.exe -ErrorAction Stop).Source
if (!$rclone) { throw 'Instale o rclone.' }
$src = Join-Path $PSScriptRoot 'storageBackup.mjs'
$script = Join-Path $base 'storageBackup.mjs'
Copy-Item -LiteralPath $src -Destination $script -Force
$task = 'EstudePro-Backup-Staging'
if (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue) { throw 'Tarefa já existe. Revise antes de substituir.' }
$action = New-ScheduledTaskAction -Execute $node -Argument ('"' + $script + '" --run') -WorkingDirectory $base
$triggerLogon = New-ScheduledTaskTrigger -AtLogOn -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)
$triggerDaily = New-ScheduledTaskTrigger -Daily -At 3am
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settingsTask = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 4)
Register-ScheduledTask -TaskName $task -Action $action -Trigger @($triggerLogon,$triggerDaily) -Principal $principal -Settings $settingsTask -Description 'Backup incremental somente leitura do Estude Pro staging, sem remoção de materiais.'
Write-Host 'Tarefa cadastrada. Executa quando o usuário está conectado e o HD está disponível.'
