# Franco WhatsApp Bot

A local Windows dashboard for composing WhatsApp messages, attaching files, choosing groups, and sending only after an explicit click. The interface includes Portuguese and English, ten Portuguese message suggestions, and a per-group send history. Built with Node.js and `whatsapp-web.js`, with help from AI.

## Install on Windows

1. Download and extract the ZIP to any folder.
2. Open the extracted folder and double-click `Instalar Franco WhatsApp Bot.bat`.
3. If Node.js LTS is missing, the installer attempts to install it with Windows Package Manager (`winget`). Keep an internet connection during installation.
4. The installer copies the app to `%LOCALAPPDATA%\Programs\Franco WhatsApp Bot`, installs its dependencies, and creates a **Franco WhatsApp Bot** shortcut on the Desktop with the bot icon.
5. Double-click the Desktop shortcut. The first time, scan the QR code using the WhatsApp account that belongs to the groups you want to use.
6. Refresh the groups, select the intended groups, compose a message or select a suggestion, and click Send when you are ready. Use **Clear selection** to uncheck all selected groups at once.

Keep the computer online on first launch so the app can load and cache WhatsApp Web. If the connection status still shows an error after an update, close the bot and reopen it from the Desktop shortcut.

Each computer uses its own WhatsApp login, settings, selected groups, and history. The app does not send automatically; messages are sent only after someone clicks the send button. Do not copy `.wwebjs_auth` or `data` from another computer.

When online, the Desktop shortcut checks GitHub for updates before starting. Close and reopen the app to apply an update. Keep the installed folder in `%LOCALAPPDATA%\Programs\Franco WhatsApp Bot`; the extracted ZIP can be removed after installation.

## Features

- Connect a WhatsApp account by scanning its QR code.
- Refresh and select the groups that should receive a message.
- Clear all selected groups with one click.
- Disconnect WhatsApp from the panel and scan a fresh QR code to reconnect.
- Write a custom message or choose one of ten Portuguese suggestions. When the interface is in English, it shows English translations for understanding, while the inserted ready-made message remains in Portuguese.
- Paste or drag files into the attachment area, or choose them from the computer. Up to 10 files, 20 MB per file and 100 MB per send. Larger PDFs are reduced on this computer when attached; use **Download copy** to check readability before sending. Reduced pages become images, so text search and copying may no longer work. The original file is not changed.
- Review the result for each group in the send history.
- If the WhatsApp browser session fails during a send, the bot stops the batch, reconnects, and marks the attempted group for verification. It never retries that send automatically.
- Send only when the user clicks the send button; scheduled sending is disabled.
- Windows installer creates a Desktop shortcut with the same bot icon used by the website.

## Run manually

Requirements: Windows and Node.js LTS.

```powershell
npm.cmd install
node server.js
```

Open `http://127.0.0.1:3000`.

This project uses `whatsapp-web.js` through WhatsApp Web and is not an official Meta API. Use only in groups where you have permission to send messages.

---

# Franco WhatsApp Bot (Português)

Painel local para escrever mensagens do WhatsApp, anexar arquivos, escolher grupos e enviar somente após clicar no botão. A interface tem português e inglês, dez sugestões de mensagens em português e histórico por grupo. Desenvolvido com Node.js e `whatsapp-web.js`, com apoio de IA.

## Instalar no Windows

1. Baixe e extraia o arquivo ZIP em uma pasta.
2. Abra a pasta extraída e dê dois cliques em `Instalar Franco WhatsApp Bot.bat`.
3. Se o Node.js LTS não estiver instalado, o instalador tentará instalá-lo pelo Gerenciador de Pacotes do Windows (`winget`). Mantenha a internet conectada durante a instalação.
4. O instalador copia o bot para `%LOCALAPPDATA%\Programs\Franco WhatsApp Bot`, instala as dependências e cria na Área de Trabalho o atalho **Franco WhatsApp Bot** com o ícone do site.
5. Dê dois cliques no atalho. No primeiro uso, escaneie o QR Code com a conta do WhatsApp que pertence aos grupos que serão usados.
6. Atualize a lista de grupos, selecione os grupos desejados, escreva uma mensagem ou escolha uma sugestão e clique em Enviar quando estiver pronta. Use **Limpar seleção** para desmarcar todos os grupos de uma vez.

Mantenha o computador conectado à internet na primeira abertura para o bot carregar e armazenar o WhatsApp Web. Se o status de conexão continuar com erro depois de uma atualização, feche o bot e abra novamente pelo atalho da Área de Trabalho.

Cada computador usa seu próprio login do WhatsApp, configurações, grupos selecionados e histórico. O bot não envia mensagens automaticamente: alguém precisa clicar no botão de envio. Não copie as pastas `.wwebjs_auth` ou `data` de outro computador.

Quando houver internet, o atalho verifica se há atualizações no GitHub antes de iniciar. Feche e abra o bot novamente para aplicar uma atualização. Mantenha a pasta instalada em `%LOCALAPPDATA%\Programs\Franco WhatsApp Bot`; depois de instalar, a pasta extraída do ZIP pode ser removida.

## Recursos

- Conectar uma conta do WhatsApp escaneando o QR Code.
- Atualizar e selecionar os grupos que receberão a mensagem.
- Limpar de uma vez a seleção atual de grupos.
- Desconectar o WhatsApp pelo painel e ler um novo QR Code para conectar novamente.
- Escrever uma mensagem ou escolher entre dez sugestões em português.
- Colar ou arrastar arquivos para a área de anexos, ou selecioná-los no computador. Até 10 arquivos, 20 MB por arquivo e 100 MB por envio. PDFs maiores são reduzidos neste computador ao anexar; use **Baixar cópia** para conferir a leitura antes de enviar. As páginas reduzidas viram imagens, então a busca e a cópia de texto podem deixar de funcionar. O arquivo original não é alterado.
- Consultar o resultado do envio para cada grupo no histórico.
- Se a sessão do navegador do WhatsApp cair durante um envio, o bot interrompe a sequência, reconecta e marca o grupo tentado para verificação. Ele não repete o envio automaticamente.
- Enviar somente quando a pessoa clicar no botão; os envios automáticos estão desativados.
- Instalador para Windows que cria na Área de Trabalho um atalho com o mesmo ícone do site.

## Executar manualmente

Requisitos: Windows e Node.js LTS.

```powershell
npm.cmd install
node server.js
```

Abra `http://127.0.0.1:3000`.

Este projeto usa `whatsapp-web.js` por meio do WhatsApp Web e não é uma API oficial da Meta. Use apenas em grupos onde você tem permissão para enviar mensagens.
