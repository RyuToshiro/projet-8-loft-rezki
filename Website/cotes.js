const rooms = {
  entree: ['Entrée', [
    ['Console d’entrée','1-1', [['Largeur',105,231,188,264,170],['Profondeur',30,198,161,230,168]]],
    ['Passage','plan:amenagement',[['Profondeur de l’entrée',120]],'amenagement'],
    ['Éclairage','plan:eclairage',[['Entraxe des spots',100],['Distance au mur',60]],'eclairage'],
    ['Plafond','1-1',[['Hauteur sous plafond',280,287,96,287,210]],'plafond']
  ]],
  sejour: ['Séjour', [
    ['Vue d’ensemble','1-8',[['Canapé',180,192,220,289,204],['Cadre · largeur',90,212,78,252,82],['Cadre · hauteur',120,261,85,261,141],['Coin repas',160,87,146,169,145]]],
    ['Canapé','canape',[['Longueur',180,71,262,283,205],['Profondeur',80,12,211,60,256]]],
    ['Tables gigognes','tables',[['Grand plateau · Ø',75,87,73,273,73],['Petit plateau · Ø',40,24,171,129,171]]],
    ['Meuble TV','console',[['Longueur',135,31,226,279,180],['Profondeur',30,217,75,277,93]]],
    ['Mur TV','1-6',[['Largeur de la cloison',161,169,94,252,94],['Meuble TV',135,165,193,239,193],['Profondeur du meuble',30,302,125,302,153]]],
    ['Coin repas','1-8',[['Ensemble avec chaises',160,80,232,184,217]]]
  ]],
  kitchenette: ['Kitchenette',[
    ['Linéaire équipé','1-5',[['Longueur',301,223,183,356,228]]],
    ['Éclairage','plan:eclairage',[['Entraxe des spots',120],['Recul côté cour',40]],'eclairage'],
    ['Sol satiné','1-5',[['Format du carreau','60 × 60']],'sols']
  ]],
  chambre: ['Chambre',[
    ['Vue d’ensemble','2-2',[['Lit · longueur',200,137,172,215,231],['Lit · largeur',160,224,228,310,164],['Chevet',40,92,151,140,139],['Cadre',50,173,58,199,63]]],
    ['Lit double','lit',[['Longueur',200,184,277,293,183],['Largeur',160,13,225,155,278]]],
    ['Chevet suspendu','chevet',[['Largeur',40,79,230,267,195],['Profondeur',30,30,98,73,129]]],
    ['Bureau','bureau',[['Largeur',80,35,58,225,33],['Profondeur',45,235,34,281,59]]],
    ['Placard','3-1',[['Largeur',90,175,28,212,43],['Profondeur',45,146,47,172,34]]],
    ['Pièce','plan:amenagement',[['Largeur',291.5],['Longueur',332]],'amenagement'],
    ['Tableau','2-2',[['Largeur',50,173,57,198,62],['Hauteur',70,205,71,205,106]]]
  ]],
  'salle-deau':['Salle d’eau',[
    ['Douche','2-4',[['Largeur au fond',130,208,77,278,77]]],
    ['Largeurs','plan:amenagement',[['Côté douche',130],['Côté vasque',145]],'amenagement'],
    ['Spots étanches','plan:eclairage',[['Axe côté douche',65],['Entraxes successifs','100 / 104']],'eclairage'],
    ['Sol antidérapant','2-4',[['Format du carreau','60 × 60']],'sols'],
    ['Plafond hydrofuge','2-4',[['Hauteur sous plafond',280,264,38,264,172]],'plafond']
  ]],
  cour:['Cour',[
    ['Vue d’ensemble','2-8',[['Largeur',287,46,242,222,194],['Profondeur',300,222,194,415,248]]],
    ['Dallage grège','2-10',[['Format du carreau','30 × 60']],'sols'],
    ['Seuil','2-10',[['Sol intérieur','±0',351,186,408,190],['Sol de la cour','−17',355,225,410,241]]]
  ]]
};
function sheetId(key) { return key === 'entree' ? 'cotes' : 'cotes-' + key }
// Tile sizes are from the floor plan. The inset shows the true aspect ratio.
const floors = {
  '1-5': ['gres-satine', 283, 229, 60],
  '2-4': ['gres-sable', 261, 246, 60],
  '2-10': ['gres-grege', 330, 248, 30]
};
function floorDetail(source) {
  const [texture,x,y,depth] = floors[source];
  const height = depth * 1.4;
  return `<g class="tile-detail">
    ${source === "1-5" ? `<polygon points="257,232 281,212 309,222 283,246" fill="#fff3cc" fill-opacity=".28" stroke="white" stroke-width="1"/>` : ""}
    <path d="M${x} ${y} L${x+33} ${y-37} L390 160" style="stroke:white;stroke-width:1.4"/>
    <circle cx="${x}" cy="${y}" r="4" fill="#382719" stroke="white" stroke-width="1.5"/>
    <rect x="324" y="23" width="143" height="152" rx="3" style="fill:#f6f0e6"/>
    <text x="395" y="40" text-anchor="middle" style="fill:#493729;font-size:9px">Carreau · cm</text>
    <svg x="340" y="72" width="84" height="${height}" viewBox="35 34 28 28" preserveAspectRatio="xMidYMid slice" overflow="hidden"><image href="assets/matieres/${texture}.webp" width="100" height="100"/></svg>
    <rect x="340" y="72" width="84" height="${height}" style="fill:none;stroke:#856f5d;stroke-width:.7"/>
    <path d="M340 51v12m0 -6h84m0 -6v12 M433 72h12m-6 0v${height}m-6 0h12"/>
    <rect x="369" y="49" width="26" height="16" rx="2"/>
    <text x="382" y="61" text-anchor="middle" font-size="11">60</text>
    <rect x="426" y="${64+height/2}" width="26" height="16" rx="2"/>
    <text x="439" y="${76+height/2}" text-anchor="middle" font-size="11">${depth}</text>
  </g>`;
}
function drawing([name, source, rows, plan]) {
  if (source.startsWith('plan:')) return '<img class="sheet-plan" src="assets/plans/'+source.slice(5)+'-preview.png" alt="'+name+'">';
  const object = !source.includes('-');
  const width = object ? 300 : 480, height = object ? 300 : 270;
  const url = object ? 'matieres/'+source+'-detail' : 'day/'+source;
  const cabinet = name === 'Mur TV' ? `<g>
    <rect x="288" y="103" width="145" height="60" rx="3" style="fill:#f6f0e6"/>
    <text x="360" y="119" text-anchor="middle" style="fill:#38291e;font-size:9px">Meuble · vue de dessus</text>
    <path d="M315 125H433"/>
    <rect x="313" y="126" width="117" height="26" rx="2" style="fill:#b9916e"/>
  </g>` : '';
  const lines = plan === 'sols' ? floorDetail(source) : rows.map(([label,value,x,y,X,Y]) => {
    if (x === undefined) return '';
    const angle = Math.atan2(Y-y,X-x)*180/Math.PI;
    const size = object ? 10 : 11;
    const box = String(value).length*size*.56+6;
    return `<g><path transform="translate(${x} ${y}) rotate(${angle})" d="M0 -4v8M0 0H${Math.hypot(X-x,Y-y)}m0 -4v8"/>
      <g transform="translate(${(x+X)/2} ${(y+Y)/2})"><rect x="${-box/2}" y="-7" width="${box}" height="14" rx="2"/><text text-anchor="middle" y="3.5" font-size="${size}">${value}</text></g></g>`;
  }).join('');
  return `<svg class="drawing" viewBox="${cabinet ? '92 51 350 197' : '0 0 '+width+' '+height}" role="img" aria-label="${name}, cotes en centimètres"><image href="assets/${url}.webp" width="${width}" height="${height}"/>${cabinet}${lines}</svg>`;
}
function showSheet(key,index=0) {
  const id=sheetId(key), board=document.querySelector('#'+id+' .sheet');
  const [title,items]=rooms[key];
  if (!items[index]) index=0;
  const item=items[index], doc=item[3]||'ameublement';
  board.innerHTML=`<div class="plate"><button class="drawing-button" aria-label="Agrandir le dessin">${drawing(item)}</button>
    <button class="magnify">Agrandir ＋</button></div>
    <aside><select aria-label="Changer de pièce">${Object.keys(rooms).map(k=>`<option value="${k}" ${key===k?'selected':''}>Loft Algérie　 /　${rooms[k][0]}</option>`).join('')}</select>
    <p>Cotes en cm · ${title}</p><h2>${item[0]}</h2>
    ${items.map(([name,,rows],n)=>`<button class="detail-row" data-item="${n}" aria-expanded="${index===n}">${name}<span>${index===n?'⌄':'→'}</span></button>${index===n?rows.map(([label,value])=>`<div class="reading"><span>${label}</span><b>${String(value).replace(".",",")} cm</b></div>`).join(''):''}`).join('')}
    <a class="source-plan" href="assets/plans/${doc}.pdf" target="_blank" rel="noopener">Ouvrir le plan source ↗</a></aside>
`;
  board.querySelectorAll('.detail-row').forEach(button=>button.onclick=()=>{
    const n=Number(button.dataset.item);
    history.replaceState(null,'','#'+id+'/'+(n+1));
    showSheet(key,n);
    board.querySelector('[aria-expanded=true]').focus({preventScroll:true});
  });
  const selected=board.querySelector('[aria-expanded=true]');
  const aside=board.querySelector('aside');
  if (selected.offsetTop > aside.clientHeight - 170) aside.scrollTop=selected.offsetTop-120;
  const select=board.querySelector('select');
  select.onchange=()=>{location.hash=sheetId(select.value);select.value=key};
  select.onkeydown=e=>e.stopPropagation();
  if (index === 0 && ['sejour','chambre'].includes(key)) {
    const layers=document.createElement('div');
    layers.className='layers';
    layers.innerHTML='<button aria-pressed="true">Mobilier</button><button aria-pressed="false">Parois</button>';
    const lines=board.querySelectorAll('.drawing > g');
    const toggle=walls=>{
      lines.forEach((line,n)=>{
        const isWall=key==='sejour' ? n===1||n===2 : n===3;
        line.style.display=isWall===walls?'':'none';
      });
      layers.querySelectorAll('button').forEach((button,n)=>button.setAttribute('aria-pressed',String(Boolean(n)===walls)));
    };
    layers.onclick=e=>{e.stopPropagation();toggle(e.target===layers.lastElementChild)};
    board.querySelector('.plate').append(layers);
    toggle(false);
  }
  const plate=board.querySelector('.plate');
  plate.onclick=()=>{
    const large=plate.classList.toggle('large');
    plate.querySelector('.magnify').textContent=large?'Réduire −':'Agrandir ＋';
  };
  board.onkeydown=e=>{if(e.key==='Escape'&&plate.classList.contains('large'))plate.click()};
}
function syncSheets(){
  const [id,n]=location.hash.slice(1).split('/');
  for(const key of Object.keys(rooms))if(sheetId(key)===id)showSheet(key,Number(n||1)-1);
}
function loadSheet(id) {
  const key = Object.keys(rooms).find(k => sheetId(k) === id);
  if (key && !document.querySelector('#'+id+' .plate')) showSheet(key);
}
window.addEventListener('rezki-slide', e => loadSheet(e.detail));
loadSheet(document.querySelector('.slot:not([inert]) .page')?.id);
window.addEventListener('hashchange',syncSheets);
syncSheets();
