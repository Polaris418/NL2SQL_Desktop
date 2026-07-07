$cargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
if (Test-Path $cargoBin) {
  $env:Path = "$cargoBin;$env:Path"
}

$vsDevCmd = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\2022\BuildTools\Common7\Tools\VsDevCmd.bat"
if (Test-Path $vsDevCmd) {
  cmd /c "`"$vsDevCmd`" -arch=x64 -host_arch=x64 && npx tauri build"
  exit $LASTEXITCODE
}

npx tauri build
exit $LASTEXITCODE
