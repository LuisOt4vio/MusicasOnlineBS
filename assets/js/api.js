(function () {
  const clientCache = new Map();
  let jsonpSeq = 0;
  let proxyAvailable = null;

  function fetchJsonp(url) {
    return new Promise((resolve, reject) => {
      const cbName = `__om_jsonp_${++jsonpSeq}_${Date.now()}`;
      const script = document.createElement('script');
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('JSONP timeout'));
      }, 10000);

      function cleanup() {
        clearTimeout(timer);
        delete window[cbName];
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      window[cbName] = (data) => {
        cleanup();
        resolve(data);
      };

      const sep = url.includes('?') ? '&' : '?';
      script.src = `${url}${sep}output=jsonp&callback=${cbName}`;
      script.onerror = () => {
        cleanup();
        reject(new Error('JSONP request failed'));
      };
      document.head.appendChild(script);
    });
  }

  async function requestDeezer(endpoint) {
    const cacheKey = `dz:${endpoint}`;
    if (clientCache.has(cacheKey)) return clientCache.get(cacheKey);

    let data;
    if (proxyAvailable !== false && location.protocol.startsWith('http')) {
      try {
        const res = await fetch(`/api/deezer${endpoint}`);
        if (res.ok) {
          proxyAvailable = true;
          data = await res.json();
        } else if (res.status === 404) {
          proxyAvailable = false;
        }
      } catch {
        proxyAvailable = false;
      }
    }

    if (!data) {
      data = await fetchJsonp(`https://api.deezer.com${endpoint}`);
    }

    if (data && !data.error) {
      clientCache.set(cacheKey, data);
    }
    return data;
  }

  async function requestAudius(endpoint) {
    const cacheKey = `au:${endpoint}`;
    if (clientCache.has(cacheKey)) return clientCache.get(cacheKey);

    let data;
    if (proxyAvailable !== false && location.protocol.startsWith('http')) {
      try {
        const res = await fetch(`/api/audius${endpoint}`);
        if (res.ok) {
          proxyAvailable = true;
          data = await res.json();
        } else if (res.status === 404) {
          proxyAvailable = false;
        }
      } catch {
        proxyAvailable = false;
      }
    }

    if (!data) {
      const sep = endpoint.includes('?') ? '&' : '?';
      const res = await fetch(`https://api.audius.co/v1${endpoint}${sep}app_name=OnMusic`);
      if (!res.ok) throw new Error(`Audius HTTP ${res.status}`);
      data = await res.json();
    }

    clientCache.set(cacheKey, data);
    return data;
  }

  function normalizeDeezerTrack(t, fallbackGenre = 'Catálogo') {
    if (!t || !t.preview) return null;
    const basePath = document.body.dataset.basePath || '';
    const fallbackCover = `${basePath}assets/img/brand/logo.webp`;
    return {
      id: `dz_${t.id}`,
      rawId: t.id,
      source: 'deezer',
      isFullTrack: false,
      title: t.title || t.title_short || 'Sem título',
      artist: t.artist?.name || 'Artista desconhecido',
      artistId: t.artist?.id || null,
      artistPicture: t.artist?.picture_medium || fallbackCover,
      album: t.album?.title || 'Single',
      albumId: t.album?.id || null,
      genre: fallbackGenre,
      duration: t.duration || 30,
      cover: t.album?.cover_big || t.album?.cover_medium || fallbackCover,
      coverSmall: t.album?.cover_medium || t.album?.cover_small || fallbackCover,
      audio: t.preview,
      rank: t.rank || 0,
      explicit: Boolean(t.explicit_lyrics),
      externalUrl: t.link || 'https://www.deezer.com'
    };
  }

  function normalizeAudiusTrack(t) {
    if (!t || !t.id) return null;
    const basePath = document.body.dataset.basePath || '';
    const fallbackCover = `${basePath}assets/img/brand/logo.webp`;
    return {
      id: `au_${t.id}`,
      rawId: t.id,
      source: 'audius',
      isFullTrack: true,
      title: t.title || 'Sem título',
      artist: t.user?.name || t.user?.handle || 'Artista Indie',
      artistId: null,
      artistPicture: t.user?.profile_picture?.['480x480'] || t.user?.profile_picture?.['150x150'] || fallbackCover,
      album: t.mood ? `Mood: ${t.mood}` : 'Audius Stream',
      albumId: null,
      genre: t.genre || 'Independente',
      duration: t.duration || 180,
      cover: t.artwork?.['480x480'] || t.artwork?.['1000x1000'] || t.artwork?.['150x150'] || fallbackCover,
      coverSmall: t.artwork?.['150x150'] || t.artwork?.['480x480'] || fallbackCover,
      audio: `https://api.audius.co/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=OnMusic`,
      rank: t.play_count || 0,
      explicit: false,
      externalUrl: t.permalink ? `https://audius.co${t.permalink}` : 'https://audius.co'
    };
  }

  const GENRE_QUERIES = {
    all: 'top brasil hits',
    funk: 'funk brasil mc hariel',
    pagode: 'pagode turma do pagode',
    pop: 'pop hits bruno mars the weeknd',
    rap: 'rap hip hop eminem 50 cent',
    rock: 'rock red hot chili peppers guns n roses',
    sertanejo: 'sertanejo gusttavo lima henrique e juliano',
    eletronica: 'alok vintage culture electronic'
  };

  async function getDeezerChart() {
    const data = await requestDeezer('/chart/0?limit=24');
    return {
      tracks: (data.tracks?.data || []).map((t) => normalizeDeezerTrack(t, 'Em Alta')).filter(Boolean),
      artists: data.artists?.data || [],
      albums: data.albums?.data || []
    };
  }

  async function searchDeezer(query, limit = 24, genreLabel = 'Busca') {
    const data = await requestDeezer(`/search?q=${encodeURIComponent(query)}&limit=${limit}`);
    return (data.data || []).map((t) => normalizeDeezerTrack(t, genreLabel)).filter(Boolean);
  }

  async function getGenreTracks(genreSlug, limit = 24) {
    const labelMap = {
      funk: 'Funk',
      pagode: 'Pagode',
      pop: 'Pop',
      rap: 'Rap',
      rock: 'Rock',
      sertanejo: 'Sertanejo',
      eletronica: 'Eletrônica'
    };
    const q = GENRE_QUERIES[genreSlug] || genreSlug;
    return searchDeezer(q, limit, labelMap[genreSlug] || 'Catálogo');
  }

  async function getArtistDetails(artistId) {
    const [artist, top, albums] = await Promise.all([
      requestDeezer(`/artist/${artistId}`),
      requestDeezer(`/artist/${artistId}/top?limit=15`),
      requestDeezer(`/artist/${artistId}/albums?limit=8`)
    ]);
    return {
      artist,
      tracks: (top.data || []).map((t) => normalizeDeezerTrack(t, artist.name)).filter(Boolean),
      albums: albums.data || []
    };
  }

  async function getAlbumDetails(albumId) {
    const album = await requestDeezer(`/album/${albumId}`);
    const tracks = (album.tracks?.data || [])
      .map((t) =>
        normalizeDeezerTrack(
          {
            ...t,
            album: {
              id: album.id,
              title: album.title,
              cover_big: album.cover_big,
              cover_medium: album.cover_medium,
              cover_small: album.cover_small
            },
            artist: t.artist || album.artist
          },
          album.genres?.data?.[0]?.name || 'Álbum'
        )
      )
      .filter(Boolean);

    return { album, tracks };
  }

  async function getAudiusTrending(genre = '', limit = 24) {
    const qs = genre ? `?genre=${encodeURIComponent(genre)}&limit=${limit}` : `?limit=${limit}`;
    const res = await requestAudius(`/tracks/trending${qs}`);
    return (res.data || []).map(normalizeAudiusTrack).filter(Boolean);
  }

  async function searchAudius(query, limit = 24) {
    const res = await requestAudius(`/tracks/search?query=${encodeURIComponent(query)}&limit=${limit}`);
    return (res.data || []).map(normalizeAudiusTrack).filter(Boolean);
  }

  window.OnMusicAPI = {
    getDeezerChart,
    searchDeezer,
    getGenreTracks,
    getArtistDetails,
    getAlbumDetails,
    getAudiusTrending,
    searchAudius
  };
})();
