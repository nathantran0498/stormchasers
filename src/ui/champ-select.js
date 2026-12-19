import { recommendedRunes } from '../data/runes.js';
import { openRunePicker, runeButton } from './rune-picker.js';
import { TeamDraft, LANES } from './team-draft.js';
import { summonerPage } from './summoner-page.js';
import { parseSummoner, summonerLevel } from '../persistence/summoner.js';
import { directoryMarkup, championMarkup } from './champion-directory.js';
import { CHAMPION_LIST, getChampionDef } from '../data/champions/index.js';
import { getChampionAsset } from '../../assets/sprites/champions.js';
import { getAbilityIcon } from '../../assets/icons/ability-icons.js';
import { getAbilityOverview } from './ability-overview.js';
import { escapeHtml as h } from './html.js';
import { normalizeProfile, MAX_SAVE_BYTES } from '../persistence/save-game.js';

const EMBLEM = 'assets/art/stormchasers-emblem.png';
const ROSTER = [...CHAMPION_LIST].sort((a, b) => a.name.localeCompare(b.name, 'en'));
const AVATARS = ['emblem', ...ROSTER.map(champion => champion.id)];
const SLOTS = ['P', 'Q', 'W', 'E', 'R'];
const avatarSource = id => id === 'emblem' ? EMBLEM : getChampionAsset(id).portrait;
function pickArt(id, loading=false) {
  const asset=getChampionAsset(id);
  const focus={freya:'24% top',meiko:'55% top',lesley:'24% 32%',azzann:'61% 28%'};
  // On dense displays the close-cropped cards don't cover the pick panel.
  if ((['freya','meiko'].includes(id) && window.devicePixelRatio>1) || (!loading && !asset.card && focus[id])) {
    return `src="${asset.splash}" style="object-position:${focus[id]}"`;
  }
  const limit=!loading && id==='lucius' && window.devicePixelRatio>1.5
    ? `;max-height:${674/window.devicePixelRatio}px;max-width:${674/window.devicePixelRatio}px;margin:auto;mask-image:linear-gradient(black 75%,transparent)` : '';
  const art = !loading && asset.pick ? asset.pick : asset.card ?? asset.portrait;
  return `src="${art}" style="object-position:${asset.card?'center top':'center 35%'}${limit}"`;
}
const logo = (large = false) => `<div class="sc-brand ${large ? 'sc-brand-large' : ''}"><img src="${EMBLEM}" alt="Stormchasers emblem" /><div><span class="sc-wordmark">STORMCHASERS</span><span class="sc-brand-sub">BEYOND THE STORM</span></div></div>`;
const lock = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';

export class ChampSelectUI {
  constructor(rootEl, { onStartMatch, prepareMatchAssets, onLogin, onImportSave, onExportSave, getSave }) {
    Object.assign(this, { root: rootEl, onStartMatch, prepareMatchAssets, onLogin, onImportSave, onExportSave, getSave });
    this.selectedPlayerId = null;
    this.profile = null;
    this.loginAvatar = 'emblem';
    this.loginName = '';
    this.screen = 'login';
    this.timer = null;
    this.directoryRole = 'All';
    window.addEventListener('hashchange', () => {
      if (this.profile && ['home','summoner','directory'].includes(this.screen) && !this.root.classList.contains('hidden')) this.showHome();
    });
  }

  show() {
    this.root.classList.remove('hidden');
    this.render();
    this.root.scrollTop = 0;
  }

  hide() {
    clearTimeout(this.timer);
    this.root.classList.add('hidden');
  }

  showLogin(save = this.getSave()) {
    clearTimeout(this.timer);
    this.profile = null;
    this.loginName = save?.profile.name ?? '';
    this.loginAvatar = save?.profile.avatar ?? 'emblem';
    this.screen = 'login';
    this.show();
  }

  showHome(profile = this.profile) {
    clearTimeout(this.timer);
    this.profile = profile;
    this.screen = /^#champions(?:\/|$)/.test(location.hash) ? 'directory' : location.hash==='#summoner' ? 'summoner' : 'home';
    this.show();
  }

