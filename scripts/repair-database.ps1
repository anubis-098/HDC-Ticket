$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$taskDocker = (Get-Command docker -ErrorAction Stop).Source
function Invoke-DockerStep {
    param([string[]]$DockerArguments)
    Write-Host ("docker " + ($DockerArguments -join ' ')) -ForegroundColor Cyan
    & $taskDocker @DockerArguments
    if ($LASTEXITCODE -ne 0) {
        throw "Docker command failed (exit $LASTEXITCODE). Stopped; later steps were not run."
    }
}
Invoke-DockerStep @('compose', 'build', 'api')
Invoke-DockerStep @('compose', 'up', '-d', '--no-deps', 'api')
Invoke-DockerStep @('compose', 'exec', '-T', 'api', 'npx', 'prisma', 'migrate', 'resolve', '--rolled-back', '20261014030000_split_hdc_business_units')
Invoke-DockerStep @('compose', 'exec', '-T', 'api', 'npm', 'run', 'db:migrate')
Invoke-DockerStep @('compose', 'exec', '-T', 'api', 'npm', 'run', 'db:seed')
Invoke-DockerStep @('compose', 'exec', '-T', 'api', 'npm', 'run', 'it:create-admin')
Invoke-DockerStep @('compose', 'exec', '-T', 'api', 'npx', 'prisma', 'migrate', 'status')
Write-Host 'Completed. Save the generated admin password above. Open http://localhost:3000/it/login' -ForegroundColor Green
