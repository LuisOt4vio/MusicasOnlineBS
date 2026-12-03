(function () {
  const pageGenre = document.body.dataset.pageGenre || 'all';
  const basePath = document.body.dataset.basePath || '';

  const state = {
    sourceMode: 'deezer', // 'deezer' | 'audius'
    genre: pageGenre,
    search: '',
    artist: 'all',
    sort: 'popular',
    tracks: [],
    chartArtists: [],
    chartAlbums: [],
    loading: false,
    error: null,
    selectedTrackForPlaylist: null
  };

  let searchTimer = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDuration(sec) {
    if (!sec) return '0:30';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  function findTrackById(id) {
    const inState = state.tracks.find((t) => t.id === id);
    if (inState) return inState;
    const inFavs = window.OnMusicPlayer.getFavorites().find((t) => t.id === id);
    if (inFavs) return inFavs;
    const inRecent = window.OnMusicPlayer.getRecent().find((t) => t.id === id);
    if (inRecent) return inRecent;
    for (const pl of window.OnMusicPlayer.getPlaylists()) {
      const found = pl.tracks.find((t) => t.id === id);
      if (found) return found;
    }
    return null;
  }

  function renderSkeletons(count = 8) {
    const grid = document.getElementById('catalog-grid');
    if (!grid) return;
    grid.innerHTML = Array.from({ length: count })
      .map(() => '<div class="col"><div class="om-skeleton-card"></div></div>')
      .join('');
  }

  function getDisplayedTracks() {
    let list = [];
    if (state.genre === 'favorites') {
      list = window.OnMusicPlayer.getFavorites();
    } else if (state.genre === 'recent') {
      list = window.OnMusicPlayer.getRecent();
    } else {
      list = [...state.tracks];
    }

    if (state.artist !== 'all') {
      list = list.filter((t) => t.artist === state.artist);
    }

    const q = state.search.trim().toLowerCase();
    if (q && (state.genre === 'favorites' || state.genre === 'recent')) {
      list = list.filter((t) => `${t.title} ${t.artist} ${t.album} ${t.genre}`.toLowerCase().includes(q));
    }

    if (state.sort === 'az') {
      list.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
    } else if (state.sort === 'duration') {
      list.sort((a, b) => (b.duration || 0) - (a.duration || 0));
    } else {
      list.sort((a, b) => (b.rank || 0) - (a.rank || 0));
    }

    return list;
  }

  function renderTrackCard(track) {
    const isPlaying = window.OnMusicPlayer.isPlaying(track.id);
    const isCurrent = window.OnMusicPlayer.isCurrent(track.id);
    const isFav = window.OnMusicPlayer.isFavorite(track.id);
    const artistAttr = track.artistId ? `data-artist-id="${track.artistId}"` : '';
    const albumAttr = track.albumId ? `data-album-id="${track.albumId}"` : '';

    return `
      <div class="col">
        <article class="om-track-card ${isCurrent ? 'is-current' : ''} ${isPlaying ? 'is-playing' : ''}" data-track-id="${escapeHtml(track.id)}">
          <div class="om-track-cover-wrap">
            <img src="${escapeHtml(track.cover)}" alt="${escapeHtml(track.title)}" class="om-track-cover" loading="lazy" decoding="async">
            <span class="om-track-genre-tag">${escapeHtml(track.genre)}</span>
            <span class="om-source-pill ${track.isFullTrack ? 'is-full' : ''}">${track.isFullTrack ? 'COMPLETA' : '30s PREVIEW'}</span>
            <button type="button" class="om-track-play-fab" data-play-id="${escapeHtml(track.id)}" aria-label="Tocar ${escapeHtml(track.title)}">
              ${isPlaying
                ? '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>'
                : '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'
              }
            </button>
            <div class="om-eq" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
          </div>
          <div class="om-track-body">
            <div class="om-track-top">
              <h3 class="om-track-title" title="${escapeHtml(track.title)}">${escapeHtml(track.title)}</h3>
              <div class="om-card-actions">
                <button type="button" class="om-icon-btn" data-add-playlist-id="${escapeHtml(track.id)}" title="Adicionar à playlist" aria-label="Adicionar à playlist">
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="12" y1="5" x2="12" y2="19"></line>
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                  </svg>
                </button>
                <button type="button" class="om-fav-btn ${isFav ? 'is-active' : ''}" data-fav-id="${escapeHtml(track.id)}" title="Favoritar" aria-label="Favoritar ${escapeHtml(track.title)}">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
                  </svg>
                </button>
              </div>
            </div>
            <p class="om-track-artist">
              ${track.artistId
                ? `<button type="button" class="om-link-btn" ${artistAttr}>${escapeHtml(track.artist)}</button>`
                : escapeHtml(track.artist)
              }
            </p>
            <div class="om-track-footer">
              <span class="text-truncate" style="max-width: 72%;">
                ${track.albumId
                  ? `<button type="button" class="om-link-btn text-secondary" ${albumAttr}>${escapeHtml(track.album)}</button>`
                  : escapeHtml(track.album)
                }
              </span>
              <span>${formatDuration(track.duration)}</span>
            </div>
          </div>
        </article>
      </div>
    `;
  }

  function renderCatalog() {
    const grid = document.getElementById('catalog-grid');
    const countEl = document.getElementById('results-count');
    if (!grid) return;

    if (state.loading) {
      renderSkeletons(8);
      if (countEl) countEl.textContent = 'Buscando na API...';
      return;
    }

    if (state.error) {
      grid.innerHTML = `
        <div class="col-12">
          <div class="om-empty-state">
            <h4>Não foi possível carregar as músicas</h4>
            <p>${escapeHtml(state.error)}</p>
            <button type="button" id="om-retry-btn" class="btn btn-warning fw-bold px-4 rounded-pill">Tentar Novamente</button>
          </div>
        </div>
      `;
      document.getElementById('om-retry-btn')?.addEventListener('click', loadCatalog);
      return;
    }

    const tracks = getDisplayedTracks();
    if (countEl) {
      countEl.textContent = `${tracks.length} ${tracks.length === 1 ? 'faixa carregada' : 'faixas carregadas'}`;
    }

    if (tracks.length === 0) {
      grid.innerHTML = `
        <div class="col-12">
          <div class="om-empty-state">
            <h4>Nenhuma faixa encontrada</h4>
            <p>Busque outro artista, gênero ou limpe os filtros atuais.</p>
            <button type="button" id="om-reset-filters" class="btn btn-warning fw-bold px-4 rounded-pill">Voltar ao Em Alta</button>
          </div>
        </div>
      `;
      document.getElementById('om-reset-filters')?.addEventListener('click', resetFilters);
      return;
    }

    grid.innerHTML = tracks.map(renderTrackCard).join('');
  }

  function populateArtistFilter() {
    const select = document.getElementById('artist-filter');
    if (!select) return;
    const artists = [...new Set(state.tracks.map((t) => t.artist))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    select.innerHTML = '<option value="all">Todos os Artistas da Lista</option>' +
      artists.map((a) => `<option value="${escapeHtml(a)}">${escapeHtml(a)}</option>`).join('');
    select.value = artists.includes(state.artist) ? state.artist : 'all';
    if (select.value === 'all') state.artist = 'all';
  }

  function renderGenrePills() {
    const wrap = document.getElementById('genre-pills');
    if (!wrap) return;

    const favCount = window.OnMusicPlayer.getFavorites().length;
    const recentCount = window.OnMusicPlayer.getRecent().length;

    const pills = state.sourceMode === 'audius'
      ? [
          { slug: 'all', label: 'Trending Completo' },
          { slug: 'Electronic', label: 'Electronic' },
          { slug: 'Hip-Hop/Rap', label: 'Hip-Hop / Rap' },
          { slug: 'Pop', label: 'Pop' },
          { slug: 'Rock', label: 'Rock' },
          { slug: 'Lo-Fi', label: 'Lo-Fi' },
          { slug: 'favorites', label: `Favoritas (${favCount})` },
          { slug: 'recent', label: `Recentes (${recentCount})` }
        ]
      : [
          { slug: 'all', label: 'Top Brasil & Global' },
          { slug: 'funk', label: 'Funk' },
          { slug: 'pagode', label: 'Pagode' },
          { slug: 'pop', label: 'Pop' },
          { slug: 'rap', label: 'Rap / Trap' },
          { slug: 'rock', label: 'Rock' },
          { slug: 'sertanejo', label: 'Sertanejo' },
          { slug: 'eletronica', label: 'Eletrônica' },
          { slug: 'favorites', label: `Favoritas (${favCount})` },
          { slug: 'recent', label: `Recentes (${recentCount})` }
        ];

    wrap.innerHTML = pills
      .map(
        (g) => `
        <button type="button" class="om-pill ${state.genre === g.slug ? 'is-active' : ''}" data-genre="${escapeHtml(g.slug)}">
          <span>${escapeHtml(g.label)}</span>
        </button>`
      )
      .join('');
  }

  function renderCarousel(tracks) {
    const inner = document.getElementById('hero-carousel-inner');
    if (!inner || !tracks || tracks.length === 0) return;

    const featured = tracks.slice(0, 6);
    inner.innerHTML = featured
      .map(
        (t, idx) => `
        <div class="carousel-item ${idx === 0 ? 'active' : ''}">
          <img src="${escapeHtml(t.cover)}" alt="${escapeHtml(t.title)}">
          <div class="om-carousel-caption">
            <div class="min-w-0">
              <h3 class="text-truncate">${escapeHtml(t.title)}</h3>
              <p class="text-truncate">${escapeHtml(t.artist)} • ${escapeHtml(t.album)}</p>
            </div>
            <button type="button" class="btn btn-warning btn-sm fw-bold rounded-pill px-3 flex-shrink-0" data-play-id="${escapeHtml(t.id)}">
              Ouvir Agora
            </button>
          </div>
        </div>`
      )
      .join('');
  }

  function renderArtistsAndAlbums() {
    const artistsGrid = document.getElementById('artists-grid');
    if (artistsGrid && state.chartArtists.length > 0) {
      artistsGrid.innerHTML = state.chartArtists
        .slice(0, 8)
        .map(
          (a) => `
          <div class="col">
            <button type="button" class="om-mini-card" data-artist-id="${a.id}">
              <img src="${escapeHtml(a.picture_medium || a.picture)}" alt="${escapeHtml(a.name)}" loading="lazy" decoding="async">
              <div class="min-w-0">
                <strong class="text-truncate">${escapeHtml(a.name)}</strong>
                <span>Ver Top Faixas & Álbuns</span>
              </div>
            </button>
          </div>`
        )
        .join('');
    }

    const albumsGrid = document.getElementById('albums-grid');
    if (albumsGrid && state.chartAlbums.length > 0) {
      albumsGrid.innerHTML = state.chartAlbums
        .slice(0, 8)
        .map(
          (al) => `
          <div class="col">
            <button type="button" class="om-mini-card" data-album-id="${al.id}">
              <img src="${escapeHtml(al.cover_medium || al.cover)}" alt="${escapeHtml(al.title)}" loading="lazy" decoding="async">
              <div class="min-w-0">
                <strong class="text-truncate">${escapeHtml(al.title)}</strong>
                <span class="text-truncate">${escapeHtml(al.artist?.name || 'Álbum')}</span>
              </div>
            </button>
          </div>`
        )
        .join('');
    }
  }

  function renderPlaylistsSection() {
    const grid = document.getElementById('playlists-grid');
    if (!grid) return;

    const lists = window.OnMusicPlayer.getPlaylists();
    grid.innerHTML = lists
      .map(
        (pl) => `
        <div class="col">
          <div class="om-playlist-card">
            <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
              <div>
                <h4 class="h6 fw-bold mb-1 text-white">${escapeHtml(pl.name)}</h4>
                <span class="small text-secondary">${pl.tracks.length} ${pl.tracks.length === 1 ? 'faixa' : 'faixas'}</span>
              </div>
              ${pl.id !== 'pl_default'
                ? `<button type="button" class="btn btn-sm btn-outline-danger py-0 px-2" data-del-playlist="${escapeHtml(pl.id)}" title="Excluir playlist">&times;</button>`
                : ''
              }
            </div>
            <div class="d-flex gap-2 mt-3">
              <button type="button" class="btn btn-warning btn-sm fw-bold rounded-pill px-3" data-play-playlist="${escapeHtml(pl.id)}" ${pl.tracks.length === 0 ? 'disabled' : ''}>
                Tocar
              </button>
              <button type="button" class="btn btn-outline-light btn-sm rounded-pill px-3" data-open-playlist="${escapeHtml(pl.id)}">
                Ver Faixas
              </button>
            </div>
          </div>
        </div>`
      )
      .join('');
  }

  async function loadCatalog() {
    state.loading = true;
    state.error = null;
    renderCatalog();

    try {
      if (state.genre === 'favorites' || state.genre === 'recent') {
        state.loading = false;
        renderGenrePills();
        renderCatalog();
        return;
      }

      if (state.sourceMode === 'audius') {
        if (state.search.trim()) {
          state.tracks = await window.OnMusicAPI.searchAudius(state.search.trim(), 24);
        } else {
          const g = state.genre === 'all' ? '' : state.genre;
          state.tracks = await window.OnMusicAPI.getAudiusTrending(g, 24);
        }
      } else {
        if (state.search.trim()) {
          const prefix = pageGenre !== 'all' ? `${pageGenre} ` : '';
          state.tracks = await window.OnMusicAPI.searchDeezer(`${prefix}${state.search.trim()}`, 24, 'Busca');
        } else if (state.genre === 'all') {
          const chart = await window.OnMusicAPI.getDeezerChart();
          state.tracks = chart.tracks;
          state.chartArtists = chart.artists;
          state.chartAlbums = chart.albums;
          renderCarousel(chart.tracks);
          renderArtistsAndAlbums();
        } else {
          state.tracks = await window.OnMusicAPI.getGenreTracks(state.genre, 24);
        }
      }

      populateArtistFilter();
    } catch (err) {
      state.error = `Verifique sua conexão com a internet (${err.message}).`;
    } finally {
      state.loading = false;
      renderGenrePills();
      renderCatalog();
    }
  }

  function resetFilters() {
    state.search = '';
    state.genre = pageGenre;
    state.artist = 'all';
    state.sort = 'popular';
    const searchEl = document.getElementById('search-input');
    const artistEl = document.getElementById('artist-filter');
    const sortEl = document.getElementById('sort-select');
    if (searchEl) searchEl.value = '';
    if (artistEl) artistEl.value = 'all';
    if (sortEl) sortEl.value = 'popular';
    loadCatalog();
  }

  function ensureModals() {
    if (document.getElementById('omDetailModal')) return;
    const container = document.createElement('div');
    container.innerHTML = `
      <div class="modal fade om-modal" id="omDetailModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-scrollable modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title fw-bold" id="omDetailModalTitle">Detalhes</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
            </div>
            <div class="modal-body" id="omDetailModalBody"></div>
          </div>
        </div>
      </div>

      <div class="modal fade om-modal" id="omPlaylistModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title fw-bold">Salvar na Playlist</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button>
            </div>
            <div class="modal-body" id="omPlaylistModalBody"></div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(container);
  }

  async function openArtistModal(artistId) {
    ensureModals();
    const modalEl = document.getElementById('omDetailModal');
    const titleEl = document.getElementById('omDetailModalTitle');
    const bodyEl = document.getElementById('omDetailModalBody');
    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

    titleEl.textContent = 'Carregando artista...';
    bodyEl.innerHTML = '<div class="text-center py-4 text-secondary">Buscando discografia na Deezer API...</div>';
    modal.show();

    try {
      const { artist, tracks, albums } = await window.OnMusicAPI.getArtistDetails(artistId);
      titleEl.textContent = artist.name;

      // Save tracks temporarily so play click works seamlessly
      window.__omModalQueue = tracks;

      bodyEl.innerHTML = `
        <div class="d-flex flex-wrap align-items-center gap-3 mb-4">
          <img src="${escapeHtml(artist.picture_medium)}" alt="${escapeHtml(artist.name)}" class="rounded-circle border border-warning" style="width:84px;height:84px;object-fit:cover;">
          <div>
            <h4 class="mb-1 fw-bold">${escapeHtml(artist.name)}</h4>
            <p class="mb-2 text-secondary small">${(artist.nb_fan || 0).toLocaleString('pt-BR')} fãs • ${artist.nb_album || 0} álbuns</p>
            ${tracks.length > 0 ? `<button type="button" class="btn btn-warning btn-sm fw-bold rounded-pill px-3" data-modal-play-idx="0">Tocar Top Faixas</button>` : ''}
          </div>
        </div>
        <h6 class="fw-bold text-warning mb-2">Músicas Populares</h6>
        <div class="d-flex flex-column gap-1 mb-4">
          ${tracks
            .map(
              (t, idx) => `
              <div class="om-modal-track-row">
                <span class="text-secondary small" style="width:22px;">${idx + 1}</span>
                <img src="${escapeHtml(t.coverSmall)}" alt="">
                <div class="min-w-0 flex-grow-1">
                  <div class="fw-semibold text-truncate">${escapeHtml(t.title)}</div>
                  <div class="small text-secondary text-truncate">${escapeHtml(t.album)}</div>
                </div>
                <button type="button" class="btn btn-sm btn-warning fw-bold rounded-pill px-3" data-modal-play-idx="${idx}">Play</button>
              </div>`
            )
            .join('')}
        </div>
        ${albums.length > 0
          ? `<h6 class="fw-bold text-warning mb-2">Álbuns</h6>
             <div class="row row-cols-2 row-cols-sm-4 g-2">
               ${albums
                 .map(
                   (al) => `
                   <div class="col">
                     <button type="button" class="om-mini-card p-2 flex-column text-center" data-album-id="${al.id}">
                       <img src="${escapeHtml(al.cover_medium)}" alt="" style="width:100%;height:96px;">
                       <strong class="text-truncate w-100 small mt-1">${escapeHtml(al.title)}</strong>
                     </button>
                   </div>`
                 )
                 .join('')}
             </div>`
          : ''
        }
      `;
    } catch (err) {
      bodyEl.innerHTML = `<p class="text-danger">Erro ao carregar artista: ${escapeHtml(err.message)}</p>`;
    }
  }

  async function openAlbumModal(albumId) {
    ensureModals();
    const modalEl = document.getElementById('omDetailModal');
    const titleEl = document.getElementById('omDetailModalTitle');
    const bodyEl = document.getElementById('omDetailModalBody');
    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

    titleEl.textContent = 'Carregando álbum...';
    bodyEl.innerHTML = '<div class="text-center py-4 text-secondary">Buscando faixas do álbum na Deezer API...</div>';
    modal.show();

    try {
      const { album, tracks } = await window.OnMusicAPI.getAlbumDetails(albumId);
      titleEl.textContent = album.title;
      window.__omModalQueue = tracks;

      bodyEl.innerHTML = `
        <div class="d-flex flex-wrap align-items-center gap-3 mb-4">
          <img src="${escapeHtml(album.cover_medium)}" alt="${escapeHtml(album.title)}" class="rounded-3 border border-warning" style="width:96px;height:96px;object-fit:cover;">
          <div>
            <h4 class="mb-1 fw-bold">${escapeHtml(album.title)}</h4>
            <p class="mb-2 text-secondary small">${escapeHtml(album.artist?.name || '')} • ${album.release_date || ''} • ${tracks.length} faixas</p>
            ${tracks.length > 0 ? `<button type="button" class="btn btn-warning btn-sm fw-bold rounded-pill px-3" data-modal-play-idx="0">Tocar Álbum</button>` : ''}
          </div>
        </div>
        <div class="d-flex flex-column gap-1">
          ${tracks
            .map(
              (t, idx) => `
              <div class="om-modal-track-row">
                <span class="text-secondary small" style="width:22px;">${idx + 1}</span>
                <div class="min-w-0 flex-grow-1">
                  <div class="fw-semibold text-truncate">${escapeHtml(t.title)}</div>
                  <div class="small text-secondary text-truncate">${escapeHtml(t.artist)}</div>
                </div>
                <button type="button" class="btn btn-sm btn-warning fw-bold rounded-pill px-3" data-modal-play-idx="${idx}">Play</button>
              </div>`
            )
            .join('')}
        </div>
      `;
    } catch (err) {
      bodyEl.innerHTML = `<p class="text-danger">Erro ao carregar álbum: ${escapeHtml(err.message)}</p>`;
    }
  }

  function openAddPlaylistModal(trackObj) {
    ensureModals();
    state.selectedTrackForPlaylist = trackObj;
    const modalEl = document.getElementById('omPlaylistModal');
    const bodyEl = document.getElementById('omPlaylistModalBody');
    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

    function renderModalBody() {
      const lists = window.OnMusicPlayer.getPlaylists();
      bodyEl.innerHTML = `
        <p class="small text-secondary mb-3">Música: <strong class="text-white">${escapeHtml(trackObj.title)}</strong> — ${escapeHtml(trackObj.artist)}</p>
        <div class="d-flex flex-column gap-2 mb-3">
          ${lists
            .map((pl) => {
              const hasTrack = pl.tracks.some((t) => t.id === trackObj.id);
              return `
                <button type="button" class="btn ${hasTrack ? 'btn-success' : 'btn-outline-warning'} text-start d-flex justify-content-between align-items-center" data-pick-pl="${escapeHtml(pl.id)}">
                  <span>${escapeHtml(pl.name)}</span>
                  <span class="small">${hasTrack ? 'Adicionada' : `${pl.tracks.length} faixas`}</span>
                </button>`;
            })
            .join('')}
        </div>
        <div class="input-group">
          <input id="om-new-pl-name" type="text" class="form-control om-input" placeholder="Nova playlist...">
          <button id="om-create-pl-btn" type="button" class="btn btn-warning fw-bold">Criar</button>
        </div>
      `;

      bodyEl.querySelectorAll('[data-pick-pl]').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.OnMusicPlayer.addTrackToPlaylist(btn.getAttribute('data-pick-pl'), trackObj);
          renderPlaylistsSection();
          modal.hide();
        });
      });

      bodyEl.querySelector('#om-create-pl-btn')?.addEventListener('click', () => {
        const input = bodyEl.querySelector('#om-new-pl-name');
        const created = window.OnMusicPlayer.createPlaylist(input?.value);
        if (created) {
          window.OnMusicPlayer.addTrackToPlaylist(created.id, trackObj);
          renderPlaylistsSection();
          renderModalBody();
        }
      });
    }

    renderModalBody();
    modal.show();
  }

  function openViewPlaylistModal(playlistId) {
    ensureModals();
    const pl = window.OnMusicPlayer.getPlaylists().find((p) => p.id === playlistId);
    if (!pl) return;

    const modalEl = document.getElementById('omDetailModal');
    const titleEl = document.getElementById('omDetailModalTitle');
    const bodyEl = document.getElementById('omDetailModalBody');
    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

    titleEl.textContent = `Playlist: ${pl.name}`;
    window.__omModalQueue = pl.tracks;

    if (pl.tracks.length === 0) {
      bodyEl.innerHTML = '<p class="text-secondary mb-0">Esta playlist ainda não tem faixas. Clique no botão "+" em qualquer música para adicionar.</p>';
    } else {
      bodyEl.innerHTML = `
        <div class="mb-3">
          <button type="button" class="btn btn-warning btn-sm fw-bold rounded-pill px-3" data-modal-play-idx="0">Tocar Playlist (${pl.tracks.length})</button>
        </div>
        <div class="d-flex flex-column gap-1">
          ${pl.tracks
            .map(
              (t, idx) => `
              <div class="om-modal-track-row">
                <img src="${escapeHtml(t.coverSmall || t.cover)}" alt="">
                <div class="min-w-0 flex-grow-1">
                  <div class="fw-semibold text-truncate">${escapeHtml(t.title)}</div>
                  <div class="small text-secondary text-truncate">${escapeHtml(t.artist)}</div>
                </div>
                <button type="button" class="btn btn-sm btn-warning fw-bold rounded-pill px-3" data-modal-play-idx="${idx}">Play</button>
                <button type="button" class="btn btn-sm btn-outline-danger rounded-pill px-2" data-remove-pl="${escapeHtml(pl.id)}" data-remove-tid="${escapeHtml(t.id)}">&times;</button>
              </div>`
            )
            .join('')}
        </div>
      `;
    }
    modal.show();
  }

  function syncCardStates() {
    const cards = document.querySelectorAll('.om-track-card[data-track-id]');
    cards.forEach((card) => {
      const id = card.getAttribute('data-track-id');
      const isPlaying = window.OnMusicPlayer.isPlaying(id);
      const isCurrent = window.OnMusicPlayer.isCurrent(id);
      const isFav = window.OnMusicPlayer.isFavorite(id);

      card.classList.toggle('is-current', isCurrent);
      card.classList.toggle('is-playing', isPlaying);

      const playBtn = card.querySelector('.om-track-play-fab');
      if (playBtn) {
        playBtn.innerHTML = isPlaying
          ? '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>'
          : '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
      }

      const favBtn = card.querySelector('.om-fav-btn');
      if (favBtn) {
        favBtn.classList.toggle('is-active', isFav);
        const svg = favBtn.querySelector('svg');
        if (svg) svg.setAttribute('fill', isFav ? 'currentColor' : 'none');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderGenrePills();
    renderPlaylistsSection();
    loadCatalog();

    document.querySelectorAll('[data-source-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-source-mode');
        if (state.sourceMode === mode) return;
        state.sourceMode = mode;
        state.genre = 'all';
        state.artist = 'all';
        document.querySelectorAll('[data-source-mode]').forEach((b) =>
          b.classList.toggle('is-active', b.getAttribute('data-source-mode') === mode)
        );
        loadCatalog();
      });
    });

    const searchInput = document.getElementById('search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.search = e.target.value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          if (state.genre === 'favorites' || state.genre === 'recent') {
            renderCatalog();
          } else {
            loadCatalog();
          }
        }, 380);
      });
    }

    const artistFilter = document.getElementById('artist-filter');
    if (artistFilter) {
      artistFilter.addEventListener('change', (e) => {
        state.artist = e.target.value;
        renderCatalog();
      });
    }

    const sortSelect = document.getElementById('sort-select');
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        state.sort = e.target.value;
        renderCatalog();
      });
    }

    document.getElementById('hero-play-mix')?.addEventListener('click', () => {
      const list = getDisplayedTracks();
      if (list.length > 0) window.OnMusicPlayer.playTrack(list[0], list);
    });

    document.getElementById('om-new-playlist-home-btn')?.addEventListener('click', () => {
      const input = document.getElementById('om-new-playlist-home-input');
      if (input && input.value.trim()) {
        window.OnMusicPlayer.createPlaylist(input.value);
        input.value = '';
        renderPlaylistsSection();
      }
    });

    document.body.addEventListener('click', (e) => {
      const playBtn = e.target.closest('[data-play-id]');
      if (playBtn) {
        const id = playBtn.getAttribute('data-play-id');
        const track = findTrackById(id);
        if (track) {
          const list = getDisplayedTracks();
          window.OnMusicPlayer.playTrack(track, list.length > 0 ? list : [track]);
        }
        return;
      }

      const modalPlayBtn = e.target.closest('[data-modal-play-idx]');
      if (modalPlayBtn && Array.isArray(window.__omModalQueue)) {
        const idx = parseInt(modalPlayBtn.getAttribute('data-modal-play-idx'), 10);
        const track = window.__omModalQueue[idx];
        if (track) window.OnMusicPlayer.playTrack(track, window.__omModalQueue);
        return;
      }

      const favBtn = e.target.closest('[data-fav-id]');
      if (favBtn) {
        const id = favBtn.getAttribute('data-fav-id');
        const track = findTrackById(id);
        if (track) {
          window.OnMusicPlayer.toggleFavorite(track);
          renderGenrePills();
          if (state.genre === 'favorites') renderCatalog();
          else syncCardStates();
        }
        return;
      }

      const addPlBtn = e.target.closest('[data-add-playlist-id]');
      if (addPlBtn) {
        const track = findTrackById(addPlBtn.getAttribute('data-add-playlist-id'));
        if (track) openAddPlaylistModal(track);
        return;
      }

      const genreBtn = e.target.closest('[data-genre]');
      if (genreBtn) {
        state.genre = genreBtn.getAttribute('data-genre');
        state.artist = 'all';
        loadCatalog();
        return;
      }

      const artistBtn = e.target.closest('[data-artist-id]');
      if (artistBtn) {
        openArtistModal(artistBtn.getAttribute('data-artist-id'));
        return;
      }

      const albumBtn = e.target.closest('[data-album-id]');
      if (albumBtn) {
        openAlbumModal(albumBtn.getAttribute('data-album-id'));
        return;
      }

      const playPlBtn = e.target.closest('[data-play-playlist]');
      if (playPlBtn) {
        const pl = window.OnMusicPlayer.getPlaylists().find((p) => p.id === playPlBtn.getAttribute('data-play-playlist'));
        if (pl && pl.tracks.length > 0) window.OnMusicPlayer.playTrack(pl.tracks[0], pl.tracks);
        return;
      }

      const openPlBtn = e.target.closest('[data-open-playlist]');
      if (openPlBtn) {
        openViewPlaylistModal(openPlBtn.getAttribute('data-open-playlist'));
        return;
      }

      const delPlBtn = e.target.closest('[data-del-playlist]');
      if (delPlBtn) {
        window.OnMusicPlayer.deletePlaylist(delPlBtn.getAttribute('data-del-playlist'));
        renderPlaylistsSection();
        return;
      }

      const remTrackBtn = e.target.closest('[data-remove-pl]');
      if (remTrackBtn) {
        const pid = remTrackBtn.getAttribute('data-remove-pl');
        const tid = remTrackBtn.getAttribute('data-remove-tid');
        window.OnMusicPlayer.removeTrackFromPlaylist(pid, tid);
        renderPlaylistsSection();
        openViewPlaylistModal(pid);
      }
    });

    window.OnMusicPlayer.onStateChange(() => {
      renderGenrePills();
      renderPlaylistsSection();
      if (state.genre === 'favorites') {
        renderCatalog();
      } else {
        syncCardStates();
      }
    });
  });
})();