  showPick(size = this.size ?? 1) {
    clearTimeout(this.timer);
    this.runes = null;
    this.runeDeadline = null;
    this.size = size;
    this.draft = size > 1 ? new TeamDraft(ROSTER.map(c => c.id),size) : null;
    if (this.draft) this.scheduleBots(this.draft);
    this.selectedPlayerId = null;
    this.screen = 'pick';
    this.show();
  }

  scheduleBots(draft) {
    const schedule = (delay, fn) => setTimeout(() => {
      if (this.screen !== 'pick' || this.draft !== draft) return;
      fn();
      this.updateTeamPick();
    }, delay);
    for (const team of [draft.blue, draft.red]) {
      for (const slot of team.slice(team === draft.blue ? 1 : 0)) {
        const lockAt = 5000 + Math.random()*15000;
        schedule(lockAt * (.2 + Math.random()*.5), () => draft.hoverBot(team,slot));
        schedule(lockAt, () => {
          if (!slot.pick || draft.taken(team,slot.pick)) draft.hoverBot(team,slot);
          draft.lock(team,slot);
        });
      }
    }
  }

  updateTeamPick() {
    const draft = this.draft;
    const player = draft.blue[0];
    if (player.pick !== this.selectedPlayerId) {
      this.selectedPlayerId = player.pick;
      this.render();
      return;
    }
    for (const [side,team] of [['blue',draft.blue],['red',draft.red]]) {
      team.forEach((slot,index) => {
        const row = this.root.querySelector(`[data-seat="${side}-${index}"]`);
        const visible = side === 'blue' && slot.pick;
        const status = slot.locked ? 'Locked in' : slot.pick ? 'Hovering' : 'Choosing';
        row.innerHTML = (visible ? `<img alt="" src="${getChampionAsset(slot.pick).portrait}">` : '<i aria-hidden="true">?</i>') +
          `<div><strong>${visible ? getChampionDef(slot.pick).name : side === 'red' ? 'Unknown champion' : 'Select champion'}</strong><small>${index===0 && side==='blue' ? 'You' : 'AI'} · ${side==='blue'&&slot.lane?slot.lane+' · ':''}${status}</small></div>` + (slot.locked ? lock : '');
        row.classList.toggle('is-locked',slot.locked);
      });
    }
    for (const button of this.root.querySelectorAll('[data-pick-player]')) {
      const taken = draft.taken(draft.blue,button.dataset.pickPlayer);
      button.disabled = player.locked || taken;
      button.classList.toggle('is-taken',taken);
    }
    const action = this.root.querySelector('#btn-start-match');
    action.disabled = player.locked || !player.pick || (this.size===5 && !player.lane);
    for(const button of this.root.querySelectorAll('[data-lane]')) {
      button.disabled=player.locked;
      button.setAttribute('aria-pressed',String(button.dataset.lane===player.lane));
    }
    if (player.locked) action.textContent = 'LOCKED IN';
    if (draft.complete) {
      this.startRunePhase({playerChampionId:player.pick, enemyChampionId:draft.red[0].pick,
        ...(this.size===5?{lanes:[...draft.blue,...draft.red].map(s=>s.lane)}:{}),
        allies:draft.blue.slice(1).map(s=>s.pick), opponents:draft.red.slice(1).map(s=>s.pick)});
    }
  }

  teamSeats(side) {
    const name = side === 'blue' ? 'Blue' : 'Red';
    return `<section class="bp-side bp-${side==='blue'?'player':'enemy'}" aria-label="${name} team"><div class="bp-team-label"><span class="bp-team-dot"></span>${name.toUpperCase()} TEAM</div><div class="bp-seats">${this.draft[side].map((_,i)=>`<div class="bp-seat" data-seat="${side}-${i}"></div>`).join('')}</div></section>`;
  }

  header(section) {
    const nav = ['home','summoner','directory'].includes(this.screen)
      ? `<nav class="cd-nav" aria-label="Main navigation"><a href="#home" ${this.screen==='home'?'aria-current="page"':''}>Home</a><a href="#summoner" ${this.screen==='summoner'?'aria-current="page"':''}>Summoner</a><a href="#champions" ${this.screen==='directory'?'aria-current="page"':''}>Champions</a></nav>`
      : `<span class="sc-section-name">${section}</span>`;
    return `<header class="sc-topbar">${logo()}${nav}<div class="sc-account"><img src="${avatarSource(this.profile.avatar)}" alt="" /><span>${h(this.profile.name)}</span><button class="sc-text-button" id="btn-sign-out">Sign out</button></div></header>`;
  }

