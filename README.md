# Franco WhatsApp Bot

A local Windows dashboard for composing WhatsApp messages, attaching files, choosing groups, and sending only after an explicit click. The interface includes a Portuguese/English selector, ten Portuguese message suggestions, and a per-group send history. Built with Node.js and `whatsapp-web.js`, with help from AI.

## Features

- Connect a WhatsApp account by scanning its QR code.
- Refresh and select the groups that should receive a message.
- Write a custom message or choose one of ten Portuguese suggestions.
- Paste or drag files into the attachment area, or choose them from the computer. Up to 10 files and 16 MB per send.
- Review the result for each group in the send history.
- Send only when the user clicks the send button; scheduled sending is disabled.
- Windows installer script creates a desktop shortcut.
- The desktop shortcut checks the public GitHub repository for updates before starting. If the computer is offline, it starts the installed version.

## Run locally

Requirements: Windows and Node.js LTS.

```powershell
npm.cmd install
node server.js
```

Open `http://127.0.0.1:3000`. To install dependencies and create a desktop shortcut, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
```

After the initial installation, each launch through the desktop shortcut checks GitHub and downloads a newer version when available. Close and reopen the bot to apply updates. Starting `node server.js` manually does not run the updater.

Each computer must connect its own WhatsApp account. Session data, settings, selected groups, and history are stored locally in `data/` and `.wwebjs_auth/`; these folders are excluded from Git. Do not copy another person's session folder.

This project uses `whatsapp-web.js` through WhatsApp Web and is not an official Meta API. Use only in groups where you have permission to send messages.

## Tests

```powershell
npm.cmd test
```

---

# Franco WhatsApp Bot (Português)

Painel local para escrever mensagens do WhatsApp, anexar arquivos, escolher grupos e enviar somente após clicar no botão. A interface tem seletor de idioma português/inglês, dez sugestões de mensagens em português e histórico por grupo. Desenvolvido com Node.js e `whatsapp-web.js`, com apoio de IA.

## Recursos

- Conectar uma conta do WhatsApp escaneando o QR Code.
- Atualizar e selecionar os grupos que receberão a mensagem.
- Escrever uma mensagem ou escolher entre dez sugestões em português.
- Colar ou arrastar arquivos para a área de anexos, ou selecioná-los no computador. Até 10 arquivos e 16 MB por envio.
- Consultar o resultado do envio para cada grupo no histórico.
- Enviar somente quando a pessoa clicar no botão; os envios automáticos estão desativados.
- Instalador para Windows que cria um atalho na Área de Trabalho.
- O atalho consulta o repositório público no GitHub antes de iniciar. Sem internet, abre a versão já instalada.

## Executar localmente

Requisitos: Windows e Node.js LTS.

```powershell
npm.cmd install
node server.js
```

Abra `http://127.0.0.1:3000`. Para instalar as dependências e criar um atalho na Área de Trabalho, execute:

```powershell
powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
```

Depois da instalação inicial, cada abertura pelo atalho verifica o GitHub e baixa uma versão nova quando disponível. Feche e abra o bot novamente para aplicar as atualizações. Iniciar `node server.js` manualmente não executa o atualizador.

Cada computador deve conectar sua própria conta do WhatsApp. Dados de sessão, configurações, grupos escolhidos e histórico ficam localmente em `data/` e `.wwebjs_auth/`; essas pastas são excluídas do Git. Não copie a pasta de sessão de outra pessoa.

Este projeto usa `whatsapp-web.js` por meio do WhatsApp Web e não é uma API oficial da Meta. Use apenas em grupos onde você tem permissão para enviar mensagens.

## Testes

```powershell
npm.cmd test
```
