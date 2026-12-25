param([switch]$SkipWeb)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$wwwDir = "$PSScriptRoot\app\src\main\assets\www"

if (-not $SkipWeb) {
  Write-Host "1/4 Building clean offline web bundle into android-app/app/src/main/assets/www ..."
  if (Test-Path $wwwDir) { Remove-Item $wwwDir -Recurse -Force }
  node node_modules/typescript/bin/tsc --noEmit
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  node node_modules/vite/bin/vite.js build --base=./ --outDir android-app/app/src/main/assets/www
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  if (Test-Path "$wwwDir\assets\aistudio") {
    Remove-Item "$wwwDir\assets\aistudio" -Recurse -Force
  }
} else {
  Write-Host "1/4 Using existing offline web bundle in android-app/app/src/main/assets/www"
}

$javaBin = "C:\Program Files\Eclipse Adoptium\jdk-21.0.7.6-hotspot\bin"
$bt = "$env:LOCALAPPDATA\Android\Sdk\build-tools\35.0.1"
$androidJar = "$env:LOCALAPPDATA\Android\Sdk\platforms\android-35\android.jar"

$stageBase = if (Test-Path "D:\") { "D:\mf_apk_build" } else { Join-Path $env:TEMP "mf_apk_build" }
$stage = $stageBase
$tmpDir = "$stage\tmp"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path "$stage\gen", "$stage\classes", "$stage\dex", $tmpDir | Out-Null

$env:TEMP = $tmpDir
$env:TMP = $tmpDir
$env:JAVA_TOOL_OPTIONS = "-Djava.io.tmpdir=$tmpDir"

# Stage sources in pure ASCII path for AAPT2 reliability
Copy-Item "$PSScriptRoot\app\src\main" "$stage\src" -Recurse -Force

Write-Host "2/4 Compiling Android resources & manifest ..."
& "$bt\aapt2.exe" compile --dir "$stage\src\res" -o "$stage\res.zip"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# Note: Do NOT pass -A here because Windows aapt2 writes backslashes (\) in nested asset paths!
# Instead, pack-apk.mjs packs assets/www/* with strictly POSIX forward slashes (/)!
& "$bt\aapt2.exe" link -I $androidJar --manifest "$stage\src\AndroidManifest.xml" --min-sdk-version 26 --target-sdk-version 35 --version-code 2 --version-name "1.0.1" --java "$stage\gen" -o "$stage\base.apk" "$stage\res.zip"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "3/4 Compiling Java, DEX & POSIX ZIP packaging ..."
$javaFiles = @(Get-ChildItem "$stage\gen", "$stage\src\java" -Recurse -Filter "*.java" | Select-Object -ExpandProperty FullName)
& "$javaBin\javac.exe" -source 11 -target 11 -classpath $androidJar -d "$stage\classes" @javaFiles
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$classFiles = @(Get-ChildItem "$stage\classes" -Recurse -Filter "*.class" | Select-Object -ExpandProperty FullName)
& "$bt\d8.bat" --min-api 26 --lib $androidJar --output "$stage\dex" @classFiles
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

node "$PSScriptRoot\pack-apk.mjs" "$stage\base.apk" "$stage\dex\classes.dex" "$stage\src\assets" "$stage\unsigned.apk"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& "$bt\zipalign.exe" -f -p 4 "$stage\unsigned.apk" "$stage\aligned.apk"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& "$bt\zipalign.exe" -c 4 "$stage\aligned.apk"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "4/4 Signing & Verifying MolodetskaFarma-3D.apk ..."
$ks = "$stage\debug.keystore"
if (Test-Path "$PSScriptRoot\molodetska-farma.keystore") {
  Copy-Item "$PSScriptRoot\molodetska-farma.keystore" $ks -Force
} else {
  & "$javaBin\keytool.exe" -genkeypair -v -keystore $ks -alias farma -keyalg RSA -keysize 2048 -validity 10000 -storepass farma123 -keypass farma123 -dname "CN=MolodetskaFarma,O=Farm3D,C=SK"
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  try { Copy-Item $ks "$PSScriptRoot\molodetska-farma.keystore" -Force } catch {}
}

& "$bt\apksigner.bat" sign --ks $ks --ks-key-alias farma --ks-pass pass:farma123 --key-pass pass:farma123 --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out "$stage\signed.apk" "$stage\aligned.apk"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& "$bt\apksigner.bat" verify --verbose "$stage\signed.apk"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& "$bt\dexdump.exe" -f "$stage\dex\classes.dex" | Select-String "Class descriptor|magic"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$outApk = "$PSScriptRoot\MolodetskaFarma-3D.apk"
Copy-Item "$stage\signed.apk" $outApk -Force
Write-Host "DELIVERED -> $outApk ($((Get-Item $outApk).Length) bytes)"
Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
