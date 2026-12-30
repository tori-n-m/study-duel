param([switch]$Stop)
$ErrorActionPreference = "Stop"
$servers = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -match ' --import tsx pc-host\.mjs --production --hosted --embedded$' })
if ($servers.Count -eq 0) {
    Write-Output "Study Duel PC hosting is offline."
    exit 0
}
if ($servers.Count -ne 1) { throw "Multiple hosting processes found. Inspect them before stopping." }
$serverProcess = Get-Process -Id $servers[0].ProcessId
$counts = @'
import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';
import { join } from 'node:path';
const db=new DatabaseSync(join(homedir(),'.study-duel','public','game.sqlite'),{readOnly:true});
const live=db.prepare("SELECT count(*) AS n FROM rooms WHERE active=1").get().n;
const timed=db.prepare("SELECT count(*) AS n FROM matches m,json_each(m.state,'$.rounds') p WHERE json_extract(p.value,'$.until')>?").get(Date.now()).n;
const waiting=db.prepare("SELECT count(*) AS n FROM rooms WHERE json_extract(state,'$.phase')='waiting' AND json_extract(state,'$.until')>?").get(Date.now()).n;
console.log(JSON.stringify({live,timed,waiting}));
db.close();
'@
$state = $counts | node --disable-warning=ExperimentalWarning --input-type=module
if ($LASTEXITCODE -ne 0 -or !$state) { throw "Could not verify game state." }
$games = $state | ConvertFrom-Json
Write-Output "Study Duel PC host PID $($serverProcess.Id). Live games $($games.live), timed rounds $($games.timed), waiting lobbies $($games.waiting)."
if ($Stop) {
    if ($games.live -or $games.timed -or $games.waiting) { throw "Wait until games and lobbies finish before stopping." }
    if ($serverProcess.HasExited) { throw "The original process has exited." }
    Stop-Process -InputObject $serverProcess
    Write-Output "Stopped the Study Duel PC host."
}
