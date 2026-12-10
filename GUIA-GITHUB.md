# RMC — Gerar os executáveis e o instalador pelo GitHub

## O que o workflow gera
Workflow: `.github/workflows/build-windows.yml` (roda em Windows Server 2022).

Artefato único **RMC-Windows**, com esta organização:

```
RMC-Windows/
  NFC-e RMC/NFC-e RMC.exe
  Orcamentos/Orcamentos.exe
  Cupom Fiscal/Cupom Fiscal.exe
  Cadastro de Produtos/Cadastro de Produtos.exe
  Contas a Receber/Contas a Receber.exe
  Leitor/Leitor.exe
  Agente TEF/Agente TEF 4.1.8.exe
  Instalador/NFC-e-RMC-Setup-1.0.0.exe
```

Cada `.exe` é portátil: já traz o Node.js 22 e o servidor. Não precisa instalar nada para rodar.

## Como publicar o projeto no GitHub
1. Crie um repositório vazio no GitHub (por exemplo `nfce-rmc`), público ou privado.
2. Extraia `nfce-rmc-completo.zip` numa pasta. A raiz deve conter `app/`, `scripts/`, `assets/`, `redist/`, `.github/`, `NFC-e-RMC.iss` e `LEIA-ME.txt`.
3. Envie a pasta inteira:
   ```
   git init
   git add .
   git commit -m "RMC - versão inicial"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/nfce-rmc.git
   git push -u origin main
   ```
   Se preferir sem terminal: no repositório, clique em **Add file › Upload files**, arraste as pastas e confirme.

## Como executar a compilação
1. No repositório, abra a aba **Actions**.
2. Escolha **Build Windows** no menu da esquerda.
3. Clique em **Run workflow** e confirme (branch `main`).
4. Aguarde (costuma levar de 5 a 10 minutos).
5. Ao terminar com ✅, abra a execução e baixe o artefato **RMC-Windows** na seção *Artifacts*.

Para gerar uma versão numerada, crie uma tag (`git tag v1.0.0 && git push --tags`); o workflow também roda ao publicar tags `v*`.

## Se a compilação falhar
A execução mostra a etapa com erro em vermelho. Cada etapa tem uma mensagem clara (`::error::`). Copie a mensagem e envie para correção. Etapas:
- **Verificar estrutura**: falta algum arquivo do projeto.
- **Gerar um .exe por aplicativo**: erro do `Node.js SEA` ao montar um executável.
- **Compilar o instalador**: erro no script `NFC-e-RMC.iss`.

## Observações
- O instalador (`NFC-e-RMC-Setup`) continua copiando a pasta `app\` e criando os atalhos, como antes. Ele é a forma recomendada de instalar nos PCs da loja.
- Os `.exe` portáteis são úteis para testar ou rodar cada app sem instalador. Eles compartilham o banco em `%LOCALAPPDATA%\NFC-e RMC\data`, então rodar vários ao mesmo tempo funciona com o mesmo banco.
- O `NFC-e RMC.exe` sobe o servidor; os demais também sobem o servidor se ele não estiver rodando. Fechar o servidor interrompe todos os apps.
- Leitor e PinPad são páginas servidas pelo sistema; o Leitor tem `.exe` próprio que abre a página.
- O ícone da RMC aparece nos `.exe` e nos atalhos.