  render() {
    if (this.screen === 'login') this.renderLogin();
    if (this.screen === 'home') this.renderHome();
    if (this.screen === 'summoner') {
      this.root.innerHTML = `<div class="sc-shell">${this.header('SUMMONER')}${summonerPage(this.getSave(),avatarSource,AVATARS)}</div>`;
      const editor=this.root.querySelector('#su-edit'), choices=this.root.querySelector('#su-avatars');
      editor.onclick=()=>{choices.hidden=!choices.hidden;editor.setAttribute('aria-expanded',String(!choices.hidden));};
      for(const button of choices.querySelectorAll('button')) button.onclick=()=>{
        this.profile={...this.profile,avatar:button.dataset.avatar};
        this.onLogin(this.profile);
        this.render();
        this.root.querySelector('#su-edit').focus();
      };
      this.root.querySelector('#btn-export-profile').onclick=this.onExportSave;
    }
    if (this.screen === 'directory') {
      const id = location.hash.slice('#champions/'.length);
      const champion = ROSTER.find(c => c.id === id);
      this.root.innerHTML = `<div class="sc-shell">${this.header('CHAMPIONS')}${champion ? championMarkup(champion) : directoryMarkup(this.directoryRole)}</div>`;
      for (const button of this.root.querySelectorAll('[data-role]')) button.onclick = () => {
        this.directoryRole = button.dataset.role;
        this.render();
        this.root.querySelector('[aria-pressed="true"]')?.focus();
      };
    }
    if (this.screen === 'pick') this.renderPick();
    if (this.screen !== 'login') this.root.querySelector('#btn-sign-out')?.addEventListener('click', () => this.showLogin());
  }

  uploadMarkup() {
    return `<label class="sc-button sc-upload" for="save-upload"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6"/></svg> Import save</label><input class="sc-file-input" type="file" id="save-upload" accept=".json,application/json" /><p class="sc-form-message" id="save-message" role="status" aria-live="polite"></p>`;
  }

  bindUpload() {
    this.root.querySelector('#save-upload').addEventListener('change', async event => {
      const input = event.currentTarget;
      const file = input.files[0];
      if (!file) return;
      const message = this.root.querySelector('#save-message');
      message.textContent = 'Reading save…';
      try {
        if (file.size > MAX_SAVE_BYTES) throw new Error('Save files must be smaller than 4 MB.');
        const save = parseSummoner(await file.text());
        this.onImportSave(save);
        this.showHome(save.profile);
      } catch (error) {
        message.textContent = error.message;
        message.classList.add('is-error');
      } finally { input.value = ''; }
    });
  }

