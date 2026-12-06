/* A reusable share sheet; public content and identity are supplied by its caller. */
(() => {
 const scriptBase = new URL('.', document.currentScript.src);
 const esc = value => String(value || '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const imageUrl = value => { try { const u=new URL(value,location.href); return /^https?:$/.test(u.protocol)||/^data:image\/(png|jpeg|webp|gif);base64,/.test(value) ? u.href : ''; } catch { return ''; } };
 let vendorPromise;
 function loadVendor() {
  if(window.htmlToImage) return Promise.resolve(window.htmlToImage);
  if(!vendorPromise) vendorPromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=new URL('vendor/html-to-image/html-to-image.js',scriptBase);s.onload=()=>resolve(window.htmlToImage);s.onerror=()=>{s.remove();vendorPromise=null;reject(Error('Image exporter unavailable'));};document.head.appendChild(s);});
  return vendorPromise;
 }
 function create(options) {
  const overlay=document.getElementById('streamShareOverlay'),card=document.getElementById('streamShareCard');
  const copy=document.getElementById('streamShareUrlButton'),save=document.getElementById('streamShareSaveButton'),status=document.getElementById('streamShareStatus');
  const dialog=overlay.querySelector('[role=dialog]'),preview=overlay.querySelector('.stream_share_preview');
  let active=null,opener=null,previousOverflow='',busy=false,revision=0;
  const message=text=>{status.textContent=text;};
  function open(item,url) {
   const profile=options.profile(),kind=(item.type||'').trim(),body=String(options.body(item)||'').trim();
   const characters=Array.from(body),clipped=characters.length>900,excerpt=clipped?characters.slice(0,900).join('').trimEnd()+'…':body;
   const images=(Array.isArray(item.images)?item.images:[]).map(imageUrl).filter(Boolean);
   if(!images.length&&item.link_image){const image=imageUrl(item.link_image);if(image)images.push(image);}
   const avatar=imageUrl(profile.avatar),name=String(profile.name||''),title=String(item.title||'');
   const tags=Array.isArray(item.tags)?item.tags:[];
   const source=new URL(url).host,category=options.labels[kind]||item.typeLabel||kind;
   active={id:item.id||'',url,date:item.date||''};revision++;
   card.dataset.kind=kind;card.classList.toggle('is_brief',body.length<100&&!images.length&&!item.repost);
   card.innerHTML='<header class="stream_share_identity"><span class="stream_share_avatar">'+(avatar?'<img src="'+esc(avatar)+'" alt="" referrerpolicy="no-referrer">':esc(Array.from(name)[0]||'·'))+'</span><span class="stream_share_person">'+(name?'<strong class="stream_share_name">'+esc(name)+'</strong>':'')+'<time class="stream_share_date">'+esc(item.date||'')+'</time></span>'+(category?'<span class="stream_share_type">'+esc(category)+'</span>':'')+'</header>'+
    (title?'<h2 class="stream_share_card_title">'+esc(title)+'</h2>':'')+(excerpt?'<p class="stream_share_card_text">'+esc(excerpt)+'</p>':'')+
    (clipped?'<p class="stream_share_excerpt">节选 · 完整内容见原文</p>':'')+MomentReposts.card(item.repost,{interactive:false})+
    (images.length?'<div class="stream_share_media'+(images.length>1?' is_grid':'')+'">'+images.slice(0,4).map(src=>'<img src="'+esc(src)+'" alt="瞬间中的图片" referrerpolicy="no-referrer">').join('')+(images.length>4?'<span class="stream_share_media_count">共 '+images.length+' 张</span>':'')+'</div>':'')+
    (tags.length?'<div class="stream_share_tags">'+tags.map(tag=>'<span>#'+esc(tag)+'</span>').join('')+'</div>':'')+
    '<footer class="stream_share_foot"><span>瞬间</span><span class="stream_share_source">'+esc(source)+'</span></footer>';
   card.querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{if(img.closest('.stream_share_avatar')){img.parentNode.textContent=Array.from(name)[0]||'·';}else{const fallback=document.createElement('span');fallback.className='stream_share_image_missing';fallback.textContent='图片暂时无法加载';img.replaceWith(fallback);}}, {once:true}));
   copy.title=url;message('');preview.scrollTop=0;
   if(!overlay.classList.contains('show')){opener=document.activeElement;previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';}
   overlay.classList.add('show');overlay.setAttribute('aria-hidden','false');overlay.querySelector('[data-share-close]').focus({preventScroll:true});
  }
  function close(){if(!overlay.classList.contains('show'))return;overlay.classList.remove('show');overlay.setAttribute('aria-hidden','true');document.body.style.overflow=previousOverflow;if(opener?.isConnected)opener.focus({preventScroll:true});}
  async function copyLink(){if(!active)return;let copied=false;try{await navigator.clipboard.writeText(active.url);copied=true;}catch{const t=document.createElement('textarea');t.value=active.url;t.style.cssText='position:fixed;opacity:0';dialog.appendChild(t);t.select();try{copied=document.execCommand('copy');}catch{}t.remove();copy.focus({preventScroll:true});}message(copied?'链接已复制':active.url);}
  async function saveCard(){
   if(!active||busy)return;busy=true;save.disabled=true;const label=save.querySelector('span'),capture=active,version=revision;label.textContent='保存中…';message('');let clone,staging;
   try{
    const exporter=await loadVendor();if(!exporter)throw Error('Image exporter unavailable');
    if(version!==revision)return;
    staging=document.createElement('div');staging.style.cssText='position:fixed;left:-10000px;top:0;width:'+card.getBoundingClientRect().width+'px;';staging.setAttribute('aria-hidden','true');
    clone=card.cloneNode(true);clone.removeAttribute('id');clone.style.boxShadow='none';staging.appendChild(clone);document.body.appendChild(staging);
    // Embed images before capture so an inaccessible image cannot silently disappear.
    await Promise.all(Array.from(clone.querySelectorAll('img')).map(async img=>{if(img.src.startsWith('data:'))return;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);try{const response=await fetch(img.src,{signal:controller.signal,credentials:'same-origin'});if(!response.ok)throw Error('Image unavailable');const blob=await response.blob();img.src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});}finally{clearTimeout(timer);}}));
    await Promise.all(Array.from(clone.querySelectorAll('img')).map(img=>img.decode().catch(()=>{})));
    await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,1500))]);
    const blob=await exporter.toBlob(clone,{pixelRatio:2,backgroundColor:'#fffefb',skipFonts:true});if(!blob)throw Error('Image unavailable');
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='moment-'+(capture.date.replace(/\D/g,'').slice(0,8)||'share')+'-'+capture.id+'.png';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    if(version===revision)message('卡片已保存');
   }catch{if(version===revision)message('卡片暂时无法保存，请重试或复制链接');}
   finally{staging?.remove();busy=false;save.disabled=false;label.textContent='保存卡片';}
  }
  copy.addEventListener('click',copyLink);save.addEventListener('click',saveCard);
  overlay.addEventListener('click',e=>{if(e.target===overlay||e.target.closest('[data-share-close]'))close();});
  document.addEventListener('keydown',e=>{if(!overlay.classList.contains('show'))return;if(e.key==='Escape'){e.preventDefault();close();}else if(e.key==='Tab'){const items=Array.from(dialog.querySelectorAll('button:not(:disabled),[href],input,[tabindex="0"]'));const first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
  return {open,close};
 }
 window.MomentShare={create};
})();
