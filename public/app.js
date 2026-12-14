const $ = id => document.getElementById(id);
const el = { pill:$('connection-pill'), connection:$('connection-content'), disconnect:$('disconnect-whatsapp'), notice:$('notice'), groups:$('group-list'), filters:$('group-filters'), filterHint:$('group-select-hint'), count:$('group-count'), refresh:$('refresh-groups'), clearGroups:$('clear-groups'), search:$('group-search'), theme:$('theme-toggle'), message:$('message'), countMessage:$('message-count'), templates:$('template-select'), useTemplate:$('use-template'), templateTranslation:$('template-translation'), files:$('files'), fileList:$('file-list'), fileStatus:$('file-status'), send:$('send'), sendStatus:$('send-status'), preview:$('preview-text'), previewFiles:$('preview-files'), history:$('history-list') };
const templates = [
  'Bom dia! Espero que esteja bem.\n\nO senhor gostaria de fazer algum pedido para hoje?\n\nSe precisar, estou à disposição.',
  'Bom dia, tudo bem?\n\nGostaria de saber se o senhor precisa de algum produto hoje.\n\nFico à disposição para ajudar.',
  'Bom dia! Espero que sua manhã esteja indo bem.\n\nO senhor gostaria de fazer um pedido hoje?\n\nSerá um prazer atendê-lo.',
  'Bom dia, como vai?\n\nPasso para perguntar se o senhor deseja fazer algum pedido para hoje.\n\nSe precisar, pode contar comigo.',
  'Bom dia! Tudo certo?\n\nGostaria de verificar se o senhor precisa repor algum produto hoje.\n\nEstou à disposição para ajudar.',
  'Bom dia, espero que esteja tudo bem com o senhor.\n\nPosso anotar algum pedido para hoje?\n\nFico à disposição.',
  'Bom dia! Como o senhor está?\n\nGostaria de saber se precisa de algo para o seu pedido de hoje.\n\nConte comigo para ajudar.',
  'Bom dia, tudo bem com o senhor?\n\nEstou organizando os pedidos de hoje e gostaria de saber se deseja pedir algo.\n\nPermaneço à disposição.',
  'Bom dia! Espero que esteja tendo um bom dia.\n\nO senhor precisa de algum produto ou gostaria de fazer um pedido?\n\nSerá um prazer ajudar.',
  'Bom dia, como está?\n\nGostaria de saber se posso incluir algum pedido seu para hoje.\n\nSe precisar, estou à disposição.'
];
const translatedTemplates = [
  'Good morning! I hope you are doing well.\n\nWould you like to place an order for today?\n\nI am available if you need anything.',
  'Good morning, how are you?\n\nI would like to know if you need any products today.\n\nI am happy to help.',
  'Good morning! I hope your morning is going well.\n\nWould you like to place an order today?\n\nIt will be a pleasure to assist you.',
  'Good morning, how are things?\n\nI am reaching out to ask whether you would like to place an order for today.\n\nPlease feel free to count on me.',
  'Good morning! Is everything alright?\n\nI would like to check whether you need to restock any products today.\n\nI am available to help.',
  'Good morning, I hope you are doing well.\n\nMay I take an order for you today?\n\nI am here if you need anything.',
  'Good morning! How are you?\n\nI would like to know if you need anything for today’s order.\n\nI am happy to help.',
  'Good morning, how are you?\n\nI am organizing today’s orders and would like to know if you would like to order anything.\n\nI remain at your disposal.',
  'Good morning! I hope you are having a good day.\n\nDo you need any products, or would you like to place an order?\n\nIt will be a pleasure to help.',
  'Good morning, how are things?\n\nI would like to know if I can add an order for you today.\n\nI am available if you need anything.'
];
let groups=[], selected=new Set(), ready=false, canDisconnect=false, busy=false,optimizing=false,lastHistory=[], groupFilter='all',fileReduction=null;
let language=localStorage.getItem('chatbot-language')||'pt';
let theme=localStorage.getItem('chatbot-theme')==='dark'?'dark':'light';
function applyTheme(){document.documentElement.dataset.theme=theme;const label=language==='en'?(theme==='dark'?'Switch to light mode':'Switch to dark mode'):(theme==='dark'?'Ativar modo claro':'Ativar modo escuro');el.theme.setAttribute('aria-label',label);el.theme.title=label;el.theme.setAttribute('aria-pressed',String(theme==='dark'))}
function groupCategory(name){const upper=name.toUpperCase();return upper.includes('AK4')?'ak4':upper.includes('AK')?'ak':'other'}
function groupCategoryLabel(category){return language==='en'?({ak4:'AK4',ak:'Other AK',other:'Others'})[category]:({ak4:'AK4',ak:'Outros AK',other:'Outros'})[category]}
function groupsInCategory(category){return category==='all'?groups:groups.filter(g=>groupCategory(g.name)===category)}
const englishText={
 '#brand-title':'Franco WhatsApp Bot','.intro-detail':'WhatsApp · manual sending','.intro h1':'One message.<br>The right groups.','.intro-copy':'Write your message, attach files, and send when you are ready. You choose who receives it.','.intro-note strong':'Send on your terms.','.intro-note span':'Nothing is sent until you click send.','.connection-panel h2':'Connect WhatsApp','.connection-panel .section-heading p':'Use the number that belongs to the groups you select.','#disconnect-whatsapp':'Disconnect WhatsApp','.controls .panel:nth-child(2) h2':'Choose groups','.controls .panel:nth-child(2) .section-heading p':'Your message will only go to checked groups.','#group-search':'Search groups','#refresh-groups':'Refresh groups','#clear-groups':'Clear selection','.compose-panel h2':'Compose a message','.compose-panel .section-heading p':'Write a message or choose a suggestion. Review it before sending.','label[for="message"]':'Message','#message':'Write your message here…','#use-template':'Use suggestion','.catalog-label[for="file-drop"]':'Files','#file-drop strong':'Click here to paste a PDF','#file-drop span':'Press Ctrl+V or drop the file here','#choose-files':'＋ Choose files','.file-hint':'Up to 10 files, 20 MB each and 100 MB total. Larger PDFs are reduced automatically before sending.','#send':'Send to selected groups','.preview-top span':'Preview','#preview-day':'Preview','#preview-text':'Your message will appear here.','.preview-bottom':'Preview of your message and attachments','.history-panel h2':'Send history','footer':'Franco WhatsApp Bot · Running on this computer'
};
function applyLanguage(){document.documentElement.lang=language==='en'?'en':'pt-BR';$('language-toggle').dataset.language=language;if(language==='pt'){location.reload();return}for(const [selector,text] of Object.entries(englishText)){const node=document.querySelector(selector);if(!node)continue;if(selector==='.intro h1')node.innerHTML=text;else if(selector==='#message'||selector==='#group-search')node.placeholder=text;else node.textContent=text}$('template-label-text').textContent='Message suggestions';$('template-language-note').textContent='Suggested messages will be sent in Portuguese';$('template-language-note').hidden=false;el.templates.options[0].textContent='Choose a message suggestion';for(let i=0;i<translatedTemplates.length;i++){const option=el.templates.options[i+1];if(option)option.textContent=`Suggestion ${String(i+1).padStart(2,'0')} · ${translatedTemplates[i].split('\n')[0]}`}renderGroups();updateTemplateTranslation();updatePreview();renderHistory(lastHistory);renderFiles();renderFileReduction()}
function notice(text){el.notice.hidden=!text;el.notice.textContent=text||'';}
function renderFileReduction(){if(!fileReduction)return;const fmt=n=>(n/1024/1024).toFixed(1);el.fileStatus.textContent=language==='en'?`PDF reduced from ${fmt(fileReduction.before)} MB to ${fmt(fileReduction.after)} MB. Check readability before sending.`:`PDF reduzido de ${fmt(fileReduction.before)} MB para ${fmt(fileReduction.after)} MB. Confira a leitura antes de enviar.`}
function renderGroups(){
  if(ready){const available=new Set(groups.map(g=>g.id));for(const id of selected)if(!available.has(id))selected.delete(id)}
  const scrollTop=el.groups.scrollTop;
  el.groups.replaceChildren();
  const q=el.search.value.trim().toLocaleLowerCase('pt-BR');
  el.filterHint.hidden=!q;
  el.filterHint.textContent=language==='en'?'The checkboxes select the entire category, even while searching.':'As caixas selecionam a categoria inteira, mesmo com uma busca ativa.';
  const matching=groups.filter(g=>g.name.toLocaleLowerCase('pt-BR').includes(q));
  const counts={all:groups.length,ak4:0,ak:0,other:0};
  for(const g of groups)counts[groupCategory(g.name)]++;
  for(const button of el.filters.querySelectorAll('[data-filter]')){
    const category=button.dataset.filter;
    button.querySelector('.filter-name').textContent=category==='all'?(language==='en'?'All':'Todos'):groupCategoryLabel(category);
    button.querySelector('.filter-count').textContent=counts[category];
    button.classList.toggle('is-active',category===groupFilter);
    button.setAttribute('aria-pressed',String(category===groupFilter));
  }
  for(const input of el.filters.querySelectorAll('[data-select-category]')){
    const category=input.dataset.selectCategory;
    const members=groupsInCategory(category);
    const selectedCount=members.filter(g=>selected.has(g.id)).length;
    input.checked=members.length>0&&selectedCount===members.length;
    input.indeterminate=selectedCount>0&&selectedCount<members.length;
    input.disabled=!ready||!members.length;
    const scope=category==='all'?(language==='en'?'all groups':'todos os grupos'):(language==='en'?`all groups in ${groupCategoryLabel(category)}`:`todos os grupos da categoria ${groupCategoryLabel(category)}`);
    const action=language==='en'?(input.checked?'Deselect':'Select'):(input.checked?'Desmarcar':'Selecionar');
    input.setAttribute('aria-label',`${action} ${scope}`);
    input.title=language==='en'?`${action} ${scope}, including groups hidden by search`:`${action} ${scope}, inclusive os ocultos pela busca`;
  }
  el.filters.setAttribute('aria-label',language==='en'?'Filter or select groups':'Filtrar ou selecionar grupos');
  el.search.setAttribute('aria-label',language==='en'?'Search groups':'Buscar grupo');
  const categories=groupFilter==='all'?['ak4','ak','other']:[groupFilter];
  let shown=0;
  for(const category of categories){
    const categoryGroups=matching.filter(g=>groupCategory(g.name)===category);
    if(!categoryGroups.length)continue;
    shown+=categoryGroups.length;
    if(groupFilter==='all'){
      const heading=document.createElement('div');heading.className='group-category-heading';
      heading.textContent=`${groupCategoryLabel(category)} · ${categoryGroups.length}`;
      el.groups.append(heading);
    }
    for(const g of categoryGroups){
      const label=document.createElement('label');label.className='group-row';
      const cb=document.createElement('input');cb.type='checkbox';cb.checked=selected.has(g.id);
      cb.addEventListener('change',()=>{cb.checked?selected.add(g.id):selected.delete(g.id);renderGroups()});
      const avatar=document.createElement('span');avatar.className='group-avatar';avatar.textContent=g.name.trim()[0]?.toUpperCase()||'G';
      const name=document.createElement('span');name.className='group-name';name.textContent=g.name;
      label.append(cb,avatar,name);el.groups.append(label);
    }
  }
  if(!shown){const p=document.createElement('p');p.className='empty';p.textContent=language==='en'?(groups.length?'No groups found in this category.':'No groups available. Refresh the list.'):(groups.length?'Nenhum grupo encontrado nesta categoria.':'Nenhum grupo disponível. Atualize a lista.');el.groups.append(p)}
  el.groups.scrollTop=scrollTop;
  el.count.textContent=language==='en'?`${selected.size} group${selected.size===1?'':'s'} selected`:`${selected.size} ${selected.size===1?'grupo selecionado':'grupos selecionados'}`;
  el.clearGroups.disabled=!selected.size;updateSend();
}
function updateTemplateTranslation(){const index=Number(el.templates.value);const hasSelection=el.templates.value!==''&&Number.isInteger(index)&&Boolean(translatedTemplates[index]);el.templateTranslation.hidden=language!=='en'||!hasSelection;el.templateTranslation.textContent=hasSelection?`English translation (the message inserted and sent remains in Portuguese): ${translatedTemplates[index]}`:''}
function updatePreview(){el.preview.textContent=el.message.value||(language==='en'?'Your message will appear here.':'Sua mensagem aparecerá aqui.');el.countMessage.textContent=`${el.message.value.length}/4000`;el.previewFiles.replaceChildren(...[...el.files.files].map(f=>{const s=document.createElement('span');s.textContent=`📎 ${f.name}`;return s}));updateSend()}
async function addFiles(incoming,current=[...el.files.files]){
  const restore=()=>{const transfer=new DataTransfer();current.forEach(f=>transfer.items.add(f));el.files.files=transfer.files};
  if(optimizing){restore();return}
  const additions=[...incoming].filter(f=>!current.some(old=>old.name===f.name&&old.size===f.size&&old.lastModified===f.lastModified));
  if(!additions.length){restore();return}
  if(current.length+additions.length>10){restore();notice(language==='en'?'Select up to 10 files.':'Selecione até 10 arquivos.');return}
  optimizing=true;updateSend();
  fileReduction=null;
  const prepared=[];
  const reduced=[];
  try{
    for(const file of additions){
      if(file.size<=20*1024*1024){prepared.push(file);continue}
      if(!/\.pdf$/i.test(file.name)&&file.type!=='application/pdf')throw Error(language==='en'?`${file.name} exceeds 20 MB. Automatic reduction supports PDFs only.`:`${file.name} supera 20 MB. A redução automática funciona apenas para PDFs.`);
      el.fileStatus.textContent=language==='en'?`Preparing ${file.name}…`:`Preparando ${file.name}…`;
      const {optimizePdf}=await import('/pdf-optimize.mjs');
      const result=await optimizePdf(file,({page,pages,attempt,attempts})=>{
        el.fileStatus.textContent=language==='en'?`Reducing ${file.name}: page ${page}/${pages}${attempt>1?` · attempt ${attempt}/${attempts}`:''}`:`Reduzindo ${file.name}: página ${page}/${pages}${attempt>1?` · tentativa ${attempt}/${attempts}`:''}`;
      });
      prepared.push(result);reduced.push({before:file.size,after:result.size});
    }
    const merged=[...current,...prepared];
    if(merged.reduce((n,f)=>n+f.size,0)>100*1024*1024||merged.some(f=>f.size>20*1024*1024))throw Error(language==='en'?'The attachments exceed 100 MB total or 20 MB per file.':'Os anexos superam 100 MB no total ou 20 MB por arquivo.');
    const transfer=new DataTransfer();merged.forEach(f=>transfer.items.add(f));el.files.files=transfer.files;
    if(reduced.length){fileReduction=reduced[0];renderFileReduction()}else el.fileStatus.textContent='';
    notice('');
  }catch(error){
    restore();
    el.fileStatus.textContent='';fileReduction=null;notice(error.message);
  }finally{optimizing=false;renderFiles();updatePreview()}
}
function renderFiles(){el.fileList.replaceChildren();for(const file of el.files.files){const row=document.createElement('div');row.className='attached-file';const name=document.createElement('span');name.textContent=`📎 ${file.name} · ${(file.size/1024/1024).toFixed(2)} MB`;if(file.name.endsWith('_leve.pdf')){const download=document.createElement('button');download.type='button';download.textContent=language==='en'?'Download copy':'Baixar cópia';download.addEventListener('click',()=>{const url=URL.createObjectURL(file);const link=document.createElement('a');link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000)});row.append(name,download)}else row.append(name);const remove=document.createElement('button');remove.type='button';remove.textContent=language==='en'?'Remove':'Remover';remove.setAttribute('aria-label',`${language==='en'?'Remove':'Remover'} ${file.name}`);remove.addEventListener('click',()=>{const transfer=new DataTransfer();[...el.files.files].filter(f=>f!==file).forEach(f=>transfer.items.add(f));el.files.files=transfer.files;if(file.name.endsWith('_leve.pdf')){fileReduction=null;el.fileStatus.textContent=''}renderFiles();updatePreview()});row.append(remove);el.fileList.append(row)}}
function updateSend(){el.send.disabled=!ready||busy||optimizing||!selected.size||(!el.message.value.trim()&&!el.files.files.length);$('choose-files').disabled=optimizing}
async function api(url,opts){const r=await fetch(url,opts);const d=await r.json();if(!r.ok)throw Error(d.error||'Falha na comunicação.');return d}
function renderHistory(items){lastHistory=items;el.history.replaceChildren();if(!items.length){const p=document.createElement('p');p.className='empty';p.textContent=language==='en'?'Your sent messages will appear here.':'Seus envios aparecerão aqui.';el.history.append(p);return}for(const item of items.slice(0,20)){const row=document.createElement('div');row.className='history-row';const left=document.createElement('div');const name=document.createElement('strong');name.textContent=item.groupName;const details=document.createElement('small');details.textContent=`${new Date(item.at).toLocaleString(language==='en'?'en-US':'pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit'})}${item.files?.length?` · ${item.files.join(', ')}`:''}${item.message?` · ${item.message}`:''}`;left.append(name,details);const status=document.createElement('span');status.className=`history-status ${item.status}`;status.textContent=(language==='en'?{enviado:'Sent',falhou:'Failed',incerto:'Check',iniciando:'Sending'}:{enviado:'Enviado',falhou:'Falhou',incerto:'Verificar',iniciando:'Enviando'})[item.status]||item.status;if(item.error)status.title=item.error;row.append(left,status);el.history.append(row)}}
async function refreshState(){try{const s=await api('/api/state');ready=s.connection==='ready';canDisconnect=Boolean(s.features?.whatsappDisconnect);el.disconnect.disabled=!ready||!canDisconnect;el.pill.textContent=language==='en'?({ready:'WhatsApp connected',connecting:'Connecting…',qr:'Waiting for QR code',error:'Connection error',disconnected:'Disconnected'}[s.connection]||'Checking…'):({ready:'WhatsApp conectado',connecting:'Conectando…',qr:'Aguardando QR Code',error:'Erro de conexão',disconnected:'Desconectado'}[s.connection]||'Verificando…');el.pill.dataset.state=s.connection;el.connection.replaceChildren();const p=document.createElement('p');if(s.connection==='qr'&&s.qrDataUrl){p.textContent=language==='en'?'On your phone: WhatsApp → Linked devices → Link a device.':'No celular: WhatsApp → Dispositivos conectados → Conectar dispositivo.';const img=document.createElement('img');img.src=s.qrDataUrl;img.alt='QR Code';img.className='qr-image';el.connection.append(p,img)}else{p.textContent=ready&&!canDisconnect?(language==='en'?'Update downloaded. Reopen this app from the Desktop shortcut to finish updating the server.':'Atualização baixada. Abra novamente pelo atalho da Área de Trabalho para concluir a atualização.'):ready?(language==='en'?'Connection active. Refresh groups to load the latest conversations.':'Conexão ativa. Atualize os grupos para carregar as conversas mais recentes.'):s.connectionError||(language==='en'?'Waiting for WhatsApp connection.':'Aguardando conexão com o WhatsApp.');el.connection.append(p)}groups=s.groups||[];renderGroups();renderHistory(s.history||[])}catch(e){notice(`Não foi possível carregar o painel: ${e.message}`)}}
for(let i=0;i<templates.length;i++){const o=document.createElement('option');o.value=String(i);o.textContent=`Mensagem ${String(i+1).padStart(2,'0')} · ${templates[i].split('\n')[0]}`;el.templates.append(o)}
el.templates.addEventListener('change',updateTemplateTranslation);el.useTemplate.addEventListener('click',()=>{if(el.templates.value==='')return;el.message.value=templates[Number(el.templates.value)];updatePreview()});el.clearGroups.addEventListener('click',()=>{selected.clear();renderGroups()});el.disconnect.addEventListener('click',async()=>{if(!ready||!canDisconnect)return;const confirmed=window.confirm(language==='en'?'Disconnect WhatsApp from this computer? You will need to scan a new QR code to connect again.':'Desconectar o WhatsApp deste computador? Será necessário ler um novo QR Code para conectar novamente.');if(!confirmed)return;el.disconnect.disabled=true;try{await api('/api/whatsapp/disconnect',{method:'POST'});await refreshState()}catch(e){notice(e.message);await refreshState()}});el.message.addEventListener('input',updatePreview);let filesBeforePicker=[];$('choose-files').addEventListener('click',()=>{filesBeforePicker=[...el.files.files];el.files.click()});el.files.addEventListener('change',()=>{addFiles(el.files.files,filesBeforePicker);filesBeforePicker=[]});$('file-drop').addEventListener('paste',event=>{const files=[...event.clipboardData.files];if(files.length){event.preventDefault();addFiles(files)}else{event.preventDefault();notice('O conteúdo copiado não contém um arquivo. Copie o PDF e tente colar novamente.')}});for(const eventName of ['dragenter','dragover'])$('file-drop').addEventListener(eventName,event=>{event.preventDefault();$('file-drop').classList.add('is-dragging')});for(const eventName of ['dragleave','drop'])$('file-drop').addEventListener(eventName,event=>{event.preventDefault();$('file-drop').classList.remove('is-dragging')});$('file-drop').addEventListener('drop',event=>addFiles(event.dataTransfer.files));el.search.addEventListener('input',renderGroups);
el.refresh.addEventListener('click',async()=>{el.refresh.disabled=true;try{groups=(await api('/api/groups/refresh',{method:'POST'})).groups;renderGroups();notice('Lista de grupos atualizada.')}catch(e){notice(e.message)}finally{el.refresh.disabled=false}});
el.send.addEventListener('click',async()=>{
  if(!selected.size)return;
  const files=[...el.files.files];
  const names=selected.size===1?groups.find(g=>selected.has(g.id))?.name:`${selected.size} grupos`;
  if(!window.confirm(`Enviar esta mensagem${files.length?' e '+files.length+' arquivo(s)':''} para ${names}?`))return;
  busy=true;updateSend();
  const uploadIds=[];
  el.sendStatus.textContent=language==='en'?'Preparing to send…':'Preparando envio…';
  try{
    for(let i=0;i<files.length;i++){
      const file=files[i];
      el.sendStatus.textContent=language==='en'?`Uploading file ${i+1} of ${files.length}…`:`Carregando arquivo ${i+1} de ${files.length}…`;
      const upload=await api('/api/uploads',{method:'POST',headers:{'X-File-Name':encodeURIComponent(file.name),'X-File-Type':file.type||'application/octet-stream'},body:file});
      uploadIds.push(upload.id);
    }
    el.sendStatus.textContent=language==='en'?'Sending to groups…':'Enviando para os grupos…';
    const result=await api('/api/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:el.message.value,uploadIds,groupIds:[...selected]})});
    const complete=result.failed===0&&!result.uncertain&&!result.skipped;
    if(complete){
      el.sendStatus.textContent=language==='en'?`Send completed: ${result.sent} sent.`:`Envio concluído: ${result.sent} enviado(s).`;
      el.message.value='';el.files.value='';fileReduction=null;el.fileStatus.textContent='';renderFiles();updatePreview();
    }else{
      const counts=language==='en'?`${result.sent} sent, ${result.failed} failed, ${result.uncertain||0} to check, ${result.skipped||0} not attempted.`:`${result.sent} enviado(s), ${result.failed} falhou(aram), ${result.uncertain||0} a verificar, ${result.skipped||0} não tentado(s).`;
      const detail=result.interrupted&&language==='en'?'WhatsApp restarted during sending. Check whether the file reached the attempted group before sending again.':result.error||'';
      el.sendStatus.textContent=`${counts} ${detail}`;
    }
    await refreshState();
  }catch(e){el.sendStatus.textContent=(language==='en'?'Could not send: ':'Não foi possível enviar: ')+e.message}
  finally{if(uploadIds.length)fetch('/api/uploads',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:uploadIds})}).catch(()=>{});busy=false;updateSend()}
});
$('language-toggle').addEventListener('click',()=>{language=language==='pt'?'en':'pt';localStorage.setItem('chatbot-language',language);if(language==='pt'){location.reload();return}applyLanguage();applyTheme()});if(language==='en')applyLanguage();refreshState();setInterval(refreshState,5000);
el.theme.addEventListener('click',()=>{theme=theme==='light'?'dark':'light';localStorage.setItem('chatbot-theme',theme);applyTheme()});
el.filters.addEventListener('click',event=>{const button=event.target.closest('[data-filter]');if(!button||!el.filters.contains(button))return;groupFilter=button.dataset.filter;el.groups.scrollTop=0;renderGroups()});
el.filters.addEventListener('change',event=>{const input=event.target.closest('[data-select-category]');if(!input||!el.filters.contains(input))return;for(const group of groupsInCategory(input.dataset.selectCategory)){input.checked?selected.add(group.id):selected.delete(group.id)}renderGroups()});
applyTheme();
