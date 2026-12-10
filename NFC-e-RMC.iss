; ============================================================
;  NFC-e RMC - instalador (Inno Setup 6)
;  Instala os 7 executáveis gerados pelo GitHub Actions em build\out.
;  Os executáveis já contêm o Node.js: nenhuma instalação extra é necessária.
;  Os dados (banco, certificados) ficam em %LOCALAPPDATA%\NFC-e RMC\data e são preservados
;  em atualizações e desinstalações.
; ============================================================
#define MyAppName "NFC-e RMC"
#define MyAppVersion "1.0.0"
#define MyPublisher "Mercado Miranda"

[Setup]
AppId={{3F2B7A18-6C4D-4E9A-8B15-7D0C9E2A41F6}}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyPublisher}
DefaultDirName={localappdata}\NFC-e RMC
DefaultGroupName=Mercado Miranda\NFC-e RMC
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=dist
OutputBaseFilename=NFC-e-RMC-Setup-{#MyAppVersion}
SetupIconFile=app\icone.ico
UninstallDisplayIcon={app}\NFC-e RMC\NFC-e RMC.exe
WizardStyle=modern
WizardImageFile=assets\wizard.bmp
WizardSmallImageFile=assets\small.bmp
Compression=lzma2
SolidCompression=yes
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "Criar atalhos na área de trabalho"; GroupDescription: "Atalhos:"
Name: "firewall"; Description: "Liberar as portas 3000 e 3443 no Firewall (outros computadores e o leitor/PinPad da rede)"; GroupDescription: "Rede:"; Flags: unchecked

[Files]
Source: "build\out\NFC-e RMC\*"; DestDir: "{app}\NFC-e RMC"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "build\out\Orcamentos\*"; DestDir: "{app}\Orcamentos"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "build\out\Cupom Fiscal\*"; DestDir: "{app}\Cupom Fiscal"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "build\out\Cadastro de Produtos\*"; DestDir: "{app}\Cadastro de Produtos"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "build\out\Contas a Receber\*"; DestDir: "{app}\Contas a Receber"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "build\out\Leitor\*"; DestDir: "{app}\Leitor"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "build\out\Agente TEF\*"; DestDir: "{app}\Agente TEF"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{autodesktop}\NFC-e RMC"; Filename: "{app}\NFC-e RMC\NFC-e RMC.exe"; WorkingDir: "{app}\NFC-e RMC"; IconFilename: "{app}\NFC-e RMC\NFC-e RMC.exe"; Tasks: desktopicon
Name: "{autodesktop}\Orçamentos"; Filename: "{app}\Orcamentos\Orcamentos.exe"; WorkingDir: "{app}\Orcamentos"; IconFilename: "{app}\Orcamentos\Orcamentos.exe"; Tasks: desktopicon
Name: "{autodesktop}\Cupom Fiscal"; Filename: "{app}\Cupom Fiscal\Cupom Fiscal.exe"; WorkingDir: "{app}\Cupom Fiscal"; IconFilename: "{app}\Cupom Fiscal\Cupom Fiscal.exe"; Tasks: desktopicon
Name: "{autodesktop}\Cadastro de Produtos"; Filename: "{app}\Cadastro de Produtos\Cadastro de Produtos.exe"; WorkingDir: "{app}\Cadastro de Produtos"; IconFilename: "{app}\Cadastro de Produtos\Cadastro de Produtos.exe"; Tasks: desktopicon
Name: "{autodesktop}\Contas a Receber"; Filename: "{app}\Contas a Receber\Contas a Receber.exe"; WorkingDir: "{app}\Contas a Receber"; IconFilename: "{app}\Contas a Receber\Contas a Receber.exe"; Tasks: desktopicon
Name: "{autodesktop}\Leitor"; Filename: "{app}\Leitor\Leitor.exe"; WorkingDir: "{app}\Leitor"; IconFilename: "{app}\Leitor\Leitor.exe"; Tasks: desktopicon
Name: "{autodesktop}\Agente TEF 4.1.8"; Filename: "{app}\Agente TEF\Agente TEF 4.1.8.exe"; WorkingDir: "{app}\Agente TEF"; IconFilename: "{app}\Agente TEF\Agente TEF 4.1.8.exe"; Tasks: desktopicon
Name: "{group}\NFC-e RMC"; Filename: "{app}\NFC-e RMC\NFC-e RMC.exe"; WorkingDir: "{app}\NFC-e RMC"; IconFilename: "{app}\NFC-e RMC\NFC-e RMC.exe"
Name: "{group}\Orçamentos"; Filename: "{app}\Orcamentos\Orcamentos.exe"; WorkingDir: "{app}\Orcamentos"; IconFilename: "{app}\Orcamentos\Orcamentos.exe"
Name: "{group}\Cupom Fiscal"; Filename: "{app}\Cupom Fiscal\Cupom Fiscal.exe"; WorkingDir: "{app}\Cupom Fiscal"; IconFilename: "{app}\Cupom Fiscal\Cupom Fiscal.exe"
Name: "{group}\Cadastro de Produtos"; Filename: "{app}\Cadastro de Produtos\Cadastro de Produtos.exe"; WorkingDir: "{app}\Cadastro de Produtos"; IconFilename: "{app}\Cadastro de Produtos\Cadastro de Produtos.exe"
Name: "{group}\Contas a Receber"; Filename: "{app}\Contas a Receber\Contas a Receber.exe"; WorkingDir: "{app}\Contas a Receber"; IconFilename: "{app}\Contas a Receber\Contas a Receber.exe"
Name: "{group}\Leitor"; Filename: "{app}\Leitor\Leitor.exe"; WorkingDir: "{app}\Leitor"; IconFilename: "{app}\Leitor\Leitor.exe"
Name: "{group}\Agente TEF 4.1.8"; Filename: "{app}\Agente TEF\Agente TEF 4.1.8.exe"; WorkingDir: "{app}\Agente TEF"; IconFilename: "{app}\Agente TEF\Agente TEF 4.1.8.exe"
Name: "{group}\Desinstalar NFC-e RMC"; Filename: "{uninstallexe}"

[Registry]
Root: HKCU; Subkey: "Software\Mercado Miranda\NFC-e RMC"; ValueType: dword; ValueName: "Firewall"; ValueData: 1; Tasks: firewall; Flags: uninsdeletekey

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -Command ""Start-Process netsh -ArgumentList 'advfirewall firewall add rule name=NFC-e-RMC-3000 dir=in action=allow protocol=TCP localport=3000,3443' -Verb RunAs -Wait"""; StatusMsg: "Liberando as portas no Firewall..."; Tasks: firewall; Flags: waituntilterminated runhidden
Filename: "{app}\NFC-e RMC\NFC-e RMC.exe"; Description: "Abrir o NFC-e RMC agora"; Flags: postinstall nowait skipifsilent shellexec

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/F /T /IM ""NFC-e RMC.exe"""; Flags: runhidden; RunOnceId: "KillNFCeRMCexe"
Filename: "{sys}\taskkill.exe"; Parameters: "/F /T /IM ""Orcamentos.exe"""; Flags: runhidden; RunOnceId: "KillOrcamentosexe"
Filename: "{sys}\taskkill.exe"; Parameters: "/F /T /IM ""Cupom Fiscal.exe"""; Flags: runhidden; RunOnceId: "KillCupomFiscalexe"
Filename: "{sys}\taskkill.exe"; Parameters: "/F /T /IM ""Cadastro de Produtos.exe"""; Flags: runhidden; RunOnceId: "KillCadastrodeProdutosexe"
Filename: "{sys}\taskkill.exe"; Parameters: "/F /T /IM ""Contas a Receber.exe"""; Flags: runhidden; RunOnceId: "KillContasaReceberexe"
Filename: "{sys}\taskkill.exe"; Parameters: "/F /T /IM ""Leitor.exe"""; Flags: runhidden; RunOnceId: "KillLeitorexe"
Filename: "{sys}\taskkill.exe"; Parameters: "/F /T /IM ""Agente TEF 4.1.8.exe"""; Flags: runhidden; RunOnceId: "KillAgenteTEF418exe"
Filename: "powershell.exe"; Parameters: "-NoProfile -Command ""Start-Process netsh -ArgumentList 'advfirewall firewall delete rule name=NFC-e-RMC-3000' -Verb RunAs -Wait"""; RunOnceId: "RemoveFirewall"; Check: FirewallWasAdded; Flags: runhidden waituntilterminated

[UninstallDelete]
Type: filesandordirs; Name: "{app}\NFC-e RMC"
Type: dirifempty; Name: "{app}"

[Code]
function FirewallWasAdded: Boolean;
begin
  Result := RegValueExists(HKCU, 'Software\Mercado Miranda\NFC-e RMC', 'Firewall');
end;
