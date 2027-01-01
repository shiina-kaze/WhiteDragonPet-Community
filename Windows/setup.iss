[Setup]
AppId={{C288233A-D257-4123-81F8-A7F732ADFACE}
AppName=桌伴工坊 · PetStudio
AppVersion=3.0.0
AppPublisher=shiina-kaze
AppPublisherURL=https://github.com/shiina-kaze/WhiteDragonPet-Community
DefaultDirName={localappdata}\Programs\WhiteDragonPet
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.19041
AppMutex=Local\WhiteDragonPet.2.4
DisableProgramGroupPage=yes
DisableWelcomePage=no
DisableDirPage=no
UninstallDisplayIcon={app}\petstudio.ico
SetupIconFile=..\开发源码\petstudio.ico
ChangesAssociations=yes
OutputDir={#Work}\..\..\release-win
OutputBaseFilename=PetStudio-3.0.0-win-x64-Setup
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "zhcn"; MessagesFile: "{#Work}\ChineseSimplified.isl"

[Tasks]
Name: desktopicon; Description: "在桌面创建「桌伴工坊 · PetStudio」快捷方式"

[Files]
Source: "{#AppDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs
Source: "..\开发源码\petstudio.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Work}\MicrosoftEdgeWebview2Setup.exe"; Flags: dontcopy

[InstallDelete]
Type: files; Name: "{userprograms}\小白龙 · 桌面伙伴.lnk"
Type: files; Name: "{userdesktop}\小白龙 · 桌面伙伴.lnk"

[Icons]
Name: "{userprograms}\桌伴工坊 · PetStudio"; Filename: "{app}\WhiteDragonPet.exe"; IconFilename: "{app}\petstudio.ico"
Name: "{userdesktop}\桌伴工坊 · PetStudio"; Filename: "{app}\WhiteDragonPet.exe"; IconFilename: "{app}\petstudio.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\WhiteDragonPet.exe"; Description: "启动桌伴工坊 · PetStudio"; Flags: postinstall skipifsilent nowait

[Code]
function HasRuntime: Boolean;
var
  Key, Version: String;
begin
  Key := 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  Result := (RegQueryStringValue(HKLM32, Key, 'pv', Version) or
             RegQueryStringValue(HKCU, Key, 'pv', Version)) and
            (Version <> '') and (Version <> '0.0.0.0');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  Result := '';
  if HasRuntime then exit;
  ExtractTemporaryFile('MicrosoftEdgeWebview2Setup.exe');
  if not Exec(ExpandConstant('{tmp}\MicrosoftEdgeWebview2Setup.exe'), '/silent /install', '',
    SW_HIDE, ewWaitUntilTerminated, Code) or not HasRuntime then
    Result := '请联网安装 Microsoft Edge WebView2 Runtime，再继续安装桌伴工坊。';
end;