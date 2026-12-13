import { RUNES, chooseMinor, choosePath, recommendedRunes } from '../data/runes.js';

// One shared texture for the picker, champion select and in-game effects.
export function runeIcon(key) {
  return `<span class="rune-sigil sigil-${key}" aria-hidden="true"></span>`;
}

function column(page,side) {
  const key=page[side], rune=RUNES[key], primary=side==='primary';
  return `<section data-side="${side}" style="--accent:${rune.color}">
    <div class="rn-label">${primary?'Primary':'Secondary'}<small>${primary?'2':'1'} of 3 bonuses</small></div>
    <div class="rn-track">
      <button class="rn-current" data-expand aria-expanded="false" aria-controls="choices-${side}" aria-label="Change ${side} rune, ${rune.name}">
        ${runeIcon(key)}<span class="rn-hint"><strong>${rune.name}</strong>Change rune</span><span aria-hidden="true">›</span>
      </button>
      <div class="rn-tabs" id="choices-${side}" hidden>
        ${Object.entries(RUNES).filter(([id])=>id!==key).map(([id,r])=>`
          <button data-path="${id}" style="--gem:${r.color}" title="${page[primary?'secondary':'primary']===id?'Swap paths':r.text}">${runeIcon(id)}${r.name}</button>`).join('')}
      </div>
    </div>
    <div class="rn-effect"><h3>${rune.name}<small>${rune.cooldown ? rune.cooldown+'s cooldown' : 'No cooldown'}</small></h3><p>${rune.text}</p></div>
    <div class="rn-minors">${rune.minors.map(([id,name,text])=>{
      const selected=page.minors.includes(id);
      return `<button data-minor="${id}" aria-pressed="${selected}"><i>${selected?'✓':''}</i><span><b>${name}</b>${text}</span></button>`;
    }).join('')}</div>
  </section>`;
}

export function runeButton(page) {
  return `${runeIcon(page.primary)}${runeIcon(page.secondary)}<span>Runes</span><b>EDIT</b>`;
}

export function openRunePicker(root,champion,page,onChange) {
  const dialog=document.createElement('dialog');
  dialog.className='rn-panel';
  dialog.setAttribute('aria-labelledby','rn-title');
  dialog.innerHTML=`<header><div><span class="sc-eyebrow">STORMCHASERS &nbsp; / &nbsp; ${champion?.name ?? 'Blind pick'}</span>
    <h2 id="rn-title">Choose your runes</h2></div><div class="rn-time" role="timer">Pre-match</div></header>
    <div class="rn-columns"></div>
    <footer><button class="sc-text-button" data-reset>Recommended</button><p>Both runes are active. Select a checked bonus to swap it.</p>
    <button class="sc-button sc-primary" data-done>Done</button></footer>`;
  const columns=dialog.querySelector('.rn-columns');
  const render=()=>{ columns.innerHTML=column(page,'primary')+column(page,'secondary'); };
  render();
  function collapse() {
    const open=columns.querySelector('[aria-expanded=true]');
    if (!open) return;
    open.setAttribute('aria-expanded','false');
    open.parentElement.querySelector('.rn-tabs').hidden=true;
    return open;
  }
  dialog.oncancel=event=>{
    const button=collapse();
    if (button) { event.preventDefault(); button.focus(); }
  };
  dialog.onclick=event=>{
    const button=event.target.closest('button');
    const previous=collapse();
    if (!button) return;
    if (button.hasAttribute('data-expand')) {
      if (button!==previous) {
        button.setAttribute('aria-expanded','true');
        button.parentElement.querySelector('.rn-tabs').hidden=false;
      }
      return;
    }
    const {minor,path,done,reset}=button.dataset;
    if (done!=null) { dialog.close(); return; }
    const side=button.closest('section')?.dataset.side;
    if (reset!=null) page=recommendedRunes(champion);
    else if (path) page=choosePath(page,side,path);
    else if (minor) page=chooseMinor(page,side,minor);
    else return;
    onChange(page);
    render();
    const focus=path?'[data-expand]':`[data-minor="${minor}"]`;
    if (side) columns.querySelector(`[data-side="${side}"] ${focus}`).focus({preventScroll:true});
  };
  dialog.onclose=()=>dialog.remove();
  root.append(dialog);
  dialog.showModal();
  return dialog;
}
