param(
    [string]$OutputDirectory = "./backups"
)

$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$output = Join-Path $root $OutputDirectory
New-Item -ItemType Directory -Force -Path $output | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupDirectory = Join-Path $output "platform-$timestamp"
New-Item -ItemType Directory -Force -Path $backupDirectory | Out-Null

$database = Join-Path $root "platform.db"
$storage = Join-Path $root "storage"
if (Test-Path -LiteralPath $database) {
    Copy-Item -LiteralPath $database -Destination (Join-Path $backupDirectory "platform.db")
}
if (Test-Path -LiteralPath $storage) {
    Copy-Item -LiteralPath $storage -Destination (Join-Path $backupDirectory "storage") -Recurse
}

$archive = Join-Path $output "platform-$timestamp.zip"
Compress-Archive -Path (Join-Path $backupDirectory "*") -DestinationPath $archive -Force
Remove-Item -LiteralPath $backupDirectory -Recurse -Force
Write-Output "备份完成：$archive"
