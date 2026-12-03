(function () {
  const FAVORITES_KEY = 'onmusic_favorites_v2';
  const PLAYLISTS_KEY = 'onmusic_playlists_v1';
  const RECENT_KEY = 'onmusic_recent_v1';
  const basePath = document.body.dataset.basePath || '';

  const audio = new Audio();
  audio.preload = 'metadata';

  let queue = [];
  let currentIndex = -1;
  let shuffle = false;
  let repeat = false;
  let lastVolume = 0.85;
  let queueOpen = false;
  audio.volume = lastVolume;

  const listeners = new Set();

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore quota errors
    }
  }

  function getFavorites() {
    return readStorage(FAVORITES_KEY, []);
  }

  function isFavorite(id) {
    return getFavorites().some((t) => t.id === id);
  }

  function toggleFavorite(trackObj) {
    if (!trackObj || !trackObj.id) return false;
    const favs = getFavorites();
    const idx = favs.findIndex((t) => t.id === trackObj.id);
    let added = false;
    if (idx >= 0) {
      favs.splice(idx, 1);
    } else {
      favs.unshift(trackObj);
      added = true;
    }
    writeStorage(FAVORITES_KEY, favs);
    notify();
    return added;
  }

  function getPlaylists() {
    return readStorage(PLAYLISTS_KEY, [
      { id: 'pl_default', name: 'Minha Vibe', tracks: [] }
    ]);
  }

  function savePlaylists(lists) {
    writeStorage(PLAYLISTS_KEY, lists);
    notify();
  }

  function createPlaylist(name) {
    const clean = (name || '').trim();
    if (!clean) return null;
    const lists = getPlaylists();
    const pl = { id: `pl_${Date.now()}`, name: clean, tracks: [] };
    lists.push(pl);
    savePlaylists(lists);
    return pl;
  }

  function addTrackToPlaylist(playlistId, trackObj) {
    if (!trackObj) return false;
    const lists = getPlaylists();
    const pl = lists.find((p) => p.id === playlistId);
    if (!pl) return false;
    if (!pl.tracks.some((t) => t.id === trackObj.id)) {
      pl.tracks.push(trackObj);
      savePlaylists(lists);
    }
    return true;
  }

  function removeTrackFromPlaylist(playlistId, trackId) {
    const lists = getPlaylists();
    const pl = lists.find((p) => p.id === playlistId);
    if (!pl) return;
    pl.tracks = pl.tracks.filter((t) => t.id !== trackId);
    savePlaylists(lists);
  }

  function deletePlaylist(playlistId) {
    const lists = getPlaylists().filter((p) => p.id !== playlistId);
    savePlaylists(lists);
  }

  function recordRecent(trackObj) {
    if (!trackObj) return;
    let recent = readStorage(RECENT_KEY, []).filter((t) => t.id !== trackObj.id);
    recent.unshift(trackObj);
    if (recent.length > 16) recent = recent.slice(0, 16);
    writeStorage(RECENT_KEY, recent);
  }

  function getRecent() {
    return readStorage(RECENT_KEY, []);
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  function getCurrentTrack() {
    return currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  }

  function notify() {
    const track = getCurrentTrack();
    const state = {
      track,
      isPlaying: !audio.paused && !!track,
      shuffle,
      repeat,
      queue,
      currentIndex
    };
    listeners.forEach((cb) => cb(state));
    updateBarUI(state);
    renderQueueDrawer();
  }

  function createPlayerBar() {
    if (document.getElementById('om-player-bar')) return;

    const drawer = document.createElement('div');
    drawer.id = 'om-queue-drawer';
    drawer.className = 'om-queue-drawer';
    drawer.innerHTML = `
      <div class="om-queue-header">
        <strong>Fila de Reprodução</strong>
        <button id="om-queue-close" type="button" class="om-icon-btn" aria-label="Fechar fila">&times;</button>
      </div>
      <div id="om-queue-list" class="om-queue-list"></div>
    `;
    document.body.appendChild(drawer);

    const bar = document.createElement('aside');
    bar.id = 'om-player-bar';
    bar.className = 'om-player-bar';
    bar.setAttribute('aria-label', 'Player de áudio');
    bar.innerHTML = `
      <div class="om-player-inner">
        <div class="om-player-track">
          <img id="om-bar-cover" src="${basePath}assets/img/brand/logo.webp" alt="Capa atual">
          <div class="om-player-meta">
            <div class="om-player-title-row">
              <strong id="om-bar-title">Escolha uma música</strong>
              <span id="om-bar-source" class="om-badge-genre d-none"></span>
            </div>
            <span id="om-bar-artist" class="om-player-artist">OnMusic Streaming Engine</span>
          </div>
          <button id="om-bar-fav" class="om-icon-btn" type="button" title="Favoritar" aria-label="Favoritar música">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
          </button>
        </div>

        <div class="om-player-controls">
          <div class="om-player-buttons">
            <button id="om-bar-shuffle" class="om-icon-btn" type="button" title="Aleatório" aria-label="Modo aleatório">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line>
                <polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line>
                <line x1="4" y1="4" x2="9" y2="9"></line>
              </svg>
            </button>
            <button id="om-bar-prev" class="om-icon-btn" type="button" title="Anterior" aria-label="Música anterior">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/>
              </svg>
            </button>
            <button id="om-bar-play" class="om-play-btn" type="button" title="Tocar / Pausar (Espaço)" aria-label="Tocar ou pausar">
              <svg id="om-bar-play-icon" viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                <path d="M8 5v14l11-7z"/>
              </svg>
            </button>
            <button id="om-bar-next" class="om-icon-btn" type="button" title="Próxima" aria-label="Próxima música">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/>
              </svg>
            </button>
            <button id="om-bar-repeat" class="om-icon-btn" type="button" title="Repetir" aria-label="Repetir música">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path>
                <polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path>
              </svg>
            </button>
          </div>
          <div class="om-progress-wrap">
            <span id="om-bar-current" class="om-time">0:00</span>
            <input id="om-bar-seek" class="om-range" type="range" min="0" max="100" value="0" aria-label="Progresso da música">
            <span id="om-bar-duration" class="om-time">0:00</span>
          </div>
        </div>

        <div class="om-player-volume">
          <button id="om-bar-queue-btn" class="om-icon-btn" type="button" title="Fila de reprodução" aria-label="Abrir fila">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="8" y1="6" x2="21" y2="6"></line>
              <line x1="8" y1="12" x2="21" y2="12"></line>
              <line x1="8" y1="18" x2="21" y2="18"></line>
              <line x1="3" y1="6" x2="3.01" y2="6"></line>
              <line x1="3" y1="12" x2="3.01" y2="12"></line>
              <line x1="3" y1="18" x2="3.01" y2="18"></line>
            </svg>
          </button>
          <button id="om-bar-mute" class="om-icon-btn" type="button" title="Silenciar (M)" aria-label="Silenciar áudio">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
            </svg>
          </button>
          <input id="om-bar-vol" class="om-range om-vol-range" type="range" min="0" max="1" step="0.01" value="0.85" aria-label="Volume">
        </div>
      </div>
    `;
    document.body.appendChild(bar);

    document.getElementById('om-bar-play').addEventListener('click', togglePlay);
    document.getElementById('om-bar-prev').addEventListener('click', playPrev);
    document.getElementById('om-bar-next').addEventListener('click', playNext);

    document.getElementById('om-bar-shuffle').addEventListener('click', () => {
      shuffle = !shuffle;
      notify();
    });

    document.getElementById('om-bar-repeat').addEventListener('click', () => {
      repeat = !repeat;
      notify();
    });

    document.getElementById('om-bar-fav').addEventListener('click', () => {
      const track = getCurrentTrack();
      if (track) toggleFavorite(track);
    });

    document.getElementById('om-bar-queue-btn').addEventListener('click', () => {
      queueOpen = !queueOpen;
      drawer.classList.toggle('is-open', queueOpen);
      document.getElementById('om-bar-queue-btn').classList.toggle('is-active', queueOpen);
    });

    document.getElementById('om-queue-close').addEventListener('click', () => {
      queueOpen = false;
      drawer.classList.remove('is-open');
      document.getElementById('om-bar-queue-btn').classList.remove('is-active');
    });

    const seek = document.getElementById('om-bar-seek');
    seek.addEventListener('input', () => {
      if (audio.duration) {
        audio.currentTime = (seek.value / 100) * audio.duration;
      }
    });

    const vol = document.getElementById('om-bar-vol');
    vol.addEventListener('input', () => {
      audio.volume = parseFloat(vol.value);
      audio.muted = audio.volume === 0;
      if (audio.volume > 0) lastVolume = audio.volume;
    });

    document.getElementById('om-bar-mute').addEventListener('click', toggleMute);

    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight' && audio.duration) {
        audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
      } else if (e.code === 'ArrowLeft' && audio.duration) {
        audio.currentTime = Math.max(0, audio.currentTime - 5);
      } else if (e.key === 'm' || e.key === 'M') {
        toggleMute();
      }
    });
  }

  function toggleMute() {
    const vol = document.getElementById('om-bar-vol');
    if (audio.muted || audio.volume === 0) {
      audio.muted = false;
      audio.volume = lastVolume || 0.85;
      if (vol) vol.value = audio.volume;
    } else {
      lastVolume = audio.volume;
      audio.muted = true;
      if (vol) vol.value = 0;
    }
  }

  function renderQueueDrawer() {
    const listEl = document.getElementById('om-queue-list');
    if (!listEl) return;

    if (queue.length === 0) {
      listEl.innerHTML = '<p class="text-secondary small p-3 mb-0">A fila está vazia. Dê play em qualquer faixa.</p>';
      return;
    }

    listEl.innerHTML = queue
      .map((t, idx) => {
        const active = idx === currentIndex;
        return `
          <div class="om-queue-item ${active ? 'is-active' : ''}" data-queue-idx="${idx}">
            <img src="${t.coverSmall || t.cover}" alt="">
            <div class="om-queue-meta">
              <strong>${t.title}</strong>
              <span>${t.artist}</span>
            </div>
            <span class="om-queue-tag">${t.isFullTrack ? 'FULL' : '30s'}</span>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('.om-queue-item').forEach((row) => {
      row.addEventListener('click', () => {
        const idx = parseInt(row.getAttribute('data-queue-idx'), 10);
        loadAndPlay(idx);
      });
    });
  }

  function updateBarUI({ track, isPlaying, shuffle: isShuffle, repeat: isRepeat }) {
    const bar = document.getElementById('om-player-bar');
    if (!bar) return;

    const cover = document.getElementById('om-bar-cover');
    const title = document.getElementById('om-bar-title');
    const artist = document.getElementById('om-bar-artist');
    const sourceBadge = document.getElementById('om-bar-source');
    const playIcon = document.getElementById('om-bar-play-icon');
    const favBtn = document.getElementById('om-bar-fav');
    const shuffleBtn = document.getElementById('om-bar-shuffle');
    const repeatBtn = document.getElementById('om-bar-repeat');

    if (track) {
      cover.src = track.coverSmall || track.cover;
      cover.alt = track.title;
      title.textContent = track.title;
      artist.textContent = `${track.artist} • ${track.album}`;
      sourceBadge.textContent = track.isFullTrack ? 'COMPLETA • AUDIUS' : 'PREVIEW 30s • DEEZER';
      sourceBadge.className = `om-badge-genre ${track.isFullTrack ? 'is-full' : ''}`;
      favBtn.classList.toggle('is-active', isFavorite(track.id));
    }

    playIcon.innerHTML = isPlaying
      ? '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>'
      : '<path d="M8 5v14l11-7z"/>';

    shuffleBtn.classList.toggle('is-active', isShuffle);
    repeatBtn.classList.toggle('is-active', isRepeat);
  }

  function loadAndPlay(index) {
    if (index < 0 || index >= queue.length) return;
    currentIndex = index;
    const track = queue[currentIndex];
    audio.src = track.audio;
    recordRecent(track);
    audio.play().catch(() => {});
    notify();
  }

  function playTrack(trackObj, customQueue) {
    if (Array.isArray(customQueue) && customQueue.length > 0) {
      queue = [...customQueue];
    } else if (!queue.some((t) => t.id === trackObj.id)) {
      queue.unshift(trackObj);
    }

    const idx = queue.findIndex((t) => t.id === trackObj.id);
    if (idx === -1) return;

    if (currentIndex === idx && audio.src) {
      togglePlay();
      return;
    }
    loadAndPlay(idx);
  }

  function addToQueue(trackObj) {
    if (!trackObj) return;
    if (!queue.some((t) => t.id === trackObj.id)) {
      queue.push(trackObj);
      notify();
    }
  }

  function togglePlay() {
    if (currentIndex === -1 && queue.length > 0) {
      loadAndPlay(0);
      return;
    }
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
    notify();
  }

  function playNext() {
    if (queue.length === 0) return;
    if (shuffle && queue.length > 1) {
      let nextIdx = currentIndex;
      while (nextIdx === currentIndex) {
        nextIdx = Math.floor(Math.random() * queue.length);
      }
      loadAndPlay(nextIdx);
    } else {
      loadAndPlay((currentIndex + 1) % queue.length);
    }
  }

  function playPrev() {
    if (queue.length === 0) return;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const prevIdx = currentIndex <= 0 ? queue.length - 1 : currentIndex - 1;
    loadAndPlay(prevIdx);
  }

  audio.addEventListener('timeupdate', () => {
    const current = document.getElementById('om-bar-current');
    const duration = document.getElementById('om-bar-duration');
    const seek = document.getElementById('om-bar-seek');
    if (current) current.textContent = formatTime(audio.currentTime);
    if (duration) duration.textContent = formatTime(audio.duration);
    if (seek && audio.duration) {
      seek.value = ((audio.currentTime / audio.duration) * 100).toFixed(2);
    }
  });

  audio.addEventListener('ended', () => {
    if (repeat) {
      audio.currentTime = 0;
      audio.play().catch(() => {});
    } else {
      playNext();
    }
  });

  audio.addEventListener('play', notify);
  audio.addEventListener('pause', notify);

  document.addEventListener('DOMContentLoaded', () => {
    createPlayerBar();
    notify();
  });

  window.OnMusicPlayer = {
    playTrack,
    addToQueue,
    togglePlay,
    playNext,
    playPrev,
    toggleFavorite,
    isFavorite,
    getFavorites,
    getPlaylists,
    createPlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    deletePlaylist,
    getRecent,
    formatTime,
    isPlaying: (id) => {
      const track = getCurrentTrack();
      return !!track && track.id === id && !audio.paused;
    },
    isCurrent: (id) => {
      const track = getCurrentTrack();
      return !!track && track.id === id;
    },
    onStateChange: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }
  };
})();
