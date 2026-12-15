; Thoth IDE — Custom Animated WPF Installer Wrapper (NSIS SFX)
; Copyright (c) 2026 Abhishek Mitra (indoctrinatedrecluse). All Rights Reserved.

!define PRODUCT_NAME "Thoth IDE"
!define PRODUCT_VERSION "0.2.1"
!define PRODUCT_PUBLISHER "Abhishek Mitra (indoctrinatedrecluse)"

Name "${PRODUCT_NAME} ${PRODUCT_VERSION}"
OutFile "..\dist\Thoth-IDE-Setup-${PRODUCT_VERSION}.exe"
RequestExecutionLevel user
SilentInstall silent
SetCompressor /SOLID lzma

Icon "..\apps\electron-app\resources\icons\thoth-icon.ico"

VIProductVersion "0.2.1.0"
VIAddVersionKey "ProductName" "${PRODUCT_NAME}"
VIAddVersionKey "CompanyName" "${PRODUCT_PUBLISHER}"
VIAddVersionKey "FileDescription" "${PRODUCT_NAME} Setup"
VIAddVersionKey "FileVersion" "${PRODUCT_VERSION}"
VIAddVersionKey "ProductVersion" "${PRODUCT_VERSION}"

!include "FileFunc.nsh"

Section "LaunchThothSetup"
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "ThothSetupUI.exe"
  File "..\apps\electron-app\resources\icons\thoth-icon.ico"
  File "assets\thoth-installer-bg.mp4"
  File "assets\thoth-installer-bg.png"
  File "..\LICENSE"
  File "/oname=ThothIDE-payload.zip" "..\dist\ThothIDE-payload.zip"

  ${GetParameters} $R0
  ExecWait '"$PLUGINSDIR\ThothSetupUI.exe" "$PLUGINSDIR" $R0'
SectionEnd