  renderLogin() {
    this.root.innerHTML = `<main class="sc-login sc-shell">
      <section class="sc-login-world" aria-label="Stormchasers">
        ${logo(true)}
        <div class="sc-login-copy"><span class="sc-eyebrow">ANCIENT RUIN AWAITS</span><h1>Make your mark.<br />Chase the storm.</h1><p>Choose your champion.<br />Leave your mark on the battlefield.</p></div>
        <span class="sc-world-caption">ANCIENT RUIN <i></i> SINGLE LANE ARENA</span>
      </section>
      <section class="sc-login-panel">
        <span class="sc-eyebrow">YOUR JOURNEY STARTS HERE</span><h2>Your summoner</h2><p class="sc-muted">Your name. Your legacy.</p>
        <form id="summoner-form" novalidate>
          <div class="sc-avatar-preview"><img id="summoner-avatar-preview" src="${avatarSource(this.loginAvatar)}" alt="Selected summoner avatar" /></div>
          <fieldset class="sc-avatar-fieldset"><legend>Choose an avatar</legend><div class="sc-avatar-options">${AVATARS.map(id => `<label class="sc-avatar-option"><input type="radio" name="avatar" value="${id}" ${id === this.loginAvatar ? 'checked' : ''} /><img src="${avatarSource(id)}" alt="${id === 'emblem' ? 'Stormchasers' : getChampionDef(id).name}" /></label>`).join('')}</div></fieldset>
          <label class="sc-input-label" for="summoner-name">Summoner name</label><input class="sc-name-input" id="summoner-name" name="summoner" autocomplete="nickname" maxlength="32" placeholder="Enter your name" value="${h(this.loginName)}" aria-describedby="name-hint login-message" required /><span id="name-hint" class="sc-input-hint">2 to 24 characters</span>
          <p class="sc-form-message" id="login-message" role="status" aria-live="polite"></p>
          <button type="submit" class="sc-button sc-primary sc-wide" id="btn-login">ENTER LOBBY <span aria-hidden="true">→</span></button>
        </form>
        <div class="sc-divider"><span>ALREADY HAVE A SAVE?</span></div>${this.uploadMarkup()}
        <p class="sc-local-note">Your profile stays in this browser. Import your save to continue on another device.</p>
      </section>
    </main>`;
    this.root.querySelectorAll('[name="avatar"]').forEach(input => input.addEventListener('change', () => {
      this.loginAvatar = input.value;
      this.root.querySelector('#summoner-avatar-preview').src = avatarSource(input.value);
    }));
    this.root.querySelector('#summoner-form').addEventListener('submit', event => {
      event.preventDefault();
      const nameInput = this.root.querySelector('#summoner-name');
      try {
        const profile = normalizeProfile({ name: nameInput.value, avatar: this.loginAvatar });
        this.onLogin(profile);
        this.showHome(profile);
      } catch (error) {
        this.root.querySelector('#login-message').textContent = error.message;
        nameInput.setAttribute('aria-invalid', 'true');
        nameInput.focus();
      }
    });
    this.bindUpload();
  }

  renderHome() {
    const save = this.getSave();
    this.root.innerHTML = `<div class="sc-shell">${this.header('HOME')}
      <main class="sc-home-main"><section class="sc-welcome"><div><h1>Welcome back, ${h(this.profile.name)}</h1><p class="sc-muted">Your next battle awaits.</p></div><div class="sc-summoner-seal"><img src="${avatarSource(this.profile.avatar)}" alt="Summoner avatar" /><span>SUMMONER</span></div></section>
      <section class="sc-modes" aria-labelledby="mode-title"><div class="sc-section-heading"><div><span class="sc-eyebrow">CHOOSE YOUR BATTLEGROUND</span><h2 id="mode-title">Choose your battlefield</h2></div><span class="sc-muted sc-mode-note">Play against AI</span></div>
        <div class="sc-mode-grid">
          <button class="sc-mode-card is-available" id="mode-1v1"><span class="sc-map-art sc-map-ancient"><span class="sc-map-path"></span><span class="sc-map-rune">◇</span><span class="sc-mode-badge">AVAILABLE</span></span><span class="sc-mode-copy"><span class="sc-mode-size">1v1</span><strong>Ancient Ruin</strong><span>One lane. One rival.</span><span class="sc-mode-action">SELECT MODE <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m6 18 12-12M6 6h12v12"/></svg></span></span></button>
          <button class="sc-mode-card is-available" id="mode-3v3" aria-label="3v3 Ancient Ruin"><span class="sc-map-art sc-map-ancient"><span class="sc-map-path"></span><span class="sc-mode-badge">AVAILABLE</span></span><span class="sc-mode-copy"><span class="sc-mode-size">3v3</span><strong>Ancient Ruin</strong><span>Claim the ruins together.</span><span class="sc-mode-action">SELECT MODE</span></span></button>
          <button class="sc-mode-card is-available" id="mode-5v5" aria-label="5v5 Fallen Relics Beta"><span class="sc-map-art sc-map-fallen"><span class="sc-map-path"></span><span class="sc-map-rune">◇</span></span><span class="sc-mode-copy"><span class="sc-mode-size">5v5</span><strong>Fallen Relics</strong><span>Three lanes · Jungle · Basic attacks</span><span class="sc-mode-action">PLAYTEST</span></span></button>
        </div></section>
      <section class="sc-save-card" aria-labelledby="save-title"><div class="sc-save-icon" aria-hidden="true">◈</div><div class="sc-save-summary"><h2 id="save-title">Summoner level ${summonerLevel(save.xp)}</h2><p class="sc-muted">${save.games} completed matches · ${save.xp} Summoner XP</p></div><div class="sc-save-actions"><button class="sc-button" id="btn-export-profile">Download Summoner save</button></div></section>
      <footer class="sc-home-footer"><span>STORMCHASERS <i></i> Your journey. Your legacy.</span><span>Local profile</span></footer></main></div>`;
    this.root.querySelector('#mode-1v1').addEventListener('click', () => this.showPick(1));
    this.root.querySelector('#mode-5v5').onclick = () => this.showPick(5);
    this.root.querySelector('#mode-3v3').onclick = () => this.showPick(3);
    this.root.querySelector('#btn-export-profile').addEventListener('click', this.onExportSave);
  }

