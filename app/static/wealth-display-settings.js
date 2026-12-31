/* Display preferences share the existing color store and theme controller. */
(() => {
  'use strict';
  const root = document.documentElement;
  const defaults = {title_font:'pretendard',title_size:'normal',title_weight:'default',
    body_font:'pretendard',body_size:'normal',body_weight:'default',body_leading:'default',
    caption_size:'inherit',caption_font:'inherit',control_font:'inherit',control_size:'inherit',
    table_font:'inherit',table_size:'inherit',chart_font:'inherit',chart_size:'inherit',
    code_font:'inherit',code_size:'inherit',icon_size:'inherit',
    number_font:'body',number_size:'inherit',number_weight:'default',number_tabular:true};
  const scales = {small:0.9,normal:1,large:1.12,larger:1.25};
  const fonts = {
    pretendard:'"Pretendard Variable", Pretendard, "Wealth Tossface", "Malgun Gothic", Arial, sans-serif',
    system:'system-ui, "Malgun Gothic", sans-serif',
    serif:'Georgia, "Malgun Gothic", serif'
  };
  let saved = {...defaults}, owner = null, revision = 0, mounted = false;
  const byId = id => document.getElementById(id);
  const session = () => window.WealthAuthSession?.capture();
  const current = captured => !!captured && window.WealthAuthSession.isCurrent(captured);
  function apply(value) {
    const font = key => Object.hasOwn(fonts,value[key]) ? fonts[value[key]] : fonts.pretendard;
    const scale = key => Object.hasOwn(scales,value[key]) ? scales[value[key]] : 1;
    root.style.setProperty('--font-ui',font('body_font'));
    root.style.setProperty('--wealth-title-font',font('title_font'));
    root.style.setProperty('--wealth-font-scale',String(scale('body_size')));
    for(const role of ['caption','control','table','chart']) {
      const fontKey=role+'_font', sizeKey=role+'_size';
      const fontProp='--wealth-'+role+'-font', sizeProp='--wealth-'+role+'-size';
      if(Object.hasOwn(fonts,value[fontKey])) {
        root.style.setProperty(fontProp,font(fontKey));root.setAttribute('data-'+role+'-font','custom');
      } else {root.style.removeProperty(fontProp);root.removeAttribute('data-'+role+'-font');}
      if(role!=='caption') {
        if(Object.hasOwn(scales,value[sizeKey])) {
          root.style.setProperty(sizeProp,`calc(12px * ${scales[value[sizeKey]]})`);
          root.setAttribute('data-'+role+'-size','custom');
        } else {root.style.removeProperty(sizeProp);root.removeAttribute('data-'+role+'-size');}
      }
    }
    if(value.code_font==='mono' || Object.hasOwn(fonts,value.code_font)) {
      root.style.setProperty('--wealth-code-font',value.code_font==='mono'?'var(--font-mono)':font('code_font'));
      root.dataset.codeFont='custom';
    } else {root.style.removeProperty('--wealth-code-font');delete root.dataset.codeFont;}
    for(const role of ['code','icon']) {
      if(Object.hasOwn(scales,value[role+'_size'])) {
        root.style.setProperty('--wealth-'+role+'-scale',String(scale(role+'_size')));
        root.setAttribute('data-'+role+'-size','custom');
      } else {root.style.removeProperty('--wealth-'+role+'-scale');root.removeAttribute('data-'+role+'-size');}
    }
    if(value.caption_size && value.caption_size!=='inherit' && Object.hasOwn(scales,value.caption_size)) {
      root.style.setProperty('--wealth-caption-size',`calc(12px * ${scales[value.caption_size]})`);
      root.dataset.captionSize='custom';
    } else {
      root.style.removeProperty('--wealth-caption-size');delete root.dataset.captionSize;
    }
    root.style.setProperty('--wealth-title-scale',String(scale('title_size')));
    const weights={regular:400,medium:500,semibold:600,bold:700};
    for(const kind of ['title','body','number']) {
      const weight=weights[value[kind+'_weight']];
      const prop='--wealth-'+kind+'-weight';
      if(weight)root.style.setProperty(prop,String(weight));else root.style.removeProperty(prop);
      if(kind==='title') {
        if(weight)root.dataset.titleWeight='custom';else delete root.dataset.titleWeight;
      }
    }
    const leading={compact:1.25,normal:1.5,relaxed:1.75}[value.body_leading];
    if(leading)root.style.setProperty('--wealth-body-leading',String(leading));else root.style.removeProperty('--wealth-body-leading');
    const numberFont=value.number_font==='mono'?'var(--font-mono)':value.number_font==='body'?'var(--font-ui)':fonts[value.number_font]||'var(--font-ui)';
    root.style.setProperty('--wealth-number-font',numberFont);
    root.style.setProperty('--wealth-number-scale',value.number_size==='inherit'?String(scale('body_size')):String(scale('number_size')));
    root.dataset.numberTabular=String(value.number_tabular!==false);
    if(value.number_weight && value.number_weight!=='default')root.dataset.numberWeight='custom';else delete root.dataset.numberWeight;
  }
  function status(message) { const node=byId('designStatus'); if(node)node.textContent=message; }
  function controls() {
    if(!byId('designTitleFont'))return;
    for(const [key,id] of Object.entries(fields)) {
      const node=byId(id);if(node.type==='checkbox')node.checked=saved[key];else node.value=saved[key];
    }
    updateTheme();
    byId('designSave').disabled=byId('designReset').disabled=!owner;
  }
  function updateTheme() {
    const theme=root.dataset.theme || 'purple';
    document.querySelectorAll('[data-design-theme]').forEach(b=>{
      const active=b.dataset.designTheme===theme;
      b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
    });
  }
  const fields = {title_font:'designTitleFont',title_size:'designTitleSize',title_weight:'designTitleWeight',
    body_font:'designBodyFont',body_size:'designBodySize',body_weight:'designBodyWeight',body_leading:'designBodyLeading',caption_size:'designCaptionSize',
    caption_font:'designCaptionFont',control_font:'designControlFont',control_size:'designControlSize',
    table_font:'designTableFont',table_size:'designTableSize',chart_font:'designChartFont',chart_size:'designChartSize',
    code_font:'designCodeFont',code_size:'designCodeSize',icon_size:'designIconSize',
    number_font:'designNumberFont',number_size:'designNumberSize',number_weight:'designNumberWeight',number_tabular:'designNumberTabular'};
  function draft() {
    return Object.fromEntries(Object.entries(fields).map(([key,id])=>{
      const node=byId(id);return [key,node.type==='checkbox'?node.checked:node.value];
    }));
  }
  async function request(url,options,captured) {
    const response=await fetch(url,{...options,signal:captured.signal});
    if(!response.ok)throw new Error('설정을 저장하거나 불러오지 못했습니다.');
    return response.json();
  }
  async function load() {
    const captured=session();
    if(!captured || captured.username==='admin')return;
    if(owner===captured)return;
    const ticket=++revision;
    try {
      const data=await request('/api/display-preferences',{},captured);
      if(!current(captured)||ticket!==revision)return;
      owner=captured;saved={...defaults,...data};apply(saved);controls();
    } catch(error) {if(current(captured)&&ticket===revision)status('글꼴 설정을 불러오지 못했습니다. 탭을 다시 열어 주세요.');}
  }
  async function save(value) {
    const captured=session();
    if(!current(captured)||owner!==captured)return;
    const buttons=[byId('designSave'),byId('designReset')];
    buttons.forEach(b=>b.disabled=true);
    try {
      const data=await request('/api/display-preferences',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)},captured);
      if(!current(captured))return;
      saved={...defaults,...data};apply(saved);controls();status('글꼴 설정을 저장했습니다.');
    } catch(error) {
      if(current(captured)){apply(saved);controls();status(error.message);}
    } finally {buttons.forEach(b=>b.disabled=false);}
  }
  let bucketColors=[], bucketLoad=0, bucketError='';
  async function loadBucketColors() {
    const ticket=++bucketLoad, captured=session();
    if(!current(captured))return;
    try {
      const entries=await window.WealthBucketColors.list();
      if(ticket!==bucketLoad || !current(captured))return;
      bucketColors=entries;bucketError='';
    } catch(error) {
      if(ticket!==bucketLoad || !current(captured))return;
      bucketColors=[];bucketError=error.message;
    }
    if(byId('settingsDesignPanel')&&!byId('settingsDesignPanel').hidden)renderColors();
  }
  function renderColors() {
    const container=byId('designColors'), colors=window.WealthColorPreferences;
    if(!container||!colors||!colors.loaded)return;
    container.replaceChildren();
    const groups={calendar_event_colors:'수익과 캘린더',income_colors:'배당·이자',asset_category_colors:'자산 분류',
      stock_category_colors:'주식 분류',planning_bucket_colors:'전략 버킷'};
    for(const group of ['calendar_event_colors','asset_category_colors','stock_category_colors','planning_bucket_colors','income_colors']) {
      const income=colors.incomeColors();
      const entries=group==='planning_bucket_colors'?bucketColors:
        group==='income_colors'?[['interest','이자',income.interest],['special_dividend','분리과세 대상 배당금',income.special],
          ['general_dividend','일반 배당금',income.general]].map(([key,label,defaultColor])=>({key,label,defaultColor,sourceGroup:'financial_semantic_colors'})):
        group==='asset_category_colors'?[...colors.entries(group),{key:'debt',label:'부채',defaultColor:'#C4A1F5',sourceGroup:'financial_semantic_colors'}]:colors.entries(group);
      if(!entries.length)continue;
      const section=document.createElement('section');
      const heading=document.createElement('h4');heading.textContent=groups[group];section.append(heading);
      for(const item of entries) {
        const row=document.createElement('div');row.className='design-color-row';
        const label=document.createElement('label');label.textContent=item.label;
        const input=document.createElement('input');input.type='color';
        input.value=group==='planning_bucket_colors'?item.color:colors.resolve(item.sourceGroup||group,item.key,item.defaultColor);
        const name=document.createElement('span');name.className='design-color-name';
        name.textContent=item.label;label.replaceChildren(name,input);row.append(label);
        const saveButton=document.createElement('button');saveButton.type='button';saveButton.className='button secondary wealth-ui-button';saveButton.dataset.ui='button';saveButton.textContent='저장';
        const reset=document.createElement('button');reset.type='button';reset.className='button secondary wealth-ui-button';reset.dataset.ui='button';reset.textContent='복원';
        async function change(color) {
          const captured=session();if(!current(captured))return;
          saveButton.disabled=reset.disabled=true;
          try {
            if(group==='planning_bucket_colors') {
              await window.WealthBucketColors.save(item.id,color);
              await loadBucketColors();
            } else await colors.persist(item.sourceGroup||group,item.key,color);
            if(current(captured))status(item.label+' 색상을 저장했습니다.');
          }
          catch(error){if(current(captured)){input.value=group==='planning_bucket_colors'?item.color:colors.resolve(item.sourceGroup||group,item.key,item.defaultColor);status(error.message);}}
          finally {saveButton.disabled=reset.disabled=false;}
        }
        saveButton.onclick=()=>change(input.value);reset.onclick=()=>change(null);
        row.append(saveButton,reset);section.append(row);
      }
      container.append(section);
    }
    if(bucketError) {
      const message=document.createElement('p');message.textContent='전략 버킷 색상 조회 실패 · '+bucketError;container.append(message);
    }
  }
  function mount() {
    if(mounted||!byId('settingsDesignPanel'))return;
    mounted=true;
    document.querySelectorAll('[data-design-theme]').forEach(b=>b.onclick=()=>{window.setAppTheme?.(b.dataset.designTheme);updateTheme();});
    Object.values(fields).forEach(id=>byId(id).addEventListener('change',()=>{apply(draft());status('미리보기 중입니다. 저장하면 유지됩니다.');}));
    byId('designSave').onclick=()=>save(draft());
    byId('designReset').onclick=()=>save({...defaults});
    controls();void load();renderColors();
  }
  window.addEventListener('wealth:settings-tab',event=>{
    if(event.detail.name==='design'){mount();controls();void load();renderColors();void loadBucketColors();
      if(!window.WealthColorPreferences?.loaded)window.WealthColorPreferences?.load().then(renderColors).catch(()=>status('색상 설정을 불러오지 못했습니다.'));}
    else if(mounted)apply(saved);
  });
  window.addEventListener('wealth:color-catalog',()=>{if(byId('settingsDesignPanel')&&!byId('settingsDesignPanel').hidden)renderColors();});
  window.addEventListener('wealth:colors',renderColors);
  window.addEventListener('wealth:view',event=>{
    if(mounted && event.detail!=='settings')apply(saved);
  });
  window.addEventListener('wealth:auth-session',()=>{
    bucketLoad++;bucketColors=[];bucketError='';revision++;owner=null;saved={...defaults};apply(saved);controls();void load();
  });
  document.addEventListener('DOMContentLoaded',()=>{void load();});
})();
