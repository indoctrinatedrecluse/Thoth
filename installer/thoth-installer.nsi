; Thoth IDE — Theme-Consistent Windows Installer (NSIS)
; Copyright (c) 2026 Abhishek Mitra (indoctrinatedrecluse). All Rights Reserved.

!include "MUI2.nsh"
!include "LogicLib.nsh"

!define PRODUCT_NAME "Thoth IDE"
!define PRODUCT_VERSION "0.1.0"
!define PRODUCT_PUBLISHER "Abhishek Mitra (indoctrinatedrecluse)"
!define PRODUCT_WEB_SITE "https://github.com/indoctrinatedrecluse/Thoth"
!define PRODUCT_UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\ThothIDE"
!define APP_EXE "Thoth IDE.exe"

Name "${PRODUCT_NAME} ${PRODUCT_VERSION}"
OutFile "..\dist\Thoth-IDE-Setup-${PRODUCT_VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\ThothIDE"
InstallDirRegKey HKCU "Software\ThothIDE" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

; Theme-consistent Obsidian & Gold Installer Styling
!define MUI_ICON "..\apps\electron-app\resources\icons\thoth-icon.ico"
!define MUI_UNICON "..\apps\electron-app\resources\icons\thoth-icon.ico"
!define MUI_BGCOLOR "0B0D14"
!define MUI_TEXTCOLOR "F4EBD0"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Launch ${PRODUCT_NAME}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "..\LICENSE"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "Thoth IDE Core (Required)" SecCore
  SectionIn RO
  SetOutPath "$INSTDIR"
  File /r "..\dist\win-unpacked\*.*"

  ; Ensure Thoth icons and editor media assets are wired in install directory
  SetOutPath "$INSTDIR\resources\icons"
  File "..\apps\electron-app\resources\icons\thoth-icon.ico"
  File "..\apps\electron-app\resources\icons\thoth-icon.png"
  File "..\apps\electron-app\resources\icons\thoth-icon.svg"

  SetOutPath "$INSTDIR\frontend\resources\media"
  File "..\apps\electron-app\resources\media\thoth-editor-bg.mp4"
  File "..\apps\electron-app\resources\media\thoth-editor-bg.png"

  ; Installer visual assets (Moving 6s loop / Still alternative)
  SetOutPath "$PLUGINSDIR"
  File "assets\thoth-installer-bg.mp4"
  File "assets\thoth-installer-bg.png"

  ; Store install dir (separate from HKCU\Software\ThothIDE\License & Secrets)
  WriteRegStr HKCU "Software\ThothIDE" "InstallDir" "$INSTDIR"

  ; Control Panel Add/Remove Programs Entry
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "DisplayName" "${PRODUCT_NAME}"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "DisplayVersion" "${PRODUCT_VERSION}"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "Publisher" "${PRODUCT_PUBLISHER}"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "URLInfoAbout" "${PRODUCT_WEB_SITE}"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${PRODUCT_UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${PRODUCT_UNINST_KEY}" "NoRepair" 1

  WriteUninstaller "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Desktop Shortcut" SecDesktop
  CreateShortcut "$DESKTOP\${PRODUCT_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
SectionEnd

Section "Start Menu Shortcut" SecStartMenu
  CreateDirectory "$SMPROGRAMS\${PRODUCT_NAME}"
  CreateShortcut "$SMPROGRAMS\${PRODUCT_NAME}\${PRODUCT_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  CreateShortcut "$SMPROGRAMS\${PRODUCT_NAME}\Uninstall ${PRODUCT_NAME}.lnk" "$INSTDIR\Uninstall.exe"
SectionEnd

Section /o "Pin to Taskbar" SecTaskbar
  ; Hidden PowerShell execution (no visible terminal window)
  nsExec::ExecToStack 'powershell.exe -NoProfile -WindowStyle Hidden -Command "$$shell = New-Object -ComObject Shell.Application; $$folder = $$shell.Namespace(\"$INSTDIR\"); $$item = $$folder.ParseName(\"${APP_EXE}\"); $$verb = $$item.Verbs() | Where-Object { $$_.Name -replace \"&\",\"\" -match \"Pin to taskbar\" }; if ($$verb) { $$verb.DoIt() }"'
  Pop $0
  Pop $1
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecCore} "Core Thoth IDE application files and runtime."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "Create a Desktop shortcut for Thoth IDE."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartMenu} "Create Start Menu shortcuts for Thoth IDE."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecTaskbar} "Pin Thoth IDE to the Windows Taskbar."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  Delete "$DESKTOP\${PRODUCT_NAME}.lnk"
  RMDir /r "$SMPROGRAMS\${PRODUCT_NAME}"
  RMDir /r "$INSTDIR"

  DeleteRegKey HKCU "${PRODUCT_UNINST_KEY}"
  DeleteRegValue HKCU "Software\ThothIDE" "InstallDir"
  ; Note: HKCU\Software\ThothIDE\License and HKCU\Software\ThothIDE\Secrets
  ; are intentionally preserved across uninstalls, reinstalls, and updates.
SectionEnd