  renderPick() {
    const champion = getChampionDef(this.selectedPlayerId);
    this.root.innerHTML = `<div class="sc-shell sc-pick-shell">${this.header('BLIND PICK')}
      <div class="bp-heading"><button class="sc-text-button" id="btn-back-home">← Game modes</button><div><span class="sc-eyebrow">${this.size}v${this.size} · ${this.size===5?'FALLEN RELICS':'ANCIENT RUIN'}</span><h1>Choose your champion</h1></div><span class="bp-blind-note">${lock}<span>Your opponent's pick stays hidden<br />until the loading screen.</span></span></div>
      ${this.size===5?`<div class="lane-pick" role="group" aria-label="Choose position"><b>CHOOSE POSITION</b>${LANES.map(name=>`<button data-lane="${name}">${name}</button>`).join('')}<small>Jungle · Buy a starter to unlock Smite</small></div>`:''}
      <main class="bp-arena">
        ${this.draft ? this.teamSeats("blue") : `<section class="bp-side bp-player ${champion ? 'has-pick' : ''}" aria-label="Your selection"><div class="bp-team-label"><span class="bp-team-dot"></span>BLUE TEAM <span>YOU</span></div><div class="bp-stage">${champion ? `<img class="bp-selected-art" ${pickArt(champion.id)} alt="${champion.name}" />` : `<img class="bp-wait-emblem" src="${EMBLEM}" alt="" /><span class="bp-awaiting">Waiting for your selection</span>`}</div><div class="bp-player-caption"><span class="sc-eyebrow">${h(this.profile.name)}</span><h2>${champion ? champion.name : 'No champion selected'}</h2><p>${champion ? `${champion.title} · ${champion.roles?.join(' · ') ?? champion.role}` : 'Select a portrait to explore their abilities.'}</p></div></section>`}
        <section class="bp-roster" aria-labelledby="roster-heading"><div class="bp-roster-top"><h2 id="roster-heading">AVAILABLE CHAMPIONS</h2><span>${ROSTER.length} CHAMPIONS</span></div><div class="bp-champion-grid">${ROSTER.map(c => `<button class="bp-champion ${c.id === this.selectedPlayerId ? 'is-selected' : ''}" data-pick-player="${c.id}" aria-pressed="${c.id === this.selectedPlayerId}" style="--champ-color:${c.themeColor}"><span class="bp-portrait-square"><img src="${getChampionAsset(c.id).portrait}" alt="" /><span class="bp-pick-check" aria-hidden="true">✓</span></span><span class="bp-champion-name">${c.name}</span></button>`).join('')}</div><div class="bp-roster-foot"><span class="bp-compass" aria-hidden="true">✧</span><p>Every champion.<br />A different way to play.</p></div></section>
        ${this.draft ? this.teamSeats("red") : `<section class="bp-side bp-enemy" aria-label="Opponent selection is hidden"><div class="bp-team-label"><span class="bp-team-dot"></span>RED TEAM <span>OPPONENT</span></div><div class="bp-stage bp-unknown"><div class="bp-unknown-ring"><span aria-hidden="true">?</span></div><span class="bp-awaiting">Pick hidden</span></div><div class="bp-player-caption"><span class="sc-eyebrow">AI OPPONENT</span><h2>Unknown champion</h2><p>Trust your pick. Shape your playstyle.</p></div></section>`}
      </main>
      <footer class="bp-bottom"><section class="bp-kit" aria-label="Passive and abilities">${champion ? `<div class="bp-kit-title"><strong>${champion.name}</strong><span>Hover or focus an ability to learn more</span></div><div class="bp-ability-list">${SLOTS.map(slot => `<button class="bp-ability" data-overview="${slot}" aria-label="${slot === 'P' ? 'Passive' : slot} — ${champion.abilities[slot].name}" aria-describedby="bp-ability-tooltip"><img src="${getAbilityIcon(champion.id, slot)}" alt="" /><span class="bp-ability-key">${slot}</span><span class="bp-ability-name">${champion.abilities[slot].name}</span></button>`).join('')}</div><div class="bp-ability-tooltip hidden" id="bp-ability-tooltip" role="tooltip"><strong id="bp-tip-name"></strong><span id="bp-tip-targeting"></span><p id="bp-tip-description"></p></div>` : '<div class="bp-empty-kit"><span aria-hidden="true">◇</span><p>Select a champion to explore their passive and abilities.</p></div>'}</section><div class="bp-lock-action"><button id="btn-runes" class="rn-edit" aria-label="Edit runes">${runeButton(this.runes ?? recommendedRunes(champion))}</button><button class="sc-button sc-primary" id="btn-start-match" ${champion ? '' : 'disabled'}>LOCK IN <b aria-hidden="true">→</b></button></div></footer>
    </div>`;
    this.root.querySelector('#btn-runes').onclick=()=>this.editRunes();
    for(const button of this.root.querySelectorAll('[data-lane]')) button.onclick=()=>{
      if(this.draft.chooseLane(button.dataset.lane)) this.updateTeamPick();
    };
    this.root.querySelector('#btn-back-home').addEventListener('click', () => this.showHome());
    this.root.querySelectorAll('[data-pick-player]').forEach(button => button.addEventListener('click', () => {
      this.selectedPlayerId = button.dataset.pickPlayer;
      if (this.draft) this.draft.blue[0].pick = this.selectedPlayerId;
      this.render();
      this.root.querySelector(`[data-pick-player="${this.selectedPlayerId}"]`).focus({ preventScroll: true });
    }));
    if (this.draft) this.updateTeamPick();
    if (champion) this.bindOverviews(champion);
    this.root.querySelector('#btn-start-match').addEventListener('click', () => {
      if (!this.selectedPlayerId || this.screen !== 'pick') return;
      if (this.draft) {
        this.draft.lock(this.draft.blue,this.draft.blue[0]);
        this.updateTeamPick();
        return;
      }
      // Decide only at lock-in: no enemy identity exists in the blind-pick DOM.
      const enemy = ROSTER[Math.floor(Math.random() * ROSTER.length)];
      this.startRunePhase({ playerChampionId: this.selectedPlayerId, enemyChampionId: enemy.id });
    });
  }

