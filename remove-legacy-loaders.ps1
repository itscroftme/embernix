$ErrorActionPreference = 'Stop'
if (!(Test-Path -LiteralPath 'package.json') -or !(Test-Path -LiteralPath 'components/navigation-feedback.tsx')) { throw 'Run from Embernix project root.' }
if (Test-Path -LiteralPath 'app/(store)/account/loading.tsx') { Remove-Item -LiteralPath 'app/(store)/account/loading.tsx' }
if (Test-Path -LiteralPath 'app/admin/loading.tsx') { Remove-Item -LiteralPath 'app/admin/loading.tsx' }
if (Test-Path -LiteralPath 'app/(store)/products/[[...path]]/loading.tsx') { Remove-Item -LiteralPath 'app/(store)/products/[[...path]]/loading.tsx' }
if (Test-Path -LiteralPath 'components/dashboard-loader.css') { Remove-Item -LiteralPath 'components/dashboard-loader.css' }
Write-Host 'Legacy loading boundaries removed.'
