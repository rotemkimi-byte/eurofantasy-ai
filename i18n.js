// Local dictionaries. Only the chosen language is fetched. Data, names and input values stay intact.
(() => {
  'use strict';
  const labels = {he:'עברית', en:'English', el:'Ελληνικά', tr:'Türkçe', es:'Español', sr:'Српски'};
  const title = {he:'שפה',en:'Language',el:'Γλώσσα',tr:'Dil',es:'Idioma',sr:'Језик'};
  const key = 'efa.ui.language';
  const root = document.documentElement;
  const selector = document.getElementById('siteLanguage');
  const valid = code => Object.hasOwn(labels,code);
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  const preferred = (navigator.languages || [navigator.language]).map(l => l.toLowerCase().split('-')[0]).find(valid);
  let language = 'he', dictionary = {}, ticket = 0;
  for (const [code,name] of Object.entries(labels)) {
    const option = new Option(name,code);
    option.lang = code;
    selector.add(option);
  }
  const runs = /[א-ת](?:[א-ת ׳״־–\-,.?!:()/]*[א-ת׳])?/gu;
  const hebrew = /[א-ת]/u;
  const lookup = key => Object.hasOwn(dictionary,key) ? dictionary[key] : undefined;
  function translate(source) {
    if (language==='he' || !hebrew.test(source)) return source;
    const trimmed = source.trim();
    const exact = lookup(trimmed);
    if (exact) return source.replace(trimmed,()=>exact);
    if (source.includes(' · ')) return source.split(' · ').map(translate).join(' · ');
    return source.replace(runs, (part,offset)=>{
      // Weekday abbreviations can also appear as result codes in the standings.
      if (/^[א-ז]׳$/.test(part) && /[0-9]/.test(source.slice(offset+2,offset+8))) {
        const date = new Date(Date.UTC(2026, 0, 4 + part.charCodeAt(0)-1488));
        return new Intl.DateTimeFormat(language,{weekday:'short',timeZone:'UTC'}).format(date);
      }
      return lookup(part) || part;
    }).replace(/־(?=[A-Za-z0-9])/gu,' ');
  }

  const records = new WeakMap();
  const attributes = ['aria-label','title','placeholder','alt','aria-description','aria-valuetext'];
  const skip = 'style,script,noscript,textarea,[contenteditable=true],[translate=no],#siteLanguage,#localRoster,nav.tabs';
  function apply(node, attr, current) {
    let state = records.get(node);
    const previous = state?.get(attr);
    const source = previous && previous.output===current ? previous.source : current;
    if (!source || !hebrew.test(source)) return;
    let output=translate(source);
    if(language!=='he' && !attr) {
      const parent=node.parentElement;
      if(source.trim()==='בית' && !parent?.closest('#efNavigation')) {
        output=source.replace('בית',translate('בבית'));
      }
      if(source.trim()==='ה׳' && !parent?.closest('.tm-l')) {
        output=source.replace('ה׳',new Intl.DateTimeFormat(language,{weekday:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2026,0,8))));
      }
    }
    if (!state) records.set(node,state=new Map());
    state.set(attr,{source,output});
    if (output===current) return;
    if (attr) node.setAttribute(attr,output);
    else {
      const element=node.parentElement;
      // Implicit option values are read by the existing filters.
      if (element.tagName==='OPTION' && !element.hasAttribute('value')) element.value=element.value;
      node.data=output;
    }
  }
  function visit(node) {
    if (node.nodeType===3) {
      if (node.parentElement && (records.has(node) || hebrew.test(node.data)) && !node.parentElement.closest(skip)) apply(node,'',node.data);
    } else if (node.nodeType===1 && !node.closest(skip)) {
      for(const attr of attributes) if(node.hasAttribute(attr)) apply(node,attr,node.getAttribute(attr));
    }
  }
  function scan(node) {
    visit(node);
    if (node.nodeType!==1 || node.closest(skip)) return;
    const walker = document.createTreeWalker(node,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
      acceptNode(child) {
        if(child.nodeType===1 && child.matches(skip)) return NodeFilter.FILTER_REJECT;
        if(child.nodeType===3 && !records.has(child) && !hebrew.test(child.data)) return NodeFilter.FILTER_SKIP;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (walker.nextNode()) visit(walker.currentNode);
  }
  const observer = new MutationObserver(changes=>{
    const roots=new Set(), updated=new Set();
    for (const change of changes) {
      if (change.type==='childList') for(const n of change.addedNodes) roots.add(n);
      else updated.add(change.target);
    }
    for (const n of roots) if(n.isConnected && !roots.has(n.parentNode)) scan(n);
    for (const n of updated) if(n.isConnected && !roots.has(n)) visit(n);
  });
  window.EfaLocale={translate,get code(){return language;}};
  async function choose(code, persist) {
    if(!valid(code)) return;
    const id=++ticket;
    let next={};
    if(code!=='he') {
      try {
        const response=await fetch('./locale-'+code+'.json?v=3');
        if(!response.ok) throw Error('Missing dictionary');
        next=await response.json();
        if(!next['הסגל שלי']) throw Error('Invalid dictionary');
      } catch {
        if(id===ticket) {
          selector.value=language;
          document.getElementById('languageError').hidden=false;
        }
        return;
      }
    }
    if (id!==ticket) return;
    observer.disconnect();
    language=code;
    dictionary=next;
    selector.value=code;
    document.getElementById('languageCode').textContent=code.toUpperCase();
    selector.setAttribute('aria-label',title[code]);
    document.getElementById('languageError').hidden=true;
    root.lang=code;
    root.dir=code==='he'?'rtl':'ltr';
    if (persist) try { localStorage.setItem(key,code); } catch {}
    scan(document.body);
    if(code!=='he') observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
    window.dispatchEvent(new Event('efa-language-change'));
  }
  selector.onchange=()=>choose(selector.value,true);
  choose(valid(saved)?saved:preferred || 'en',false);
})();
