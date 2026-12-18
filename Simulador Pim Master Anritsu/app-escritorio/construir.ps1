# Construye el instalador y la versión portable del Simulador PIM Master.
# Compila fuera de OneDrive (node_modules tiene miles de archivos) y deja el resultado en ..\Simulador_Pim_Master_Windows
# Uso:  powershell -ExecutionPolicy Bypass -File .\construir.ps1
$ErrorActionPreference = 'Stop'

$origen    = $PSScriptRoot
$proyecto  = Split-Path $origen -Parent
$manuales  = Join-Path $proyecto 'Manual_Pim Master Anritsu'
$trabajo   = Join-Path $env:USERPROFILE 'pim-build-122'   # ruta corta: evita el límite de 260 caracteres de Windows
$entrega   = Join-Path $proyecto 'Simulador_Pim_Master_Windows'

Write-Host "1/5 Copiando código fuente a $trabajo"
robocopy $origen $trabajo /MIR /XD node_modules out recursos /XF *.log /NFL /NDL /NJH /NJS | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy falló ($LASTEXITCODE)" }

Write-Host '2/5 Copiando manuales Anritsu'
robocopy $manuales (Join-Path $trabajo 'recursos\manuales') *.pdf /MIR /NFL /NDL /NJH /NJS | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy manuales falló ($LASTEXITCODE)" }

Push-Location $trabajo
try {
  Write-Host '3/5 Instalando dependencias (npm ci)'
  if (Test-Path package-lock.json) { npm ci } else { npm install }
  if ($LASTEXITCODE) { throw 'npm install falló' }
  # npm 11 puede omitir el script de instalación de Electron: se descarga el binario si falta.
  if (-not (Test-Path 'node_modules\electron\dist\electron.exe')) { node node_modules\electron\install.js }
  if (-not (Test-Path 'node_modules/electron-winstaller/vendor/7z.exe')) {
    Push-Location 'node_modules/electron-winstaller'
    try {
      node script/select-7z-arch.js
      if ($LASTEXITCODE) { throw 'No se pudo preparar 7-Zip' }
    } finally { Pop-Location }
  }
  npm run fuentes   # fuentes Inter / JetBrains Mono locales (offline)
  if ($LASTEXITCODE) { throw 'preparar fuentes falló' }

  # Paso a paso (no en paralelo): evita bloqueos de archivos entre el ZIP y Squirrel.
  Write-Host '4/5 Empaquetando y generando ZIP portable e instalador'
  if (Test-Path out) { Remove-Item out -Recurse -Force }
  npx electron-forge package
  if ($LASTEXITCODE) { throw 'electron-forge package falló' }
  npx electron-forge make --skip-package --targets '@electron-forge/maker-zip'
  if ($LASTEXITCODE) { throw 'ZIP portable falló' }
  npx electron-forge make --skip-package --targets '@electron-forge/maker-squirrel'
  if ($LASTEXITCODE) { throw 'Instalador Squirrel falló (si es EBUSY, el antivirus estaba analizando: vuelva a ejecutar)' }
} finally { Pop-Location }

Write-Host "5/5 Copiando resultados a $entrega"
New-Item -ItemType Directory -Force $entrega | Out-Null
Copy-Item (Join-Path $trabajo 'out\make\squirrel.windows\x64\*.exe') $entrega -Force
$version = (Get-Content (Join-Path $trabajo 'package.json') -Raw | ConvertFrom-Json).version
Get-ChildItem (Join-Path $trabajo 'out\make\zip\win32\x64\*.zip') | Copy-Item -Destination (Join-Path $entrega "SimuladorPIMMaster-Portable-$version.zip") -Force
@("SimuladorPIMMaster-Setup-$version.exe", "SimuladorPIMMaster-Portable-$version.zip") | ForEach-Object { Get-FileHash -Algorithm SHA256 (Join-Path $entrega $_) } |
  ForEach-Object { "$($_.Hash.ToLower()) *$(Split-Path $_.Path -Leaf)" } | Set-Content (Join-Path $entrega 'SHA256.txt') -Encoding ascii
Get-ChildItem $entrega | Format-Table Name, @{n='MB';e={[math]::Round($_.Length/1MB,1)}}