  editRunes() {
    const champion=this.selectedPlayerId && getChampionDef(this.selectedPlayerId);
    const dialog=this.root.querySelector('.rn-panel[open]') ??
      openRunePicker(this.root,champion,this.runes ?? recommendedRunes(champion),page=>{
        this.runes=page;
        this.root.querySelector('#btn-runes').innerHTML=runeButton(page);
      });
    if (this.screen==='runes') dialog.querySelector('.rn-time').textContent=this.runeTimeLabel();
  }

  runeTimeLabel() {
    return 'Battle in ' + Math.max(0,Math.ceil((this.runeDeadline-performance.now())/1000))+'s';
  }

  startRunePhase(config) {
    if (this.screen!=='pick') return;
    this.screen='runes';
    this.runes ??= recommendedRunes(getChampionDef(config.playerChampionId));
    this.runeDeadline=performance.now()+15000;
    for (const button of this.root.querySelectorAll('[data-pick-player], #btn-start-match')) button.disabled=true;
    this.root.querySelector('.bp-heading h1').textContent='Champions locked';
    this.editRunes();
    const tick=()=>{
      if (this.screen!=='runes') return;
      const left=this.runeDeadline-performance.now();
      if (left<=0) {
        this.showLoading({...config,runes:this.runes});
        return;
      }
      for(const el of this.root.querySelectorAll('.rn-time, #btn-start-match')) el.textContent=this.runeTimeLabel();
      this.timer=setTimeout(tick,Math.min(left,250));
    };
    tick();
  }

