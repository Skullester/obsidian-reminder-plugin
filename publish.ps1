npm run build
if ($LASTEXITCODE -ne 0) { exit 1 }

cp main.js 'P:\ObsidianVaults\braincells(Work)\.obsidian\plugins\property-reminders\main.js'
Write-Host "new build is ready"