# Optional isolated Windows development cluster. Never touches an existing service.
$ErrorActionPreference = 'Stop'
$directory = Join-Path $env:LOCALAPPDATA 'TwiggyGenie'
$cluster = Join-Path $directory 'pgdata'
$bin = 'C:\Program Files\PostgreSQL\18\bin'
$port = 55439
if (!(Test-Path "$cluster\PG_VERSION")) {
    if (Test-Path $directory) { throw 'Existing directory requires inspection' }
    New-Item -ItemType Directory -Path $directory | Out-Null
    $password = node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))"
    $pwfile = Join-Path $directory 'bootstrap'
    Set-Content -LiteralPath $pwfile -Value $password -Encoding Ascii
    try {
        & "$bin\initdb.exe" -U twiggy -D $cluster -E UTF8 --locale=C -A scram-sha-256 "--pwfile=$pwfile"
        if ($LASTEXITCODE -ne 0) { throw 'initdb failed' }
        $connection = "postgresql://twiggy:${password}@127.0.0.1:$port/postgres?schema=public"
        Set-Content -LiteralPath "$directory\local.env" -Value "DATABASE_URL=$connection" -Encoding Ascii
    } finally { Remove-Item -LiteralPath $pwfile }
}
& "$bin\pg_ctl.exe" -D $cluster status | Out-Null
if ($LASTEXITCODE -ne 0) {
    & "$bin\pg_ctl.exe" -D $cluster -o "-p $port -h 127.0.0.1" -l "$directory\postgres.log" -w start
    if ($LASTEXITCODE -ne 0) { throw 'Postgres startup failed' }
}
$source = [IO.File]::ReadAllText((Resolve-Path '.env'))
if ($source -match '(?m)^DATABASE_URL=[ \t]*\r?$') {
    $value = (Get-Content -LiteralPath "$directory\local.env").Trim()
    [IO.File]::WriteAllText((Resolve-Path '.env'),($source -replace '(?m)^DATABASE_URL=[ \t]*\r?$',$value))
}