  bindOverviews(champion) {
    const tooltip = this.root.querySelector('#bp-ability-tooltip');
    const reveal = button => {
      const slot = button.dataset.overview;
      const overview = getAbilityOverview(champion.id, slot);
      this.root.querySelector('#bp-tip-name').textContent = champion.abilities[slot].name;
      this.root.querySelector('#bp-tip-targeting').textContent = overview.targeting;
      this.root.querySelector('#bp-tip-description').textContent = overview.description;
      tooltip.classList.remove('hidden');
    };
    this.root.querySelectorAll('[data-overview]').forEach(button => {
      button.addEventListener('mouseenter', () => reveal(button));
      button.addEventListener('focus', () => reveal(button));
      button.addEventListener('click', () => reveal(button));
      button.addEventListener('mouseleave', () => { if (document.activeElement !== button) tooltip.classList.add('hidden'); });
      button.addEventListener('blur', () => tooltip.classList.add('hidden'));
      button.addEventListener('keydown', event => { if (event.key === 'Escape') tooltip.classList.add('hidden'); });
    });
  }

  showLoading(config) {
    this.screen = 'loading';
    const player = getChampionDef(config.playerChampionId);
    const enemy = getChampionDef(config.enemyChampionId);
    const cards = [[player, this.profile.name, 'blue'], ...(config.allies ?? []).map(id=>[getChampionDef(id),'AI ally','blue']),
      [enemy, 'AI opponent', 'red'], ...(config.opponents ?? []).map(id=>[getChampionDef(id),'AI opponent','red'])];
    this.root.innerHTML = `<main class="sc-loading sc-shell">${logo()}<span class="sc-eyebrow">${this.size}v${this.size} · ${this.size===5?'FALLEN RELICS':'ANCIENT RUIN'}</span><h1>The battlefield calls.</h1><p class="sc-muted">Picks locked. Meet your opponent.</p><div class="sc-loading-versus ${config.lanes?"five-loading":""} ${config.allies ? 'sc-team-loading' : ''}">${cards.map(([champion, name, team], index) => `${index === this.size ? '<span class="sc-versus" aria-hidden="true">VS</span>' : ''}<section class="sc-loading-card ${team}"><img ${pickArt(champion.id,true)} alt="${champion.name}" /><span>${h(name)}${config.lanes?" · "+config.lanes[index]:""}</span><h2>${champion.name}</h2><p>${champion.title}</p></section>`).join('')}</div><div class="sc-loading-track" role="progressbar" aria-label="Preparing match" aria-valuemin="0" aria-valuemax="100"><span></span></div><p class="sc-loading-tip">${config.lanes?'Playtest · Basic attacks · P at fountain for jungle starters · Aim at a monster and press the item key to Smite':'Right-click to move or attack · Q / W / E / R to cast · Y to toggle camera lock · P for shop at your fountain'}</p></main>`;
    this.root.scrollTop = 0;
    clearTimeout(this.timer);
    const delay = new Promise(resolve => { this.timer = setTimeout(resolve, 2200); });
    const current = this.timer;
    const active = () => this.screen==='loading' && this.timer===current;
    Promise.all([delay, !config.lanes && this.prepareMatchAssets?.(cards.map(([c])=>c.id))]).then(() => {
      if (active()) this.onStartMatch(config);
    }, error => {
      if (!active()) return;
      console.error(error);
      const tip = this.root.querySelector('.sc-loading-tip');
      tip.textContent = 'Could not load champion artwork. ';
      const retry = document.createElement('button');
      retry.textContent = 'Retry';
      retry.onclick = () => this.showLoading(config);
      tip.append(retry);
    });
  }
}
