/* app.js — UI layer: renders views, wires the controls, reacts to player events. */
(function () {
  'use strict';

  const { TRACKS, PLAYLISTS, FEATURED_PLAYLIST_ID, getTrack, getCover, formatTime,
          AudioPlayer, preloadDurations } = window.MusicApp;

  // ---------- helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (s) => String(s).replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (name) => `<svg class="icon i-${name}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem('tideline:' + key); return v === null ? fallback : JSON.parse(v); }
      catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('tideline:' + key, JSON.stringify(value)); } catch { /* storage unavailable */ }
    }
  };

  // ---------- state ----------
  const player = new AudioPlayer(TRACKS);
  const allIds = TRACKS.map((t) => t.id);
  const ui = {
    view: 'home',
    openPlaylistId: null,
    isSeeking: false,
    contexts: new Map(), // context key -> ordered track ids (becomes the queue on click)
    recent: store.get('recent', []).filter(getTrack)
  };

  const el = {
    main: $('#view'), toast: $('#toast'), player: $('#player'),
    artWrap: $('#np-art-wrap'), art: $('#np-art'), title: $('#np-title'), artist: $('#np-artist'),
    play: $('#btn-play'), prev: $('#btn-prev'), next: $('#btn-next'),
    seek: $('#seek'), cur: $('#time-current'), total: $('#time-total'),
    mute: $('#btn-mute'), muteIcon: $('#btn-mute use'), vol: $('#volume'), autoplay: $('#btn-autoplay')
  };

  // ---------- templates ----------
  const registerContext = (key, ids) => { ui.contexts.set(key, ids); return key; };

  function trackRow(track, number, ctx) {
    return `
      <li class="track" data-play="${track.id}" data-ctx="${ctx}" data-track-id="${track.id}">
        <button class="track__btn" type="button" aria-label="Play ${esc(track.title)} by ${esc(track.artist)}">
          <span class="track__idx">${number}</span>${icon('play')}${icon('pause')}
          <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>
        </button>
        <img class="track__art" src="${getCover(track)}" alt="" width="44" height="44" loading="lazy">
        <div class="track__info">
          <span class="track__title">${esc(track.title)}</span>
          <span class="track__artist">${esc(track.artist)}</span>
        </div>
        <span class="track__album">${esc(track.album)}</span>
        <span class="track__dur" data-dur-for="${track.id}">${formatTime(track.duration)}</span>
      </li>`;
  }

  function emptyState(iconName, title, text) {
    return `<div class="empty"><svg class="icon icon--lg" aria-hidden="true"><use href="#i-${iconName}"/></svg>
      <p class="empty__title">${title}</p><p>${text}</p></div>`;
  }

  function trackList(ids, ctxKey, { head = true } = {}) {
    if (!ids.length) return emptyState('note', 'No tracks here yet', 'Add some music and it will appear in this list.');
    registerContext(ctxKey, ids);
    return `
      ${head ? `<div class="tracklist__head" aria-hidden="true"><span>#</span><span></span><span>Title</span><span>Album</span><span>Time</span></div>` : ''}
      <ol class="tracklist">${ids.map((id, i) => trackRow(getTrack(id), i + 1, ctxKey)).join('')}</ol>`;
  }

  function card(track, ctx) {
    return `
      <button class="card" type="button" data-play="${track.id}" data-ctx="${ctx}" data-track-id="${track.id}"
              aria-label="Play ${esc(track.title)} by ${esc(track.artist)}">
        <span class="card__art">
          <img src="${getCover(track)}" alt="" width="200" height="200" loading="lazy">
          <span class="card__play">${icon('play')}${icon('pause')}</span>
        </span>
        <span class="card__title">${esc(track.title)}</span>
        <span class="card__sub">${esc(track.artist)}</span>
      </button>`;
  }

  function trackGrid(ids, ctxKey) {
    registerContext(ctxKey, ids);
    return `<div class="grid">${ids.map((id) => card(getTrack(id), ctxKey)).join('')}</div>`;
  }

  function playlistCard(pl) {
    const first = getTrack(pl.trackIds[0]);
    return `
      <button class="card" type="button" data-open-playlist="${pl.id}">
        <span class="card__art"><img src="${first ? getCover(first) : ''}" alt="" width="200" height="200" loading="lazy"></span>
        <span class="card__title">${esc(pl.name)}</span>
        <span class="card__sub">${pl.trackIds.length} tracks</span>
      </button>`;
  }

  const section = (title, body, extra = '') =>
    `<section class="section"><div class="section__head"><h2>${title}</h2>${extra}</div>${body}</section>`;

  const greeting = () => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  };

  // ---------- views ----------
  function viewHome() {
    const pl = PLAYLISTS.find((p) => p.id === FEATURED_PLAYLIST_ID);
    const lead = getTrack(pl.trackIds[0]);
    const recommended = TRACKS.filter((t) => t.recommended).map((t) => t.id);

    const recentBody = ui.recent.length
      ? trackGrid(ui.recent.slice(0, 6), 'home-recent')
      : emptyState('clock', 'Nothing played yet', 'Tracks you play will show up here.');

    return `
      <header class="page-head">
        <p class="eyebrow">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <h1>${greeting()}</h1>
      </header>

      <section class="hero" style="--hero-a:${lead.palette[0]};--hero-b:${lead.palette[1]}" aria-labelledby="hero-title">
        <img class="hero__art" src="${getCover(lead)}" alt="" width="200" height="200">
        <div class="hero__body">
          <p class="eyebrow">Featured playlist</p>
          <h2 id="hero-title" class="hero__title">${esc(pl.name)}</h2>
          <p class="hero__desc">${esc(pl.description)}</p>
          <div class="hero__actions">
            <button class="btn btn--primary" type="button" data-play-playlist="${pl.id}">${icon('play')} Play</button>
            <button class="btn btn--ghost" type="button" data-open-playlist="${pl.id}">View playlist</button>
          </div>
        </div>
      </section>

      ${section('Recently played', recentBody,
        ui.recent.length ? '<button class="link" type="button" data-view="recent">See all</button>' : '')}
      ${section('Recommended for you', trackGrid(recommended, 'home-rec'))}
      ${section('All tracks', trackList(allIds, 'home-all'))}`;
  }

  function viewDiscover() {
    const recommended = TRACKS.filter((t) => t.recommended).map((t) => t.id);
    return `
      <header class="page-head"><p class="eyebrow">Explore</p><h1>Discover</h1></header>
      ${section('Recommended for you', trackGrid(recommended, 'disc-rec'))}
      ${section('Playlists to try', `<div class="grid">${PLAYLISTS.map(playlistCard).join('')}</div>`)}`;
  }

  function viewLibrary() {
    return `
      <header class="page-head"><p class="eyebrow">${TRACKS.length} tracks</p><h1>My Library</h1></header>
      ${trackList(allIds, 'library')}`;
  }

  function viewPlaylists() {
    if (ui.openPlaylistId) {
      const pl = PLAYLISTS.find((p) => p.id === ui.openPlaylistId);
      const first = getTrack(pl.trackIds[0]);
      return `
        <button class="back" type="button" data-view="playlists">${icon('chevron')} All playlists</button>
        <header class="detail-head">
          ${first ? `<img src="${getCover(first)}" alt="" width="160" height="160">` : ''}
          <div>
            <p class="eyebrow">Playlist</p>
            <h1>${esc(pl.name)}</h1>
            <p class="hero__desc">${esc(pl.description)} ${pl.trackIds.length} tracks.</p>
            <div class="hero__actions">
              <button class="btn btn--primary" type="button" data-play-playlist="${pl.id}">${icon('play')} Play</button>
            </div>
          </div>
        </header>
        ${trackList(pl.trackIds, 'pl-' + pl.id)}`;
    }
    return `
      <header class="page-head"><p class="eyebrow">Collections</p><h1>Playlists</h1></header>
      <div class="grid">${PLAYLISTS.map(playlistCard).join('')}</div>`;
  }

  function viewRecent() {
    return `
      <header class="page-head"><p class="eyebrow">History</p><h1>Recently played</h1></header>
      ${ui.recent.length
        ? trackList(ui.recent, 'recent')
        : emptyState('clock', 'Nothing played yet', 'Play any track and it will be listed here.')}`;
  }

  const VIEWS = { home: viewHome, discover: viewDiscover, library: viewLibrary, playlists: viewPlaylists, recent: viewRecent };

  function render() {
    ui.contexts.clear();
    el.main.innerHTML = `<div class="page">${VIEWS[ui.view]()}</div>`;
    syncRows();
  }

  function navigate(view, playlistId = null) {
    ui.view = view;
    ui.openPlaylistId = playlistId;
    render();
    el.main.scrollTop = 0;
    $$('.nav__item').forEach((btn) => {
      const on = btn.dataset.view === view;
      btn.classList.toggle('is-active', on);
      if (on) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
    });
  }

  // ---------- row / card state ----------
  function syncRows() {
    const cur = player.current;
    const status = player.status;
    $$('[data-track-id]').forEach((node) => {
      const t = getTrack(node.dataset.trackId);
      const isCurrent = !!cur && cur.id === t.id;
      const isPlaying = isCurrent && status === 'playing';
      node.classList.toggle('is-current', isCurrent);
      node.classList.toggle('is-playing', isPlaying);
      node.classList.toggle('is-loading', isCurrent && status === 'loading');
      node.classList.toggle('is-unavailable', !!t.unavailable);
      if (isCurrent) node.setAttribute('aria-current', 'true'); else node.removeAttribute('aria-current');
      const btn = node.matches('button') ? node : $('button', node);
      btn.setAttribute('aria-label', `${isPlaying ? 'Pause' : 'Play'} ${t.title} by ${t.artist}`);
    });
  }

  function updateDurations(track) {
    $$(`[data-dur-for="${track.id}"]`).forEach((n) => { n.textContent = formatTime(track.duration); });
    if (player.current && player.current.id === track.id) el.total.textContent = formatTime(track.duration);
  }

  // ---------- player bar rendering ----------
  const setFill = (range) => {
    const pct = ((range.value - range.min) / (range.max - range.min)) * 100;
    range.style.setProperty('--fill', pct + '%');
  };

  function renderTrack(track) {
    el.art.src = getCover(track);
    el.artWrap.classList.add('has-art');
    el.title.textContent = track.title;
    el.artist.textContent = track.artist;
    el.cur.textContent = '0:00';
    el.total.textContent = formatTime(track.duration);
    el.seek.value = 0; setFill(el.seek);
    el.seek.disabled = true;               // enabled once metadata arrives
    el.prev.disabled = el.next.disabled = false;
    document.title = `${track.title} · ${track.artist}`;
    updateMediaSession(track);
  }

  function renderStatus(status) {
    const active = status === 'playing' || status === 'loading';
    el.player.dataset.status = status;
    el.play.classList.toggle('is-active', active);
    el.play.classList.toggle('is-loading', status === 'loading');
    el.play.setAttribute('aria-label', active ? 'Pause' : 'Play');
    el.play.title = active ? 'Pause (Space)' : 'Play (Space)';
  }

  function renderTime({ currentTime, duration }) {
    if (ui.isSeeking) return; // don't fight the user's drag
    const ready = Number.isFinite(duration) && duration > 0;
    el.cur.textContent = formatTime(currentTime);
    el.seek.value = ready ? Math.round((currentTime / duration) * 1000) : 0;
    setFill(el.seek);
    el.seek.setAttribute('aria-valuetext', `${formatTime(currentTime)} of ${formatTime(duration)}`);
  }

  function renderVolume({ volume, muted }) {
    const effective = muted ? 0 : volume;
    el.vol.value = Math.round(effective * 100);
    setFill(el.vol);
    el.muteIcon.setAttribute('href', effective === 0 ? '#i-mute' : '#i-volume');
    const label = muted || volume === 0 ? 'Unmute' : 'Mute';
    el.mute.setAttribute('aria-label', label);
    el.mute.title = `${label} (M)`;
  }

  function renderAutoplay() {
    el.autoplay.setAttribute('aria-pressed', String(player.autoplay));
    el.autoplay.title = `Autoplay is ${player.autoplay ? 'on' : 'off'}`;
  }

  let toastTimer;
  function toast(message) {
    el.toast.textContent = message;
    el.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('is-visible'), 4200);
  }

  function updateMediaSession(track) {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title, artist: track.artist, album: track.album,
      artwork: [{ src: getCover(track), sizes: '400x400', type: 'image/svg+xml' }]
    });
  }

  // ---------- actions ----------
  function togglePlayback() {
    if (!player.current) player.setQueue(allIds, allIds[0]); // idle: start the library
    else player.toggle();
  }

  function playTrack(id, ctx) {
    if (player.current && player.current.id === id) { player.toggle(); return; }
    player.setQueue(ui.contexts.get(ctx) || [id], id);
  }

  function rememberRecent(track) {
    ui.recent = [track.id, ...ui.recent.filter((id) => id !== track.id)].slice(0, 8);
    store.set('recent', ui.recent);
  }

  // ---------- player events ----------
  player
    .on('trackchange', (track) => { renderTrack(track); rememberRecent(track); syncRows(); })
    .on('status', (status) => { renderStatus(status); syncRows(); })
    .on('time', renderTime)
    .on('metadata', (track) => {
      el.seek.disabled = false;
      updateDurations(track);
    })
    .on('volume', renderVolume)
    .on('notice', toast)
    .on('error', (track) => {
      toast(`Couldn't load “${track.title}”. Check your connection or replace the audio file.`);
      syncRows();
    });

  // ---------- DOM events ----------
  document.addEventListener('click', (e) => {
    const playEl = e.target.closest('[data-play]');
    if (playEl) { playTrack(playEl.dataset.play, playEl.dataset.ctx); return; }

    const plPlay = e.target.closest('[data-play-playlist]');
    if (plPlay) {
      const pl = PLAYLISTS.find((p) => p.id === plPlay.dataset.playPlaylist);
      if (pl && pl.trackIds.length) player.setQueue(pl.trackIds, pl.trackIds[0]);
      return;
    }

    const open = e.target.closest('[data-open-playlist]');
    if (open) { navigate('playlists', open.dataset.openPlaylist); return; }

    const nav = e.target.closest('[data-view]');
    if (nav) navigate(nav.dataset.view);
  });

  el.play.addEventListener('click', togglePlayback);
  el.next.addEventListener('click', () => player.next());
  el.prev.addEventListener('click', () => player.previous());

  // Seek: preview while dragging ("input"), commit on release ("change").
  el.seek.addEventListener('input', () => {
    ui.isSeeking = true;
    const duration = player.audio.duration;
    el.cur.textContent = formatTime((el.seek.value / 1000) * duration);
    setFill(el.seek);
  });
  el.seek.addEventListener('change', () => {
    player.seek((el.seek.value / 1000) * player.audio.duration);
    ui.isSeeking = false;
  });
  el.seek.addEventListener('keydown', (e) => { // ±5s with arrow keys
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    player.seek(player.audio.currentTime + (e.key === 'ArrowRight' ? 5 : -5));
  });

  el.vol.addEventListener('input', () => {
    player.setVolume(el.vol.value / 100);
    store.set('volume', Number(el.vol.value));
  });
  el.mute.addEventListener('click', () => player.toggleMute());

  el.autoplay.addEventListener('click', () => {
    player.autoplay = !player.autoplay;
    store.set('autoplay', player.autoplay);
    renderAutoplay();
  });

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === ' ') {
      if (tag === 'BUTTON' || tag === 'A') return; // let the focused control handle Space
      e.preventDefault(); togglePlayback();
    } else if (e.key === 'n' || e.key === 'N') { if (player.current) player.next(); }
    else if (e.key === 'p' || e.key === 'P') { player.previous(); }
    else if (e.key === 'm' || e.key === 'M') { player.toggleMute(); }
  });

  if ('mediaSession' in navigator) {
    const actions = {
      play: () => player.toggle(), pause: () => player.toggle(),
      previoustrack: () => player.previous(), nexttrack: () => player.next()
    };
    Object.entries(actions).forEach(([name, fn]) => {
      try { navigator.mediaSession.setActionHandler(name, fn); } catch { /* unsupported action */ }
    });
  }

  // ---------- init ----------
  $('#side-playlists').innerHTML = PLAYLISTS
    .map((p) => `<button class="side-link" type="button" data-open-playlist="${p.id}">${esc(p.name)}</button>`)
    .join('');

  player.autoplay = store.get('autoplay', true);
  player.setVolume(store.get('volume', 80) / 100);
  renderVolume({ volume: player.audio.volume, muted: player.audio.muted });
  renderAutoplay();
  renderStatus('idle');
  setFill(el.seek);
  render();

  preloadDurations(TRACKS, updateDurations); // real durations from audio metadata
})();