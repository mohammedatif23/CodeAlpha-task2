/* playlist.js — track catalogue, playlists, generated cover art, helpers. */
(function (global) {
  'use strict';

  const App = (global.MusicApp = global.MusicApp || {});

  // To use local files, drop MP3s into assets/audio/ and set
  // src: 'assets/audio/your-file.mp3' on the track.
  const sample = (n) => `https://www.soundhelix.com/examples/mp3/SoundHelix-Song-${n}.mp3`;
    const macleod = (name) =>
    'https://incompetech.com/music/royalty-free/mp3-royaltyfree/' + encodeURIComponent(name) + '.mp3';

  const TRACKS = [
    { id: 't1',  title: 'Glass Horizon',  artist: 'Mira Velasco',     album: 'Low Tide Signals', src: sample(1),  shape: 'sun',   palette: ['#ff6b4a', '#35163f', '#ffd29a'] },
    { id: 't2',  title: 'Paper Lanterns', artist: 'Odd Harbor',       album: 'Night Market',     src: sample(2),  shape: 'rings', palette: ['#2dd4bf', '#0b1f3a', '#a5f3fc'], recommended: true },
    { id: 't3',  title: 'Slow Static',    artist: 'The Ardent Hours', album: 'Quiet Machines',   src: sample(3),  shape: 'bars',  palette: ['#a78bfa', '#1b1233', '#f0abfc'], recommended: true },
    { id: 't4',  title: 'Cold Open',      artist: 'Juno Kessler',     album: 'Cold Open',        src: sample(4),  shape: 'grid',  palette: ['#60a5fa', '#0f172a', '#e0f2fe'] },
    { id: 't5',  title: 'Marigold Line',  artist: 'Sela Park',        album: 'Transit Gardens',  src: sample(5),  shape: 'waves', palette: ['#f59e0b', '#3b1d0a', '#fde68a'], recommended: true },
    { id: 't6',  title: 'Afterimage',     artist: 'Nine Rivers',      album: 'Afterimage',       src: sample(6),  shape: 'rings', palette: ['#f472b6', '#2a0f2e', '#fbcfe8'], recommended: true },
    { id: 't7',  title: 'Harbor Lights',  artist: 'Mira Velasco',     album: 'Low Tide Signals', src: sample(7),  shape: 'sun',   palette: ['#38bdf8', '#082f49', '#fef08a'], recommended: true },
    { id: 't8',  title: 'Velvet Static',  artist: 'The Ardent Hours', album: 'Quiet Machines',   src: sample(8),  shape: 'bars',  palette: ['#ef4444', '#1c0a0a', '#fecaca'] },
    { id: 't9',  title: 'Northbound',     artist: 'Odd Harbor',       album: 'Night Market',     src: sample(9),  shape: 'waves', palette: ['#34d399', '#052e2b', '#d1fae5'], recommended: true },
    { id: 't10', title: 'Small Hours',    artist: 'Juno Kessler',     album: 'Cold Open',        src: sample(10), shape: 'grid',  palette: ['#c084fc', '#1e1b4b', '#e9d5ff'] },
    { id: 'm1', title: 'Sneaky Snitch',         artist: 'Kevin MacLeod', album: 'Royalty Free Collection', src: macleod('Sneaky Snitch'),         shape: 'bars',  palette: ['#f59e0b', '#2b1205', '#fde68a'], recommended: true },
    { id: 'm2', title: 'Fluffing a Duck',       artist: 'Kevin MacLeod', album: 'Royalty Free Collection', src: macleod('Fluffing a Duck'),       shape: 'waves', palette: ['#facc15', '#1c1917', '#fef9c3'], recommended: true },
    { id: 'm3', title: 'Monkeys Spinning Monkeys', artist: 'Kevin MacLeod', album: 'Royalty Free Collection', src: macleod('Monkeys Spinning Monkeys'), shape: 'rings', palette: ['#fb923c', '#27120a', '#ffedd5'] },
    { id: 'm4', title: 'Carefree',              artist: 'Kevin MacLeod', album: 'Royalty Free Collection', src: macleod('Carefree'),              shape: 'sun',   palette: ['#38bdf8', '#0c1a2e', '#fef08a'], recommended: true },
    { id: 'm5', title: 'Wallpaper',             artist: 'Kevin MacLeod', album: 'Royalty Free Collection', src: macleod('Wallpaper'),             shape: 'grid',  palette: ['#a78bfa', '#1b1233', '#ede9fe'] },
    { id: 'm6', title: 'Local Forecast - Elevator', artist: 'Kevin MacLeod', album: 'Royalty Free Collection', src: macleod('Local Forecast - Elevator'), shape: 'waves', palette: ['#2dd4bf', '#06241f', '#ccfbf1'], recommended: true },
    { id: 'm7', title: 'Chee Zee Jungle',       artist: 'Kevin MacLeod', album: 'Royalty Free Collection', src: macleod('Chee Zee Jungle'),       shape: 'bars',  palette: ['#84cc16', '#14230a', '#ecfccb'] },
    { id: 'm8', title: 'Cipher',                artist: 'Kevin MacLeod', album: 'Royalty Free Collection', src: macleod('Cipher'),                shape: 'rings', palette: ['#f472b6', '#2a0f2e', '#fbcfe8'] }
  ].map((t) => ({ ...t, duration: NaN, unavailable: false }));

  const PLAYLISTS = [
    { id: 'night',   name: 'Night Market',  description: 'Warm, unhurried tracks for late evenings.',             trackIds: ['t2', 't9', 't6', 't8', 't5'] },
    { id: 'focus',   name: 'Deep Focus',    description: 'Steady, low-distraction music for long work sessions.', trackIds: ['t4', 't10', 't3', 't1'] },
    { id: 'morning', name: 'Slow Mornings', description: 'Soft starts and open air.',                              trackIds: ['t5', 't7', 't1', 't10'] },
    { id: 'upbeat',  name: 'Upbeat Instrumentals', description: 'Playful, bouncy tracks to lift the mood.', trackIds: ['m1', 'm2', 'm3', 'm4', 'm7'] },
    { id: 'chill',   name: 'Easy Listening',       description: 'Light, relaxed music for the background.', trackIds: ['m6', 'm5', 'm4', 'm8'] }
  ];

  const FEATURED_PLAYLIST_ID = 'night';

  // ---- Cover art: deterministic SVG per track, returned as a data URI ----
  const SHAPES = {
    sun: (a, b, c) =>
      `<circle cx="200" cy="220" r="95" fill="${c}"/>
       <rect y="250" width="400" height="150" fill="${b}" opacity=".6"/>
       <path d="M90 270h220M115 292h170M140 314h120" stroke="${b}" stroke-width="6" opacity=".7"/>`,
    rings: (a, b, c) =>
      `<g fill="none" stroke="${c}"><circle cx="200" cy="200" r="150" opacity=".35" stroke-width="2"/>
       <circle cx="200" cy="200" r="105" opacity=".55" stroke-width="3"/>
       <circle cx="200" cy="200" r="60" opacity=".85" stroke-width="4"/></g>`,
    bars: (a, b, c) =>
      [120, 200, 160, 260, 220, 300, 180, 240, 140]
        .map((h, i) => `<rect x="${40 + i * 38}" y="${400 - h}" width="24" height="${h}" rx="3" fill="${c}" opacity="${0.4 + (i % 3) * 0.2}"/>`)
        .join(''),
    grid: (a, b, c) => {
      let dots = '';
      for (let x = 0; x < 6; x++) for (let y = 0; y < 6; y++)
        dots += `<circle cx="${70 + x * 52}" cy="${70 + y * 52}" r="${5 + ((x + y) % 3) * 3}" fill="${c}" opacity=".75"/>`;
      return dots;
    },
    waves: (a, b, c) =>
      [0, 40, 80].map((o, i) =>
        `<path d="M0 ${230 + o} Q100 ${170 + o} 200 ${230 + o} T400 ${230 + o}" fill="none" stroke="${c}" stroke-width="${3 + i}" opacity="${0.8 - i * 0.2}"/>`
      ).join('')
  };

  function getCover(track) {
    if (!track.cover) {
      const [a, b, c] = track.palette;
      const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
           <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
             <stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/>
           </linearGradient></defs>
           <rect width="400" height="400" fill="url(#g)"/>${SHAPES[track.shape](a, b, c)}
         </svg>`;
      track.cover = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    return track.cover;
  }

  const getTrack = (id) => TRACKS.find((t) => t.id === id);

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  Object.assign(App, { TRACKS, PLAYLISTS, FEATURED_PLAYLIST_ID, getTrack, getCover, formatTime });
})(window);