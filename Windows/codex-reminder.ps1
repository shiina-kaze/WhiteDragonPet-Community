param([Parameter(Mandatory)][ValidateSet('install','remove')][string]$Action)
$ErrorActionPreference = 'Stop'
$folder = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$path = Join-Path $folder 'hooks.json'
$exe = Join-Path $PSScriptRoot 'WhiteDragonPet.exe'
if (!(Test-Path -LiteralPath $exe)) { throw '请在安装目录运行此脚本。' }
$command = '"' + $exe + '" --permission-event'
$entry = [pscustomobject]@{hooks=@([pscustomobject]@{
    type='command';command=$command;timeout=3;statusMessage='小白龙 · 权限提醒'
})}
$config = if (Test-Path -LiteralPath $path) {
    Get-Content -LiteralPath $path -Raw -Encoding UTF8 | ConvertFrom-Json
} else { [pscustomobject]@{hooks=[pscustomobject]@{}} }
$events = @($config.hooks.PermissionRequest | Where-Object { $null -ne $_ })
$keep = @($events | Where-Object { $_.hooks.Count -ne 1 -or $_.hooks[0].command -ne $command })
if ($Action -eq 'install') {
    if ($keep.Count -ne $events.Count) { Write-Host '提醒已添加。'; return }
    $keep += $entry
} elseif ($keep.Count -eq $events.Count) { Write-Host '没有此提醒。'; return }
$backup = $path + '.before-dragon-' + [Guid]::NewGuid().ToString('N') + '.bak'
if ($keep.Count) { $config.hooks | Add-Member -NotePropertyName PermissionRequest -NotePropertyValue $keep -Force }
else { $config.hooks.PSObject.Properties.Remove('PermissionRequest') }
$temp = Join-Path $folder ([Guid]::NewGuid().ToString('N') + '.tmp')
[IO.File]::WriteAllText($temp,($config | ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
if (Test-Path -LiteralPath $path) { [IO.File]::Replace($temp,$path,$backup) }
else { [IO.File]::Move($temp,$path) }
if ($Action -eq 'install') { Write-Host '请在 Codex 设置的 Hooks 中审核「小白龙 · 权限提醒」。' }
else { Write-Host '已移除提醒。' }