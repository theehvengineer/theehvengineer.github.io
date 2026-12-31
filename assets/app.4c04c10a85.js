
(function () {
/* The EHV Engineer Academy: site source.
   One file runs in two places: in the browser (the site) and at build or publish time
   (buildDocument makes the complete page from the content data).
   Content lives in the JSON block #site-data. The Studio edits it and republishes the page. */
'use strict';

var IS_BROWSER = typeof window !== 'undefined' && typeof document !== 'undefined';
var TITLE = 'The EHV Engineer Academy';
var LS = { progress: 'ehv.progress.v1', draft: 'ehv.draft.v1', prev: 'ehv.prev.v1', count: 'ehv.count.v1' };

/* ---------- small helpers ---------- */
var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC_MAP[c]; });
}
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function arr(x) { return Array.isArray(x) ? x : []; }
function str(x) { return x == null ? '' : String(x); }

/* Checksum of a source text (FNV-1a, 32 bit, plus the length). The page checks its own
   style and script against it before it republishes itself. */
function fnv(s) {
  var h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return ('0000000' + h.toString(16)).slice(-8) + '-' + s.length;
}

/* Links from content are used only when they are https. */
function safeUrl(u) {
  u = str(u).trim();
  return /^https:\/\/[^\s<>"']+$/i.test(u) ? u : '';
}
/* Where the page runs. On the Claude page everything is one document and addresses are #names.
   On the owner's own domain every page has a real address, and uploaded files are copied to /media. */
var MODE = { path: false, base: '/', media: {}, counter: '', app: false };
function setMode(m) {
  m = m && typeof m === 'object' ? m : {};
  MODE.path = !!m.path;
  MODE.base = /^\/([A-Za-z0-9._-]+\/)*$/.test(str(m.base)) ? m.base : '/';
  MODE.media = m.media && typeof m.media === 'object' ? m.media : {};
  /* the site's name at the counting service (public website only); empty means no counters */
  MODE.counter = MODE.path && /^[A-Za-z0-9_.-]{3,64}$/.test(str(m.counter)) ? m.counter : '';
  /* true when the public website is built as an app for the home screen (it then has a web app manifest) */
  MODE.app = MODE.path && m.app === true;
}
/* An uploaded file is stored by id and served from /_blob/<id> (on the own domain: /media/<file>). */
function blobUrl(id) {
  id = str(id).trim();
  if (!/^[A-Za-z0-9_-]{6,128}$/.test(id)) return '';
  if (MODE.path) return /^[A-Za-z0-9._-]+$/.test(str(MODE.media[id])) ? MODE.base + 'media/' + MODE.media[id] : '';
  return '/_blob/' + id;
}
/* The id of a YouTube video, from any of its usual addresses. */
function ytId(u) {
  var m = /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#\/]|$)/.exec(str(u).trim());
  return m ? m[1] : '';
}
function parseTime(t) {
  var m = str(t).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return (m[1] ? +m[1] * 3600 : 0) + (+m[2]) * 60 + (+m[3]);
}
function fmtTime(sec) {
  sec = Math.max(0, Math.round(+sec || 0));
  var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  var ss = (s < 10 ? '0' : '') + s;
  return h ? h + ':' + (m < 10 ? '0' : '') + m + ':' + ss : m + ':' + ss;
}
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDate(iso) {
  var m = str(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return (+m[3]) + ' ' + MONTHS[(+m[2]) - 1] + ' ' + m[1];
}
function todayIso() {
  var d = new Date();
  function p(n) { return (n < 10 ? '0' : '') + n; }
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function slugify(s) {
  var out = str(s).toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (out.length > 56) out = out.slice(0, 56).replace(/-+$/, '');
  return out;
}
function uid(prefix) {
  return prefix + Math.random().toString(36).slice(2, 8);
}
function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
function fmtBytes(n) {
  n = +n || 0;
  if (n >= 1048576) return (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB';
  if (n >= 1024) return Math.round(n / 1024) + ' kB';
  return n + ' B';
}
function num(x, digits) {
  return (+x).toFixed(digits);
}

function lsGet(key) {
  if (!IS_BROWSER) return null;
  try { var v = window.localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function lsSet(key, val) {
  if (!IS_BROWSER) return false;
  try {
    if (val == null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(val));
    return true;
  } catch (e) { return false; }
}

/* ---------- icons (24 px grid, drawn with the text colour) ---------- */
function ico(path, extra) {
  return '<svg class="ico" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"' + (extra || '') + '>' + path + '</svg>';
}
var S_ATTR = ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
var ICON = {
  play: ico('<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>'),
  check: ico('<path d="M4.5 12.5l5 5 10-11"' + S_ATTR + '/>'),
  arrow: ico('<path d="M5 12h14M13 6l6 6-6 6"' + S_ATTR + '/>'),
  back: ico('<path d="M19 12H5M11 6l-6 6 6 6"' + S_ATTR + '/>'),
  ext: ico('<path d="M14 5h5v5M19 5l-8 8M11 7H6v11h11v-5"' + S_ATTR + '/>'),
  search: ico('<circle cx="11" cy="11" r="6"' + S_ATTR + '/><path d="M16 16l4.5 4.5"' + S_ATTR + '/>'),
  upload: ico('<path d="M12 16V5M7 9.5L12 5l5 4.5M5 19h14"' + S_ATTR + '/>'),
  trash: ico('<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"' + S_ATTR + '/>'),
  up: ico('<path d="M12 19V5M6 11l6-6 6 6"' + S_ATTR + '/>'),
  down: ico('<path d="M12 5v14M6 13l6 6 6-6"' + S_ATTR + '/>'),
  plus: ico('<path d="M12 5v14M5 12h14"' + S_ATTR + '/>'),
  edit: ico('<path d="M5 19l1-4L16.5 4.5l3 3L9 18z"' + S_ATTR + '/>'),
  file: ico('<path d="M7 3.5h7l4 4V20.5H7zM14 3.5v4h4"' + S_ATTR + '/>'),
  close: ico('<path d="M6 6l12 12M18 6L6 18"' + S_ATTR + '/>'),
  install: ico('<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"' + S_ATTR + '/>'),
  share: ico('<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M6 12H5v8h14v-8h-1"' + S_ATTR + '/>'),
  link: ico('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"' + S_ATTR + '/>'),
  clock: ico('<circle cx="12" cy="12" r="8"' + S_ATTR + '/><path d="M12 7.5V12l3 2"' + S_ATTR + '/>'),
  eye: ico('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"' + S_ATTR + '/><circle cx="12" cy="12" r="2.5"' + S_ATTR + '/>')
};

/* The bay mark of the brand: busbar tee, disconnector, circuit-breaker, feeder arrow. */
function bayGlyph(cls) {
  return '<svg class="bay ' + (cls || '') + '" viewBox="0 0 64 96" aria-hidden="true" focusable="false">' +
    '<g fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M32 0V14"/><path d="M24 14H40"/><path class="bay-blade" d="M32 40V14"/><path d="M32 40V47"/><path d="M32 69V82"/></g>' +
    '<rect class="bay-cb" x="21" y="47" width="22" height="22"/>' +
    '<path class="bay-arrow" d="M23 80H41L32 96Z"/></svg>';
}

/* ---------- content model: defaults, queries, parsing ----------
   Schema 2: the site is a list of pages, each page a list of sections ("blocks").
   Everything a visitor reads lives in this data, so the Studio can change all of it. */
var AREA_COLORS = { blue: 'var(--blue)', orange: 'var(--orange)', green: 'var(--green)', yellow: 'var(--yellow)', red: 'var(--red)' };
var MOTIFS = ['bay', 'curve', 'clock', 'knee', 'spike', 'plate', 'ramp', 'links', 'diff', 'polarity', 'gis', 'charge', 'pd', 'peak', 'bias', 'fra', 'trip', 'arrester', 'seq', 'vlf', 'earth', 'grade', 'ohm', 'zone', 'pct', 'cool', 'tests', 'efk', 'rvf', 'ratio', 'reset', 'pqs', 'tand'];
var MOTIF_NAMES = {
  bay: 'Feeder bay (general)', curve: 'Inverse-time curves', clock: 'Clock number', knee: 'Excitation curve',
  spike: 'Voltage spikes', plate: 'CT nameplate', ramp: 'Voltage along a cable', links: 'Link box',
  diff: 'Differential zone', polarity: 'CT polarity', gis: 'GIS enclosure', charge: 'Cable capacitance and shunt reactor',
  pd: 'Partial discharge: three capacitors', peak: 'First peak of a fault current', bias: 'Bias-differential plane', fra: 'Frequency response of a winding', trip: 'Release voltage limits', arrester: 'Surge arrester and its two voltages', seq: 'Circuit-breaker operating sequence', vlf: 'Very low frequency wave', earth: 'Touch and step voltage over a grid', grade: 'Two relay curves and the grading margin', ohm: 'A pole measured with four leads', zone: 'A line on the impedance plane, with the edge of a zone', pct: 'The same percent of three bars', cool: 'Four cooling letters and 60 K', tests: 'Five kinds of test on a cable system', efk: 'Earth fault factor', rvf: 'A rating plate with a rated voltage factor', ratio: 'A tapped winding and its tapping selector', reset: 'A voltage back below the setting, with the relay still started', pqs: 'A right triangle of watts, vars and volt-amperes', tand: 'The current of an insulation, short of 90° by its loss angle'
};
/* Interface wording. Each can be changed under Studio, Site, Wording. */
var LABELS = {
  inEpisode: 'In this episode', references: 'References', downloads: 'Downloads', chapters: 'Chapters',
  moreIn: 'More in {area}', prevEp: 'Previous episode', nextEp: 'Next episode', upNext: 'Up next',
  upToDate: 'You are up to date', upToDateText: 'That was the newest episode.',
  markSeen: 'Mark as watched', seen: 'Watched', hideSeen: 'Hide watched', newest: 'Newest first', oldest: 'Oldest first',
  search: 'Search: CT, bonding, IEC 60255-151…', all: 'All', episode: 'episode', episodes: 'episodes',
  noMatch: 'No episode matches that search.', noMatchHint: 'Try a standard number, a topic such as "CT" or "bonding", or clear the filters.',
  allSeen: 'You have watched every episode here.', clear: 'Clear filters',
  noVideo: 'The video for this episode has not been added to the site yet.', onYouTube: 'Watch on YouTube',
  ytNote: 'This episode plays on YouTube, in a new tab.', loadFail: 'The video could not be loaded here.',
  ytStart: 'Press play: the video starts at {time}.',
  views: '{n} views', viewsOne: '1 view', visitors: '{n} visitors', visitorsOne: '1 visitor',
  share: 'Share', shareTitle: 'Share this page', shareCopy: 'Copy link', shareCopied: 'Link copied', shareWith: 'Or send it with', shareMore: 'More apps',
  shareBench: 'interactive bench', benchWord: 'Bench', benchOpen: 'Open the bench', benchFor: 'Bench for episode {no}', benchTry: 'Try it yourself on the bench',
  appGet: 'Get the app', appShort: 'App', appTitle: 'The Academy on your phone',
  appIntro: 'Free, and no app store is needed. The Academy gets its own icon on your home screen and opens full screen, like any other app.',
  appInstall: 'Install now', appOnIos: 'iPhone or iPad', appOnAndroid: 'Android phone or tablet', appOnDesktop: 'Computer', appOther: 'Other devices',
  appIos1: 'Open this page in Safari.',
  appIos2: 'Tap the Share button. If you do not see it, tap the button with three dots first, then tap Share.',
  appIos3: 'Scroll down the list and tap Add to Home Screen.',
  appIos4: 'If you see a switch named Open as Web App, leave it on. Then tap Add.',
  appAnd1: 'Open this page in Chrome.', appAnd2: 'Tap the three dots beside the address bar.',
  appAnd3: 'Tap Add to home screen, then tap Install.',
  appDesk1: 'In Chrome or Edge, select the install icon at the right end of the address bar.',
  appDone: 'Installed. Open the Academy from its icon on your home screen.', appClose: 'Close',
  resume: 'Continue watching', updated: 'Updated', episodeWord: 'Episode',
  missing: 'That page is not here', missingText: 'It may have been renamed or removed.', goHome: 'Go to the start page'
};

function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
function lines(x) { return arr(x).map(str).map(function (s) { return s.trim(); }).filter(Boolean); }
function L(data, key) { var v = data.site.labels[key]; return v && str(v).trim() ? str(v) : (LABELS[key] || ''); }
function plur(data, n) { return n + ' ' + (n === 1 ? L(data, 'episode') : L(data, 'episodes')); }

function normFiles(x) {
  return arr(x).map(function (f) { f = obj(f); return { title: str(f.title), file: str(f.file) }; })
    .filter(function (f) { return f.file; });
}
function normVideo(v) {
  v = obj(v);
  var m = obj(v.media), k = obj(v.links);
  var no = (v.no === '' || v.no == null || isNaN(+v.no)) ? null : +v.no;
  return {
    id: /^[A-Za-z0-9_-]{1,32}$/.test(str(v.id)) ? str(v.id) : uid('v'),
    slug: slugify(v.slug || v.title) || uid('v'),
    no: no,
    title: str(v.title),
    area: str(v.area),
    tags: lines(v.tags),
    date: /^\d{4}-\d{2}-\d{2}$/.test(str(v.date)) ? str(v.date) : '',
    duration: parseTime(v.duration) == null ? '' : fmtTime(parseTime(v.duration)),
    summary: str(v.summary),
    points: lines(v.points),
    chapters: arr(v.chapters).map(function (c) { c = obj(c); return { t: Math.max(0, Math.round(+c.t || 0)), label: str(c.label).trim() }; })
      .filter(function (c) { return c.label; }),
    refs: lines(v.refs),
    note: str(v.note),
    media: {
      file: str(m.file), poster: str(m.poster), size: +m.size || 0,
      aspect: /^\d{1,2}:\d{1,2}$/.test(str(m.aspect)) ? str(m.aspect) : '1:1',
      motif: MOTIFS.indexOf(str(m.motif)) > -1 ? str(m.motif) : 'bay'
    },
    links: { youtube: str(k.youtube).trim(), linkedin: str(k.linkedin).trim(), tiktok: str(k.tiktok).trim(), facebook: str(k.facebook).trim() },
    files: normFiles(v.files),
    status: v.status === 'draft' ? 'draft' : 'published',
    listed: v.listed !== false
  };
}

/* ---------- sections ---------- */
var BLOCKS = {
  hero: { name: 'Opening banner', about: 'Large headline with buttons, figures and the single-line drawing.', f: { eyebrow: 's', title: 's', text: 's', by: 's', buttons: 'buttons', stats: 'stats', art: 'bt' } },
  head: { name: 'Page title', about: 'A large title with a short introduction.', f: { eyebrow: 's', title: 's', text: 's' } },
  text: { name: 'Text', about: 'A heading and paragraphs.', f: { eyebrow: 's', title: 's', text: 's' } },
  latest: { name: 'Latest episode', about: 'The newest video shown large, with the ones before it listed beside it.', f: { eyebrow: 's', title: 's', more: 's', count: 'n' } },
  videos: { name: 'Video list', about: 'A row of video cards: the newest, one area, or the ones you choose.', f: { eyebrow: 's', title: 's', mode: 'mode', area: 's', count: 'n', ids: 'ids' } },
  library: { name: 'Video library', about: 'Every video, with search, area filter and sorting.', f: {}, once: true },
  promo: { name: 'Text beside a drawing', about: 'A heading, a paragraph and buttons, next to one of the drawings.', f: { eyebrow: 's', title: 's', text: 's', buttons: 'buttons', art: 'motif' } },
  cta: { name: 'Message with buttons', about: 'A short message with one or more buttons.', f: { eyebrow: 's', title: 's', text: 's', buttons: 'buttons' } },
  band: { name: 'Coloured band', about: 'A band in the accent colour with a few short, numbered statements.', f: { title: 's', items: 'lines' } },
  cards: { name: 'Cards', about: 'A grid of small cards, each with a title and a text.', f: { eyebrow: 's', title: 's', items: 'items' } },
  image: { name: 'Image', about: 'A picture you upload, with an optional caption and link.', f: { file: 's', alt: 's', caption: 's', to: 's', size: 'size' } },
  presenter: { name: 'Instructor', about: 'Your photo, name, credit and channel buttons.', f: { eyebrow: 's', buttons: 'buttons', links: 'bt' } },
  areas: { name: 'Subject areas', about: 'One card for each subject area.', f: { eyebrow: 's', title: 's' } },
  links: { name: 'Follow and contact', about: 'Buttons to your channels, and your email address.', f: { eyebrow: 's', title: 's', text: 's' } },
  curve: { name: 'Tool: inverse-time curve', about: 'The interactive overcurrent curve of IEC 60255-151.', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  clock: { name: 'Tool: clock number', about: 'The interactive connection symbol of IEC 60076-1.', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  charge: { name: 'Tool: cable charging current', about: 'The charging current of a cable and the shunt reactor that compensates it (IEC 60287-1-1 and IEC 60076-6).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  pd: { name: 'Tool: apparent charge', about: 'What a partial discharge reading in picocoulombs measures (IEC 60270).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  plate: { name: 'Tool: CT nameplate', about: 'What a protection CT nameplate promises, and the effective accuracy limit factor with the burden you connect (IEC 61869-2).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  sheath: { name: 'Tool: sheath standing voltage', about: 'The standing voltage of a single-point-bonded cable sheath (IEC 60287-1-1).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  polar: { name: 'Tool: CT polarity', about: 'One reversed current transformer in a differential zone (IEC 61869-2).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  peak: { name: 'Tool: first peak', about: 'The three short-circuit ratings of switchgear, Table 5 and the first peak of a fault current (IEC 62271-1).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  knee: { name: 'Tool: CT knee point', about: 'Two knee points on one excitation curve: the IEC definition and the IEEE tangent (IEC 61869-2, IEEE Std C57.13, IEEE Std C37.110).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  bias: { name: 'Tool: differential bias', about: 'The bias characteristic of a differential relay on the bias-differential plane (IEC 60255-187-1).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  fra: { name: 'Tool: transformer SFRA', about: 'The frequency range and points, decibels and a moved resonance of a frequency response measurement (IEC 60076-18).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  trip: { name: 'Tool: trip coil voltage', about: 'The voltage limits of the releases of a switching device, and why they are measured at the terminals (IEC 62271-1).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  tov: { name: 'Tool: surge arrester Ur and Uc', about: 'The nameplate, the operating duty test and an overvoltage against Uc and Ur of a metal-oxide surge arrester (IEC 60099-4).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  seq: { name: 'Tool: operating sequence', about: 'The rated operating sequence of a circuit-breaker and the instants inside it (IEC 62271-100, IEC 60050-441).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  vlf: { name: 'Tool: VLF cable test', about: 'The three a.c. tests after installation of an MV cable, the very low frequency wave and the charging current (IEC 60502-2, IEC 60060-3).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  zone: { name: 'Tool: edge of Zone 1', about: 'A distance zone in secondary ohms, its edge as a band for an assumed accuracy, and what a test set injects for a three-phase fault (IEV 448; IEC 60255-121 by its sample).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  tand: { name: 'Tool: tan delta', about: 'Set a tan δ and read the loss angle, the watts for every Mvar and the power factor; put it on a cable and read the dielectric loss of one phase and of every metre, with the two equivalent circuits; make one stretch of the cable worse and read the average that a test would find; and hold two fillings of an insulating liquid against each other, with the reading at another frequency (IEC 60050, IEC 62631-2-1:2018, IEC 60247:2004, IEC 60287-1-1:2023; no limit values; every value assumed or computed and marked).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  pqs: { name: 'Tool: watts, vars, volt-amperes', about: 'Set an apparent power and a cosine and read the active, the reactive and the apparent power as the International Electrotechnical Vocabulary defines them, with the curve of the instantaneous power; see the three as one right triangle; add a capacitor bank, a shunt reactor or a second load and find which of the three add up; and read the rated current that the MVA on a transformer plate fixes (IEC 60050-131, the SI Brochure, IEC 60076-1:2011; sine waves only; every value assumed or computed and marked).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  pct: { name: 'Tool: percent impedance', about: 'What the percent on a transformer rating plate is a share of, the voltage that drives the rated current, the fault current behind it and the tolerance on the number (IEC 60076-1, IEC 60076-5).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  reset: { name: 'Tool: reset ratio', about: 'Choose an overvoltage or an undervoltage relay, set its setting and its reset ratio and read the value at which the start signal goes off again; follow the two slow ramps that find the start value and the reset ratio on test; work out one result with the right reference; and hold both values against the voltage a system returns to after a swell or a dip (IEC 60255-127:2010; every value assumed or computed and marked).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  ratio: { name: 'Tool: turns ratio test', about: 'Set the rated voltages and the tapping range of a power transformer and read the voltage ratio of every tapping; read the tolerance of Table 1 on the principal tapping, the lower of ± 0.5 % and one tenth of the impedance; hold a reading against its reference, which is the design value of turns ratio on the other tappings; and see what a difference between two ratios does to two transformers in parallel (IEC 60076-1:2011; the design in turns is assumed; arithmetic marked).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  rvf: { name: 'Tool: rated voltage factor', about: 'Pick the system and read the rated voltage factor of a voltage transformer and its rated time in Table 304; see what the factor multiplies, in kilovolts; hold it against a healthy phase during an earth fault; and see where the temperature-rise test and the accuracy classes use it (IEC 61869-3:2011; arithmetic marked).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  efk: { name: 'Tool: earth fault factor', about: 'Set the zero sequence and positive sequence impedances and the fault resistance, watch the two healthy phases as phasors, follow the computed factor along X0/X1, and turn it into a temporary overvoltage for a system (IEC 60071-1 and IEC 60071-2; computed values).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  tests: { name: 'Tool: five kinds of test', about: 'Find the standard for a rated voltage, read who makes each of the five kinds of test on a cable system, on what and what for, and hold one test against the object of another (IEC 62067, official sample; no test value).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  cool: { name: 'Tool: cooling letters', about: 'Read the four cooling letters of a liquid-immersed transformer, two cooling methods on one plate, and the temperature rise limits with a hotter site and with altitude (IEC 60076-2, IEC 60076-1).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  ohm: { name: 'Tool: micro-ohm test', about: 'The resistance of the main circuit: the test current, the reference and the limit of the routine test, the increase after a type test (IEC 62271-1).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  grade: { name: 'Tool: grading margin', about: 'Two inverse-time relays in series: the gap between their operate times and the sum it has to cover (IEC 60255-151).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  earth: { name: 'Tool: step and touch voltage', about: 'The tolerable body current, the tolerable touch and step voltages, and a grid held against them (IEEE Std 80).', f: { eyebrow: 's', title: 's', text: 's', notes: 'lines' }, once: true },
  tools: { name: 'Bench index', about: 'One card for every interactive tool on the site, with a link to its page.', f: { eyebrow: 's', title: 's' } },
  standards: { name: 'Standards index', about: 'Every document the videos cite, with the episodes that cite it.', f: { note: 's' } }
};
var BLOCK_ORDER = ['text', 'head', 'cards', 'cta', 'image', 'band', 'videos', 'latest', 'library', 'promo', 'hero', 'presenter', 'areas', 'links', 'standards', 'curve', 'clock', 'charge', 'pd', 'peak', 'plate', 'sheath', 'polar', 'knee', 'bias', 'fra', 'trip', 'tov', 'seq', 'vlf', 'earth', 'grade', 'ohm', 'zone', 'pct', 'cool', 'tests', 'efk', 'rvf', 'ratio', 'reset', 'pqs', 'tand', 'tools'];
/* The interactive tools. Each one is a kind of section. The episode it belongs to and the drawing on its card are fixed here. */
var TOOL_KINDS = ['curve', 'clock', 'charge', 'pd', 'peak', 'plate', 'sheath', 'polar', 'knee', 'bias', 'fra', 'trip', 'tov', 'seq', 'vlf', 'earth', 'grade', 'ohm', 'zone', 'pct', 'cool', 'tests', 'efk', 'rvf', 'ratio', 'reset', 'pqs', 'tand'];
var TOOL_EP = { curve: 16, clock: 17, charge: 18, pd: 19, peak: 20, plate: 11, sheath: 12, polar: 14, knee: 7, bias: 21, fra: 22, trip: 23, tov: 24, seq: 25, vlf: 26, earth: 27, grade: 28, ohm: 29, zone: 30, pct: 31, cool: 32, tests: 33, efk: 34, rvf: 35, ratio: 36, reset: 37, pqs: 38, tand: 39 };
var TOOL_ART = { curve: 'curve', clock: 'clock', charge: 'charge', pd: 'pd', peak: 'peak', plate: 'plate', sheath: 'ramp', polar: 'polarity', knee: 'knee', bias: 'bias', fra: 'fra', trip: 'trip', tov: 'arrester', seq: 'seq', vlf: 'vlf', earth: 'earth', grade: 'grade', ohm: 'ohm', zone: 'zone', pct: 'pct', cool: 'cool', tests: 'tests', efk: 'efk', rvf: 'rvf', ratio: 'ratio', reset: 'reset', pqs: 'pqs', tand: 'tand' };
function normButtons(x, strict) {
  var out = arr(x).map(function (b) { b = obj(b); return { label: str(b.label), to: str(b.to).trim(), pri: !!b.pri }; });
  return strict ? out.filter(function (b) { return b.label.trim(); }) : out;
}
function normStats(x) {
  return arr(x).map(function (s) {
    s = obj(s);
    return { kind: ['episodes', 'refs', 'custom'].indexOf(s.kind) > -1 ? s.kind : 'custom', value: str(s.value), label: str(s.label) };
  });
}
function normItems(x, strict) {
  var out = arr(x).map(function (i) { i = obj(i); return { title: str(i.title), text: str(i.text) }; });
  return strict ? out.filter(function (i) { return (i.title + i.text).trim(); }) : out;
}
function normBlock(b) {
  b = obj(b);
  var type = BLOCKS[b.type] ? b.type : 'text', spec = BLOCKS[type].f;
  var out = { id: /^[a-z0-9]{3,16}$/.test(str(b.id)) ? str(b.id) : uid('b'), type: type, hidden: !!b.hidden };
  Object.keys(spec).forEach(function (k) {
    var kind = spec[k], v = b[k];
    if (kind === 's') out[k] = str(v);
    else if (kind === 'n') out[k] = Math.max(0, Math.min(48, Math.round(+v || 0)));
    else if (kind === 'bt') out[k] = v !== false;
    else if (kind === 'lines') out[k] = lines(v);
    else if (kind === 'ids') out[k] = lines(v);
    else if (kind === 'buttons') out[k] = normButtons(v, true);
    else if (kind === 'stats') out[k] = normStats(v);
    else if (kind === 'items') out[k] = normItems(v, true);
    else if (kind === 'motif') out[k] = MOTIFS.indexOf(str(v)) > -1 ? str(v) : 'bay';
    else if (kind === 'mode') out[k] = ['latest', 'area', 'pick'].indexOf(str(v)) > -1 ? str(v) : 'latest';
    else if (kind === 'size') out[k] = str(v) === 'narrow' ? 'narrow' : 'wide';
  });
  return out;
}
var RESERVED = /^(studio|v|main|settings|sidebar|customize|upgrade|downloads|watch|assets|media|og)$|^(studio-|v-|comment-)/;
function safeSlug(s) {
  var out = slugify(s);
  if (out && RESERVED.test(out)) out = 'page-' + out;
  return out;
}
function normPage(p) {
  p = obj(p);
  var link = p.kind === 'link';
  return {
    id: /^[a-z0-9]{2,16}$/.test(str(p.id)) ? str(p.id) : uid('p'),
    kind: link ? 'link' : 'page',
    slug: link ? '' : (safeSlug(p.slug || p.label) || uid('p')),
    label: str(p.label),
    nav: p.nav !== false,
    href: link ? str(p.href).trim() : '',
    blocks: link ? [] : arr(p.blocks).map(normBlock)
  };
}
/* A new section of a given kind, with starter content. */
function newBlock(type) {
  var seed = {
    hero: { eyebrow: '', title: 'A headline to open the page', text: 'One or two sentences that say what this page offers.', by: '', buttons: [{ label: 'Watch the latest episode', to: 'latest', pri: true }], stats: [{ kind: 'episodes', label: 'Episodes' }], art: true },
    head: { eyebrow: '', title: 'Page title', text: 'A short introduction to this page.' },
    text: { eyebrow: '', title: 'A heading', text: 'Write your text here. Leave an empty line between paragraphs.' },
    latest: { eyebrow: 'Latest episode', title: 'New on the academy', more: 'All {episodes} episodes', count: 5 },
    videos: { eyebrow: '', title: 'Videos', mode: 'latest', area: '', count: 3, ids: [] },
    library: {},
    promo: { eyebrow: '', title: 'A heading', text: 'A short text beside the drawing.', buttons: [], art: 'bay' },
    cta: { eyebrow: '', title: 'A short message', text: 'Say what you would like the visitor to do next.', buttons: [{ label: 'Browse the videos', to: '', pri: true }] },
    band: { title: 'A line above the statements', items: ['First statement.', 'Second statement.', 'Third statement.'] },
    cards: { eyebrow: '', title: 'A heading', items: [{ title: 'First card', text: 'A sentence or two.' }, { title: 'Second card', text: 'A sentence or two.' }, { title: 'Third card', text: 'A sentence or two.' }] },
    image: { file: '', alt: '', caption: '', to: '', size: 'wide' },
    presenter: { eyebrow: 'Your instructor', buttons: [], links: true },
    areas: { eyebrow: '', title: 'What the academy covers' },
    links: { eyebrow: 'Follow and contact', title: 'Where to find the academy', text: '' },
    curve: clone(BENCH_TEXT.curve),
    clock: clone(BENCH_TEXT.clock),
    charge: clone(BENCH_TEXT.charge),
    pd: clone(BENCH_TEXT.pd),
    peak: clone(BENCH_TEXT.peak),
    plate: clone(BENCH_TEXT.plate),
    sheath: clone(BENCH_TEXT.sheath),
    polar: clone(BENCH_TEXT.polar),
    knee: clone(BENCH_TEXT.knee),
    bias: clone(BENCH_TEXT.bias),
    fra: clone(BENCH_TEXT.fra),
    trip: clone(BENCH_TEXT.trip),
    tov: clone(BENCH_TEXT.tov),
    seq: clone(BENCH_TEXT.seq),
    vlf: clone(BENCH_TEXT.vlf),
    earth: clone(BENCH_TEXT.earth),
    grade: clone(BENCH_TEXT.grade),
    ohm: clone(BENCH_TEXT.ohm),
    zone: clone(BENCH_TEXT.zone),
    pct: clone(BENCH_TEXT.pct),
    cool: clone(BENCH_TEXT.cool),
    tests: clone(BENCH_TEXT.tests),
    efk: clone(BENCH_TEXT.efk),
    rvf: clone(BENCH_TEXT.rvf),
    ratio: clone(BENCH_TEXT.ratio),
    reset: clone(BENCH_TEXT.reset),
    pqs: clone(BENCH_TEXT.pqs),
    tand: clone(BENCH_TEXT.tand),
    tools: { eyebrow: '', title: '' },
    standards: { note: '' }
  }[type] || {};
  seed.type = BLOCKS[type] ? type : 'text';
  seed.id = uid('b');
  return normBlock(seed);
}

/* ---------- from the first version of the content to pages and sections ---------- */
function migratePages(old) {
  var s = obj(old.site), p = obj(s.presenter), method = lines(s.method);
  function blk(type, fields) { fields.type = type; return fields; }
  return [
    { id: 'home', slug: 'home', label: 'Home', nav: false, blocks: [
      blk('hero', { eyebrow: str(s.strap), title: str(s.tagline), text: str(s.intro), by: p.name ? 'With ' + str(p.name) : '',
        buttons: [{ label: 'Watch the latest episode', to: 'latest', pri: true }, { label: 'Browse the library', to: 'page:videos' }],
        stats: [{ kind: 'episodes', label: 'Episodes' }, { kind: 'refs', label: 'Standards and references cited' }], art: true }),
      blk('latest', { eyebrow: 'Latest episode', title: 'New on the academy', more: 'All {episodes} episodes', count: 5 }),
      blk('promo', { eyebrow: 'The bench', title: 'Move the current. Read the time.',
        text: 'Two small tools built on the episodes: the inverse-time overcurrent curve of IEC 60255-151, and the clock number of IEC 60076-1. Change a value and watch the result.',
        buttons: [{ label: 'Open the bench', to: 'page:bench' }], art: 'curve' }),
      blk('band', { title: 'Every episode follows the same rule', items: method }),
      blk('presenter', { eyebrow: 'Your instructor', buttons: [{ label: 'About the academy', to: 'page:about' }], links: true })
    ] },
    { id: 'videos', slug: 'videos', label: 'Videos', nav: true, blocks: [
      blk('head', { eyebrow: '{episodes} episodes · {runtime} in total', title: 'Video library', text: 'Short animated explainers on testing, commissioning and protection. Each one names the standard behind it.' }),
      blk('library', {})
    ] },
    { id: 'bench', slug: 'bench', label: 'Bench', nav: true, blocks: [
      blk('head', { eyebrow: 'The bench', title: 'Try the numbers yourself', text: 'Two tools built on the episodes. Each one uses only what its standard prints, plus arithmetic.' }),
      blk('curve', clone(BENCH_TEXT.curve)),
      blk('clock', clone(BENCH_TEXT.clock))
    ] },
    { id: 'standards', slug: 'standards', label: 'Standards', nav: true, blocks: [
      blk('head', { eyebrow: '{documents} documents', title: 'Standards and references', text: 'Every episode names the documents behind it. This index lists them, with the episodes that cite each one.' }),
      blk('standards', { note: 'Editions are the ones cited when each episode was made. Titles appear where the episode gives them.' })
    ] },
    { id: 'about', slug: 'about', label: 'About', nav: true, blocks: [
      blk('head', { eyebrow: 'About', title: 'The EHV Engineer Academy', text: str(s.intro) }),
      blk('presenter', { eyebrow: 'Your instructor', buttons: [], links: true }),
      blk('text', { eyebrow: '', title: '', text: lines(p.about).join('\n\n') }),
      blk('areas', { eyebrow: 'What the academy covers', title: '{areas} areas, one method' }),
      blk('band', { title: 'Every episode follows the same rule', items: method }),
      blk('links', { eyebrow: 'Follow and contact', title: 'Where to find the academy', text: '' })
    ] }
  ];
}
function normalize(data) {
  data = obj(data);
  var s = obj(data.site), p = obj(s.presenter), l = obj(s.links), a = obj(s.announcement), br = obj(s.brand), lb = obj(s.labels), labels = {};
  Object.keys(LABELS).forEach(function (k) { if (str(lb[k]).trim() && str(lb[k]) !== LABELS[k]) labels[k] = str(lb[k]); });
  function part(v, d) { return v == null ? d : str(v); }
  var out = {
    schema: 2,
    rev: +data.rev || 1,
    updated: str(data.updated),
    site: {
      brand: { pre: part(br.pre, 'The'), mark: part(br.mark, 'EHV'), post: part(br.post, 'Engineer'), tag: part(br.tag, 'Academy') },
      accent: /^#[0-9a-fA-F]{6}$/.test(str(s.accent)) ? str(s.accent).toUpperCase() : '',
      tagline: str(s.tagline), series: str(s.series),
      announcement: { text: str(a.text), href: str(a.href).trim() },
      presenter: { name: str(p.name), credit: str(p.credit), lines: lines(p.lines), portrait: str(p.portrait) },
      links: { youtube: str(l.youtube).trim(), linkedin: str(l.linkedin).trim(), facebook: str(l.facebook).trim(), instagram: str(l.instagram).trim(), tiktok: str(l.tiktok).trim(), email: str(l.email).trim() },
      footerNote: str(s.footerNote),
      legal: s.legal == null ? '© {year} The EHV Engineer Academy' + (p.name ? ' · ' + str(p.name) : '') : str(s.legal),
      labels: labels
    },
    areas: arr(data.areas).map(function (x) {
      x = obj(x);
      return { id: slugify(x.id).replace(/-/g, '') || uid('a'), name: str(x.name), blurb: str(x.blurb), color: AREA_COLORS[x.color] ? x.color : 'yellow' };
    }),
    videos: arr(data.videos).map(normVideo)
  };
  var pages = (Array.isArray(data.pages) && data.pages.length ? data.pages : migratePages(data)).map(normPage);
  var seenSlug = {}, seenId = {}, seenBlock = {};
  pages.forEach(function (pg) {
    while (seenId[pg.id]) pg.id = uid('p');
    seenId[pg.id] = 1;
    if (pg.kind === 'page') {
      var base = pg.slug, n = 2;
      while (seenSlug[pg.slug]) pg.slug = base + '-' + (n++);
      seenSlug[pg.slug] = 1;
    }
    pg.blocks.forEach(function (b) { while (seenBlock[b.id]) b.id = uid('b'); seenBlock[b.id] = 1; });
  });
  if (!pages.some(function (x) { return x.kind === 'page'; })) {
    pages.unshift(normPage({ id: 'home', slug: 'home', label: 'Home', nav: false, blocks: [{ type: 'head', title: 'Welcome', text: '' }] }));
  }
  out.pages = pages;
  return out;
}

/* ---------- queries ---------- */
function areaOf(data, id) {
  for (var i = 0; i < data.areas.length; i++) if (data.areas[i].id === id) return data.areas[i];
  return null;
}
function areaColor(data, id) {
  var a = areaOf(data, id);
  return a ? AREA_COLORS[a.color] : 'var(--steel)';
}
function isLive(v) { return v.status === 'published'; }
function libraryVideos(data) { return data.videos.filter(function (v) { return isLive(v) && v.listed; }); }
function byNewest(a, b) {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return (b.no == null ? -1 : b.no) - (a.no == null ? -1 : a.no);
}
function sortVideos(list, how) {
  var out = list.slice().sort(byNewest);
  return how === 'old' ? out.reverse() : out;
}
function videoById(data, id) {
  for (var i = 0; i < data.videos.length; i++) if (data.videos[i].id === id) return data.videos[i];
  return null;
}
function videoBySlug(data, slug) {
  for (var i = 0; i < data.videos.length; i++) if (data.videos[i].slug === slug) return data.videos[i];
  return null;
}
function realPages(data) { return data.pages.filter(function (p) { return p.kind === 'page'; }); }
function startPage(data) { return realPages(data)[0]; }
function pageById(data, id) {
  for (var i = 0; i < data.pages.length; i++) if (data.pages[i].id === id) return data.pages[i];
  return null;
}
function pageBySlug(data, slug) {
  var list = realPages(data);
  for (var i = 0; i < list.length; i++) if (list[i].slug === slug) return list[i];
  return null;
}
function hasBlock(page, type) { return page.blocks.some(function (b) { return b.type === type && !b.hidden; }); }
function libraryPage(data) {
  var list = realPages(data);
  for (var i = 0; i < list.length; i++) if (hasBlock(list[i], 'library')) return list[i];
  return null;
}
function findBlock(data, id) {
  for (var i = 0; i < data.pages.length; i++) {
    var bs = data.pages[i].blocks;
    for (var j = 0; j < bs.length; j++) if (bs[j].id === id) return { page: data.pages[i], block: bs[j], index: j };
  }
  return null;
}
function pageHref(data, page) {
  if (MODE.path) return page && page !== startPage(data) ? MODE.base + page.slug + '/' : MODE.base;
  return page ? '#' + page.slug : '#home';
}
/* The library of a page, narrowed to one subject area. */
function areaHref(data, page, areaId) {
  return MODE.path ? pageHref(data, page) + '?area=' + encodeURIComponent(areaId) : pageHref(data, page) + '-' + areaId;
}
function epNo(v) { return v.no == null ? '' : '#' + (v.no < 10 ? '0' : '') + v.no; }
/* Every tool on the site, with the page it is on: newest episode first. */
function toolPages(data) {
  var out = [];
  realPages(data).forEach(function (p) {
    var seen = {};
    p.blocks.forEach(function (b) {
      if (b.hidden || TOOL_KINDS.indexOf(b.type) < 0 || seen[b.type]) return;
      seen[b.type] = 1;
      if (!out.some(function (t) { return t.kind === b.type; })) out.push({ page: p, block: b, kind: b.type });
    });
  });
  return out.sort(function (a, b) { return TOOL_EP[b.kind] - TOOL_EP[a.kind]; });
}
function toolEpisode(data, kind) {
  var lib = libraryVideos(data);
  for (var i = 0; i < lib.length; i++) if (lib[i].no === TOOL_EP[kind]) return lib[i];
  return null;
}
/* The tool that belongs to a video, with the page it is on. */
function toolOfVideo(data, v) {
  var list = toolPages(data);
  for (var i = 0; i < list.length; i++) if (TOOL_EP[list[i].kind] === v.no) return list[i];
  return null;
}
/* The page that lists the tools, if there is one. */
function toolIndexPage(data) {
  var pages = realPages(data);
  for (var i = 0; i < pages.length; i++) if (pages[i].blocks.some(function (b) { return b.type === 'tools' && !b.hidden; })) return pages[i];
  return null;
}
function epHref(v) { return MODE.path ? MODE.base + 'watch/' + v.slug + '/' : '#v-' + v.slug; }
function hasMedia(v) { return !!(blobUrl(v.media.file) || safeUrl(v.links.youtube)); }
/* Where a button goes: the latest episode, one of the pages, or a web address. */
function hrefOf(data, to) {
  to = str(to).trim();
  if (to === 'latest') {
    var lib = sortVideos(libraryVideos(data), 'new');
    return lib.length ? { href: epHref(lib[0]), kind: 'latest' } : null;
  }
  if (to.indexOf('page:') === 0) {
    var pg = pageById(data, to.slice(5));
    return pg && pg.kind === 'page' ? { href: pageHref(data, pg), kind: 'page' } : null;
  }
  return safeUrl(to) ? { href: safeUrl(to), kind: 'ext' } : null;
}
function secondsOf(videos) {
  var total = 0, unknown = 0;
  videos.forEach(function (v) { var s = parseTime(v.duration); if (s == null) unknown++; else total += s; });
  return { total: total, unknown: unknown };
}
function fmtRuntime(videos) {
  var r = secondsOf(videos);
  return (r.unknown && r.total ? 'over ' : '') + Math.round(r.total / 60) + ' min';
}

/* ---------- references ---------- */
var REF_RE = /^((?:IEC(?:\s+(?:TS|TR))?|IEEE(?:\s+Std)?|ISO(?:\/IEC)?|EN|BS(?:\s+EN)?|CIGRE(?:\s+TB)?|ANSI)\s+[A-Za-z]?[0-9][\w.\-\/]*(?::\d{4})?(?:\s+\(\d{4}\))?)\s*[,;]?\s*(.*)$/;
function parseRef(line) {
  line = str(line).trim();
  var m = line.match(REF_RE);
  if (!m) return { code: '', base: '', text: line, title: '', rest: '' };
  var code = m[1].replace(/\s+/g, ' ');
  var base = code.replace(/\s+\(\d{4}\)$/, '').replace(/:\d{4}$/, '');
  if (/^IEEE/.test(base)) base = base.replace(/-\d{4}$/, '');
  var rest = m[2].trim();
  return { code: code, base: base, text: line, title: rest && rest.charAt(0) !== '(' ? rest : '', rest: rest };
}
function firstRef(v) {
  for (var i = 0; i < v.refs.length; i++) { var r = parseRef(v.refs[i]); if (r.code) return r.code; }
  return '';
}
var PUBLISHERS = ['IEC', 'IEEE', 'ISO', 'EN', 'BS', 'CIGRE', 'ANSI'];
function refIndex(data) {
  var map = {}, order = [];
  libraryVideos(data).forEach(function (v) {
    var seen = {};
    v.refs.forEach(function (line) {
      var r = parseRef(line);
      if (!r.code || seen[r.base]) return;
      seen[r.base] = 1;
      if (!map[r.base]) { map[r.base] = { base: r.base, codes: [], title: '', videos: [] }; order.push(r.base); }
      var e = map[r.base];
      if (e.codes.indexOf(r.code) < 0) e.codes.push(r.code);
      if (!e.title && r.title) e.title = r.title;
      e.videos.push(v);
    });
  });
  function pub(base) { for (var i = 0; i < PUBLISHERS.length; i++) if (base.indexOf(PUBLISHERS[i]) === 0) return i; return 99; }
  return order.map(function (k) { return map[k]; }).sort(function (a, b) {
    var pa = pub(a.base), pb = pub(b.base);
    if (pa !== pb) return pa - pb;
    return a.base.localeCompare(b.base, 'en', { numeric: true });
  });
}
function siteStats(data) {
  return { episodes: libraryVideos(data).length, refs: refIndex(data).length };
}
/* Words in curly brackets are replaced with live figures. */
function fill(text, data) {
  text = str(text);
  if (text.indexOf('{') < 0) return text;
  var lib = libraryVideos(data);
  var vals = {
    episodes: lib.length, runtime: fmtRuntime(lib), documents: refIndex(data).length, areas: data.areas.length,
    year: (str(data.updated).match(/^\d{4}/) || ['2026'])[0], tools: toolPages(data).length
  };
  return text.replace(/\{(episodes|runtime|documents|areas|year|tools)\}/g, function (m, k) { return vals[k]; });
}

/* ---------- chapters as text ("0:00 Title" per line, the same list YouTube takes) ---------- */
function parseChapters(text) {
  var out = [];
  str(text).split(/\r?\n/).forEach(function (line) {
    var m = line.trim().match(/^((?:\d+:)?\d{1,2}:\d{2})\s*[-–:]?\s*(.+)$/);
    if (!m) return;
    var t = parseTime(m[1]);
    if (t != null) out.push({ t: t, label: m[2].trim() });
  });
  return out;
}
function chaptersText(chapters) {
  return arr(chapters).map(function (c) { return fmtTime(c.t) + ' ' + c.label; }).join('\n');
}

/* ---------- checks before publishing ---------- */
function validate(data) {
  var problems = [], slugs = {};
  var linkKeys = ['youtube', 'linkedin', 'tiktok', 'facebook'];
  data.videos.forEach(function (v) {
    var name = (epNo(v) ? epNo(v) + ' ' : '') + (v.title || 'Untitled video');
    if (!v.title.trim()) problems.push('A video has no title.');
    if (slugs[v.slug]) problems.push('Two videos share the link name "' + v.slug + '". Change one of them.');
    slugs[v.slug] = 1;
    linkKeys.forEach(function (k) {
      if (v.links[k] && !safeUrl(v.links[k])) problems.push(name + ': the ' + k + ' link must start with https://');
    });
  });
  data.pages.forEach(function (p) {
    var name = p.label || 'A page';
    if (!p.label.trim()) problems.push(p.kind === 'link' ? 'A menu link has no name.' : 'A page has no name.');
    if (p.kind === 'link' && !safeUrl(p.href)) problems.push(name + ': the menu link must start with https://');
    p.blocks.forEach(function (b) {
      arr(b.buttons).forEach(function (btn) {
        if (btn.to && btn.to !== 'latest' && btn.to.indexOf('page:') !== 0 && !safeUrl(btn.to)) problems.push(name + ', button "' + btn.label + '": the web address is not complete. It must start with https://');
      });
      if (b.type === 'image' && b.to && !safeUrl(b.to)) problems.push(name + ': the image link must start with https://');
    });
  });
  var K = data.site.links;
  ['youtube', 'linkedin', 'facebook', 'instagram', 'tiktok'].forEach(function (k) {
    if (K[k] && !safeUrl(K[k])) problems.push('Site links: the ' + k + ' link must start with https://');
  });
  if (data.site.announcement.href && !safeUrl(data.site.announcement.href)) problems.push('The announcement link must start with https://');
  return problems;
}

/* ---------- drawings: cover art for episodes and the single-line diagram of the home page ---------- */
function f1(x) { return (+x).toFixed(1); }
function artLogX(m) { return 150 + Math.log(m / 2) / Math.LN10 * 150; }
function artLogY(t) { return 150 - (Math.log(t) / Math.LN10 + 1) / 3 * 126; }
function artCurvePts(id) {
  var pts = [];
  for (var i = 0; i <= 40; i++) {
    var m = 2 * Math.pow(10, i / 40);
    pts.push(f1(artLogX(m)) + ',' + f1(artLogY(opTime(id, m, 1))));
  }
  return pts.join(' ');
}
function artCurve() {
  var x = artLogX(10), y = artLogY(opTime('A', 10, 1));
  return '<path class="m-f" d="M150 24V150H300"/>' +
    '<polyline class="m-l" points="' + artCurvePts('C') + '"/>' +
    '<polyline class="m-l" points="' + artCurvePts('B') + '"/>' +
    '<polyline class="m-y" points="' + artCurvePts('A') + '"/>' +
    '<circle class="m-yf" cx="' + f1(x) + '" cy="' + f1(y) + '" r="4.5"/>' +
    '<text class="m-t" x="' + f1(x + 9) + '" y="' + f1(y - 9) + '">2.97 s</text>';
}
function artClock() {
  var cx = 228, cy = 88, r = 58, out = '<circle class="m-f" cx="' + cx + '" cy="' + cy + '" r="' + r + '"/>';
  for (var h = 0; h < 12; h++) {
    var a = h * Math.PI / 6, s = Math.sin(a), c = Math.cos(a), r0 = h % 3 === 0 ? r - 10 : r - 6;
    out += '<path class="m-f" d="M' + f1(cx + r0 * s) + ' ' + f1(cy - r0 * c) + 'L' + f1(cx + r * s) + ' ' + f1(cy - r * c) + '"/>';
  }
  var a11 = 11 * Math.PI / 6;
  out += '<path class="m-l" d="M' + cx + ' ' + cy + 'V' + (cy - 44) + '"/>' +
    '<path class="m-y" d="M' + cx + ' ' + cy + 'L' + f1(cx + 44 * Math.sin(a11)) + ' ' + f1(cy - 44 * Math.cos(a11)) + '"/>' +
    '<circle class="m-yf" cx="' + cx + '" cy="' + cy + '" r="4"/>' +
    '<text class="m-t m-ty" x="' + f1(cx + 72 * Math.sin(a11) - 8) + '" y="' + f1(cy - 72 * Math.cos(a11) + 4) + '">11</text>';
  return out;
}
function artKnee() {
  function ky(x) { return (1 - Math.exp(-6 * x)) / (1 - Math.exp(-6)); }
  function px(x) { return 158 + x * 138; }
  function py(x) { return 148 - ky(x) * 110; }
  var pts = [];
  for (var i = 0; i <= 30; i++) pts.push(f1(px(i / 30)) + ',' + f1(py(i / 30)));
  return '<path class="m-f" d="M156 24V150H300"/>' +
    '<polyline class="m-l" points="' + pts.join(' ') + '"/>' +
    '<circle class="m-bf" cx="' + f1(px(0.2)) + '" cy="' + f1(py(0.2)) + '" r="5"/>' +
    '<circle class="m-yf" cx="' + f1(px(0.36)) + '" cy="' + f1(py(0.36)) + '" r="5"/>';
}
function artSpike() {
  var pts = [], out = '';
  for (var x = 150; x <= 300; x += 3) pts.push(x + ',' + f1(96 - 20 * Math.sin((x - 150) / 75 * 2 * Math.PI)));
  out += '<path class="m-f" d="M150 96H300"/><polyline class="m-f" points="' + pts.join(' ') + '"/>';
  for (var k = 0; k <= 4; k++) {
    var xs = 150 + k * 37.5, dir = k % 2 === 0 ? -1 : 1;
    out += '<path class="m-o" d="M' + f1(xs - 3.5) + ' 96L' + f1(xs) + ' ' + (96 + dir * 62) + 'L' + f1(xs + 3.5) + ' 96"/>';
  }
  return out;
}
function artPlate() {
  return '<rect class="m-l" x="166" y="32" width="132" height="110" rx="3"/>' +
    '<circle class="m-sf" cx="176" cy="42" r="2.2"/><circle class="m-sf" cx="288" cy="42" r="2.2"/>' +
    '<circle class="m-sf" cx="176" cy="132" r="2.2"/><circle class="m-sf" cx="288" cy="132" r="2.2"/>' +
    '<text class="m-t m-big" x="186" y="72">2000/1 A</text>' +
    '<text class="m-t m-big" x="186" y="96">15 VA</text>' +
    '<text class="m-t m-big m-ty" x="186" y="120">5P20</text>';
}
function artRamp() {
  return '<path class="m-l" d="M162 120H298M162 129H298M162 138H298"/>' +
    '<path class="m-f" d="M162 138V150M154 150H170M157 155H167M160 160H164"/>' +
    '<path class="m-f" d="M162 104H298M298 104V44" stroke-dasharray="4 4"/>' +
    '<path class="m-y" d="M162 104L298 44"/>' +
    '<circle class="m-yf" cx="298" cy="44" r="4.5"/>' +
    '<text class="m-t" x="164" y="48">E = I × X</text>';
}
function artLinks() {
  var ys = [58, 88, 118], out = '<rect class="m-f" x="184" y="36" width="96" height="104" rx="2"/>';
  ys.forEach(function (y, i) {
    var y2 = ys[(i + 1) % 3];
    out += '<path class="m-l" d="M150 ' + y + 'H200M264 ' + y + 'H306"/>' +
      '<path class="m-y" d="M200 ' + y + 'L264 ' + y2 + '"/>' +
      '<circle class="m-sf" cx="200" cy="' + y + '" r="3.5"/><circle class="m-sf" cx="264" cy="' + y + '" r="3.5"/>';
  });
  return out;
}
function artDiff() {
  return '<rect class="m-f" x="176" y="50" width="104" height="52" stroke-dasharray="5 4"/>' +
    '<path class="m-l" d="M150 76H306"/>' +
    '<circle class="m-l" cx="176" cy="76" r="9"/><circle class="m-l" cx="280" cy="76" r="9"/>' +
    '<path class="m-f" d="M176 85V128H212M280 85V128H244"/>' +
    '<circle class="m-y" cx="228" cy="128" r="16"/>' +
    '<text class="m-t m-ty" x="219" y="133">87</text>';
}
function artPolarity() {
  return '<path class="m-l" d="M150 62H306"/>' +
    '<circle class="m-l" cx="190" cy="62" r="11"/><circle class="m-l" cx="266" cy="62" r="11"/>' +
    '<circle class="m-yf" cx="174" cy="46" r="3"/><circle class="m-yf" cx="250" cy="46" r="3"/>' +
    '<path class="m-y" d="M172 106H206M198 99L206 106L198 113"/>' +
    '<path class="m-r" d="M284 106H250M258 99L250 106L258 113"/>' +
    '<text class="m-t" x="168" y="136">P1 → S1</text>';
}
function artGis() {
  return '<circle class="m-l" cx="228" cy="90" r="56"/>' +
    '<circle class="m-f" cx="228" cy="90" r="50"/>' +
    '<circle class="m-y" cx="228" cy="90" r="17"/>' +
    '<circle class="m-of" cx="246" cy="134" r="3.5"/>' +
    '<text class="m-t" x="152" y="34">515 kV</text>';
}
/* A cable drawn as a line with its capacitance to the screen, and a shunt reactor (the coil) at the far end. */
function artCharge() {
  var out = '<path class="m-l" d="M158 62H288"/>' + '<path class="m-f" d="M176 130H300"/>';
  [186, 220, 254].forEach(function (x) {
    out += '<path class="m-f" d="M' + x + ' 62V88M' + x + ' 96V130"/>' +
      '<path class="m-l" d="M' + (x - 9) + ' 88H' + (x + 9) + 'M' + (x - 9) + ' 96H' + (x + 9) + '"/>';
  });
  out += '<path class="m-y" d="M288 62V74a6 5.5 0 0 1 0 11a6 5.5 0 0 1 0 11a6 5.5 0 0 1 0 11a6 5.5 0 0 1 0 11V130"/>' +
    '<path class="m-f" d="M238 130V142M228 142H248M232 147H244M236 152H240"/>' +
    '<circle class="m-yf" cx="158" cy="62" r="4.5"/>' +
    '<text class="m-t" x="152" y="42">277 A</text>';
  return out;
}
/* A cavity in the insulation drawn as three capacitors between the two terminals: the cavity with its discharge (yellow),
   the insulation in series with it, and the rest of the insulation in parallel. The two numbers are the episode's assumed example. */
function artPd() {
  return '<path class="m-l" d="M198 46H288M198 138H288"/>' +
    '<path class="m-f" d="M198 46V62M198 70V90M198 112V138M242 46V88M242 96V138"/>' +
    '<path class="m-l" d="M187 62H209M187 70H209M232 88H252M232 96H252"/>' +
    '<path class="m-y" d="M184 90H212M184 112H212"/>' +
    '<path class="m-o" d="M201 93L195 99L202 102L196 109"/>' +
    '<circle class="m-sf" cx="288" cy="46" r="3.5"/><circle class="m-sf" cx="288" cy="138" r="3.5"/>' +
    '<text class="m-t m-ty" x="176" y="105" text-anchor="end">110 pC</text>' +
    '<text class="m-t" x="288" y="96" text-anchor="middle">10 pC</text>';
}
function artBay() {
  var out = '<rect class="m-yf" x="150" y="38" width="156" height="5"/>';
  [182, 228, 274].forEach(function (x) {
    out += '<path class="m-l" d="M' + x + ' 43V66M' + x + ' 88V118"/>' +
      '<rect class="m-yf" x="' + (x - 11) + '" y="66" width="22" height="22"/>' +
      '<path class="m-sf" d="M' + (x - 8) + ' 118H' + (x + 8) + 'L' + x + ' 132Z"/>';
  });
  return out;
}
/* A fault current that starts at a voltage zero: an AC component plus a DC component (orange) that decays, so the first peak is the highest.
   Drawn for a time constant of 2.25 periods (45 ms at 50 Hz). The two numbers are the episode's example. */
function artPeak() {
  var A = 21, T = 46, tau = 2.25 * T, y0 = 104, wave = [], dc = [];
  for (var x = 150; x <= 300; x += 2) {
    var e = Math.exp(-(x - 150) / tau);
    wave.push(x + ',' + f1(y0 - A * (e - Math.cos(2 * Math.PI * (x - 150) / T))));
    dc.push(x + ',' + f1(y0 - A * e));
  }
  var top = y0 - A * (Math.exp(-0.5 * T / tau) + 1);
  return '<path class="m-f" d="M150 ' + y0 + 'H300M150 ' + (y0 - 2 * A - 6) + 'V' + (y0 + A + 8) + '"/>' +
    '<polyline class="m-o" points="' + dc.join(' ') + '"/><polyline class="m-y" points="' + wave.join(' ') + '"/>' +
    '<circle class="m-yf" cx="' + (150 + T / 2) + '" cy="' + f1(top) + '" r="4.5"/>' +
    '<text class="m-t m-ty" x="' + (150 + T / 2 + 10) + '" y="' + f1(top - 2) + '">100 kA</text>' +
    '<text class="m-t" x="300" y="' + (y0 + A + 22) + '" text-anchor="end">40 kA RMS</text>';
}
/* The bias-differential plane: restraining current across, differential current up. The 200 % line (all currents flowing in), the episode's
   example characteristic (start current 0.3 pu, then 30 %, in yellow), point A of the external fault below it and point B of the internal fault above it.
   Drawn to an even scale of 6.5 px per 0.1 pu on both axes up to 1.9 pu; A is shown at the same ratio, 3 %, nearer the origin. */
function artBias() {
  var X = function (r) { return 156 + r * 65; }, Y = function (d) { return 146 - d * 65; };
  return '<path class="m-f" d="M156 22V146H300"/>' +
    '<path class="m-l" d="M156 146L' + f1(X(0.95)) + ' ' + f1(Y(1.9)) + '"/>' +
    '<polyline class="m-y" points="156,' + f1(Y(0.3)) + ' ' + f1(X(1.0)) + ',' + f1(Y(0.3)) + ' ' + f1(X(2.2)) + ',' + f1(Y(0.66)) + '"/>' +
    '<circle class="m-of" cx="' + f1(X(1.9)) + '" cy="' + f1(Y(0.057)) + '" r="4"/>' +
    '<circle class="m-yf" cx="' + f1(X(1.25)) + '" cy="' + f1(Y(0.5)) + '" r="4.5"/>' +
    '<text class="m-t m-ty" x="' + f1(X(1.25) - 6) + '" y="' + f1(Y(0.5) - 10) + '" text-anchor="middle">B</text>' +
    '<text class="m-t" x="' + f1(X(1.9)) + '" y="' + f1(Y(0.057) - 9) + '" text-anchor="middle">A</text>' +
    '<text class="m-t" x="300" y="' + f1(Y(0.66) - 8) + '" text-anchor="end">30 %</text>';
}
/* A frequency response in dB against frequency on a log axis, drawn from a small circuit model (an illustration, as in the episode): the
   baseline curve in steel, and the same curve with one resonance moved lower, in yellow, where a winding has moved. */
function artFra() {
  function db(f, shift) {
    var r = [[0.12, 0.35], [0.42, 0.22], [0.72, 0.18]], v = -0.25 - 0.35 * f;
    for (var i = 0; i < r.length; i++) { var c = r[i][0] - (i === 1 ? shift : 0), d = (f - c) / 0.035; v -= r[i][1] / (1 + d * d); }
    return v;
  }
  function line(shift) { var p = []; for (var i = 0; i <= 60; i++) { var f = i / 60; p.push(f1(156 + f * 144) + ',' + f1(52 - db(f, shift) * 82)); } return p.join(' '); }
  return '<path class="m-f" d="M156 22V146H300"/>' +
    '<polyline class="m-l" points="' + line(0) + '"/>' +
    '<polyline class="m-y" points="' + line(0.06) + '"/>' +
    '<text class="m-t" x="300" y="34" text-anchor="end">dB</text>' +
    '<text class="m-t m-ty" x="' + f1(156 + 0.36 * 144) + '" y="140" text-anchor="middle">moved</text>';
}
/* A voltage scale in per cent of Ua with the limits of IEC 62271-1, 6.9: the opening release's band from 70 % to 110 % in yellow, the closing
   release's from 85 %, the 35 % of the under-voltage release, and a coil with its plunger. */
function artTrip() {
  var Y = function (p) { return 146 - (p - 20) * 1.1; };
  return '<path class="m-f" d="M236 22V146"/>' +
    '<path class="m-y" d="M236 ' + f1(Y(70)) + 'V' + f1(Y(110)) + '" style="stroke-width:8"/>' +
    '<path class="m-l" d="M250 ' + f1(Y(85)) + 'V' + f1(Y(110)) + '" style="stroke-width:5"/>' +
    '<path class="m-f" d="M228 ' + f1(Y(35)) + 'H244"/>' +
    '<text class="m-t m-ty" x="226" y="' + f1(Y(70) + 4) + '" text-anchor="end">70 %</text>' +
    '<text class="m-t" x="226" y="' + f1(Y(110) + 4) + '" text-anchor="end">110 %</text>' +
    '<text class="m-t" x="226" y="' + f1(Y(35) + 4) + '" text-anchor="end">35 %</text>' +
    '<rect class="m-l" x="164" y="58" width="34" height="56" rx="4"/><path class="m-f" d="M164 66H198M164 76H198M164 86H198M164 96H198M164 106H198"/>' +
    '<rect class="m-yf" x="175" y="34" width="12" height="40"/>';
}
/* A metal-oxide arrester between line and earth: a stack of MO blocks, and beside it a voltage scale with Uc (continuous) and Ur (10 s). */
function artArrester() {
  var o = '<path class="m-l" d="M182 22V36M182 128V140M170 140H194M174 145H190M178 150H186"/>';
  for (var i = 0; i < 5; i++) o += '<rect class="' + (i === 2 ? 'm-yf' : 'm-l') + '" x="170" y="' + (38 + i * 18) + '" width="24" height="15" rx="2"/>';
  return o + '<path class="m-f" d="M226 22V146"/>' +
    '<path class="m-l" d="M220 92H300"/><text class="m-t" x="300" y="86" text-anchor="end">Uc</text>' +
    '<path class="m-y" d="M220 58H300" style="stroke-width:4"/><text class="m-t m-ty" x="300" y="52" text-anchor="end">Ur · 10 s</text>';
}
/* The operating sequence as a position trace: closed (up) and open (down), O, a short pause, CO, a long pause, CO; the short pause in yellow. */
function artSeq() {
  var hi = 52, lo = 112, p = [[156, hi], [170, hi], [170, lo], [196, lo], [196, hi], [204, hi], [204, lo], [262, lo], [262, hi], [270, hi], [270, lo], [300, lo]];
  return '<path class="m-f" d="M156 22V146H300"/>' +
    '<polyline class="m-l" points="' + p.map(function (q) { return q.join(','); }).join(' ') + '"/>' +
    '<path class="m-y" d="M170 128H196" style="stroke-width:4"/><text class="m-t m-ty" x="183" y="144" text-anchor="middle">t</text>' +
    '<text class="m-t" x="233" y="144" text-anchor="middle">t′</text>' +
    '<text class="m-t" x="170" y="40" text-anchor="middle">O</text><text class="m-t" x="200" y="40" text-anchor="middle">CO</text><text class="m-t" x="266" y="40" text-anchor="middle">CO</text>';
}
/* One slow cycle in yellow over the many cycles of a power-frequency voltage on the same time axis: 0.1 Hz against 50 Hz (a sketch: the real
   ratio is 500 cycles to one). */
function artVlf() {
  var fast = [], slow = [], i;
  for (i = 0; i <= 288; i++) fast.push(f1(156 + i / 2) + ',' + f1(84 - 18 * Math.sin(i / 288 * 2 * Math.PI * 12)));
  for (i = 0; i <= 72; i++) slow.push((156 + i * 2) + ',' + f1(84 - 46 * Math.sin(i / 72 * 2 * Math.PI)));
  return '<path class="m-f" d="M156 22V146M156 84H300"/>' +
    '<polyline class="m-l" style="stroke-width:1.2" points="' + fast.join(' ') + '"/>' +
    '<polyline class="m-y" points="' + slow.join(' ') + '"/>' +
    '<text class="m-t m-ty" x="300" y="36" text-anchor="end">0.1 Hz</text>' +
    '<text class="m-t" x="164" y="142">50 Hz</text>';
}
/* A surface-potential curve over a buried grid during an earth fault (a sketch, not to scale): the ground potential rise as a dashed
   level, the touch voltage as the gap under it inside a mesh, the step voltage as the drop across one pace outside the grid. */
function artEarth() {
  return '<path class="m-f" d="M156 124H300"/>' +
    '<path class="m-l" style="stroke-width:1.6" d="M166 136H246M166 130V142M186 130V142M206 130V142M226 130V142M246 130V142"/>' +
    '<path class="m-o" style="stroke-width:1.8;stroke-dasharray:6 5" d="M156 38H300"/>' +
    '<path class="m-y" d="M156 62C162 62 164 46 172 46S186 66 196 66S210 46 220 46S234 60 242 62C258 66 266 104 300 116"/>' +
    '<path class="m-l" style="stroke-width:1.6" d="M196 40V64M191 40H201M191 64H201"/>' +
    '<path class="m-l" style="stroke-width:1.6" d="M262 86H284V108M257 86H262M284 108H289"/>' +
    '<text class="m-t" x="300" y="31" text-anchor="end">GPR</text>';
}
/* Two inverse-time curves on one current axis (curve A, the episode's example: R1 400 A at TMS 0.10, R2 600 A at TMS 0.15), each drawn up
   to 20 times its setting, and the gap between them at 4800 A: 0.22 s. Logarithmic axes, 1200 A to 12 000 A and 0.15 s to 2 s. */
function artGrade() {
  var X = function (i) { return 156 + Math.log(i / 1200) / Math.log(10) * 144; }, Y = function (t) { return 146 - Math.log(t / 0.15) / Math.log(2 / 0.15) * 120; };
  function pts(gs, tms) { var p = [], i, c, top = 20 * gs; for (i = 0; i <= 40; i++) { c = 1200 * Math.pow(top / 1200, i / 40); p.push(f1(X(c)) + ',' + f1(Y(opTime('A', c / gs, tms)))); } return p.join(' '); }
  var x = X(4800), y1 = Y(opTime('A', 12, 0.1)), y2 = Y(opTime('A', 8, 0.15));
  return '<path class="m-f" d="M156 22V146H300"/>' +
    '<polyline class="m-l" points="' + pts(400, 0.1) + '"/><polyline class="m-y" points="' + pts(600, 0.15) + '"/>' +
    '<path class="m-o" style="stroke-width:3" d="M' + f1(x) + ' ' + f1(y2) + 'V' + f1(y1) + '"/>' +
    '<circle class="m-yf" cx="' + f1(x) + '" cy="' + f1(y2) + '" r="4.5"/><circle class="m-sf" cx="' + f1(x) + '" cy="' + f1(y1) + '" r="4.5"/>' +
    '<text class="m-t" x="' + f1(x + 8) + '" y="' + f1(y2 - 9) + '">0.22 s</text>' +
    '<text class="m-t m-ty" x="204" y="62">R2</text><text class="m-t" x="176" y="120">R1</text>';
}
/* One closed pole measured with four leads (a sketch): the current leads at the ends, the sensing leads inside them, and the reading of
   the episode's assumed example, 40.0 µΩ. */
function artOhm() {
  return '<path class="m-l" style="stroke-width:5" d="M162 48H294"/>' +
    '<path class="m-f" d="M200 37V59M228 37V59M256 37V59"/>' +
    '<path class="m-l" style="stroke-width:1.6" d="M168 48V124H190M288 48V124H266"/>' +
    '<path class="m-y" style="stroke-width:1.6" d="M184 48V92H206V106M272 48V92H250V106"/>' +
    '<circle class="m-sf" cx="168" cy="48" r="4.5"/><circle class="m-sf" cx="288" cy="48" r="4.5"/>' +
    '<circle class="m-yf" cx="184" cy="48" r="4.5"/><circle class="m-yf" cx="272" cy="48" r="4.5"/>' +
    '<rect class="m-f" x="190" y="106" width="76" height="36" rx="3"/>' +
    '<text class="m-t m-ty" x="228" y="130" text-anchor="middle">40.0 µΩ</text>';
}
/* The impedance plane with a line on it, and the edge of Zone 1 as a band on that line: the episode's assumed example, 80 % of the line
   with an assumed ±5 %, so 76 % to 84 %. A sketch: no shape of a zone is drawn. */
function artZone() {
  var ox = 172, oy = 146, a = 66 * Math.PI / 180, len = 132, c = Math.cos(a), s = Math.sin(a);
  function px(k) { return ox + len * k * c; }
  function py(k) { return oy - len * k * s; }
  function P(k) { return f1(px(k)) + ' ' + f1(py(k)); }
  return '<path class="m-f" d="M' + ox + ' 20V' + oy + 'H302"/>' +
    '<path class="m-l" style="stroke-width:3" d="M' + ox + ' ' + oy + 'L' + P(1) + '"/>' +
    '<path class="m-y" style="stroke-width:14;opacity:.5;stroke-linecap:butt" d="M' + P(0.7) + 'L' + P(0.9) + '"/>' +
    '<path class="m-y" style="stroke-width:1.6" d="M' + f1(px(0.8) - 12) + ' ' + f1(py(0.8) + 5.3) + 'L' + f1(px(0.8) + 12) + ' ' + f1(py(0.8) - 5.3) + '"/>' +
    '<circle class="m-sf" cx="' + f1(px(1)) + '" cy="' + f1(py(1)) + '" r="4.5"/><circle class="m-yf" cx="' + f1(px(0.8)) + '" cy="' + f1(py(0.8)) + '" r="4.5"/>' +
    '<text class="m-t m-ty" x="' + f1(px(0.8) + 18) + '" y="' + f1(py(0.8) + 9) + '">76 to 84 %</text>' +
    '<text class="m-t" x="296" y="138" text-anchor="end">R</text><text class="m-t" x="' + (ox + 9) + '" y="30">X</text>';
}
/* The same 12 % of three different things, as in the episode: three bars (two reference impedances and a rated voltage; their lengths
   are a sketch), each with its first 12 % marked. The 12 % is the episode's assumed example. */
function artPct() {
  function bar(y, w) { return '<rect class="m-f" x="162" y="' + y + '" width="' + w + '" height="15" rx="2"/><rect class="m-yf" x="162" y="' + y + '" width="' + f1(w * 0.12) + '" height="15" rx="2"/>'; }
  return bar(34, 136) + bar(62, 92) + bar(90, 114) +
    '<text class="m-t m-big m-ty" x="162" y="138">12 %</text><text class="m-t" x="214" y="138">of what?</text>';
}
/* The four cooling letters of the episode's example, each in its own box, and the limit behind them: 60 K at the top of the liquid
   (IEC 60076-2:2011, Table 1). The first two letters describe the liquid inside, the last two the medium outside: hence the gap. */
function artCool() {
  function box(x, ch, on) { return '<rect class="' + (on ? 'm-y' : 'm-f') + '" x="' + x + '" y="34" width="28" height="36" rx="3"/><text class="m-t m-big' + (on ? ' m-ty' : '') + '" x="' + (x + 14) + '" y="60" text-anchor="middle">' + ch + '</text>'; }
  return box(160, 'O', true) + box(192, 'N', true) + box(232, 'A', false) + box(264, 'N', false) +
    '<path class="m-l" d="M160 84H220M232 84H292"/><text class="m-t" x="160" y="102">inside</text><text class="m-t" x="232" y="102">outside</text>' +
    '<text class="m-t m-big m-ty" x="160" y="140">60 K</text><text class="m-t" x="212" y="140">behind them</text>';
}
/* Five ticked boxes for the five kinds of test, the last one lit (the test on the system as installed), over a sketch of a cable system:
   two terminations and one joint. A sketch; the definitions are in IEC 62067:2022, 3.2.1 to 3.2.6. */
function artTests() {
  var out = '', i, x, on;
  for (i = 0; i < 5; i++) {
    x = 160 + i * 28; on = i === 4;
    out += '<rect class="' + (on ? 'm-y' : 'm-f') + '" style="stroke-width:' + (on ? 2.5 : 1.5) + '" x="' + x + '" y="28" width="20" height="20" rx="3"/><path class="' + (on ? 'm-y' : 'm-l') + '" style="stroke-width:2" d="M' + (x + 5) + ' 38l4 4l7 -8"/>';
  }
  return out + '<path class="m-l" style="stroke-width:3" d="M170 84H286"/><rect class="m-f" x="162" y="66" width="9" height="36" rx="2"/><rect class="m-f" x="285" y="66" width="9" height="36" rx="2"/>' +
    '<rect class="m-y" style="stroke-width:2" x="218" y="76" width="20" height="16" rx="4"/>' +
    '<text class="m-t m-big m-ty" x="160" y="126">5 kinds of test</text><text class="m-t" x="160" y="146">who proves what?</text>';
}
/* Three phasors to earth: thin where they stood before the fault, and two long ones in yellow for the healthy phases during it, with a bolt
   on the faulted phase and the earth symbol at the centre. A sketch of the limit with no path to earth; the factor is defined in
   IEC 60071-1:2019, 3.15. */
function artEfk() {
  return '<path class="m-l" d="M250 72H278M250 72L236 96.2M250 72L236 47.8"/><path class="m-y" style="stroke-width:3" d="M250 72L208 96.2M250 72L208 47.8"/>' +
    '<path class="m-y" style="stroke-width:2" d="M290 56l-8 13h7l-6 13"/><path class="m-l" d="M250 72v12M241 84h18M244.5 88.5h11M247.5 93h5"/>' +
    '<text class="m-t m-big m-ty" x="160" y="126">k = ?</text><text class="m-t" x="160" y="146">one phase to earth</text>';
}
/* The rating plate of a voltage transformer with assumed data, its last line lit: the rated voltage factor and its rated time, which
   "should be marked" (IEC 61869-3:2011, 6.13.302.1). A sketch. */
function artRvf() {
  return '<rect class="m-l" x="162" y="28" width="136" height="86" rx="3"/><text class="m-t" x="174" y="48">50 VA</text><text class="m-t" x="174" y="66">0.5 / 3P</text><path class="m-f" d="M162 76H298"/>' +
    '<rect class="m-y" style="stroke-width:2" x="169" y="83" width="122" height="24" rx="3"/><text class="m-t m-big m-ty" x="230" y="101" text-anchor="middle">1.9 · 8 h</text>' +
    '<text class="m-t m-big m-ty" x="162" y="140">1.9</text><text class="m-t" x="198" y="140">times what?</text>';
}
/* A tapped winding with its tapping leads and a selector on one of them, the core, and an untapped winding: the pair whose ratio the test
   measures on each tapping (IEC 60076-1:2011, 11.3). A sketch. */
function artRatio() {
  var out = '<path class="m-l" d="M172 30l22 5l-22 5l22 5l-22 5l22 5l-22 5l22 5l-22 5l22 5l-22 5l22 5l-22 5l22 5"/>', i, y;
  for (i = 0; i < 5; i++) { y = 35 + i * 10; out += '<path class="m-f" d="M194 ' + y + 'H212"/><circle class="' + (i === 1 ? 'm-y' : 'm-f') + '" style="stroke-width:' + (i === 1 ? 2.5 : 1.5) + '" cx="216" cy="' + y + '" r="' + (i === 1 ? 4 : 3) + '"/>'; }
  return out + '<path class="m-y" style="stroke-width:3" d="M220 47L238 62"/><path class="m-y" style="stroke-width:2" d="M238 62V100"/>' +
    '<path class="m-f" style="stroke-width:3" d="M250 26V104M256 26V104"/>' +
    '<path class="m-l" d="M268 40l22 5l-22 5l22 5l-22 5l22 5l-22 5l22 5l-22 5l22 5"/>' +
    '<text class="m-t m-big m-ty" x="160" y="126">± 0.5 %</text><text class="m-t" x="160" y="146">of what?</text>';
}
/* A voltage that has risen above the setting of an overvoltage relay and has come back below it, but not below the reset value: the start
   lamp is still on (IEC 60255-127:2010, 3.10 and 4.4.2.2). A sketch. */
function artReset() {
  return '<path class="m-l" d="M162 54H300"/><path class="m-f" style="stroke-dasharray:5 4" d="M162 76H300"/>' +
    '<path class="m-f" style="stroke-width:2" d="M164 98L190 54"/><path class="m-y" style="stroke-width:3" d="M190 54L204 32L232 32L252 66H274"/>' +
    '<circle class="m-y" style="stroke-width:2.5" cx="286" cy="66" r="6"/><path class="m-y" style="stroke-width:1.5" d="M286 54V50M296 58l3 -3M276 58l-3 -3"/>' +
    '<text class="m-t m-big m-ty" x="160" y="126">still on?</text><text class="m-t" x="160" y="146">back below the setting</text>';
}
/* The right triangle of active, reactive and apparent power (IEC 60050-131, 131-11-39 and 131-11-41). 40, 30 and 50 are the episode's
   assumed example, drawn to scale. A sketch. */
function artPqs() {
  return '<path class="m-f" d="M264 100V92H272"/><path class="m-f" d="M202 100A26 26 0 0 0 196.8 84.4"/>' +
    '<path class="m-l" d="M176 100L272 28"/><path class="m-f" style="stroke-width:2.5;stroke-dasharray:6 4" d="M272 100V28"/><path class="m-y" style="stroke-width:3" d="M176 100H272"/>' +
    '<text class="m-t" x="216" y="58" text-anchor="end">50</text><text class="m-t" x="280" y="68">30</text><text class="m-t m-ty" x="224" y="92" text-anchor="middle">40</text>' +
    '<text class="m-t m-big m-ty" x="160" y="126">40 + 30 = 50?</text><text class="m-t" x="160" y="146">three names for power</text>';
}
/* The current of a real insulation: it leads the voltage by a little less than 90 degrees. What is missing is the loss angle
   (IEC 62631-2-1:2018, 4.1; IEV 151-15-48). The angle is drawn far too large. A sketch. */
function artTand() {
  return '<path class="m-f" d="M176 100H288"/><path class="m-f" style="stroke-dasharray:5 4" d="M176 100V26"/>' +
    '<path class="m-y" style="stroke-width:3" d="M176 100L196 30"/><path class="m-l" d="M176 48A52 52 0 0 1 190.3 50"/>' +
    '<text class="m-t m-ty" x="179" y="43">δ</text><text class="m-t" x="288" y="94" text-anchor="end">U</text><text class="m-t" x="202" y="38">I</text>' +
    '<text class="m-t m-big m-ty" x="160" y="126">tan δ = 0.001</text><text class="m-t" x="160" y="146">watts inside the vars</text>';
}
var ART = { curve: artCurve, clock: artClock, knee: artKnee, spike: artSpike, plate: artPlate, ramp: artRamp, links: artLinks, diff: artDiff, polarity: artPolarity, gis: artGis, bay: artBay, charge: artCharge, pd: artPd, peak: artPeak, bias: artBias, fra: artFra, trip: artTrip, arrester: artArrester, seq: artSeq, vlf: artVlf, earth: artEarth, grade: artGrade, ohm: artOhm, zone: artZone, pct: artPct, cool: artCool, tests: artTests, efk: artEfk, rvf: artRvf, ratio: artRatio, reset: artReset, pqs: artPqs, tand: artTand };
function motifArt(name) { return (ART[name] || artBay)(); }

/* ---------- the home page drawing: the three areas as feeder bays on a 380 kV busbar ---------- */
function splitLabel(name) {
  name = str(name).trim();
  var i = name.indexOf(' & ');
  if (i > 0) return [name.slice(0, i + 2), name.slice(i + 3)];
  if (name.length > 15 && name.indexOf(' ') > 0) {
    var mid = name.length / 2, best = -1;
    for (var k = 0; k < name.length; k++) if (name.charAt(k) === ' ' && (best < 0 || Math.abs(k - mid) < Math.abs(best - mid))) best = k;
    return [name.slice(0, best), name.slice(best + 1)];
  }
  return [name];
}
function heroSld(data) {
  var lib = libraryVideos(data), lp = libraryPage(data);
  var areas = data.areas.slice(0, 4);
  var n = Math.max(1, areas.length);
  var o = '<svg class="sld" viewBox="0 0 720 460" role="group" aria-label="The academy drawn as a single-line diagram: one feeder bay for each subject area">';
  o += '<defs><pattern id="sld-minor" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" class="sld-g1"/></pattern>' +
    '<pattern id="sld-major" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" class="sld-g2"/></pattern></defs>';
  o += '<rect x="26" y="26" width="668" height="408" fill="url(#sld-minor)"/><rect x="26" y="26" width="668" height="408" fill="url(#sld-major)"/>';
  o += '<rect class="sld-f1" x="6" y="6" width="708" height="448"/><rect class="sld-f2" x="26" y="26" width="668" height="408"/>';
  var k, ticks = '', labels = '';
  for (k = 1; k < 8; k++) { var tx = 26 + k * 83.5; ticks += 'M' + tx + ' 6V26M' + tx + ' 434V454'; }
  for (k = 1; k < 4; k++) { var ty = 26 + k * 102; ticks += 'M6 ' + ty + 'H26M694 ' + ty + 'H714'; }
  o += '<path class="sld-f1" d="' + ticks + '"/>';
  for (k = 0; k < 8; k++) { var lx = f1(26 + (k + 0.5) * 83.5); labels += '<text x="' + lx + '" y="20">' + (k + 1) + '</text><text x="' + lx + '" y="448">' + (k + 1) + '</text>'; }
  for (k = 0; k < 4; k++) { var ly = 26 + (k + 0.5) * 102 + 4; labels += '<text x="16" y="' + ly + '">' + 'ABCD'.charAt(k) + '</text><text x="704" y="' + ly + '">' + 'ABCD'.charAt(k) + '</text>'; }
  o += '<g class="sld-zone" aria-hidden="true">' + labels + '</g>';
  /* incomer */
  o += '<g class="sld-in" aria-hidden="true"><path class="sld-w" d="M112 76V98M112 124V146"/><rect class="sld-cb" x="99" y="98" width="26" height="26"/>' +
    '<path class="sld-a" d="M103 78H121L112 60Z"/><text class="sld-n" x="130" y="74">380 kV OHL</text></g>';
  /* busbar */
  o += '<rect class="sld-bus" x="60" y="146" width="600" height="8"/><text class="sld-n" x="660" y="136" text-anchor="end" aria-hidden="true">380 kV · BB1</text>';
  /* one bay for each area */
  areas.forEach(function (a, i) {
    var x = Math.round(60 + 600 * (i + 0.5) / n);
    var count = lib.filter(function (v) { return v.area === a.id; }).length;
    var parts = splitLabel(a.name);
    o += '<' + (lp ? 'a href="' + esc(areaHref(data, lp, a.id)) + '"' : 'g') + ' class="sld-bay" style="--d:' + (0.7 + i * 0.28).toFixed(2) + 's;--c:' + AREA_COLORS[a.color] + '" aria-label="' + esc(a.name) + ': ' + esc(plur(data, count)) + '">' +
      '<rect class="sld-hit" x="' + (x - 104) + '" y="156" width="208" height="206"/>' +
      '<path class="sld-w" d="M' + x + ' 154V174M' + (x - 9) + ' 174H' + (x + 9) + 'M' + x + ' 204V214"/>' +
      '<path class="sld-blade" style="transform-origin:' + x + 'px 204px" d="M' + x + ' 204V174"/>' +
      '<rect class="sld-cb" x="' + (x - 13) + '" y="214" width="26" height="26"/>' +
      '<path class="sld-w sld-live" d="M' + x + ' 240V262"/>' +
      '<path class="sld-a sld-live" d="M' + (x - 9) + ' 262H' + (x + 9) + 'L' + x + ' 280Z"/>' +
      '<text class="sld-t" x="' + x + '" y="310">' + esc(parts[0]) + '</text>' +
      (parts[1] ? '<text class="sld-t" x="' + x + '" y="334">' + esc(parts[1]) + '</text>' : '') +
      '<text class="sld-c" x="' + x + '" y="' + (parts[1] ? 358 : 334) + '">' + esc(plur(data, count).toUpperCase()) + '</text></' + (lp ? 'a' : 'g') + '>';
  });
  /* title block, as on the channel banner */
  o += '<g class="sld-tb" aria-hidden="true"><rect x="458" y="372" width="236" height="62"/><path d="M458 392.7H694M458 413.3H694M518 372V434"/>' +
    '<text x="466" y="386.5">TITLE</text><text x="526" y="386.5">' + esc(brandName(data).toUpperCase().slice(0, 27)) + '</text>' +
    '<text x="466" y="407">DRAWN</text><text x="526" y="407">' + esc(str(data.site.presenter.name).replace(/^Eng\.\s*/i, '').toUpperCase().slice(0, 27)) + '</text>' +
    '<text x="466" y="427.5">SHEET</text><text x="526" y="427.5">1 OF 1 · NTS</text></g>';
  return o + '</svg>';
}

/* ---------- public pages ----------
   Every page is a list of sections. In edit mode (owner only) each text carries data-ed, the address
   of its place in the content, so typing on the page changes the draft directly. */
function edAttr(path, ph, multi) {
  return ' data-ed="' + path + '" contenteditable="plaintext-only" spellcheck="true" role="textbox" aria-label="' + esc(ph || 'Text') + '"' +
    (multi ? ' data-multi="1" aria-multiline="true"' : '') + ' data-ph="' + esc(ph || 'Type here') + '"';
}
function paras(text) {
  return str(text).split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean)
    .map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
}
/* One piece of text: plain for visitors, editable in place for the owner. */
function tx(ctx, tag, cls, path, value, o) {
  o = o || {};
  if (!ctx.edit) {
    if (!str(value).trim()) return '';
    var shown = o.fill ? fill(value, o.fill) : str(value);
    return '<' + tag + (cls ? ' class="' + cls + '"' : '') + '>' + (o.html ? o.html(shown) : o.multi ? paras(shown) : esc(shown)) + '</' + tag + '>';
  }
  return '<' + tag + ' class="' + (cls ? cls + ' ' : '') + (o.multi ? 'ed-multi' : 'ed-line') + '"' + edAttr(path, o.ph, o.multi) +
    (o.fill && str(value).indexOf('{') > -1 ? ' title="The words in curly brackets are replaced with the live figures."' : '') + '>' + esc(value) + '</' + tag + '>';
}
function listEd(ctx, tag, cls, path, items, ph) {
  if (!ctx.edit) {
    var real = items.filter(function (x) { return str(x).trim(); });
    return real.length ? '<' + tag + ' class="' + cls + '">' + real.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</' + tag + '>' : '';
  }
  return '<' + tag + ' class="' + cls + ' ed-list">' + items.map(function (x, i) {
    return '<li' + edAttr(path + '.' + i, ph || 'Type here') + ' data-li="' + path + '">' + esc(x) + '</li>';
  }).join('') + '</' + tag + '>' +
    '<p class="ed-tools"><button type="button" class="ed-b" data-act="li-add" data-path="' + path + '">' + ICON.plus + 'Add a line</button><span>Enter adds a line. Backspace on an empty line removes it.</span></p>';
}
function areaSq(data, id) { return '<span class="sq" style="--c:' + areaColor(data, id) + '"></span>'; }
function areaName(data, id) { var a = areaOf(data, id); return a ? a.name : L(data, 'episodeWord'); }

function poster(data, v, opts) {
  opts = opts || {};
  var img = blobUrl(v.media.poster);
  return '<span class="poster" style="--c:' + areaColor(data, v.area) + '">' +
    '<svg class="poster-art" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' + motifArt(v.media.motif) + '</svg>' +
    (img ? '<img class="poster-img" src="' + img + '" alt="" loading="lazy" decoding="async">' : '') +
    (epNo(v) ? '<span class="poster-no">' + epNo(v) + '</span>' : '') +
    (v.duration ? '<span class="poster-dur">' + esc(v.duration) + '</span>' : '') +
    (opts.play ? '<span class="poster-play">' + ICON.play + '</span>' : '') +
    '<span class="poster-seen">' + ICON.check + esc(L(data, 'seen')) + '</span>' +
    '</span>';
}
/* A place for a number from the counting service (public website only). It stays hidden until the number arrives.
   key: 'visitors' for the whole site, 'video-<id>' for an episode. own: this page is the one that counts for the key. */
function countSlot(key, kind, own) {
  if (!MODE.path || !MODE.counter || !/^[A-Za-z0-9_.-]{3,64}$/.test(key)) return '';
  return '<span class="cnt" data-count="' + key + '" data-kind="' + kind + '"' + (own ? ' data-hit="1"' : '') + ' hidden></span>';
}
function epCard(data, v) {
  var ref = firstRef(v);
  return '<a class="ep" href="' + epHref(v) + '" data-vid="' + esc(v.id) + '">' +
    poster(data, v, { play: true }) +
    '<span class="ep-body">' +
    '<span class="meta">' + areaSq(data, v.area) + '<span>' + esc(areaName(data, v.area)) + '</span>' + (v.date ? '<i>·</i><span>' + fmtDate(v.date) + '</span>' : '') + countSlot('video-' + v.id, 'views', false) + '</span>' +
    '<span class="ep-title">' + esc(v.title) + '</span>' +
    (ref ? '<span class="ep-ref">' + esc(ref) + '</span>' : '') +
    '</span></a>';
}
function epRow(data, v) {
  return '<a class="row-ep" href="' + epHref(v) + '" data-vid="' + esc(v.id) + '">' +
    '<span class="row-no">' + (epNo(v) || '·') + '</span>' +
    '<span class="row-t">' + esc(v.title) + '</span>' +
    '<span class="row-d">' + (v.duration ? esc(v.duration) : '') + '</span>' +
    '<span class="row-seen" aria-hidden="true">' + ICON.check + '</span></a>';
}
function socialLinks(K, cls) {
  var items = [['youtube', 'YouTube'], ['linkedin', 'LinkedIn'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok']], out = '';
  items.forEach(function (it) {
    var u = safeUrl(K[it[0]]);
    if (u) out += '<a class="' + (cls || 'btn sm') + '" href="' + esc(u) + '" target="_blank" rel="noopener">' + it[1] + ICON.ext + '</a>';
  });
  return out;
}
function btnRow(data, buttons, ctx, id, extra) {
  var o = '';
  arr(buttons).forEach(function (b) {
    if (!str(b.label).trim()) return;
    var t = hrefOf(data, b.to);
    if (!t) {
      if (ctx.edit) o += '<span class="btn off" title="This button has no destination yet. Open Options to set one.">' + esc(b.label) + '</span>';
      return;
    }
    o += '<a class="btn' + (b.pri ? ' pri' : '') + '" href="' + esc(t.href) + '"' + (t.kind === 'ext' ? ' target="_blank" rel="noopener"' : '') + '>' +
      (t.kind === 'latest' ? ICON.play : '') + esc(b.label) + (t.kind === 'ext' ? ICON.ext : (t.kind === 'page' && !b.pri ? ICON.arrow : '')) + '</a>';
  });
  o += extra || '';
  if (ctx.edit && id) o += '<button type="button" class="ed-b" data-act="blk-opt" data-id="' + id + '">' + ICON.edit + 'Buttons</button>';
  return o ? '<div class="btns">' + o + '</div>' : '';
}
function secHead(ctx, data, P, b, extra) {
  var e = tx(ctx, 'p', 'eyebrow', P + 'eyebrow', b.eyebrow, { ph: 'Small line above the heading', fill: data });
  var h = tx(ctx, 'h2', 'h2', P + 'title', b.title, { ph: 'Heading', fill: data });
  if (!e && !h && !extra) return '';
  return '<div class="sec-head"><div>' + e + h + '</div>' + (extra || '') + '</div>';
}

/* ---------- frame: header and footer ---------- */
function brandHtml(data) {
  var b = data.site.brand;
  return '<span class="brand-w">' + esc(b.pre) + (b.mark ? ' <b>' + esc(b.mark) + '</b> ' : ' ') + esc(b.post) + '</span>' + (b.tag.trim() ? '<span class="brand-t">' + esc(b.tag) + '</span>' : '');
}
function brandName(data) {
  var b = data.site.brand;
  return [b.pre, b.mark, b.post, b.tag].map(function (x) { return str(x).trim(); }).filter(Boolean).join(' ');
}
function navItems(data, cur, cls) {
  return data.pages.filter(function (p) { return p.nav && p.label.trim(); }).map(function (p) {
    if (p.kind === 'link') {
      var u = safeUrl(p.href);
      return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(p.label) + (cls ? '' : '<span class="nav-cb" aria-hidden="true"></span>') + '</a>' : '';
    }
    return '<a href="' + pageHref(data, p) + '"' + (cur === p.id ? ' class="on" aria-current="page"' : '') + '>' + esc(p.label) + (cls ? '' : '<span class="nav-cb" aria-hidden="true"></span>') + '</a>';
  }).join('');
}
function renderTop(data, route) {
  var an = data.site.announcement, anHref = safeUrl(an.href), o = '', cur = route.page || '';
  if (route.name === 'watch') { var lp = libraryPage(data); cur = lp ? lp.id : ''; }
  if (an.text.trim()) {
    o += '<div class="notice">' + (anHref ? '<a href="' + esc(anHref) + '" target="_blank" rel="noopener">' + esc(an.text) + ICON.ext + '</a>' : '<span>' + esc(an.text) + '</span>') + '</div>';
  }
  o += '<header class="top"><div class="wrap top-in">' +
    '<a class="brand" href="' + pageHref(data, startPage(data)) + '" aria-label="' + esc(brandName(data)) + ': start page">' + brandHtml(data) + '</a>' +
    '<nav class="nav" aria-label="Main"><div class="nav-in">' + navItems(data, cur) + '</div></nav>' +
    '<div class="top-act" id="top-act">' + (MODE.path && MODE.app ? appButton(data) : '') + '</div></div><div class="busbar" aria-hidden="true"></div></header>';
  return o;
}
function renderFoot(data, ctx) {
  var s = data.site, mail = s.links.email.trim();
  return '<footer class="foot"><div class="wrap foot-in">' +
    '<div class="foot-brand">' + brandHtml(data) + tx(ctx, 'p', '', 'site:tagline', s.tagline, { ph: 'A line under the name' }) + '</div>' +
    '<nav class="foot-nav" aria-label="Footer">' + navItems(data, '', 'foot') + '</nav>' +
    '<div class="foot-links">' + socialLinks(s.links, 'foot-a') + (mail ? '<span class="foot-mail">' + esc(mail) + '</span>' : '') + '</div>' +
    tx(ctx, 'p', 'foot-note', 'site:footerNote', s.footerNote, { ph: 'A note at the foot of every page' }) +
    '<p class="foot-legal">' + (ctx.edit ? '<span class="ed-line"' + edAttr('site:legal', 'Copyright line') + '>' + esc(s.legal) + '</span>' : esc(fill(s.legal, data))) +
    (data.updated ? ' · ' + esc(L(data, 'updated')) + ' ' + fmtDate(data.updated) : '') + countSlot('visitors', 'visitors', true) + '</p>' +
    (ctx.edit ? '<p class="ed-tools"><a class="ed-b" href="#studio-site">' + ICON.edit + 'Site name, colour, links and areas</a><a class="ed-b" href="#studio-pages">' + ICON.edit + 'Pages and menu</a><span>The header and footer are the same on every page.</span></p>' : '') +
    '</div></footer>';
}

/* ---------- sharing a video or a bench (public website only) ---------- */
var SHARE_TO = [
  ['WhatsApp', function (u, t) { return 'https://wa.me/?text=' + encodeURIComponent(t + ' ' + u); }],
  ['LinkedIn', function (u) { return 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(u); }],
  ['X', function (u, t) { return 'https://x.com/intent/tweet?text=' + encodeURIComponent(t) + '&url=' + encodeURIComponent(u); }],
  ['Facebook', function (u) { return 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(u); }],
  ['Telegram', function (u, t) { return 'https://t.me/share/url?url=' + encodeURIComponent(u) + '&text=' + encodeURIComponent(t); }],
  ['Email', function (u, t) { return 'mailto:?subject=' + encodeURIComponent(t) + '&body=' + encodeURIComponent(t + '\n' + u); }]
];
/* kind: 'video' or 'tool'. For a tool, id is its kind, so that the link can carry the visitor's settings. */
function shareButton(data, kind, id, title) {
  if (!MODE.path) return '';
  return '<button type="button" class="btn sm share-btn" data-act="share" data-kind="' + kind + '" data-id="' + esc(id) + '" data-title="' + esc(title) + '" aria-haspopup="dialog">' +
    ICON.share + '<span>' + esc(L(data, 'share')) + '</span></button>';
}
/* st: { title, url, copied, more: the device has its own list of apps to share with } */
function shareModal(data, st) {
  return '<div class="modal app-modal" data-act="share-close"><div class="modal-in app-box share-box" role="dialog" aria-modal="true" aria-labelledby="share-h" tabindex="-1">' +
    '<header class="drawer-h"><div><p class="eyebrow">' + esc(L(data, 'shareTitle')) + '</p><h2 id="share-h">' + esc(st.title) + '</h2></div>' +
    '<button type="button" class="btn sm" data-act="share-close" aria-label="' + esc(L(data, 'appClose')) + '">' + ICON.close + '</button></header>' +
    '<div class="app-b"><div class="share-link"><input type="text" id="share-url" readonly value="' + esc(st.url) + '" aria-label="' + esc(L(data, 'shareCopy')) + '">' +
    '<button type="button" class="btn pri" data-act="share-copy">' + (st.copied ? ICON.check + '<span role="status">' + esc(L(data, 'shareCopied')) + '</span>' : ICON.link + '<span>' + esc(L(data, 'shareCopy')) + '</span>') + '</button></div>' +
    '<p class="share-l">' + esc(L(data, 'shareWith')) + '</p><div class="share-to">' +
    SHARE_TO.map(function (s) { return '<a class="btn" href="' + esc(s[1](st.url, st.title)) + '" target="_blank" rel="noopener">' + s[0] + '</a>'; }).join('') +
    (st.more ? '<button type="button" class="btn" data-act="share-more">' + esc(L(data, 'shareMore')) + '</button>' : '') + '</div></div></div></div>';
}
/* On a video's page: the way to its bench, when the site has one for that episode. */
function benchCta(data, v) {
  var t = toolOfVideo(data, v);
  if (!t) return '';
  return '<a class="bench-cta" href="' + toolHref(data, t) + '"><span class="bench-cta-art"><svg viewBox="65 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' + motifArt(TOOL_ART[t.kind]) + '</svg></span>' +
    '<span class="bench-cta-b"><span class="eyebrow">' + esc(L(data, 'benchTry')) + '</span><strong>' + esc(t.block.title) + '</strong></span>' + ICON.arrow + '</a>';
}

/* ---------- the site as an app on the home screen (public website only) ---------- */
function appButton(data) {
  /* phones show the short word, so that the button stays on the row of the site's name */
  return '<button type="button" class="btn sm app-btn" data-act="app-open" aria-haspopup="dialog" aria-label="' + esc(L(data, 'appGet')) + '">' + ICON.install +
    '<span class="app-l">' + esc(L(data, 'appGet')) + '</span><span class="app-s">' + esc(L(data, 'appShort')) + '</span></button>';
}
var APP_STEPS = { ios: ['appIos1', 'appIos2', 'appIos3', 'appIos4'], android: ['appAnd1', 'appAnd2', 'appAnd3'], desktop: ['appDesk1'] };
var APP_NAMES = { ios: 'appOnIos', android: 'appOnAndroid', desktop: 'appOnDesktop' };
function appOsBlock(data, os, mine) {
  return '<section class="app-os' + (mine ? ' mine' : '') + '" data-os="' + os + '"><h3>' + esc(L(data, APP_NAMES[os])) + '</h3><ol class="app-steps">' +
    APP_STEPS[os].map(function (k) { return '<li>' + esc(L(data, k)) + '</li>'; }).join('') + '</ol></section>';
}
/* st: { os: 'ios' | 'android' | 'desktop', can: the browser offers its own install prompt, done: the app has just been installed } */
function appModal(data, st) {
  var os = APP_STEPS[st.os] ? st.os : 'desktop', rest = ['ios', 'android', 'desktop'].filter(function (k) { return k !== os; });
  var others = rest.map(function (k) { return appOsBlock(data, k, false); }).join('');
  var body = st.done ? '<p class="app-done" role="status">' + ICON.check + '<span>' + esc(L(data, 'appDone')) + '</span></p>' :
    (st.can ? '<p class="app-now"><button type="button" class="btn pri" data-act="app-install">' + ICON.install + esc(L(data, 'appInstall')) + '</button></p>' : '') +
    appOsBlock(data, os, true) +
    (os === 'desktop' ? others : '<details class="app-more"><summary>' + esc(L(data, 'appOther')) + '</summary>' + others + '</details>');
  return '<div class="modal app-modal" data-act="app-close"><div class="modal-in app-box" role="dialog" aria-modal="true" aria-labelledby="app-h" tabindex="-1">' +
    '<header class="drawer-h"><div><p class="eyebrow">' + esc(brandName(data)) + '</p><h2 id="app-h">' + esc(L(data, 'appTitle')) + '</h2></div>' +
    '<button type="button" class="btn sm" data-act="app-close" aria-label="' + esc(L(data, 'appClose')) + '">' + ICON.close + '</button></header>' +
    '<div class="app-b"><p class="app-intro">' + esc(L(data, 'appIntro')) + '</p>' + body + '</div></div></div>';
}

/* ---------- sections ---------- */
function taglineHtml(t) {
  var m = str(t).match(/^(.*\bto\s)(.+)$/i);
  return m ? esc(m[1]) + '<em>' + esc(m[2]) + '</em>' : esc(t);
}
function bHero(data, b, ctx) {
  var P = 'block:' + b.id + ':', st = siteStats(data), stats = '';
  b.stats.forEach(function (s, i) {
    var val = s.kind === 'episodes' ? st.episodes : s.kind === 'refs' ? st.refs : null;
    var dd = val == null ? tx(ctx, 'dd', '', P + 'stats.' + i + '.value', s.value, { ph: '0' }) : '<dd>' + val + '</dd>';
    var dt = tx(ctx, 'dt', '', P + 'stats.' + i + '.label', s.label, { ph: 'Label' });
    if (dd) stats += '<div>' + dt + dd + '</div>';
  });
  return '<section class="hero"><div class="wrap hero-in' + (b.art ? '' : ' solo') + '"><div class="hero-copy">' +
    tx(ctx, 'p', 'eyebrow', P + 'eyebrow', b.eyebrow, { ph: 'Small line above the headline' }) +
    tx(ctx, 'h1', 'hero-h', P + 'title', b.title, { ph: 'Headline', html: taglineHtml }) +
    tx(ctx, 'p', 'lead', P + 'text', b.text, { ph: 'Introduction' }) +
    tx(ctx, 'p', 'hero-by', P + 'by', b.by, { ph: 'A line under the introduction' }) +
    btnRow(data, b.buttons, ctx, b.id) +
    (stats ? '<dl class="stats">' + stats + '</dl>' : '') +
    '</div>' + (b.art ? '<div class="hero-sheet">' + heroSld(data) + '</div>' : '') + '</div></section>';
}
function bHead(data, b, ctx) {
  var P = 'block:' + b.id + ':';
  return '<section class="page-head"><div class="wrap">' +
    tx(ctx, 'p', 'eyebrow', P + 'eyebrow', b.eyebrow, { ph: 'Small line above the title', fill: data }) +
    tx(ctx, 'h1', '', P + 'title', b.title, { ph: 'Page title', fill: data }) +
    tx(ctx, 'p', 'lead', P + 'text', b.text, { ph: 'Introduction', fill: data }) + '</div></section>';
}
function bText(data, b, ctx) {
  var P = 'block:' + b.id + ':';
  return '<section class="sec"><div class="wrap">' + secHead(ctx, data, P, b) +
    tx(ctx, 'div', 'prose', P + 'text', b.text, { ph: 'Write here. Leave an empty line between paragraphs.', multi: true }) + '</div></section>';
}
function bLatest(data, b, ctx) {
  var P = 'block:' + b.id + ':', lib = sortVideos(libraryVideos(data), 'new'), latest = lib[0], lp = libraryPage(data);
  if (!latest) return ctx.edit ? '<section class="sec"><div class="wrap"><p class="ed-note">This section shows the newest video. There are no published videos yet.</p></div></section>' : '';
  var more = lp ? (ctx.edit ? '<span class="more ed-line"' + edAttr(P + 'more', 'Link to all videos') + '>' + esc(b.more) + '</span>'
    : (b.more.trim() ? '<a class="more" href="' + pageHref(data, lp) + '">' + esc(fill(b.more, data)) + ICON.arrow + '</a>' : '')) : '';
  var rest = lib.slice(1, 1 + b.count);
  return '<section class="sec"><div class="wrap">' + secHead(ctx, data, P, b, more) +
    '<div class="feature' + (rest.length ? '' : ' solo') + '"><a class="feature-main" href="' + epHref(latest) + '" data-vid="' + esc(latest.id) + '">' + poster(data, latest, { play: true }) +
    '<span class="feature-body"><span class="meta">' + areaSq(data, latest.area) + '<span>' + esc(areaName(data, latest.area)) + '</span>' + (latest.date ? '<i>·</i><span>' + fmtDate(latest.date) + '</span>' : '') + '</span>' +
    '<span class="feature-title">' + esc(latest.title) + '</span>' +
    (latest.summary ? '<span class="feature-sum">' + esc(latest.summary) + '</span>' : '') +
    (firstRef(latest) ? '<span class="ep-ref">' + esc(firstRef(latest)) + '</span>' : '') +
    '</span></a>' + (rest.length ? '<div class="feature-list">' + rest.map(function (v) { return epRow(data, v); }).join('') + '</div>' : '') + '</div></div></section>';
}
function pickVideos(data, b) {
  var lib = libraryVideos(data);
  if (b.mode === 'pick') return b.ids.map(function (id) { return videoById(data, id); }).filter(function (v) { return v && isLive(v); });
  var list = sortVideos(b.mode === 'area' ? lib.filter(function (v) { return v.area === b.area; }) : lib, 'new');
  return b.count ? list.slice(0, b.count) : list;
}
function bVideos(data, b, ctx) {
  var P = 'block:' + b.id + ':', list = pickVideos(data, b);
  if (!list.length && !ctx.edit) return '';
  return '<section class="sec"><div class="wrap">' + secHead(ctx, data, P, b) +
    (list.length ? '<div class="grid g3">' + list.map(function (v) { return epCard(data, v); }).join('') + '</div>'
      : '<p class="ed-note">No videos to show here yet. Open Options on this section to choose which videos it lists.</p>') + '</div></section>';
}
function videoHay(data, v) {
  return [v.title, v.summary, v.points.join(' '), v.tags.join(' '), v.refs.join(' '), areaName(data, v.area), epNo(v), v.chapters.map(function (c) { return c.label; }).join(' ')].join(' ').toLowerCase();
}
function filterVideos(data, list, lib) {
  var words = str(lib.q).toLowerCase().split(/\s+/).filter(Boolean);
  var seen = lib.unseen ? obj(lib.seen) : null;
  var out = list.filter(function (v) {
    if (lib.area && v.area !== lib.area) return false;
    if (seen && seen[v.id]) return false;
    if (!words.length) return true;
    var hay = videoHay(data, v);
    for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) < 0) return false;
    return true;
  });
  return sortVideos(out, lib.sort);
}
function libGrid(data, list, lib) {
  if (!list.length) {
    return '<div class="empty"><p class="empty-h">' + esc(lib.unseen && !str(lib.q).trim() ? L(data, 'allSeen') : L(data, 'noMatch')) + '</p>' +
      '<p>' + esc(L(data, 'noMatchHint')) + '</p><button class="btn" type="button" data-act="lib-clear">' + esc(L(data, 'clear')) + '</button></div>';
  }
  return '<div class="grid g3">' + list.map(function (v) { return epCard(data, v); }).join('') + '</div>';
}
function libCount(data, list, all) {
  return list.length === all.length ? plur(data, all.length) : list.length + ' / ' + plur(data, all.length);
}
function bLibrary(data, b, ctx, page) {
  var lib = ctx.lib || { q: '', area: '', sort: 'new', unseen: false }, all = libraryVideos(data), list = filterVideos(data, all, lib), base = pageHref(data, page);
  return '<section class="sec tight"><div class="wrap">' +
    (ctx.edit ? '<p class="ed-tools"><button type="button" class="ed-b" data-act="st-new-video">' + ICON.plus + 'Add a video</button><span>Open a video to change its texts. Its file and links are under "Video file, links and details".</span></p>' : '') +
    '<div class="toolbar">' +
    '<label class="search" for="lib-q">' + ICON.search + '<span class="vh">Search</span><input id="lib-q" type="search" placeholder="' + esc(L(data, 'search')) + '" value="' + esc(lib.q) + '" autocomplete="off"></label>' +
    '<nav class="chips" aria-label="Filter by area"><a class="chip-b' + (!lib.area ? ' on' : '') + '" href="' + base + '"' + (!lib.area ? ' aria-current="true"' : '') + '>' + esc(L(data, 'all')) + '</a>' +
    data.areas.map(function (a) {
      return '<a class="chip-b' + (lib.area === a.id ? ' on' : '') + '" href="' + esc(areaHref(data, page, a.id)) + '"' + (lib.area === a.id ? ' aria-current="true"' : '') + '>' + areaSq(data, a.id) + esc(a.name) + '</a>';
    }).join('') + '</nav>' +
    '<div class="toolbar-r"><label class="check" for="lib-unseen"><input id="lib-unseen" type="checkbox"' + (lib.unseen ? ' checked' : '') + '><span>' + esc(L(data, 'hideSeen')) + '</span></label>' +
    '<label class="select" for="lib-sort"><span class="vh">Sort</span><select id="lib-sort"><option value="new"' + (lib.sort !== 'old' ? ' selected' : '') + '>' + esc(L(data, 'newest')) + '</option><option value="old"' + (lib.sort === 'old' ? ' selected' : '') + '>' + esc(L(data, 'oldest')) + '</option></select></label></div>' +
    '</div><p class="count" id="lib-count" aria-live="polite">' + esc(libCount(data, list, all)) + '</p><div id="lib-grid">' + libGrid(data, list, lib) + '</div></div></section>';
}
function bPromo(data, b, ctx) {
  var P = 'block:' + b.id + ':', t = b.buttons.length ? hrefOf(data, b.buttons[0].to) : null;
  var art = '<svg viewBox="140 14 176 152" aria-hidden="true" focusable="false">' + motifArt(b.art) + '</svg>';
  return '<section class="sec"><div class="wrap teaser"><div class="teaser-copy">' +
    tx(ctx, 'p', 'eyebrow', P + 'eyebrow', b.eyebrow, { ph: 'Small line above the heading', fill: data }) +
    tx(ctx, 'h2', 'h2', P + 'title', b.title, { ph: 'Heading', fill: data }) +
    tx(ctx, 'p', 'teaser-p', P + 'text', b.text, { ph: 'Text', fill: data }) + btnRow(data, b.buttons, ctx, b.id) + '</div>' +
    (t && !ctx.edit ? '<a class="teaser-art" href="' + esc(t.href) + '"' + (t.kind === 'ext' ? ' target="_blank" rel="noopener"' : '') + ' aria-label="' + esc(b.buttons[0].label) + '">' + art + '</a>' : '<div class="teaser-art">' + art + '</div>') +
    '</div></section>';
}
function bCta(data, b, ctx) {
  var P = 'block:' + b.id + ':';
  return '<section class="sec"><div class="wrap"><div class="cta">' +
    tx(ctx, 'p', 'eyebrow', P + 'eyebrow', b.eyebrow, { ph: 'Small line above the heading' }) +
    tx(ctx, 'h2', 'h2', P + 'title', b.title, { ph: 'Heading' }) +
    tx(ctx, 'p', 'lead', P + 'text', b.text, { ph: 'Text' }) + btnRow(data, b.buttons, ctx, b.id) + '</div></div></section>';
}
function bBand(data, b, ctx) {
  var P = 'block:' + b.id + ':';
  if (!b.items.length && !b.title.trim() && !ctx.edit) return '';
  return '<section class="band"><div class="wrap band-in">' + tx(ctx, 'p', 'band-h', P + 'title', b.title, { ph: 'A line above the statements' }) +
    listEd(ctx, 'ol', 'band-list', P + 'items', b.items, 'A statement') + '</div></section>';
}
function bCards(data, b, ctx) {
  var P = 'block:' + b.id + ':';
  if (!b.items.length && !ctx.edit) return '';
  return '<section class="sec"><div class="wrap">' + secHead(ctx, data, P, b) + '<div class="grid g3">' +
    b.items.map(function (it, i) {
      return '<div class="cardx">' + tx(ctx, 'h3', 'cardx-t', P + 'items.' + i + '.title', it.title, { ph: 'Card title' }) + tx(ctx, 'p', 'cardx-p', P + 'items.' + i + '.text', it.text, { ph: 'Card text' }) +
        (ctx.edit ? '<button type="button" class="ed-x" data-act="arr-del" data-path="' + P + 'items" data-i="' + i + '" aria-label="Remove this card">' + ICON.close + '</button>' : '') + '</div>';
    }).join('') +
    (ctx.edit ? '<button type="button" class="cardx add" data-act="arr-add" data-path="' + P + 'items" data-kind="item">' + ICON.plus + 'Add a card</button>' : '') + '</div></div></section>';
}
function bImage(data, b, ctx) {
  var P = 'block:' + b.id + ':', src = blobUrl(b.file), to = safeUrl(b.to);
  if (!src && !ctx.edit) return '';
  var img = src ? '<img src="' + src + '" alt="' + esc(b.alt) + '" loading="lazy">' : '<div class="fig-empty">' + ICON.upload + '<span>No image yet.</span></div>';
  return '<section class="sec"><div class="wrap"><figure class="fig ' + b.size + '">' +
    (to && src && !ctx.edit ? '<a href="' + esc(to) + '" target="_blank" rel="noopener">' + img + '</a>' : img) +
    tx(ctx, 'figcaption', '', P + 'caption', b.caption, { ph: 'Caption (optional)' }) +
    (ctx.edit ? '<p class="ed-tools">' + fUpload('up-img-' + b.id, src ? 'Replace the image' : 'Upload an image', 'blockimg', { id: b.id }, ACCEPT_IMAGE) + '<span>PNG, JPEG or WebP, up to 20 MB.</span></p>' : '') +
    '</figure></div></section>';
}
function bPresenter(data, b, ctx) {
  var p = data.site.presenter, img = blobUrl(p.portrait), P = 'block:' + b.id + ':';
  return '<section class="sec"><div class="wrap"><div class="presenter">' +
    '<div class="portrait-w"><div class="portrait">' + (img ? '<img src="' + img + '" alt="' + esc(p.name) + '" loading="lazy">' : bayGlyph('portrait-mark')) + '</div>' +
    (ctx.edit ? fUpload('up-portrait-' + b.id, img ? 'Change the photo' : 'Add a photo', 'portrait', {}, ACCEPT_IMAGE) : '') + '</div>' +
    '<div class="presenter-body">' + tx(ctx, 'p', 'eyebrow', P + 'eyebrow', b.eyebrow, { ph: 'Small line above the name' }) +
    tx(ctx, 'h2', 'h2', 'site:presenter.name', p.name, { ph: 'Name' }) +
    tx(ctx, 'p', 'presenter-credit', 'site:presenter.credit', p.credit, { ph: 'Credit line' }) +
    listEd(ctx, 'ul', 'presenter-lines', 'site:presenter.lines', p.lines, 'A short line') +
    btnRow(data, b.buttons, ctx, b.id, b.links ? socialLinks(data.site.links) : '') + '</div></div></div></section>';
}
function bAreas(data, b, ctx) {
  var P = 'block:' + b.id + ':', lp = libraryPage(data), lib = libraryVideos(data);
  return '<section class="sec alt"><div class="wrap">' + secHead(ctx, data, P, b) + '<div class="grid g3">' +
    data.areas.map(function (a, i) {
      var n = lib.filter(function (v) { return v.area === a.id; }).length;
      var inner = bayGlyph('area-mark') + tx(ctx, 'span', 'area-name', 'area:' + i + ':name', a.name, { ph: 'Area name' }) + tx(ctx, 'span', 'area-blurb', 'area:' + i + ':blurb', a.blurb, { ph: 'One line about this area' }) + '<span class="ep-ref">' + esc(plur(data, n)) + '</span>';
      return lp && !ctx.edit ? '<a class="area" href="' + esc(areaHref(data, lp, a.id)) + '" style="--c:' + AREA_COLORS[a.color] + '">' + inner + '</a>'
        : '<div class="area" style="--c:' + AREA_COLORS[a.color] + '">' + inner + '</div>';
    }).join('') + '</div>' +
    (ctx.edit ? '<p class="ed-tools"><a class="ed-b" href="#studio-site">' + ICON.edit + 'Add, remove or recolour areas</a></p>' : '') + '</div></section>';
}
function bLinks(data, b, ctx) {
  var P = 'block:' + b.id + ':', s = data.site, links = socialLinks(s.links), mail = s.links.email.trim();
  if (!links && !mail && !ctx.edit) return '';
  return '<section class="sec"><div class="wrap">' + secHead(ctx, data, P, b) + tx(ctx, 'p', 'lead', P + 'text', b.text, { ph: 'A line of text (optional)' }) +
    (links ? '<div class="btns">' + links + '</div>' : '') + (mail ? '<p class="mail">Email: <span>' + esc(mail) + '</span></p>' : '') +
    (ctx.edit ? '<p class="ed-tools"><a class="ed-b" href="#studio-site">' + ICON.edit + 'Change the links and the email address</a><span>A link left empty is not shown.</span></p>' : '') + '</div></section>';
}
function bStandards(data, b, ctx) {
  var idx = refIndex(data), P = 'block:' + b.id + ':', o = '<section class="sec tight"><div class="wrap">';
  if (!idx.length) o += '<div class="empty"><p class="empty-h">No references yet.</p><p>They appear here from the reference lines of each video.</p></div>';
  else {
    o += '<ul class="std">' + idx.map(function (e) {
      return '<li><div class="std-code">' + e.codes.map(esc).join('<br>') + '</div><div class="std-title">' + (e.title ? esc(e.title) : '') + '</div>' +
        '<div class="std-eps">' + e.videos.map(function (v) { return '<a class="chip link" href="' + epHref(v) + '" title="' + esc(v.title) + '">' + (epNo(v) || esc(v.title)) + '</a>'; }).join('') + '</div></li>';
    }).join('') + '</ul>';
  }
  return o + tx(ctx, 'p', 'fine', P + 'note', b.note, { ph: 'A note under the list (optional)' }) + '</div></section>';
}
var RENDER = {
  hero: bHero, head: bHead, text: bText, latest: bLatest, videos: bVideos, library: bLibrary, promo: bPromo, cta: bCta, band: bBand,
  cards: bCards, image: bImage, presenter: bPresenter, areas: bAreas, links: bLinks, standards: bStandards,
  curve: function (data, b, ctx, page) { return bCurve(data, b, ctx, page); }, clock: function (data, b, ctx, page) { return bClock(data, b, ctx, page); },
  charge: function (data, b, ctx, page) { return bCharge(data, b, ctx, page); }, pd: function (data, b, ctx, page) { return bPd(data, b, ctx, page); },
  plate: function (data, b, ctx, page) { return bPlate(data, b, ctx, page); }, sheath: function (data, b, ctx, page) { return bSheath(data, b, ctx, page); },
  polar: function (data, b, ctx, page) { return bPolar(data, b, ctx, page); }, peak: function (data, b, ctx, page) { return bPeak(data, b, ctx, page); }, knee: function (data, b, ctx, page) { return bKnee(data, b, ctx, page); }, bias: function (data, b, ctx, page) { return bBias(data, b, ctx, page); }, fra: function (data, b, ctx, page) { return bFra(data, b, ctx, page); }, trip: function (data, b, ctx, page) { return bTrip(data, b, ctx, page); }, tov: function (data, b, ctx, page) { return bTov(data, b, ctx, page); }, seq: function (data, b, ctx, page) { return bSeq(data, b, ctx, page); }, vlf: function (data, b, ctx, page) { return bVlf(data, b, ctx, page); }, earth: function (data, b, ctx, page) { return bEarth(data, b, ctx, page); }, grade: function (data, b, ctx, page) { return bGrade(data, b, ctx, page); }, ohm: function (data, b, ctx, page) { return bOhm(data, b, ctx, page); }, zone: function (data, b, ctx, page) { return bZone(data, b, ctx, page); }, pct: function (data, b, ctx, page) { return bPct(data, b, ctx, page); }, cool: function (data, b, ctx, page) { return bCool(data, b, ctx, page); }, tests: function (data, b, ctx, page) { return bTests(data, b, ctx, page); }, efk: function (data, b, ctx, page) { return bEfk(data, b, ctx, page); }, rvf: function (data, b, ctx, page) { return bRvf(data, b, ctx, page); }, ratio: function (data, b, ctx, page) { return bRatio(data, b, ctx, page); }, reset: function (data, b, ctx, page) { return bReset(data, b, ctx, page); }, pqs: function (data, b, ctx, page) { return bPqs(data, b, ctx, page); }, tand: function (data, b, ctx, page) { return bTand(data, b, ctx, page); },
  tools: function (data, b, ctx, page) { return bTools(data, b, ctx, page); }
};
/* The bar the owner sees on each section in edit mode. */
function blockBar(page, b, i) {
  var last = i === page.blocks.length - 1, d = ' data-id="' + b.id + '"';
  return '<div class="blk-bar"><span class="blk-name">' + esc(BLOCKS[b.type].name) + (b.hidden ? ' · hidden from visitors' : '') + '</span>' +
    '<button type="button" data-act="blk-move"' + d + ' data-dir="-1"' + (i === 0 ? ' disabled' : '') + ' title="Move up" aria-label="Move this section up">' + ICON.up + '</button>' +
    '<button type="button" data-act="blk-move"' + d + ' data-dir="1"' + (last ? ' disabled' : '') + ' title="Move down" aria-label="Move this section down">' + ICON.down + '</button>' +
    '<button type="button" data-act="blk-opt"' + d + ' title="Options of this section" aria-label="Options of this section">' + ICON.edit + '<span>Options</span></button>' +
    '<button type="button" data-act="blk-dup"' + d + ' title="Make a copy of this section" aria-label="Duplicate this section">' + ICON.plus + '<span>Duplicate</span></button>' +
    '<button type="button" data-act="blk-hide"' + d + ' title="' + (b.hidden ? 'Show this section to visitors again' : 'Keep this section, but hide it from visitors') + '" aria-label="' + (b.hidden ? 'Show this section' : 'Hide this section') + '">' + ICON.eye + '<span>' + (b.hidden ? 'Show' : 'Hide') + '</span></button>' +
    '<button type="button" class="danger" data-act="blk-del" data-confirm="1"' + d + ' title="Delete this section" aria-label="Delete this section">' + ICON.trash + '<span>Delete</span></button></div>';
}
function addBar(page, after) {
  return '<div class="blk-add"><button type="button" class="add-b" data-act="blk-add" data-page="' + page.id + '" data-after="' + (after || '') + '">' + ICON.plus + 'Add a section here</button></div>';
}
function viewPage(data, page, ctx) {
  var o = '', used = {}, shown = 0;
  if (ctx.edit) {
    o += '<div class="wrap"><div class="page-bar"><span>Editing the page <b>' + esc(page.label || 'Untitled') + '</b>. Click any text to change it.</span>' +
      '<button type="button" class="ed-b" data-act="page-opt" data-id="' + page.id + '">' + ICON.edit + 'Page name and menu</button>' +
      '<a class="ed-b" href="#studio-pages">All pages</a></div></div>' + addBar(page, '');
  }
  page.blocks.forEach(function (b, i) {
    if (b.hidden && !ctx.edit) return;
    var inner;
    if (BLOCKS[b.type].once && used[b.type]) inner = ctx.edit ? '<section class="sec"><div class="wrap"><p class="ed-note">A page can hold this kind of section once. Delete this second one.</p></div></section>' : '';
    else inner = RENDER[b.type](data, b, ctx, page);
    used[b.type] = 1;
    if (inner) shown++;
    o += ctx.edit ? '<div class="blk' + (b.hidden ? ' off' : '') + '" data-blk="' + b.id + '">' + blockBar(page, b, i) + inner + '</div>' + addBar(page, b.id) : inner;
    if (!ctx.edit && inner && shown === 1 && page === startPage(data)) o += '<div id="resume"></div>';
  });
  if (!shown && !ctx.edit) o += '<section class="page-head"><div class="wrap"><h1>' + esc(page.label) + '</h1><p class="lead">This page is being prepared.</p></div></section>';
  return o;
}

/* ---------- watch ---------- */
/* The YouTube player, inside the page (public website only). It never starts by itself: YouTube counts a play as a view
   only when the visitor presses play in the player, and an embedded video that is autoplayed is not counted.
   The page's address is sent along (referrerpolicy), which YouTube requires from a site that embeds its player. */
function ytFrame(id, title, t) {
  t = Math.max(0, Math.floor(+t || 0));
  return '<iframe id="yt-frame" src="https://www.youtube-nocookie.com/embed/' + id + '?rel=0&playsinline=1' + (t ? '&start=' + t : '') + '" title="' + esc(title || 'Video') + '"' +
    ' allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
}
function stage(data, v) {
  var src = blobUrl(v.media.file), yt = safeUrl(v.links.youtube), img = blobUrl(v.media.poster);
  var ar = v.media.aspect.split(':'), w = +ar[0] || 1, h = +ar[1] || 1;
  var st = ' style="--ar:' + w + '/' + h + ';--arn:' + (w / h).toFixed(4) + '"';
  if (src) {
    return '<div class="stage"' + st + '><div class="stage-box">' +
      '<video id="player" controls playsinline preload="metadata"' + (img ? ' poster="' + img + '"' : '') + ' src="' + src + '"></video>' +
      '<button class="stage-cover" type="button" data-act="play" aria-label="Play the video">' + poster(data, v) + '<span class="stage-play">' + ICON.play + '</span></button>' +
      '</div><p class="stage-msg" id="stage-msg" hidden></p></div>';
  }
  if (yt && MODE.path && ytId(yt)) {
    return '<div class="stage"' + st + '><div class="stage-box" id="yt-box" data-yt="' + ytId(yt) + '" data-title="' + esc(v.title) + '">' + ytFrame(ytId(yt), v.title, 0) +
      '</div><p class="stage-msg" id="stage-msg" hidden></p></div>';
  }
  if (yt) {
    return '<div class="stage wide"><div class="stage-box">' + poster(data, v) +
      '<a class="stage-out btn pri" href="' + esc(yt) + '" target="_blank" rel="noopener">' + ICON.play + esc(L(data, 'onYouTube')) + ICON.ext + '</a></div>' +
      '<p class="stage-msg">' + esc(L(data, 'ytNote')) + '</p></div>';
  }
  return '<div class="stage wide"><div class="stage-box">' + poster(data, v) + '</div><p class="stage-msg">' + esc(L(data, 'noVideo')) + '</p></div>';
}
function watchLinks(v) {
  var items = [['youtube', 'YouTube'], ['linkedin', 'LinkedIn'], ['tiktok', 'TikTok'], ['facebook', 'Facebook']], o = '';
  items.forEach(function (it) {
    var u = safeUrl(v.links[it[0]]);
    if (u) o += '<a class="btn sm" href="' + esc(u) + '" target="_blank" rel="noopener">' + it[1] + ICON.ext + '</a>';
  });
  return o;
}
function refList(v) {
  return '<ul class="refs">' + v.refs.map(function (line) {
    var r = parseRef(line);
    return r.code ? '<li><span class="ref-code">' + esc(r.code) + '</span>' + (r.rest ? '<span class="ref-rest">' + esc(r.rest) + '</span>' : '') + '</li>' : '<li><span class="ref-rest">' + esc(line) + '</span></li>';
  }).join('') + '</ul>';
}
function fileList(files) {
  return '<ul class="files">' + files.map(function (f) {
    var u = blobUrl(f.file);
    return u ? '<li><a href="' + u + '" target="_blank" rel="noopener">' + ICON.file + '<span>' + esc(f.title || 'Download') + '</span></a></li>' : '';
  }).join('') + '</ul>';
}
function labelHead(ctx, data, key) {
  return ctx.edit ? '<h2 class="ed-line"' + edAttr('label:' + key, LABELS[key]) + '>' + esc(L(data, key)) + '</h2>' : '<h2>' + esc(L(data, key)) + '</h2>';
}
function viewWatch(data, v, ctx) {
  var inline = !!blobUrl(v.media.file) || (MODE.path && !!ytId(safeUrl(v.links.youtube))), a = areaOf(data, v.area), o = '', V = 'video:' + v.id + ':', lp = libraryPage(data);
  var order = sortVideos(libraryVideos(data), 'old'), idx = -1;
  order.forEach(function (x, i) { if (x.id === v.id) idx = i; });
  var prev = idx > 0 ? order[idx - 1] : null, next = idx > -1 && idx < order.length - 1 ? order[idx + 1] : null;
  o += '<article class="watch" data-vid="' + esc(v.id) + '" data-watch="' + esc(v.id) + '"><div class="wrap">';
  if (ctx.edit) {
    o += '<div class="page-bar"><span>Editing a video. Click its title, summary, points or references to change them.</span>' +
      '<a class="ed-b" href="#studio-v-' + esc(v.id) + '">' + ICON.upload + 'Video file, links and details</a>' +
      '<button type="button" class="ed-b" data-act="vid-chapters" data-id="' + esc(v.id) + '">' + ICON.clock + 'Chapters</button>' +
      '<button type="button" class="ed-b danger" data-act="st-del-video" data-confirm="1" data-id="' + esc(v.id) + '">' + ICON.trash + '<span>Delete this video</span></button></div>';
  }
  o += '<nav class="crumbs" aria-label="Breadcrumb">' + (lp ? '<a href="' + pageHref(data, lp) + '">' + esc(lp.label) + '</a><i>/</i>' : '') + '<span>' + (epNo(v) || esc(L(data, 'episodeWord'))) + '</span></nav>';
  o += '<div class="watch-grid"><div class="watch-main">' + stage(data, v);
  o += '<header class="watch-head"><p class="meta">' + areaSq(data, v.area) + '<span>' + (epNo(v) ? (data.site.series ? esc(data.site.series) + ' ' : esc(L(data, 'episodeWord')) + ' ') + epNo(v) : esc(L(data, 'episodeWord'))) + '</span>' +
    (a ? '<i>·</i><span>' + esc(a.name) + '</span>' : '') + (v.date ? '<i>·</i><span>' + fmtDate(v.date) + '</span>' : '') + (v.duration ? '<i>·</i><span>' + esc(v.duration) + '</span>' : '') + countSlot('video-' + v.id, 'views', true) + '</p>' +
    tx(ctx, 'h1', '', V + 'title', v.title, { ph: 'Video title' }) + tx(ctx, 'p', 'lead', V + 'summary', v.summary, { ph: 'One or two sentences about this video' }) +
    '<div class="btns"><button class="btn seen-btn" type="button" data-act="toggle-seen" data-id="' + esc(v.id) + '" aria-pressed="false">' + ICON.check + '<span>' + esc(L(data, 'markSeen')) + '</span></button>' +
    shareButton(data, 'video', v.id, (epNo(v) ? (data.site.series ? data.site.series + ' ' : '') + epNo(v) + ': ' : '') + v.title) + watchLinks(v) + '</div>' +
    (v.tags.length ? '<p class="tags">' + v.tags.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</p>' : '') + benchCta(data, v) + '</header>';
  o += '<div class="nextup" id="nextup" hidden>' + (next ? '<p class="eyebrow">' + esc(L(data, 'upNext')) + '</p>' + epRow(data, next) : '<p class="eyebrow">' + esc(L(data, 'upToDate')) + '</p><p>' + esc(L(data, 'upToDateText')) + '</p>') + '</div>';
  if (v.points.length || ctx.edit) o += '<section class="block">' + labelHead(ctx, data, 'inEpisode') + listEd(ctx, 'ul', 'points', V + 'points', v.points, 'A point') + '</section>';
  if (v.refs.length || v.note || ctx.edit) {
    o += '<section class="block">' + labelHead(ctx, data, 'references') +
      (ctx.edit ? listEd(ctx, 'ul', 'points', V + 'refs', v.refs, 'IEC 60076-1:2011, Power transformers – Part 1: General') : (v.refs.length ? refList(v) : '')) +
      tx(ctx, 'p', 'fine', V + 'note', v.note, { ph: 'A note under the references (optional)' }) + '</section>';
  }
  if (v.files.length) o += '<section class="block">' + labelHead(ctx, data, 'downloads') + fileList(v.files) + '</section>';
  o += '<nav class="pager" aria-label="Episodes">' +
    (prev ? '<a class="pager-a" href="' + epHref(prev) + '">' + ICON.back + '<span><small>' + esc(L(data, 'prevEp')) + '</small>' + esc(prev.title) + '</span></a>' : '<span></span>') +
    (next ? '<a class="pager-a next" href="' + epHref(next) + '"><span><small>' + esc(L(data, 'nextEp')) + '</small>' + esc(next.title) + '</span>' + ICON.arrow + '</a>' : '<span></span>') + '</nav>';
  o += '</div><aside class="watch-side">';
  if (v.chapters.length) {
    o += '<section class="side-box">' + labelHead(ctx, data, 'chapters') + '<ol class="chapters" id="chapters">' + v.chapters.map(function (c) {
      var inner = '<span class="ch-t">' + fmtTime(c.t) + '</span><span class="ch-l">' + esc(c.label) + '</span>';
      return '<li>' + (inline ? '<button type="button" data-act="seek" data-t="' + c.t + '">' + inner + '</button>' : '<span class="ch-s">' + inner + '</span>') + '</li>';
    }).join('') + '</ol></section>';
  }
  var rel = sortVideos(libraryVideos(data).filter(function (x) { return x.area === v.area && x.id !== v.id; }), 'new').slice(0, 4);
  if (rel.length) o += '<section class="side-box"><h2>' + esc(L(data, 'moreIn').replace('{area}', areaName(data, v.area))) + '</h2><div class="side-list">' + rel.map(function (x) { return epRow(data, x); }).join('') + '</div></section>';
  o += '</aside></div></div></article>';
  return o;
}
function viewMissing(data, what) {
  return '<section class="page-head"><div class="wrap"><p class="eyebrow">404</p><h1>' + esc(what || L(data, 'missing')) + '</h1><p class="lead">' + esc(L(data, 'missingText')) + '</p>' +
    '<div class="btns"><a class="btn pri" href="' + pageHref(data, startPage(data)) + '">' + esc(L(data, 'goHome')) + '</a></div></div></section>';
}

/* ---------- the bench: two small tools built on confirmed episode content ----------
   Curve tool: IEC 60255-151:2009, equation (1), Table A.1 (constants) and Table 1 in 5.2 (tolerance).
   Clock tool: IEC 60076-1:2011, 3.10.6, 7.1.1, 7.1.2, 7.1.5 and Annex D. The 30 degrees for each hour is arithmetic. */
var CURVES = {
  A: { name: 'Inverse', k: 0.14, c: 0, a: 0.02 },
  B: { name: 'Very inverse', k: 13.5, c: 0, a: 1 },
  C: { name: 'Extremely inverse', k: 80, c: 0, a: 2 },
  D: { name: 'IEEE moderately inverse', k: 0.0515, c: 0.1140, a: 0.02 },
  E: { name: 'IEEE very inverse', k: 19.61, c: 0.491, a: 2 },
  F: { name: 'IEEE extremely inverse', k: 28.2, c: 0.1217, a: 2 }
};
var CURVE_IDS = ['A', 'B', 'C', 'D', 'E', 'F'];
/* Theoretical operate time, in seconds: t = TMS x [ k / ((G/GS)^alpha - 1) + c ] */
function opTime(id, m, tms) {
  var q = CURVES[id] || CURVES.A;
  return tms * (q.k / (Math.pow(m, q.a) - 1) + q.c);
}
/* Table 1: the multiplier on the assigned error. At 5 and at 10 two ranges meet, so both are returned. */
function tolMult(m) {
  var r = Math.round(m * 10) / 10;
  if (r < 5) return [2.5];
  if (r === 5) return [2.5, 1.5];
  if (r < 10) return [1.5];
  if (r === 10) return [1.5, 1];
  return [1];
}
function fmtSec(t) {
  if (!isFinite(t)) return '–';
  return t >= 100 ? t.toFixed(0) : t >= 10 ? t.toFixed(2) : t.toFixed(t < 0.1 ? 3 : 2);
}
function tidy(x) { return String(parseFloat((+x).toFixed(2))); }
/* The starting values of every tool: the examples of the episodes. The numbers are listed in BENCH_NUM. */
/* The starting choice of every setting that is not a number. The later tool files add theirs. */
var BENCH_START = { curve: 'A', sym: 'Dyn11', cf: '50', cp: 'supply', pf: '50' };
function benchDefaults() {
  var b = {};
  Object.keys(BENCH_START).forEach(function (k) { b[k] = BENCH_START[k]; });
  Object.keys(BENCH_NUM).forEach(function (k) { b[k] = BENCH_NUM[k][3]; });
  return b;
}

/* On a phone a chart is drawn on a narrower canvas, so that its lettering stays readable there.
   The public website is written out without a screen, with the wide drawing; the page draws the charts again when it opens on a narrow one. */
function chartNarrow() { return IS_BROWSER && window.innerWidth > 0 && window.innerWidth <= 620; }
/* The key under a chart, [[marker class, words], …]: a marker stays with its own words when the line wraps on a narrow screen */
function chartKey(items) { return '<p class="chart-key">' + items.map(function (it) { return '<span class="kp"><span class="' + it[0] + '"></span><b>' + it[1] + '</b></span>'; }).join('') + '</p>'; }

function curveChart(b) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 340 : 380, L = nar ? 50 : 62, R = nar ? 12 : 18, T = 16, B = 46, pw = W - L - R, ph = H - T - B;
  var yMin = -2, yMax = 2; /* decades: 0.01 s to 100 s */
  function X(m) { return L + (Math.log(m / 2) / Math.LN10) * pw; }
  function Y(t) { var d = Math.log(Math.max(t, 1e-6)) / Math.LN10; d = Math.max(yMin, Math.min(yMax, d)); return T + (yMax - d) / (yMax - yMin) * ph; }
  function pts(id, f) {
    var a = [];
    for (var i = 0; i <= 60; i++) { var m = 2 * Math.pow(10, i / 60); a.push(f1(X(m)) + ',' + f1(Y(opTime(id, m, b.tms) * (f || 1)))); }
    return a.join(' ');
  }
  function band(m0, m1, mult) {
    var e = b.err / 100 * mult, up = [], dn = [];
    for (var i = 0; i <= 24; i++) {
      var m = m0 * Math.pow(m1 / m0, i / 24), t = opTime(b.curve, m, b.tms);
      up.push(f1(X(m)) + ',' + f1(Y(t * (1 + e))));
      dn.unshift(f1(X(m)) + ',' + f1(Y(t * Math.max(0.0001, 1 - e))));
    }
    return '<polygon class="bc-band" points="' + up.concat(dn).join(' ') + '"/>';
  }
  var o = '<svg class="bc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Operate time against current, on logarithmic axes, for the six curves of IEC 60255-151. The selected curve is highlighted.">';
  [0.01, 0.1, 1, 10, 100].forEach(function (t) {
    o += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(t)) + 'H' + (W - R) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(t) + 4) + '" text-anchor="end">' + t + ' s</text>';
  });
  [2, 3, 4, 5, 6, 8, 10, 15, 20].forEach(function (m) {
    o += '<path class="bc-grid' + (m === 5 || m === 10 ? ' strong' : '') + '" d="M' + f1(X(m)) + ' ' + T + 'V' + (H - B) + '"/>';
    if (m === 2 || m === 5 || m === 10 || m === 20) o += '<text class="bc-ax" x="' + f1(X(m)) + '" y="' + (H - B + 18) + '" text-anchor="middle">' + m + '</text>';
  });
  o += '<text class="bc-ax" x="' + (L + pw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">Current as a multiple of the setting, G/GS</text>';
  o += band(2, 5, 2.5) + band(5, 10, 1.5) + band(10, 20, 1);
  CURVE_IDS.forEach(function (id) {
    if (id !== b.curve) o += '<polyline class="bc-other" points="' + pts(id) + '"/>';
  });
  o += '<polyline class="bc-sel" points="' + pts(b.curve) + '"/>';
  var t = opTime(b.curve, b.m, b.tms), x = X(b.m), y = Y(t);
  o += '<path class="bc-mark" d="M' + f1(x) + ' ' + (H - B) + 'V' + f1(y) + 'H' + L + '"/><circle class="bc-dot" cx="' + f1(x) + '" cy="' + f1(y) + '" r="6"/>';
  o += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/></svg>';
  return o;
}
function curveOut(b) {
  var q = CURVES[b.curve], t = opTime(b.curve, b.m, b.tms), mult = tolMult(b.m);
  var tol = mult.map(function (x) {
    var pct = b.err * x;
    return '± ' + fmtSec(t * pct / 100) + ' s <small>(' + tidy(b.err) + ' % × ' + x + ' = ' + tidy(pct) + ' %)</small>';
  }).join('<br>or ');
  var o = '<div class="bench-read"><div class="read-main"><span class="read-l">Theoretical operate time</span><span class="read-v">' + fmtSec(t) + '<small> s</small></span>' +
    '<span class="read-s">Curve ' + b.curve + ' · ' + num(b.m, 1) + ' × GS · TMS ' + num(b.tms, 2) + '</span></div>' +
    '<div class="read-side"><span class="read-l">Tolerance from Table 1' + (mult.length > 1 ? ' <small>(two ranges meet at ' + num(b.m, 0) + ' × GS)</small>' : '') + '</span><span class="read-t">' + tol + '</span></div></div>';
  o += '<p class="eq"><span>t(G) = TMS × [ k ÷ ((G/GS)<sup>α</sup> − 1) + c ]</span><span class="eq-k">Curve ' + b.curve + ', ' + esc(q.name.toLowerCase().replace('ieee', 'IEEE')) + ': k = ' + q.k + ' · c = ' + q.c + ' · α = ' + q.a + '</span></p>';
  o += '<div class="bench-chart">' + curveChart(b) + '</div>' + chartKey([['key-sel', 'Curve ' + b.curve], ['key-band', 'Tolerance band'], ['key-other', 'The other five curves at the same TMS']]);
  o += '<div class="tbl"><table><caption>Curve ' + b.curve + ' at TMS ' + num(b.tms, 2) + ': theoretical operate time</caption><thead><tr><th scope="col">Multiple of GS</th>' +
    [2, 5, 10, 20].map(function (m) { return '<th scope="col">' + m + ' ×</th>'; }).join('') + '</tr></thead><tbody><tr><th scope="row">Time</th>' +
    [2, 5, 10, 20].map(function (m) { return '<td>' + fmtSec(opTime(b.curve, m, b.tms)) + ' s</td>'; }).join('') + '</tr></tbody></table></div>';
  return o;
}

/* ---------- clock number ---------- */
var SYM_COMMON = ['Yy0', 'Dd0', 'Dz0', 'Yd1', 'Dy1', 'Yz1', 'Yd5', 'Dy5', 'Yz5', 'Yy6', 'Dd6', 'Dz6', 'Yd11', 'Dy11', 'Yz11'];
var SYM_EXAMPLES = {
  Dyn11: 'High voltage 20 kV, delta. Low voltage 400 V, star with the neutral brought out. The LV winding lags the HV by 330°.',
  YNyn0d5: '123 kV star with the neutral brought out. 36 kV star with the neutral brought out, in phase with the HV winding. 7.2 kV delta, lagging by 150°.',
  YNa0d11: 'Three single-phase auto-transformers, 400 kV and 130 kV, with 22 kV tertiary windings in delta, lagging by 330°.',
  YNd11: 'A generator step-up transformer: 20 kV on the network side and 8.4 kV on the generator side.'
};
var CONN = { y: 'star', d: 'delta', z: 'zigzag' };
function parseSymbol(sym) {
  var m = str(sym).match(/^(Y|D|Z)(N?)(.*)$/);
  if (!m) return null;
  var out = { hv: m[1], hvN: !!m[2], others: [] }, rest = m[3], re = /^(y|d|z|a)(n?)(\d{1,2})/, x;
  while (rest.length) {
    x = rest.match(re);
    if (!x || +x[3] > 11) return null;
    out.others.push({ letter: x[1], n: !!x[2], hour: +x[3] });
    rest = rest.slice(x[0].length);
  }
  return out.others.length ? out : null;
}
function clockFace(p) {
  var cx = 160, cy = 160, r = 118, o = '<svg class="ck" viewBox="0 0 320 320" role="img" aria-label="Clock face. The high-voltage phasor points at 12 o\'clock. ' +
    p.others.map(function (w) { return 'A lower-voltage phasor points at ' + (w.hour === 0 ? 12 : w.hour) + ' o\'clock.'; }).join(' ') + '">';
  o += '<circle class="ck-ring" cx="' + cx + '" cy="' + cy + '" r="' + r + '"/>';
  for (var h = 0; h < 12; h++) {
    var a = h * Math.PI / 6, s = Math.sin(a), c = Math.cos(a);
    o += '<path class="ck-tick" d="M' + f1(cx + (r - 9) * s) + ' ' + f1(cy - (r - 9) * c) + 'L' + f1(cx + r * s) + ' ' + f1(cy - r * c) + '"/>' +
      '<text class="ck-h' + (p.others.some(function (w) { return w.hour === h; }) ? ' on' : '') + '" x="' + f1(cx + (r + 19) * s) + '" y="' + f1(cy - (r + 19) * c + 5) + '" text-anchor="middle">' + (h === 0 ? '12' : h) + '</text>';
  }
  /* lag arc of the last winding, drawn clockwise from 12 o'clock */
  var last = p.others[p.others.length - 1], lag = last.hour * 30;
  if (lag > 0) {
    var ra = 42, ea = lag * Math.PI / 180;
    o += '<path class="ck-arc" d="M' + cx + ' ' + (cy - ra) + 'A' + ra + ' ' + ra + ' 0 ' + (lag > 180 ? 1 : 0) + ' 1 ' + f1(cx + ra * Math.sin(ea)) + ' ' + f1(cy - ra * Math.cos(ea)) + '"/>';
  }
  o += '<path class="ck-hv" d="M' + cx + ' ' + cy + 'V' + (cy - 100) + '"/><text class="ck-lab" x="' + (cx + 10) + '" y="' + (cy - 84) + '">HV</text>';
  p.others.forEach(function (w, i) {
    var a = w.hour * Math.PI / 6, len = 84 - i * 16, s = Math.sin(a), c = Math.cos(a);
    o += '<path class="ck-lv' + (i ? ' two' : '') + '" d="M' + cx + ' ' + cy + 'L' + f1(cx + len * s) + ' ' + f1(cy - len * c) + '"/>';
  });
  o += '<circle class="ck-hub" cx="' + cx + '" cy="' + cy + '" r="5"/></svg>';
  return o;
}
function clockOut(b) {
  var p = parseSymbol(b.sym) || parseSymbol('Dyn11'), sym = parseSymbol(b.sym) ? b.sym : 'Dyn11';
  var rows = '<li><b>' + p.hv + '</b><span>The high-voltage winding is ' + CONN[p.hv.toLowerCase()] + ' connected. Capital letters are for the HV winding.</span></li>';
  if (p.hvN) rows += '<li><b>N</b><span>The neutral point of that winding is brought out.</span></li>';
  p.others.forEach(function (w, i) {
    var which = p.others.length > 1 ? (i === 0 ? 'intermediate-voltage' : 'low-voltage') : 'low-voltage';
    if (w.letter === 'a') rows += '<li><b>a</b><span>The ' + which + ' winding is auto-connected with the higher-voltage winding, so its letter is replaced by "a".</span></li>';
    else rows += '<li><b>' + w.letter + '</b><span>The ' + which + ' winding is ' + CONN[w.letter] + ' connected. Small letters are for the intermediate and LV windings.</span></li>';
    if (w.n) rows += '<li><b>n</b><span>The neutral point of that winding is brought out.</span></li>';
    var lag = w.hour * 30;
    rows += '<li><b>' + w.hour + '</b><span>Its phasor points at ' + (w.hour === 0 ? '12' : w.hour) + ' o\'clock: ' +
      (lag === 0 ? 'in phase with the HV winding.' : 'a lag of ' + w.hour + ' × 30° = ' + lag + '°.' + (lag > 180 ? ' That is the same position as a lead of ' + (360 - lag) + '°.' : '')) + '</span></li>';
  });
  var o = '<div class="clock-grid"><div class="clock-face">' + clockFace(p) + '</div><div class="clock-read"><p class="read-l">Connection symbol</p><p class="clock-sym">' + esc(sym) + '</p>' +
    '<ul class="decode">' + rows + '</ul>' +
    (SYM_EXAMPLES[sym] ? '<p class="fine"><b>The standard\'s own example (7.1.5):</b> ' + esc(SYM_EXAMPLES[sym]) + '</p>' : '') + '</div></div>';
  return o;
}
function symButtons(list, cur) {
  return list.map(function (s) {
    return '<button type="button" class="chip-b' + (s === cur ? ' on' : '') + '" data-act="bench-sym" data-id="' + s + '" aria-pressed="' + (s === cur) + '">' + s + '</button>';
  }).join('');
}
function slider(id, label, val, min, max, step, shown) {
  return '<label class="ctl" for="' + id + '"><span class="ctl-l">' + label + '</span><output class="ctl-v" id="' + id + '-v" for="' + id + '">' + shown + '</output>' +
    '<input type="range" id="' + id + '" data-bench="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"></label>';
}
/* The wording of both tools is content, so the owner can change it. These are the starting texts. */
var BENCH_TEXT = {
  curve: {
    eyebrow: 'IEC 60255-151:2009 · Equation (1), Table A.1, Table 1',
    title: 'The inverse-time overcurrent curve',
    text: 'The standard calls it the dependent time characteristic: an inverse time delay, set by the current. Pick a curve, set the time multiplier and move the current.',
    notes: [
      'The effective range of the dependent time portion lies between 2 × GS and GD. The minimum value of GD is 20 × GS, over the setting range the manufacturer declares.',
      'Above GD the operate time changes to independent time. The standard requires a definite minimum operate time.',
      'The relay is guaranteed to operate at the threshold GT, not at the setting GS. GT lies between GS and 1.3 × GS, and the manufacturer defines its value.',
      'Table 1 multiplies the assigned error: by 2.5 from 2 to 5 × GS, by 1.5 from 5 to 10 × GS, and by 1 from 10 × GS to GD. The shaded band shows it.'
    ]
  },
  clock: {
    eyebrow: 'IEC 60076-1:2011 · 3.10.6, 7.1.1, 7.1.2, 7.1.5, Annex D',
    title: 'The clock number of a transformer',
    text: 'The connection symbol on a rating plate is letters for the winding connections and a clock-hour figure for the phase displacement. Pick a symbol and read it.',
    notes: [
      'The HV phasor of phase I points at 12 o\'clock. The clock number is the hour on which the lower-voltage phasor points.',
      'The phasors are assumed to rotate counter-clockwise. Rising clock numbers indicate increasing phase lag.',
      'The standard does not print "30° for each hour". It is arithmetic on its own examples: 330° ÷ 11 = 30°, and a clock face has 360° ÷ 12.'
    ]
  }
};
function videoCiting(data, base) {
  var lib = sortVideos(libraryVideos(data), 'new');
  for (var i = 0; i < lib.length; i++) {
    for (var j = 0; j < lib[i].refs.length; j++) if (parseRef(lib[i].refs[j]).base === base) return lib[i];
  }
  return null;
}
function toolHead(data, b, ctx, base, page) {
  var P = 'block:' + b.id + ':', ep = toolEpisode(data, b.type) || videoCiting(data, base);
  /* on a page of its own, the tool carries the page's main heading */
  var main = !!page && !page.blocks.some(function (x) { return !x.hidden && (x.type === 'head' || x.type === 'hero'); }) &&
    page.blocks.filter(function (x) { return !x.hidden && TOOL_KINDS.indexOf(x.type) > -1; })[0] === b;
  return '<header class="tool-head"><div>' + tx(ctx, 'p', 'eyebrow', P + 'eyebrow', b.eyebrow, { ph: 'Standard and clauses' }) +
    tx(ctx, main ? 'h1' : 'h2', '', P + 'title', b.title, { ph: 'Heading' }) + tx(ctx, 'p', 'tool-p', P + 'text', b.text, { ph: 'Introduction' }) + '</div>' +
    '<div class="tool-acts">' + (ep ? '<a class="btn sm" href="' + epHref(ep) + '">' + ICON.play + 'Watch episode ' + epNo(ep) + '</a>' : '') +
    shareButton(data, 'tool', b.type, b.title + ' · ' + L(data, 'shareBench')) + '</div></header>';
}
function bCurve(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-curve">' + toolHead(data, b, ctx, 'IEC 60255-151', page) +
    '<div class="tool-grid"><form class="controls" id="curve-controls" autocomplete="off">' +
    '<fieldset><legend>Curve</legend><div class="seg">' + CURVE_IDS.map(function (id) {
      return '<button type="button" class="seg-b' + (s.curve === id ? ' on' : '') + '" data-act="bench-curve" data-id="' + id + '" aria-pressed="' + (s.curve === id) + '" title="' + CURVES[id].name + '">' + id + '</button>';
    }).join('') + '</div><p class="ctl-h" id="curve-name">' + CURVES[s.curve].name + '</p></fieldset>' +
    slider('bench-m', 'Current, G/GS', s.m, 2, 20, 0.1, num(s.m, 1) + ' × GS') +
    slider('bench-tms', 'Time multiplier setting, TMS', s.tms, 0.05, 1.5, 0.05, num(s.tms, 2)) +
    slider('bench-err', 'Assigned error, declared by the manufacturer', s.err, 1, 10, 0.5, tidy(s.err) + ' %') +
    '<div class="btns"><button type="button" class="btn sm" data-act="bench-reset">Reset to the episode\'s example</button></div>' +
    '</form><div class="tool-out" id="curve-out" aria-live="polite">' + curveOut(s) + '</div></div>' +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
function bClock(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-clock">' + toolHead(data, b, ctx, 'IEC 60076-1', page) +
    '<div class="controls wide"><fieldset><legend>Examples printed in the standard (7.1.5)</legend><div class="chips" id="sym-ex">' + symButtons(['Dyn11', 'YNd11', 'YNyn0d5', 'YNa0d11'], s.sym) + '</div></fieldset>' +
    '<fieldset><legend>Common connections (Annex D, Figure D.1)</legend><div class="chips" id="sym-common">' + symButtons(SYM_COMMON, s.sym) + '</div></fieldset></div>' +
    '<div class="tool-out" id="clock-out" aria-live="polite">' + clockOut(s) + '</div>' +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}

/* ---------- the bench, continued: the tools for episodes 18 and 19, the bench index, and settings in a shared link ----------
   Charging current: IEC 60287-1-1:2023, 3.2 (symbols) and 5.2 (dielectric loss); Table 3 of the 2006 edition (relative permittivity 2.5);
   IEC 60076-6:2007, 3.1.1, 7.3.3 and 7.9.2. The capacitance of a coaxial capacitor, the charging current and the currents along the
   cable are physics and arithmetic on the standard's symbols.
   Apparent charge: IEC 60270:2025, 3.3.1 with note 1, 3.12, 4.1 and 3.3.4. The three capacitors are an illustration with assumed
   values, not text of the standard.
   Every statement was confirmed for episodes 18 and 19 (see the Week 3 fact-check tables). A new tool follows the same rule. */

/* Every adjustable number of the benches: least, most, step, starting value. The short names are also the names in a shared link. */
var BENCH_NUM = {
  m: [2, 20, 0.1, 10], tms: [0.05, 1.5, 0.05, 1], err: [1, 10, 0.5, 5],
  cu: [66, 550, 1, 380], cl: [0.5, 100, 0.5, 20], ce: [2, 4, 0.1, 2.5], cd: [10, 80, 1, 50], cw: [5, 40, 0.5, 25], ct: [1, 100, 1, 10], ck: [0, 150, 1, 100],
  pq: [1, 1000, 1, 110], pn: [1, 100, 1, 10], p0: [1, 500, 1, 10], pa: [1, 500, 1, 50], pr: [0, 500, 1, 50], pt: [0, 20, 0.1, 5]
};
var BENCH_PICK = { curve: CURVE_IDS, cf: ['50', '60'], cp: ['supply', 'both', 'far'], pf: ['50', '60'] };
var TOOL_KEYS = { curve: ['curve', 'tms', 'm', 'err'], clock: ['sym'], charge: ['cu', 'cf', 'cl', 'ce', 'cd', 'cw', 'ct', 'ck', 'cp'], pd: ['pq', 'pn', 'p0', 'pa', 'pr', 'pf', 'pt'] };
function toolOfKey(key) {
  for (var k in TOOL_KEYS) if (TOOL_KEYS[k].indexOf(key) > -1) return k;
  return '';
}
/* A value for one setting, brought inside its limits; null when it is not a value this setting can take. */
function benchValue(key, val) {
  var r = BENCH_NUM[key];
  if (r) { val = +val; return isFinite(val) ? Math.min(r[1], Math.max(r[0], val)) : null; }
  if (key === 'sym') return parseSymbol(str(val)) ? str(val) : null;
  if (BENCH_PICK[key]) return BENCH_PICK[key].indexOf(str(val)) > -1 ? str(val) : null;
  return null;
}
function benchMerge(into, from) {
  from = obj(from);
  Object.keys(from).forEach(function (k) { var v = benchValue(k, from[k]); if (v !== null) into[k] = v; });
  return benchFix(into);
}
/* Settings that limit one another: a time within one period, a sheath no wider than the spacing of the cables, a surface layer at least as resistive as the soil. */
function benchFix(b) {
  if (b.pt > pdPeriod(b)) b.pt = Math.floor(pdPeriod(b) * 10) / 10;
  if (b.sd > b.ss) b.sd = b.ss;
  if (b.gs < b.gr) b.gs = b.gr;
  return b;
}
/* A choice that changes which sliders a tool shows: the tool is drawn again when it changes. */
var BENCH_REDRAW = { pf: 1 };
/* After the results of a tool are refreshed: anything else that has to follow the settings. */
var BENCH_AFTER = {};
/* The settings of one tool that differ from the starting values, as the end of a link: "cl=35&ck=50". */
function benchQuery(kind, b) {
  var d = benchDefaults(), out = [];
  (TOOL_KEYS[kind] || []).forEach(function (k) { if (String(b[k]) !== String(d[k])) out.push(k + '=' + encodeURIComponent(b[k])); });
  return out.join('&');
}
function benchFromQuery(search, b) {
  var got = {};
  str(search).replace(/^\?/, '').split('&').forEach(function (p) {
    var i = p.indexOf('=');
    if (i < 1) return;
    try { got[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); } catch (e) { /* not a setting */ }
  });
  return benchMerge(b, got);
}
/* a current without its sign: 277, 13.8, 2.41 */
function fAmp(x) { if (!isFinite(x)) return '–'; var a = Math.abs(x); return String(parseFloat(a.toFixed(a >= 100 ? 0 : a >= 10 ? 1 : 2))); }
/* about three figures, without empty decimals: 182, 10, 5.24, 0.2 */
function fSig(x) { if (!isFinite(x)) return '–'; var a = Math.abs(x); return a === 0 ? '0' : a < 1 ? String(parseFloat(x.toPrecision(3))) : String(parseFloat(x.toFixed(a >= 100 ? 0 : a >= 10 ? 1 : 2))); }
/* a symbol inside a label that is set in capitals: it keeps its own letters (δ must not become Δ) */
function sy(html) { return '<span class="sym">' + html + '</span>'; }
/* What each slider shows beside its name. */
var BENCH_SHOW = {
  cu: function (b) { return b.cu + ' kV'; }, cl: function (b) { return tidy(b.cl) + ' km'; }, ce: function (b) { return num(b.ce, 1); },
  cd: function (b) { return b.cd + ' mm'; }, cw: function (b) { return tidy(b.cw) + ' mm'; }, ct: function (b) { return (b.ct / 10000).toFixed(4); },
  ck: function (b) { return b.ck + ' %'; },
  pq: function (b) { return b.pq + ' pC'; }, pn: function (b) { return b.pn + ' ×'; }, p0: function (b) { return b.p0 + ' pC'; },
  pa: function (b) { return b.pa + ' units'; }, pr: function (b) { return b.pr + ' units'; }, pt: function (b) { return num(b.pt, 1) + ' ms'; }
};
function benchSlider(b, key, label, max) {
  var r = BENCH_NUM[key];
  return slider('bench-' + key, label, b[key], r[0], max == null ? r[1] : max, r[2], BENCH_SHOW[key](b));
}
function benchPick(b, key, items, cls) {
  return '<div class="seg ' + cls + '">' + items.map(function (it) {
    var on = String(b[key]) === it[0];
    return '<button type="button" class="seg-b' + (on ? ' on' : '') + '" data-act="bench-pick" data-key="' + key + '" data-id="' + it[0] + '" aria-pressed="' + on + '">' + it[1] + '</button>';
  }).join('') + '</div>';
}
function benchReset(kind, label) { return '<div class="btns"><button type="button" class="btn sm" data-act="bench-reset" data-id="' + kind + '">' + (label || 'Reset to the episode\'s example') + '</button></div>'; }
function kvRows(rows) {
  return rows.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td>' + r[1] + '</td></tr>'; }).join('');
}

/* ---------- cable charging current and shunt reactor (episode 18) ---------- */
var EPS0 = 8.8541878128e-12; /* F/m */
var CHARGE_PLACES = [['supply', 'Supply end'], ['both', 'Half at each end'], ['far', 'Far end']];
function chargeCalc(b) {
  var f = +b.cf, w = 2 * Math.PI * f, di = b.cd + 2 * b.cw;
  var C = 2 * Math.PI * EPS0 * b.ce / Math.log(di / b.cd);      /* F/m: coaxial capacitor */
  var U0 = b.cu * 1000 / Math.sqrt(3);                          /* V: conductor to screen */
  var perKm = w * C * U0 * 1000, I = perKm * b.cl;              /* A per km, and A for the length */
  var Q = 3 * U0 * I / 1e6;                                     /* Mvar, three phases */
  var Wd = w * C * U0 * U0 * (b.ct / 10000);                    /* W/m in each phase: IEC 60287-1-1, 5.2 */
  var k = b.ck / 100, Ir = I * k, n = b.cp === 'both' ? 2 : 1;
  var Is = b.cp === 'supply' ? Ir : b.cp === 'both' ? Ir / 2 : 0, If = Ir - Is;   /* reactor current at the supply end and at the far end */
  var c0 = I - If, cL = -If;                                    /* current in the cable at its two ends: Kirchhoff, same voltage along the length */
  var a0 = Math.abs(c0), aL = Math.abs(cL), eps = Math.max(I, 1e-9) * 0.005;
  return {
    f: f, di: di, ratio: di / b.cd, C: C, U0: U0, perKm: perKm, I: I, Q: Q, Wd: Wd, WdAll: 3 * Wd * b.cl, k: k, Qr: Q * k, Ir: Ir, n: n,
    Is: Is, If: If, c0: c0, cL: cL, source: I - Ir, maxCable: Math.max(a0, aL), X: Ir > 0 ? U0 / (Ir / n) : Infinity,
    where: Math.max(a0, aL) < eps ? '' : Math.abs(a0 - aL) < eps ? 'at both ends' : a0 > aL ? 'at the supply end' : 'at the far end'
  };
}
function chargeProfile(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 310 : 330, L = nar ? 60 : 70, R = nar ? 16 : 24, T = 26, B = 84, pw = W - L - R, ph = H - T - B;
  var top = Math.max(r.I, r.maxCable, 1e-9) * 1.22, a0 = Math.abs(r.c0), aL = Math.abs(r.cL);
  function X(x) { return L + x / b.cl * pw; }
  function Y(i) { return T + (1 - i / top) * ph; }
  var zero = r.c0 * r.cL < 0 ? b.cl * r.c0 / (r.c0 - r.cL) : null;
  var pts = [[0, a0]].concat(zero === null ? [] : [[zero, 0]]).concat([[b.cl, aL]]);
  var line = pts.map(function (p) { return f1(X(p[0])) + ',' + f1(Y(p[1])); }).join(' ');
  var o = '<svg class="bc cp' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Reactive current in the cable along its length. Without a reactor it falls from ' + fAmp(r.I) +
    ' A at the supply end to zero at the far end. With the reactor the largest value is ' + fAmp(r.maxCable) + ' A' + (r.where ? ' ' + r.where : '') + '.">';
  [0, r.I / 2, r.I].forEach(function (i) {
    o += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(i)) + 'H' + (W - R) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(i) + 4) + '" text-anchor="end">' + fAmp(i) + ' A</text>';
  });
  o += '<polygon class="bc-band" points="' + f1(X(0)) + ',' + f1(Y(0)) + ' ' + line + ' ' + f1(X(b.cl)) + ',' + f1(Y(0)) + '"/>';
  o += '<path class="bc-other dash" d="M' + f1(X(0)) + ' ' + f1(Y(r.I)) + 'L' + f1(X(b.cl)) + ' ' + f1(Y(0)) + '"/>';
  o += '<polyline class="bc-sel" points="' + line + '"/>';
  o += '<circle class="bc-dot" cx="' + f1(X(0)) + '" cy="' + f1(Y(a0)) + '" r="6"/><circle class="bc-dot" cx="' + f1(X(b.cl)) + '" cy="' + f1(Y(aL)) + '" r="6"/>';
  o += '<text class="cp-v" x="' + f1(X(0) + 14) + '" y="' + f1(Math.max(T + 16, Y(a0) - 16)) + '">' + fAmp(a0) + ' A</text>';
  o += '<text class="cp-v" x="' + f1(X(b.cl) - 14) + '" y="' + f1(Math.max(T + 16, Y(aL) - 16)) + '" text-anchor="end">' + fAmp(aL) + ' A</text>';
  o += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  var base = H - B;
  o += '<text class="bc-ax" x="' + (L + 10) + '" y="' + (base + 20) + '">Supply end</text><text class="bc-ax" x="' + (W - R - 10) + '" y="' + (base + 20) + '" text-anchor="end">Far end, open</text>' +
    '<text class="bc-ax" x="' + (L + pw / 2) + '" y="' + (base + 20) + '" text-anchor="middle">' + tidy(b.cl) + (nar ? ' km' : ' km of cable') + '</text>';
  function reactor(x, amps, anchor) {
    var q = 3 * r.U0 * amps / 1e6, dir = anchor === 'end' ? -1 : 1, cx = x + dir * 4;
    return '<path class="cp-coil" d="M' + f1(x) + ' ' + base + 'v36a5 5 0 0 1 0 10a5 5 0 0 1 0 10a5 5 0 0 1 0 10v6M' + f1(x - 8) + ' ' + (base + 72) + 'h16"/>' +
      '<text class="cp-r" x="' + f1(cx + dir * 12) + '" y="' + (base + 52) + '" text-anchor="' + anchor + '">Reactor ' + fSig(q) + ' Mvar</text>' +
      '<text class="bc-ax" x="' + f1(cx + dir * 12) + '" y="' + (base + 70) + '" text-anchor="' + anchor + '">' + fAmp(amps) + (nar ? ' A per phase' : ' A in each phase') + '</text>';
  }
  if (r.Is > 0) o += reactor(X(0), r.Is, 'start');
  if (r.If > 0) o += reactor(X(b.cl), r.If, 'end');
  return o + '</svg>';
}
function chargeOut(b) {
  var r = chargeCalc(b), tan = b.ct / 10000, each = r.n > 1 ? ' each' : '';
  var src = Math.abs(r.source) < Math.max(r.I, 1e-9) * 0.005 ? '0 A' : fAmp(r.source) + ' A, ' + (r.source > 0 ? 'capacitive' : 'inductive');
  var o = '<div class="bench-read"><div class="read-main"><span class="read-l">Charging current with no load</span><span class="read-v">' + fAmp(r.I) + '<small> A</small></span>' +
    '<span class="read-s">' + num(r.perKm, 2) + ' A per km × ' + tidy(b.cl) + ' km · ' + b.cu + ' kV · ' + b.cf + ' Hz</span></div>' +
    '<div class="read-side"><span class="read-l">Reactive power generated, three phases</span><span class="read-t">' + fSig(r.Q) + ' Mvar</span>' +
    '<span class="read-l gap">Largest current in the cable with the reactor</span><span class="read-t">' + fAmp(r.maxCable) + ' A' + (r.where ? ' <small>' + r.where + '</small>' : '') + '</span></div></div>';
  o += '<p class="eq"><span>C = 2π ε<sub>0</sub> ε ÷ ln(D<sub>i</sub> ÷ d<sub>c</sub>)</span><span>I = ω C U<sub>0</sub> × length</span><span class="eq-k">U<sub>0</sub> = U ÷ √3 · ω = 2πf</span></p>';
  o += '<div class="bench-chart">' + chargeProfile(b, r) + '</div>' + chartKey([['key-sel', 'Current in the cable with the reactor'], ['key-other', 'Without a reactor']]);
  o += '<div class="tbl kv"><table><caption>The cable, each phase</caption><tbody>' + kvRows([
    ['Diameter over insulation, D<sub>i</sub> = d<sub>c</sub> + 2 × thickness', tidy(r.di) + ' mm <small>(D<sub>i</sub> ÷ d<sub>c</sub> = ' + num(r.ratio, 2) + ')</small>'],
    ['Capacitance per core, C', (r.C * 1e9).toFixed(4) + ' µF/km'],
    ['Voltage between conductor and screen, U<sub>0</sub>', num(r.U0 / 1000, 1) + ' kV'],
    ['Charging current for each kilometre, ω C U<sub>0</sub>', num(r.perKm, 2) + ' A'],
    ['Charging current for ' + tidy(b.cl) + ' km', fAmp(r.I) + ' A'],
    ['Reactive power generated, three phases', fSig(r.Q) + ' Mvar']
  ]) + '</tbody></table></div>';
  o += '<div class="tbl kv"><table><caption>Dielectric loss · IEC 60287-1-1, 5.2</caption><tbody>' + kvRows([
    ['Loss factor, tan δ <small>(the value you chose)</small>', tan.toFixed(4)],
    ['In each phase, W<sub>d</sub> = ω C U<sub>0</sub>² tan δ', fSig(r.Wd) + ' W/m'],
    ['Three phases, ' + tidy(b.cl) + ' km', fSig(r.WdAll) + ' kW']
  ]) + '</tbody></table></div>';
  o += '<div class="tbl kv"><table><caption>The shunt reactor · IEC 60076-6</caption><tbody>' + (r.Ir > 0 ? kvRows([
    ['Rated power at ' + b.cu + ' kV and ' + b.cf + ' Hz, three phases', fSig(r.Qr) + ' Mvar' + (r.n > 1 ? ' <small>(two reactors of ' + fSig(r.Qr / 2) + ' Mvar)</small>' : '')],
    ['Current in each phase' + (r.n > 1 ? ' of each reactor' : ''), fAmp(r.Ir / r.n) + ' A'],
    ['Reactance in each phase' + (r.n > 1 ? ' of each reactor' : '') + ', U<sub>0</sub> ÷ I', fSig(r.X) + ' Ω'],
    ['With the tolerance of ±5 % on reactance (7.9.2)', fSig(r.Qr / r.n / 1.05) + ' to ' + fSig(r.Qr / r.n / 0.95) + ' Mvar' + each],
    ['Current left at the supply point', src],
    ['Largest current in the cable', fAmp(r.maxCable) + ' A' + (r.where ? ' ' + r.where : '')]
  ]) : kvRows([['No reactor', 'The supply point carries the whole ' + fAmp(r.I) + ' A']])) + '</tbody></table></div>';
  return o;
}
function bCharge(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-charge">' + toolHead(data, b, ctx, 'IEC 60287-1-1', page) +
    '<div class="tool-grid"><form class="controls" id="charge-controls" autocomplete="off">' +
    '<fieldset class="grp"><legend>The system</legend>' + benchSlider(s, 'cu', 'Voltage between phases, U') +
    '<div><span class="ctl-l">Frequency</span>' + benchPick(s, 'cf', [['50', '50 Hz'], ['60', '60 Hz']], 'n2 txt') + '</div></fieldset>' +
    '<fieldset class="grp"><legend>The cable</legend>' + benchSlider(s, 'cl', 'Route length') + benchSlider(s, 'cd', 'Conductor diameter, ' + sy('d<sub>c</sub>')) +
    benchSlider(s, 'cw', 'Insulation thickness') + benchSlider(s, 'ce', 'Relative permittivity, ' + sy('ε')) + benchSlider(s, 'ct', 'Loss factor, ' + sy('tan δ')) + '</fieldset>' +
    '<fieldset class="grp"><legend>The shunt reactor</legend>' + benchSlider(s, 'ck', 'Rated power, as a share of what the cable generates') +
    '<div><span class="ctl-l">Where it is connected</span>' + benchPick(s, 'cp', CHARGE_PLACES, 'n3 txt') + '</div></fieldset>' +
    benchReset('charge') + '</form><div class="tool-out" id="charge-out" aria-live="polite">' + chargeOut(s) + '</div></div>' +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}

/* ---------- apparent charge, calibration and phase angle (episode 19) ---------- */
function pdPeriod(b) { return 1000 / +b.pf; } /* ms */
function pdCalc(b) {
  var share = 1 / (1 + b.pn);                 /* Cb / (Cb + Cc) with Cb = Cc / n */
  var k = b.p0 / b.pa, T = pdPeriod(b), t = Math.min(b.pt, T);
  return { share: share, qa: b.pq * share, k: k, q: k * b.pr, T: T, t: t, phi: 360 * t / T };
}
function pdCircuit(b, r) {
  var o = '<svg class="pdc" viewBox="0 0 460 250" role="img" aria-label="Three capacitors between two terminals: the cavity with ' + b.pq + ' picocoulombs, the insulation in series with it, and the rest of the insulation in parallel. At the terminals the reading is ' + fSig(r.qa) + ' picocoulombs.">';
  o += '<path class="pdc-w" d="M130 34H346M130 216H346M130 34V74M130 86V128M130 164V216M222 34V119M222 131V216"/>';
  o += '<path class="pdc-p" d="M108 74H152M108 86H152M200 119H244M200 131H244"/><path class="pdc-c" d="M102 128H158M102 164H158"/>';
  o += '<path class="pdc-s" d="M135 133L124 144L137 149L126 160"/>';
  o += '<circle class="pdc-t" cx="346" cy="34" r="5"/><circle class="pdc-t" cx="346" cy="216" r="5"/>';
  o += '<text class="pdc-l" x="94" y="78" text-anchor="end">C<tspan class="sub" dy="4">b</tspan></text><text class="pdc-n" x="94" y="96" text-anchor="end">in series</text>';
  o += '<text class="pdc-l on" x="94" y="142" text-anchor="end">C<tspan class="sub" dy="4">c</tspan></text><text class="pdc-n" x="94" y="160" text-anchor="end">the cavity</text>';
  o += '<text class="pdc-q on" x="94" y="184" text-anchor="end">' + b.pq + ' pC</text>';
  o += '<text class="pdc-l" x="254" y="123">C<tspan class="sub" dy="4">a</tspan></text><text class="pdc-n" x="254" y="143">the rest</text>';
  o += '<path class="pdc-b" d="M360 34h9v182h-9"/><text class="pdc-n" x="378" y="112">at the</text><text class="pdc-n" x="378" y="128">terminals</text><text class="pdc-q" x="378" y="152">' + fSig(r.qa) + ' pC</text>';
  return o + '</svg>';
}
function pdWave(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = 250, L = 36, R = 36, T = 20, B = 56, pw = W - L - R, ph = H - T - B, mid = T + ph / 2, amp = ph / 2 - 6;
  function X(t) { return L + t / r.T * pw; }
  function Y(t) { return mid - amp * Math.sin(2 * Math.PI * t / r.T); }
  var pts = [], i;
  for (i = 0; i <= 80; i++) pts.push(f1(X(r.T * i / 80)) + ',' + f1(Y(r.T * i / 80)));
  var o = '<svg class="bc pw' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="One period of the test voltage, ' + num(r.T, 2) + ' milliseconds. The pulse is ' + num(r.t, 1) + ' milliseconds after the positive-going zero crossing: a phase angle of ' + num(r.phi, 1) + ' degrees.">';
  for (i = 0; i <= 4; i++) {
    var t = r.T * i / 4;
    o += '<path class="bc-grid' + (i % 4 ? '' : ' strong') + '" d="M' + f1(X(t)) + ' ' + T + 'V' + (H - B) + '"/><text class="bc-ax" x="' + f1(X(t)) + '" y="' + (H - B + 20) + '" text-anchor="middle">' + (i * 90) + '°</text>' +
      '<text class="bc-ax dim" x="' + f1(X(t)) + '" y="' + (H - B + 40) + '" text-anchor="middle">' + tidy(t) + ' ms</text>';
  }
  o += '<path class="bc-grid" d="M' + L + ' ' + mid + 'H' + (W - R) + '"/><polyline class="bc-other" points="' + pts.join(' ') + '"/>';
  o += '<rect class="bc-band" x="' + L + '" y="' + T + '" width="' + f1(X(r.t) - L) + '" height="' + ph + '"/>';
  o += '<path class="bc-mark" d="M' + f1(X(r.t)) + ' ' + T + 'V' + (H - B) + '"/><circle class="bc-dot" cx="' + f1(X(r.t)) + '" cy="' + f1(Y(r.t)) + '" r="6"/>';
  o += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  return o + '</svg>';
}
function pdOutA(b) {
  var r = pdCalc(b);
  var row = [1, 2, 4].map(function (m) { var n = b.pn * m; return '<td>' + fSig(b.pq / (1 + n)) + ' pC</td>'; }).join('');
  return '<div class="bench-read"><div class="read-main"><span class="read-l">Apparent charge at the terminals</span><span class="read-v">' + fSig(r.qa) + '<small> pC</small></span>' +
    '<span class="read-s">' + b.pq + ' pC at the cavity × 1 ÷ (1 + ' + b.pn + ')</span></div>' +
    '<div class="read-side"><span class="read-l">Share of the charge at the cavity that the terminals show</span><span class="read-t">' + fSig(r.share * 100) + ' %</span></div></div>' +
    '<p class="eq"><span>apparent charge = charge at the cavity × C<sub>b</sub> ÷ (C<sub>b</sub> + C<sub>c</sub>)</span><span class="eq-k">here C<sub>c</sub> = ' + b.pn + ' × C<sub>b</sub></span></p>' +
    '<div class="pd-fig">' + pdCircuit(b, r) + '<div class="pd-bars" aria-hidden="true"><p><span>At the cavity</span><i style="width:100%"></i><b>' + b.pq + ' pC</b></p>' +
    '<p class="on"><span>At the terminals</span><i style="width:' + Math.max(0.6, r.share * 100).toFixed(1) + '%"></i><b>' + fSig(r.qa) + ' pC</b></p></div></div>' +
    '<div class="tbl"><table><caption>The same ' + b.pq + ' ' + sy('pC') + ' at the cavity, with more insulation in series</caption><thead><tr><th scope="col">C<sub>c</sub> ÷ C<sub>b</sub></th>' +
    [1, 2, 4].map(function (m) { return '<th scope="col">' + (b.pn * m) + '</th>'; }).join('') + '</tr></thead><tbody><tr><th scope="row">At the terminals</th>' + row + '</tr></tbody></table></div>';
}
function pdOutB(b) {
  var r = pdCalc(b);
  return '<div class="bench-read"><div class="read-main"><span class="read-l">Apparent charge reported</span><span class="read-v">' + fSig(r.q) + '<small> pC</small></span>' +
    '<span class="read-s">' + fSig(r.k) + ' pC per unit × ' + b.pr + ' units</span></div>' +
    '<div class="read-side"><span class="read-l">Scale factor</span><span class="read-t">' + fSig(r.k) + ' pC per unit <small>(' + b.p0 + ' pC ÷ ' + b.pa + ' units)</small></span></div></div>' +
    '<p class="eq"><span>scale factor = injected charge ÷ reading for it</span><span>apparent charge = scale factor × reading</span></p>';
}
function pdOutC(b) {
  var r = pdCalc(b);
  return '<div class="bench-read"><div class="read-main"><span class="read-l">Phase angle of the pulse</span><span class="read-v">' + num(r.phi, 1) + '<small>°</small></span>' +
    '<span class="read-s">360° × ' + num(r.t, 1) + ' ms ÷ ' + num(r.T, 2) + ' ms</span></div>' +
    '<div class="read-side"><span class="read-l">Period of the test voltage, T</span><span class="read-t">' + num(r.T, 2) + ' ms <small>at ' + b.pf + ' Hz</small></span></div></div>' +
    '<p class="eq"><span>φ = 360° × t<sub>i</sub> ÷ T</span><span class="eq-k">t<sub>i</sub> is counted from the preceding positive-going zero crossing</span></p>' +
    '<div class="bench-chart">' + pdWave(b, r) + '</div>';
}
function bPd(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults(), tMax = Math.floor(pdPeriod(s) * 10) / 10;
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-pd">' + toolHead(data, b, ctx, 'IEC 60270', page) +
    part(1, 'The three capacitors', 'an illustration with assumed values, not text of the standard',
      benchSlider(s, 'pq', 'Charge at the cavity') + benchSlider(s, 'pn', sy('C<sub>c</sub> ÷ C<sub>b</sub>') + ': the cavity against the insulation in series'), 'pd-out-a', pdOutA(s)) +
    part(2, 'Calibration and the scale factor', '',
      benchSlider(s, 'p0', 'Charge injected between the terminals') + benchSlider(s, 'pa', 'Reading for that charge') + benchSlider(s, 'pr', 'Reading during the test'), 'pd-out-b', pdOutB(s)) +
    part(3, 'The phase angle of a pulse', '',
      '<div><span class="ctl-l">Frequency of the test voltage</span>' + benchPick(s, 'pf', [['50', '50 Hz'], ['60', '60 Hz']], 'n2 txt') + '</div>' +
      benchSlider(s, 'pt', 'Time after the zero crossing, ' + sy('t<sub>i</sub>'), tMax) + benchReset('pd'), 'pd-out-c', pdOutC(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}

/* Where each tool shows its results, and what draws them. The later tool files add theirs. */
var BENCH_OUTS = { charge: [['charge-out', chargeOut]], pd: [['pd-out-a', pdOutA], ['pd-out-b', pdOutB], ['pd-out-c', pdOutC]] };

/* The starting texts of the two tools. They are content, so the owner can change them. */
BENCH_TEXT.charge = {
  eyebrow: 'IEC 60287-1-1:2023 · 3.2, 5.2 · IEC 60076-6:2007 · 3.1.1, 7.3.3, 7.9.2',
  title: 'Cable charging current and the shunt reactor',
  text: 'A cable is a capacitor: conductor, insulation, metal screen. With the far end open and no load, it still draws a current. Set the system and the cable, then add a shunt reactor and see what the cable carries.',
  notes: [
    'IEC 60287-1-1 names the quantities: C, the capacitance per core; U0, the voltage between conductor and screen or sheath; ε, the relative permittivity of the insulation; Di, the diameter over insulation; dc, the external diameter of the conductor.',
    'The capacitance is that of a coaxial capacitor, C = 2π ε0 ε ÷ ln(Di ÷ dc), and the charging current of each metre is ω C U0. That is physics and circuit theory on the standard\'s symbols.',
    'Dielectric loss per unit length in each phase (5.2): Wd = ω C U0² tan δ, with ω = 2πf. The loss factor is a value you choose: this bench takes none from a table.',
    'Relative permittivity 2.5 is the value for unfilled XLPE above 18/30 (36) kV in Table 3 of the 2006 edition of the standard.',
    'Shunt reactor (IEC 60076-6, 3.1.1): a reactor connected phase-to-earth, phase-to-neutral or between phases in a power system to compensate for capacitive current. Its rated power is the reactive power specified for operation at rated voltage and rated frequency (7.3.3).',
    'Tolerance (7.9.2): the reactance at rated voltage and rated frequency is within ±5 % of the rated reactance.',
    'The currents along the cable are arithmetic: Kirchhoff\'s current law, the same voltage along the whole length, losses ignored. Neither standard says when a cable needs a reactor, or how large it should be.'
  ]
};
BENCH_TEXT.pd = {
  eyebrow: 'IEC 60270:2025 · 3.3.1 with note 1, 3.12, 4.1, 3.3.4',
  title: 'What a picocoulomb reading measures',
  text: 'A partial discharge result is a number, typically in picocoulombs. IEC 60270 calls it the apparent charge, and says it is not the charge at the site of the discharge. Move the values and see why.',
  notes: [
    'Apparent charge (3.3.1): the charge which, injected between the terminals of the test object in a specified test circuit, would give the same reading on the measuring instrument as the PD pulse. It is typically expressed in pC or nC.',
    'Note 1 to 3.3.1: the apparent charge is not equal to the amount of charge locally involved at the site of the discharge, which cannot be measured directly.',
    'The three capacitors are an illustration with assumed values, not text of the standard: the usual textbook picture of a cavity in solid insulation. In that picture the apparent charge is the charge at the cavity × Cb ÷ (Cb + Cc), whatever the rest of the insulation, Ca, is. A reading cannot be converted back into the charge at the cavity.',
    'Scale factor (3.12): the factor by which the instrument reading is multiplied to obtain the input quantity. The test circuit and measuring system are calibrated as Clause 5 specifies: calibration of a measuring system in the complete test circuit (4.1).',
    'Phase angle of a pulse (3.3.4): 360° × ti ÷ T, with ti counted from the preceding positive-going zero crossing of the test voltage and T the period.',
    'This bench gives the requirements of no test. For the tests after installation of a cable system, read clause 16 and Table 12 of IEC 62067:2022.'
  ]
};

/* ---------- the bench index: one card for every tool on the site ---------- */
function toolHref(data, t) {
  var many = t.page.blocks.filter(function (b) { return !b.hidden && TOOL_KINDS.indexOf(b.type) > -1; }).length > 1;
  return pageHref(data, t.page) + (many && MODE.path ? '#tool-' + t.kind : '');
}
function toolCard(data, t) {
  var ep = toolEpisode(data, t.kind);
  return '<a class="tcard" href="' + toolHref(data, t) + '"><span class="tcard-art"><svg viewBox="65 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' + motifArt(TOOL_ART[t.kind]) + '</svg></span>' +
    '<span class="tcard-b"><span class="eyebrow">' + esc(ep ? L(data, 'benchFor').replace('{no}', epNo(ep)) : L(data, 'benchWord')) + '</span><strong>' + esc(t.block.title) + '</strong>' +
    '<span class="tcard-s">' + esc(t.block.eyebrow) + '</span><span class="tcard-go">' + esc(L(data, 'benchOpen')) + ICON.arrow + '</span></span></a>';
}
function bTools(data, b, ctx, page) {
  var P = 'block:' + b.id + ':', list = toolPages(data).filter(function (t) { return t.page !== page; });
  return '<section class="sec tight"><div class="wrap">' + secHead(ctx, data, P, b) +
    (list.length ? '<div class="tcards">' + list.map(function (t) { return toolCard(data, t); }).join('') + '</div>' : '<p class="fine">The tools appear here when a page holds one.</p>') + '</div></section>';
}
/* On a page of its own, a tool shows the way back to the index. */
function toolCrumbs(data, b, page) {
  var idx = toolIndexPage(data);
  if (!page || !idx || idx === page) return '';
  return '<nav class="crumbs" aria-label="Breadcrumb"><a href="' + pageHref(data, idx) + '">' + esc(idx.label) + '</a><i>/</i><span>' + esc(b.title) + '</span></nav>';
}

/* ---------- the bench, third part: the tools for episodes 11, 12 and 14 ----------
   Sheath voltage (episode 12): IEC 60287-1-1:2023, 3.2 (X, s, d, I) and the title of 5.3.2; the formula X = 2ω 10^-7 ln(2s/d) as printed in the
   2006 edition under the same clause title. The voltage I × X × length is circuit theory for balanced currents in trefoil.
   Nameplate (episode 11): IEC 61869-2:2012, 5.202, 5.5.201, 5.6.202.2, Table 205, 3.4.202 and 3.4.207 to 3.4.209. The effective factor is
   arithmetic on 3.4.209 and an engineering approximation.
   Polarity (episode 14): IEC 61869-2:2012, 6.13.201.1, 6.13.201.4 and Table 208. The currents are Kirchhoff's current law.
   Each statement was read in the text of its standard on 7 December 2026. A new tool follows the same rule. */

BENCH_NUM.si = [100, 4000, 10, 1000]; BENCH_NUM.ss = [60, 500, 1, 150]; BENCH_NUM.sd = [40, 200, 1, 120]; BENCH_NUM.sl = [50, 3000, 10, 1000];
BENCH_NUM.sk = [5, 63, 0.5, 40]; BENCH_NUM.sv = [20, 400, 5, 100];
BENCH_NUM.np = [100, 4000, 50, 2000]; BENCH_NUM.nr = [0.1, 20, 0.1, 5]; BENCH_NUM.nl = [0, 40, 0.1, 27.8]; BENCH_NUM.nb = [0, 30, 0.1, 0.2]; BENCH_NUM.nk = [1, 80, 0.5, 30];
BENCH_NUM.dr = [100, 4000, 50, 2000]; BENCH_NUM.dp = [0, 20, 0.1, 1]; BENCH_NUM.dq = [0, 20, 0.1, 1]; BENCH_NUM.dt = [5, 200, 5, 20];
BENCH_PICK.sf = ['50', '60']; BENCH_PICK.sb = ['end', 'mid'];
BENCH_PICK.ns = ['1', '5']; BENCH_PICK.nv = ['2.5', '5', '10', '15', '30']; BENCH_PICK.nc = ['5P', '10P']; BENCH_PICK.na = ['5', '10', '15', '20', '30'];
BENCH_PICK.ds = ['1', '5']; BENCH_PICK.dm = ['through', 'inside']; BENCH_PICK.da = ['ok', 'rev']; BENCH_PICK.db = ['ok', 'rev'];
BENCH_START.sf = '50'; BENCH_START.sb = 'end';
BENCH_START.ns = '1'; BENCH_START.nv = '15'; BENCH_START.nc = '5P'; BENCH_START.na = '20';
BENCH_START.ds = '1'; BENCH_START.dm = 'through'; BENCH_START.da = 'ok'; BENCH_START.db = 'rev';
TOOL_KEYS.sheath = ['si', 'sf', 'ss', 'sd', 'sl', 'sb', 'sk', 'sv'];
TOOL_KEYS.plate = ['np', 'ns', 'nv', 'nc', 'na', 'nr', 'nl', 'nb', 'nk'];
TOOL_KEYS.polar = ['dr', 'ds', 'dm', 'dp', 'dq', 'da', 'db', 'dt'];
/* choosing another kind of current shows or hides a slider, so the tool is drawn again */
BENCH_REDRAW.dm = 1;

function fVolt(v) { if (!isFinite(v)) return '–'; var a = Math.abs(v); return a >= 1000 ? fSig(a / 1000) + ' kV' : fSig(a) + ' V'; }
function fLen(m) { return m >= 1000 ? tidy(m / 1000) + ' km' : tidy(m) + ' m'; }
/* a number with its unit, for the large figure of a tool */
function bigRead(label, value, unit, sub) {
  return '<div class="read-main"><span class="read-l">' + label + '</span><span class="read-v">' + value + '<small> ' + unit + '</small></span><span class="read-s">' + sub + '</span></div>';
}
BENCH_SHOW.si = function (b) { return b.si + ' A'; }; BENCH_SHOW.ss = function (b) { return b.ss + ' mm'; }; BENCH_SHOW.sd = function (b) { return b.sd + ' mm'; };
BENCH_SHOW.sl = function (b) { return fLen(b.sl); }; BENCH_SHOW.sk = function (b) { return tidy(b.sk) + ' kA'; }; BENCH_SHOW.sv = function (b) { return b.sv + ' V'; };
BENCH_SHOW.np = function (b) { return b.np + ' A'; }; BENCH_SHOW.nr = function (b) { return num(b.nr, 1) + ' Ω'; }; BENCH_SHOW.nl = function (b) { return num(b.nl, 1) + ' Ω'; };
BENCH_SHOW.nb = function (b) { return num(b.nb, 1) + ' VA'; }; BENCH_SHOW.nk = function (b) { return tidy(b.nk) + ' kA'; };
BENCH_SHOW.dr = function (b) { return b.dr + ' A'; }; BENCH_SHOW.dp = function (b) { return tidy(b.dp) + ' × rated = ' + Math.round(b.dp * b.dr) + ' A'; }; BENCH_SHOW.dq = function (b) { return tidy(b.dq) + ' × rated = ' + Math.round(b.dq * b.dr) + ' A'; };
BENCH_SHOW.dt = function (b) { return b.dt + ' %'; };

/* ---------- the standing voltage of a single-point-bonded sheath (episode 12) ---------- */
function sheathCalc(b) {
  var f = +b.sf, w = 2 * Math.PI * f, d = Math.min(b.sd, b.ss);
  var X = 2 * w * 1e-7 * Math.log(2 * b.ss / d);      /* Ω/m: reactance of the sheath, cables in trefoil */
  var open = b.sb === 'mid' ? b.sl / 2 : b.sl;         /* m: from the earthed point to an open end */
  var perM = b.si * X;                                 /* V for each metre: circuit theory, balanced currents */
  return {
    f: f, d: d, ratio: 2 * b.ss / d, X: X, open: open, perKm: perM * 1000, E: perM * open, Ef: b.sk * 1000 * X * open,
    reach: b.sv / perM, Imax: b.sv / (X * open), over: perM * open > b.sv
  };
}
function sheathProfile(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 300 : 320, L = nar ? 58 : 70, R = nar ? 18 : 26, T = 28, B = 62, pw = W - L - R, ph = H - T - B;
  var mid = b.sb === 'mid', top = Math.max(r.E, b.sv, 1e-9) * 1.28, base = H - B;
  function X(x) { return L + x / b.sl * pw; }
  function Y(v) { return T + (1 - v / top) * ph; }
  var pts = mid ? [[0, r.E], [b.sl / 2, 0], [b.sl, r.E]] : [[0, 0], [b.sl, r.E]];
  var line = pts.map(function (p) { return f1(X(p[0])) + ',' + f1(Y(p[1])); }).join(' ');
  var earthX = X(mid ? b.sl / 2 : 0);
  var o = '<svg class="bc cp' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Voltage between the sheath and earth along the section. It is zero at the earthed point and ' +
    fVolt(r.E) + ' at the open end' + (mid ? 's' : '') + '. The limit you chose is ' + b.sv + ' volts.">';
  [0, r.E / 2, r.E].forEach(function (v) {
    o += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(v)) + 'H' + (W - R) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(v) + 4) + '" text-anchor="end">' + fVolt(v) + '</text>';
  });
  o += '<polygon class="bc-band" points="' + f1(X(0)) + ',' + f1(Y(0)) + ' ' + line + ' ' + f1(X(b.sl)) + ',' + f1(Y(0)) + '"/>';
  o += '<path class="bc-other dash" d="M' + L + ' ' + f1(Y(b.sv)) + 'H' + (W - R) + '"/><text class="bc-ax dim" x="' + (mid ? L + pw / 2 : L + 8) + '" y="' + f1(Y(b.sv) - 6) + '"' + (mid ? ' text-anchor="middle"' : '') + '>' + (nar ? 'Limit ' : 'The limit you chose, ') + b.sv + ' V</text>';
  o += '<polyline class="bc-sel" points="' + line + '"/>';
  (mid ? [0, b.sl] : [b.sl]).forEach(function (x) {
    o += '<circle class="bc-dot" cx="' + f1(X(x)) + '" cy="' + f1(Y(r.E)) + '" r="6"/><text class="cp-v" x="' + f1(X(x) + (x ? -12 : 12)) + '" y="' + f1(Math.max(T + 16, Y(r.E) - 14)) + '"' +
      (x ? ' text-anchor="end"' : '') + '>' + fVolt(r.E) + '</text>';
  });
  o += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  /* the earthed point, and the open ends */
  o += '<path class="cp-coil" d="M' + f1(earthX) + ' ' + base + 'v14M' + f1(earthX - 9) + ' ' + (base + 14) + 'h18M' + f1(earthX - 6) + ' ' + (base + 19) + 'h12M' + f1(earthX - 3) + ' ' + (base + 24) + 'h6"/>';
  o += '<text class="cp-r" x="' + f1(earthX + 14) + '" y="' + (base + 22) + '">Earthed here</text>';
  if (mid) o += '<text class="bc-ax" x="' + (L + 4) + '" y="' + (base + 20) + '">Open end</text>';
  o += '<text class="bc-ax" x="' + (W - R - 4) + '" y="' + (base + 20) + '" text-anchor="end">Open end</text>';
  o += '<text class="bc-ax dim" x="' + (L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + fLen(b.sl) + (nar ? '' : ' of cable') + '</text>';
  return o + '</svg>';
}
function sheathOut(b) {
  var r = sheathCalc(b), mid = b.sb === 'mid', big = r.E >= 1000 ? [fSig(r.E / 1000), 'kV'] : [fSig(r.E), 'V'];
  var o = '<div class="bench-read">' + bigRead('Standing voltage at the open end' + (mid ? 's' : ''), big[0], big[1],
    num(r.perKm, 1) + ' V per km × ' + fLen(r.open) + ' · ' + b.si + ' A · ' + b.sf + ' Hz') +
    '<div class="read-side"><span class="read-l">Reactance of the sheath, ' + sy('X') + '</span><span class="read-t">' + num(r.X * 1e6, 1) + ' µΩ/m</span>' +
    '<span class="read-l gap">During a three-phase fault of ' + tidy(b.sk) + ' kA</span><span class="read-t">' + fVolt(r.Ef) + '</span></div></div>';
  o += '<p class="eq"><span>X = 2ω × 10<sup>−7</sup> × ln(2s ÷ d)</span><span>E = I × X × length</span><span class="eq-k">ω = 2πf · length from the earthed point</span></p>';
  o += '<div class="bench-chart">' + sheathProfile(b, r) + '</div>' + chartKey([['key-sel', 'Voltage between sheath and earth at ' + b.si + ' A'], ['key-other', 'The limit you chose']]);
  o += '<div class="tbl kv"><table><caption>The sheath, each phase</caption><tbody>' + kvRows([
    ['2s ÷ d', num(r.ratio, 2) + (b.sd >= b.ss ? ' <small>(d cannot be more than s)</small>' : '')],
    ['Reactance of the sheath, X', num(r.X * 1e6, 1) + ' µΩ/m'],
    ['Voltage for each kilometre at ' + b.si + ' A', num(r.perKm, 1) + ' V'],
    ['From the earthed point to the open end', fLen(r.open) + (mid ? ' <small>(half of ' + fLen(b.sl) + ')</small>' : '')],
    ['Voltage at the open end' + (mid ? 's' : ''), fVolt(r.E)]
  ]) + '</tbody></table></div>';
  o += '<div class="tbl kv"><table><caption>The limit you chose</caption><tbody>' + kvRows([
    ['Limit', b.sv + ' V'],
    ['At ' + b.si + ' A the open end', r.over ? 'is ' + fVolt(r.E - b.sv) + ' above it' : 'stays ' + fVolt(b.sv - r.E) + ' below it'],
    ['Longest reach from the earthed point at ' + b.si + ' A', fLen(Math.floor(r.reach)) + (mid ? ' <small>(a section of ' + fLen(2 * Math.floor(r.reach)) + ')</small>' : '')],
    ['Largest current for this section', fAmp(r.Imax) + ' A']
  ]) + '</tbody></table></div>';
  o += '<div class="tbl kv"><table><caption>Three-phase fault, balanced currents</caption><tbody>' + kvRows([
    ['Fault current', tidy(b.sk) + ' kA'],
    ['Voltage at the open end' + (mid ? 's' : '') + ' while it flows', fVolt(r.Ef)]
  ]) + '</tbody></table></div>';
  return o;
}
function bSheath(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-sheath">' + toolHead(data, b, ctx, 'IEC 60287-1-1', page) +
    '<div class="tool-grid"><form class="controls" autocomplete="off">' +
    '<fieldset class="grp"><legend>The load</legend>' + benchSlider(s, 'si', 'Current in each conductor, ' + sy('I')) +
    '<div><span class="ctl-l">Frequency</span>' + benchPick(s, 'sf', [['50', '50 Hz'], ['60', '60 Hz']], 'n2 txt') + '</div></fieldset>' +
    '<fieldset class="grp"><legend>Three cables in trefoil</legend>' + benchSlider(s, 'ss', 'Axial spacing of the cables, ' + sy('s')) +
    benchSlider(s, 'sd', 'Mean diameter of the sheath, ' + sy('d'), Math.min(BENCH_NUM.sd[1], s.ss)) + '</fieldset>' +
    '<fieldset class="grp"><legend>The section</legend>' + benchSlider(s, 'sl', 'Length') +
    '<div><span class="ctl-l">Where the sheaths are earthed</span>' + benchPick(s, 'sb', [['end', 'At one end'], ['mid', 'At the middle']], 'n2 txt') + '</div></fieldset>' +
    '<fieldset class="grp"><legend>Two checks</legend>' + benchSlider(s, 'sv', 'A limit you choose for the open end') + benchSlider(s, 'sk', 'Three-phase fault current') + '</fieldset>' +
    benchReset('sheath') + '</form><div class="tool-out" id="sheath-out" aria-live="polite">' + sheathOut(s) + '</div></div>' +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.sheath = [['sheath-out', sheathOut]];
/* the sheath cannot be wider than the spacing of the cables: the slider ends there */
BENCH_AFTER.sheath = function (b) {
  var e = IS_BROWSER ? document.getElementById('bench-sd') : null;
  if (e) { e.max = Math.min(BENCH_NUM.sd[1], b.ss); e.value = b.sd; }
};

/* ---------- what a protection CT nameplate promises (episode 11) ---------- */
function plateCalc(b) {
  var Isr = +b.ns, S = +b.nv, alf = +b.na;
  var Rb = S / (Isr * Isr);                           /* Ω: the rated burden, taken as resistive */
  var E = alf * Isr * (b.nr + Rb);                    /* V: secondary limiting e.m.f., IEC 61869-2, 3.4.209 */
  var Rrel = b.nb / (Isr * Isr), Rc = b.nl + Rrel;    /* Ω: relays, and relays plus leads */
  var loop = b.nr + Rc, eff = E / (Isr * loop);       /* the multiple of rated current at which the connected loop asks for E */
  var kf = b.nk * 1000 / b.np;
  return {
    Isr: Isr, S: S, alf: alf, Rb: Rb, E: E, Rrel: Rrel, Rc: Rc, VAc: Rc * Isr * Isr, share: Rc / Rb, loop: loop, eff: eff,
    Ilim: alf * b.np, Ieff: eff * b.np, kf: kf, Vf: kf * Isr * loop, within: kf <= eff, comp: b.nc === '5P' ? 5 : 10, ratio: b.nc === '5P' ? 1 : 3
  };
}
function plateName(b) { return b.np + '/' + b.ns + ' A · ' + b.nv + ' VA · ' + b.nc + b.na; }
function plateBudget(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 300 : 320, L = nar ? 54 : 66, R = nar ? 18 : 26, T = 30, B = 48, pw = W - L - R, ph = H - T - B, base = H - B;
  var xmax = Math.max(r.alf * 1.2, Math.min(Math.max(r.eff, r.kf) * 1.12, r.alf * 6)), ymax = r.E * 1.32;
  function X(n) { return L + n / xmax * pw; }
  function Y(v) { return T + (1 - v / ymax) * ph; }
  /* a straight line from the origin with a slope in volts for each multiple, cut at the edge of the chart */
  function ray(slope, cls) { var n = Math.min(xmax, ymax / slope); return '<path class="' + cls + '" d="M' + L + ' ' + base + 'L' + f1(X(n)) + ' ' + f1(Y(n * slope)) + '"/>'; }
  var o = '<svg class="bc cp' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The e.m.f. the secondary circuit asks for, against the primary current as a multiple of its rated value. ' +
    'With the rated burden it reaches the limiting e.m.f. of ' + fVolt(r.E) + ' at ' + r.alf + ' times rated current; with the connected burden at ' + fSig(r.eff) + ' times.">';
  o += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(r.E / 2)) + 'H' + (W - R) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(r.E / 2) + 4) + '" text-anchor="end">' + fVolt(r.E / 2) + '</text>';
  o += '<text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(r.E) + 4) + '" text-anchor="end">' + fVolt(r.E) + '</text><text class="bc-ax" x="' + (L - 8) + '" y="' + (base + 4) + '" text-anchor="end">0 V</text>';
  /* the fault you chose */
  if (r.kf <= xmax) o += '<path class="bc-mark" d="M' + f1(X(r.kf)) + ' ' + T + 'V' + base + '"/><text class="bc-ax dim" x="' + f1(X(r.kf)) + '" y="' + (T - 8) + '" text-anchor="' + (X(r.kf) > W - R - 60 ? 'end' : X(r.kf) < L + 60 ? 'start' : 'middle') + '">Fault, ' + fSig(r.kf) + ' ×</text>';
  o += '<path class="bc-other dash" d="M' + L + ' ' + f1(Y(r.E)) + 'H' + (W - R) + '"/>';
  o += ray(r.Isr * (b.nr + r.Rb), 'bc-other') + ray(r.Isr * r.loop, 'bc-sel');
  o += '<circle class="bc-dot dim" cx="' + f1(X(r.alf)) + '" cy="' + f1(Y(r.E)) + '" r="5"/>';
  if (r.eff <= xmax) o += '<circle class="bc-dot" cx="' + f1(X(r.eff)) + '" cy="' + f1(Y(r.E)) + '" r="6"/>';
  o += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  /* the two multiples on the axis; the nameplate one gives way when they would touch */
  var far = Math.abs(X(r.eff) - X(r.alf)) > (nar ? 34 : 44);
  if (far || r.eff > xmax) o += '<text class="bc-ax" x="' + f1(X(r.alf)) + '" y="' + (base + 18) + '" text-anchor="middle">' + r.alf + ' ×</text>';
  if (r.eff <= xmax) o += '<text class="cp-r" x="' + f1(X(r.eff)) + '" y="' + (base + 19) + '" text-anchor="' + (X(r.eff) > W - R - 30 ? 'end' : 'middle') + '">' + fSig(r.eff) + ' ×</text>';
  else o += '<text class="cp-r" x="' + (W - R - 6) + '" y="' + f1(Y(xmax * r.Isr * r.loop) - 8) + '" text-anchor="end">reaches it at ' + fSig(r.eff) + ' ×</text>';
  o += '<text class="bc-ax dim" x="' + (L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Primary current' + (nar ? ', × rated' : ' as a multiple of its rated value') + '</text>';
  return o + '</svg>';
}
function plateOut(b) {
  var r = plateCalc(b), kA = function (a) { return fSig(a / 1000) + ' kA'; };
  var o = '<div class="plate" aria-label="Nameplate: ' + esc(plateName(b)) + '"><span class="plate-k">Current transformer · protection core</span><span class="plate-r"><b>' + b.np + '/' + b.ns + ' A</b><b>' + b.nv + ' VA</b><b>' + b.nc + b.na + '</b></span></div>';
  o += '<div class="bench-read">' + bigRead('Effective accuracy limit factor with the connected burden', fSig(r.eff), '',
    fVolt(r.E) + ' ÷ (' + b.ns + ' A × (' + tidy(b.nr) + ' + ' + fSig(r.Rc) + ') Ω)') +
    '<div class="read-side"><span class="read-l">On the nameplate, with the rated burden of ' + fSig(r.Rb) + ' Ω</span><span class="read-t">' + r.alf + ' <small>(' + kA(r.Ilim) + ' primary)</small></span>' +
    '<span class="read-l gap">Your fault of ' + tidy(b.nk) + ' kA is ' + fSig(r.kf) + ' × rated current</span><span class="read-t' + (r.within ? '' : ' warn') + '">' +
    (r.within ? 'Within the effective limit of ' + kA(r.Ieff) : 'Beyond the effective limit of ' + kA(r.Ieff)) + '</span></div></div>';
  o += '<p class="eq"><span>E<sub>ALF</sub> = ALF × I<sub>sr</sub> × (R<sub>ct</sub> + R<sub>b</sub>)</span><span>effective ALF = E<sub>ALF</sub> ÷ (I<sub>sr</sub> × (R<sub>ct</sub> + connected burden))</span><span class="eq-k">burden in ohms = VA ÷ I<sub>sr</sub>²</span></p>';
  o += '<div class="bench-chart">' + plateBudget(b, r) + '</div>' + chartKey([['key-sel', 'With the burden you connect'], ['key-other', 'With the rated burden; the dashed line is E<sub>ALF</sub>']]);
  o += '<div class="tbl kv"><table><caption>What the nameplate promises · IEC 61869-2</caption><tbody>' + kvRows([
    ['Rated burden, ' + b.nv + ' VA ÷ (' + b.ns + ' A)²', fSig(r.Rb) + ' Ω'],
    ['Ratio error at rated primary current <small>(Table 205, class ' + b.nc + ')</small>', 'within ' + r.ratio + ' %'],
    ['Phase displacement at rated primary current', b.nc === '5P' ? 'within 60 minutes' : 'no limit in Table 205'],
    ['Composite error at the rated accuracy limit primary current', r.comp + ' %'],
    ['Rated accuracy limit primary current, ' + r.alf + ' × ' + b.np + ' A', kA(r.Ilim)],
    ['Secondary limiting e.m.f., E<sub>ALF</sub> = ' + r.alf + ' × ' + b.ns + ' A × (' + tidy(b.nr) + ' + ' + fSig(r.Rb) + ') Ω', fVolt(r.E)]
  ]) + '</tbody></table></div>';
  o += '<div class="tbl kv"><table><caption>What you connect</caption><tbody>' + kvRows([
    ['Leads, out and back', num(b.nl, 1) + ' Ω'],
    ['Relays, ' + num(b.nb, 1) + ' VA at ' + b.ns + ' A', fSig(r.Rrel) + ' Ω'],
    ['Connected burden', fSig(r.Rc) + ' Ω <small>(' + fSig(r.VAc) + ' VA, ' + fSig(r.share * 100) + ' % of the rated burden)</small>'],
    ['Effective accuracy limit factor', fSig(r.eff) + ' <small>(' + kA(r.Ieff) + ' primary)</small>']
  ]) + '</tbody></table></div>';
  o += '<div class="tbl kv"><table><caption>The fault you chose</caption><tbody>' + kvRows([
    ['Fault current', tidy(b.nk) + ' kA <small>(' + fSig(r.kf) + ' × rated current)</small>'],
    ['E.m.f. the connected loop asks for at that current', fVolt(r.Vf) + ' <small>(E<sub>ALF</sub> is ' + fVolt(r.E) + ')</small>'],
    ['Against the effective limit', r.within ? 'within it' : 'beyond it: the composite error limit no longer holds']
  ]) + '</tbody></table></div>';
  return o;
}
function bPlate(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function pick(key, label, cls, unit) { return '<div><span class="ctl-l">' + label + '</span>' + benchPick(s, key, BENCH_PICK[key].map(function (v) { return [v, v + (unit || '')]; }), cls) + '</div>'; }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-plate">' + toolHead(data, b, ctx, 'IEC 61869-2', page) +
    '<div class="tool-grid"><form class="controls" autocomplete="off">' +
    '<fieldset class="grp"><legend>The nameplate</legend>' + benchSlider(s, 'np', 'Rated primary current') + pick('ns', 'Rated secondary current', 'n2 txt', ' A') +
    pick('nv', 'Rated output, VA', 'n5 txt') + pick('nc', 'Accuracy class', 'n2 txt') + pick('na', 'Accuracy limit factor', 'n5 txt') + '</fieldset>' +
    '<fieldset class="grp"><legend>The secondary winding</legend>' + benchSlider(s, 'nr', 'Winding resistance, ' + sy('R<sub>ct</sub>')) + '</fieldset>' +
    '<fieldset class="grp"><legend>What you connect</legend>' + benchSlider(s, 'nl', 'Leads, out and back') + benchSlider(s, 'nb', 'Relays, at rated current') + '</fieldset>' +
    '<fieldset class="grp"><legend>One check</legend>' + benchSlider(s, 'nk', 'Largest fault current, primary') + '</fieldset>' +
    benchReset('plate') + '</form><div class="tool-out" id="plate-out" aria-live="polite">' + plateOut(s) + '</div></div>' +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.plate = [['plate-out', plateOut]];

/* ---------- one reversed CT in a differential zone (episode 14) ---------- */
function polarCalc(b) {
  var Isr = +b.ds, n = b.dr / Isr, inside = b.dm === 'inside';
  var pA = Math.round(b.dp * b.dr), pB = inside ? Math.round(b.dq * b.dr) : -pA;   /* A: primary current entering the zone at each end */
  var iA = pA / n * (b.da === 'rev' ? -1 : 1), iB = pB / n * (b.db === 'rev' ? -1 : 1);   /* A: secondary current towards the relay */
  var rel = iA + iB, set = b.dt / 100 * Isr, big = Math.max(Math.abs(iA), Math.abs(iB));
  return {
    Isr: Isr, n: n, inside: inside, pA: pA, pB: pB, iA: iA, iB: iB, rel: Math.abs(rel), relSigned: rel,
    circ: (Math.abs(iA) + Math.abs(iB) - Math.abs(rel)) / 2, set: set, trips: Math.abs(rel) >= set && Math.abs(rel) > 1e-9,
    fault: inside ? pA + pB : 0, times: big > 1e-9 ? Math.abs(rel) / big : 0, reversed: (b.da === 'rev' ? 1 : 0) + (b.db === 'rev' ? 1 : 0)
  };
}
function fSec(a) { return (Math.abs(a) < 0.0005 ? 0 : Math.abs(a)).toFixed(Math.abs(a) >= 100 ? 0 : Math.abs(a) >= 10 ? 1 : 2) + ' A'; }
function polarWord(b, r) {
  if (!r.inside) return r.trips ? 'It trips for a current that only passes through the zone.' : r.rel < 1e-9 ? 'Stable, as it should be: nothing reaches the relay.' : 'Below the setting, but the relay carries current it should not see.';
  return r.trips ? 'It operates for the fault inside the zone, as it should.' : 'It stays silent for a fault inside the zone.';
}
function polarDraw(b, r) {
  var yP = 74, yT = 158, yB = 236, xA = 112, xB = 348, xM = 230, on = r.trips;
  /* an arrowhead in the middle of a wire: dir +1 points right or down */
  function head(x, y, dir, vert, cls) {
    var p = vert ? [[x - 6, y - dir * 5], [x + 6, y - dir * 5], [x, y + dir * 7]] : [[x - dir * 5, y - 6], [x - dir * 5, y + 6], [x + dir * 7, y]];
    return '<polygon class="' + cls + '" points="' + p.map(function (q) { return f1(q[0]) + ',' + f1(q[1]); }).join(' ') + '"/>';
  }
  function live(a) { return Math.abs(a) > 0.0005; }
  var o = '<svg class="pol" viewBox="0 0 460 300" role="img" aria-label="Two current transformers at the ends of a protected zone, their secondary windings joined by two wires, and a relay between the wires. ' +
    'Secondary current from end A, ' + fSec(r.iA) + '; from end B, ' + fSec(r.iB) + '; in the relay, ' + fSec(r.rel) + '.">';
  o += '<rect class="pol-zone" x="150" y="44" width="160" height="60"/><text class="pol-n" x="230" y="36" text-anchor="middle">Protected zone</text>';
  o += '<path class="pol-pri" d="M18 ' + yP + 'H442"/>';
  /* primary currents: into the zone at A; through and out at B, or into the zone at B */
  if (r.pA > 0) o += head(44, yP, 1, false, 'pol-ah pri') + '<text class="pol-q" x="18" y="' + (yP - 14) + '">' + r.pA + ' A</text>';
  if (Math.abs(r.pB) > 0) o += head(416, yP, r.inside ? -1 : 1, false, 'pol-ah pri') + '<text class="pol-q" x="442" y="' + (yP - 14) + '" text-anchor="end">' + Math.abs(r.pB) + ' A</text>';
  if (r.inside) o += '<path class="pol-bolt" d="M236 ' + (yP - 20) + 'L224 ' + (yP + 2) + 'H236L226 ' + (yP + 24) + '"/><text class="pol-n warn" x="230" y="' + (yP + 44) + '" text-anchor="middle">Fault ' + r.fault + ' A</text>';
  /* the two transformers: P1 faces away from the zone, S1 is on the zone side */
  [[xA, 1, b.da, 'A'], [xB, -1, b.db, 'B']].forEach(function (c) {
    var x = c[0], side = c[1], rev = c[2] === 'rev';
    o += '<ellipse class="pol-ct' + (rev ? ' rev' : '') + '" cx="' + x + '" cy="' + yP + '" rx="10" ry="20"/>';
    o += '<text class="pol-t" x="' + (x - side * 22) + '" y="' + (yP - 32) + '" text-anchor="middle">P1</text><text class="pol-t" x="' + (x + side * 22) + '" y="' + (yP - 32) + '" text-anchor="middle">P2</text>';
    var away = side > 0 ? 'end' : 'start';
    o += '<text class="pol-n" x="' + (x - side * 26) + '" y="' + (yP + 28) + '" text-anchor="' + away + '">End ' + c[3] + '</text>';
    /* the secondary winding under the ring, and its leads: the inner one to the upper wire, the outer one to the lower wire */
    o += '<path class="pol-w" d="M' + (x - 16) + ' ' + (yP + 30) + 'Q' + x + ' ' + (yP + 10) + ' ' + (x + 16) + ' ' + (yP + 30) + 'M' + (x + side * 16) + ' ' + (yP + 30) + 'V' + yT + 'M' + (x - side * 16) + ' ' + (yP + 30) + 'V' + yB + '"/>';
    o += '<text class="pol-t' + (rev ? ' rev' : '') + '" x="' + (x + side * 30) + '" y="' + (yP + 52) + '" text-anchor="middle">' + (rev ? 'S2' : 'S1') + '</text>';
    o += '<text class="pol-t' + (rev ? ' rev' : '') + '" x="' + (x - side * 30) + '" y="' + (yP + 52) + '" text-anchor="middle">' + (rev ? 'S1' : 'S2') + '</text>';
    if (rev) o += '<text class="pol-n rev" x="' + (x - side * 26) + '" y="' + (yP + 72) + '" text-anchor="' + away + '">reversed</text>';
  });
  /* the two wires, and the relay between them */
  o += '<path class="pol-w" d="M' + (xA + 16) + ' ' + yT + 'H' + (xB - 16) + 'M' + (xA - 16) + ' ' + yB + 'H' + (xB + 16) + '"/>';
  o += '<path class="pol-w' + (live(r.rel) ? ' hot' : '') + '" d="M' + xM + ' ' + yT + 'V' + (yT + 20) + 'M' + xM + ' ' + (yB - 20) + 'V' + yB + '"/>';
  o += '<rect class="pol-rel' + (on ? ' on' : '') + '" x="' + (xM - 30) + '" y="' + (yT + 20) + '" width="60" height="' + (yB - yT - 40) + '"/><text class="pol-rt' + (on ? ' on' : '') + '" x="' + xM + '" y="' + ((yT + yB) / 2 + 5) + '" text-anchor="middle">Relay</text>';
  /* secondary currents: on the upper wire towards the relay when positive; they return on the lower wire */
  if (live(r.iA)) o += head((xA + 16 + xM) / 2, yT, r.iA > 0 ? 1 : -1, false, 'pol-ah') + head((xA - 16 + xM) / 2, yB, r.iA > 0 ? -1 : 1, false, 'pol-ah');
  if (live(r.iB)) o += head((xB - 16 + xM) / 2, yT, r.iB > 0 ? -1 : 1, false, 'pol-ah') + head((xB + 16 + xM) / 2, yB, r.iB > 0 ? 1 : -1, false, 'pol-ah');
  o += '<text class="pol-q" x="' + ((xA + 16 + xM) / 2) + '" y="' + (yT - 12) + '" text-anchor="middle">' + fSec(r.iA) + '</text><text class="pol-q" x="' + ((xB - 16 + xM) / 2) + '" y="' + (yT - 12) + '" text-anchor="middle">' + fSec(r.iB) + '</text>';
  o += '<text class="pol-q' + (on ? ' on' : '') + '" x="' + xM + '" y="' + (yB + 26) + '" text-anchor="middle">In the relay: ' + fSec(r.rel) + '</text>';
  return o + '</svg>';
}
function polarOut(b) {
  var r = polarCalc(b), sum = (r.iA * r.iB >= 0);
  var none = Math.abs(r.iA) < 0.0005 && Math.abs(r.iB) < 0.0005, bad = r.inside ? !r.trips : r.rel > 0.0005;
  var how = none ? 'No current flows' : fSec(r.iA) + (sum ? ' + ' : ' − ') + fSec(r.iB) + ': ' + (r.rel < 0.0005 ? 'the two currents circulate between the transformers' : sum ? 'the two currents add in the relay' : 'only the difference reaches the relay');
  var o = '<div class="bench-read">' + bigRead('Current in the relay', fSec(r.rel).replace(' A', ''), 'A', how) +
    '<div class="read-side"><span class="read-l">Circulating between the transformers</span><span class="read-t">' + fSec(r.circ) + '</span>' +
    '<span class="read-l gap">Setting you chose, ' + b.dt + ' % of ' + b.ds + ' A = ' + fSec(r.set) + '</span><span class="read-t' + (bad ? ' warn' : '') + '">' + polarWord(b, r) + '</span></div></div>';
  o += '<p class="eq"><span>secondary current = primary current ÷ ' + fSig(r.n) + '</span><span>relay current = the sum of the currents that flow towards it</span></p>';
  o += '<div class="pol-fig">' + polarDraw(b, r) + '</div>';
  o += '<div class="tbl kv"><table><caption>One half-cycle, ideal transformers of ' + b.dr + '/' + b.ds + ' A</caption><tbody>' + kvRows([
    ['Primary current entering the zone at end A', r.pA + ' A'],
    ['Primary current entering the zone at end B', (r.pB < 0 ? '−' : '') + Math.abs(r.pB) + ' A' + (r.pB < 0 ? ' <small>(it leaves there)</small>' : '')],
    ['Secondary current of A towards the relay', (r.iA < -0.0005 ? '−' : '') + fSec(r.iA) + (b.da === 'rev' ? ' <small>(reversed)</small>' : '')],
    ['Secondary current of B towards the relay', (r.iB < -0.0005 ? '−' : '') + fSec(r.iB) + (b.db === 'rev' ? ' <small>(reversed)</small>' : '')],
    ['Current in the relay', fSec(r.rel) + (r.times > 0.0005 ? ' <small>(' + fSig(r.times) + ' × the larger secondary current)</small>' : '')],
    ['Circulating between the transformers', fSec(r.circ)]
  ]) + '</tbody></table></div>';
  return o;
}
function bPolar(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults(), inside = s.dm === 'inside';
  var wired = [['ok', 'As marked'], ['rev', 'Reversed']];
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-polar">' + toolHead(data, b, ctx, 'IEC 61869-2', page) +
    '<div class="tool-grid"><form class="controls" autocomplete="off">' +
    '<fieldset class="grp"><legend>The primary current</legend><div><span class="ctl-l">What it is</span>' +
    benchPick(s, 'dm', [['through', 'Load or outside fault'], ['inside', 'Fault inside the zone']], 'n2 txt') + '</div>' +
    benchSlider(s, 'dp', inside ? 'Entering the zone at end A' : 'Passing through the zone') + (inside ? benchSlider(s, 'dq', 'Entering the zone at end B') : '') + '</fieldset>' +
    '<fieldset class="grp"><legend>The two current transformers</legend>' + benchSlider(s, 'dr', 'Rated primary current') +
    '<div><span class="ctl-l">Rated secondary current</span>' + benchPick(s, 'ds', [['1', '1 A'], ['5', '5 A']], 'n2 txt') + '</div>' +
    '<div><span class="ctl-l">Transformer at end A</span>' + benchPick(s, 'da', wired, 'n2 txt') + '</div>' +
    '<div><span class="ctl-l">Transformer at end B</span>' + benchPick(s, 'db', wired, 'n2 txt') + '</div></fieldset>' +
    '<fieldset class="grp"><legend>The relay</legend>' + benchSlider(s, 'dt', 'A setting you choose, in % of rated secondary current') + '</fieldset>' +
    benchReset('polar', 'Reset to the starting values') + '</form><div class="tool-out" id="polar-out" aria-live="polite">' + polarOut(s) + '</div></div>' +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.polar = [['polar-out', polarOut]];

/* The starting texts of the three tools. They are content, so the owner can change them. */
BENCH_TEXT.sheath = {
  eyebrow: 'IEC 60287-1-1:2023 · 3.2, 5.3.2 · formula as printed in the 2006 edition',
  title: 'The sheath voltage of single-point bonding',
  text: 'Earth the metal sheaths at one point only and no current can circulate in them. A voltage stands at the open end instead, and it grows with the load current and with the length. Set the cables and the section, and read it.',
  notes: [
    'IEC 60287-1-1:2023 lists the quantities (3.2): X, the reactance of sheath per unit length of the cable, for two-core cables and three-core cables in trefoil; s, the axial separation of conductors; d, the mean diameter of sheath or screen; I, the current in one conductor (RMS value).',
    'The formula X = 2ω × 10⁻⁷ × ln(2s ÷ d) Ω/m, with ω = 2πf, is printed in the 2006 edition under the heading "Two single-core cables, and three single-core cables (in trefoil formation), sheaths bonded at both ends of an electrical section". In the 2023 edition the clause with that heading is 5.3.2.',
    'The voltage along a sheath that is earthed at one point only is I × X for each metre. That is circuit theory for balanced currents in trefoil, not text of the standard. It is measured from the earthed point, so it is largest at the open end.',
    'Earthed at the middle, each half is a section of its own: the open ends are half as far away, and the voltage there is half. That is arithmetic.',
    'The fault value is the same arithmetic with a balanced three-phase fault current. During an earth fault the voltage depends on the path by which the current returns: this bench does not calculate it.',
    'The limit is a value you choose: this bench takes none from a standard. Flat formation is not calculated here: the standard lists other reactances for it, X1 and Xm.'
  ]
};
BENCH_TEXT.plate = {
  eyebrow: 'IEC 61869-2:2012 · 5.202, 5.5.201, 5.6.202.2, Table 205, 3.4.207 to 3.4.209',
  title: 'What a protection CT nameplate promises',
  text: 'Ratio, rated output and accuracy class: three promises on the plate, all made with the rated burden connected. Set the nameplate, then the burden you really connect, and see how far the same core reaches.',
  notes: [
    'Standard values in IEC 61869-2: rated secondary currents of 1 A and 5 A (5.202); rated outputs of 2.5, 5, 10, 15 and 30 VA, and values above 30 VA may be selected (5.5.201); accuracy limit factors of 5, 10, 15, 20 and 30, and the classes 5P and 10P (5.6.202.2).',
    'A class is named by the highest permissible composite error in per cent, the letter P and the accuracy limit factor. Table 205: for class 5P a ratio error of 1 % and a phase displacement of 60 minutes at rated primary current, and a composite error of 5 % at the rated accuracy limit primary current; for class 10P a ratio error of 3 % and a composite error of 10 %.',
    'Rated accuracy limit primary current (3.4.207): the primary current up to which the transformer meets the requirements for composite error. Accuracy limit factor (3.4.208): the ratio of that current to the rated primary current.',
    'Secondary limiting e.m.f. (3.4.209): the accuracy limit factor, times the rated secondary current, times the vectorial sum of the rated burden and the impedance of the secondary winding. For a resistive burden that is ALF × Isr × (Rct + Rb). Rct is the d.c. resistance of the secondary winding, corrected to 75 °C or another specified temperature (3.4.202).',
    'The effective factor is arithmetic on that definition and an engineering approximation, not text of the standard: the same e.m.f., divided by the rated secondary current and by the loop you connect. Burdens are taken as resistive and the exciting current is neglected.',
    'Ohms from volt-amperes, burden = VA ÷ I², is arithmetic. This bench gives the requirements of no protection scheme.'
  ]
};
BENCH_TEXT.polar = {
  eyebrow: 'IEC 61869-2:2012 · 6.13.201, Table 208',
  title: 'One reversed CT in a differential zone',
  text: 'Two current transformers guard a zone. Wired as marked, their secondary currents circulate between them for any current that only passes through. Turn one round and the same currents add in the relay. Try a load, a fault outside and a fault inside.',
  notes: [
    'Terminal markings (IEC 61869-2, 6.13.201) identify the primary and secondary windings, the winding sections, the relative polarities and the intermediate taps. Table 208 shows P1 and P2 on the primary and S1 and S2 on the secondary of a single-ratio transformer.',
    'Polarity (6.13.201.4): the terminals marked P1, S1 and C1 have the same polarity at the same instant. In circuit terms: when the primary current enters at P1, the secondary current leaves at S1 into the circuit connected to it.',
    'Everything else here is Kirchhoff\'s current law on one half-cycle, with ideal transformers of equal ratio: the relay carries the sum of the secondary currents that flow towards it. That is arithmetic, not text of the standard.',
    'The drawing has P1 facing away from the zone at both ends, with like terminals joined. The same circuit can be drawn with P1 on the same side at both ends and S1 of one transformer joined to S2 of the other: the episode draws it that way.',
    'With both transformers reversed the pair is balanced again: it is one reversed transformer that upsets the relay. With one reversed, a fault inside the zone that is fed equally from both ends shows the relay nothing.',
    'The setting is a value you choose: this bench takes none from a standard, and it leaves out the bias of a real relay. A power transformer inside the zone would add its ratio and its connection symbol: not calculated here.'
  ]
};

/* ---------- the bench for episode 20: the first peak of a fault current ----------
   IEC 62271-1:2017: 5.6 (Ik and the R 10 series), 5.7 (Ip, the peak factor; 45 ms: 2.5 at 50 Hz and 2.6 at 60 Hz), Table 5, 5.8 (tk),
   7.6.3 (the test current) and 9.2 (informative: the fault duty is found by calculation, with a reference to IEC 60909-0).
   Each statement was read in the text of the standard for the episode (Week 3 document, Day 20, 8 December 2026).
   The wave is an illustration, as in the episode: a source, a resistance and an inductance, and no current before the fault. */

var PEAK_R10 = [6.3, 8, 10, 12.5, 16, 20, 25, 31.5, 40, 50, 63, 80, 100];     /* kA: 5.6 takes Ik from the R 10 series */
var PEAK_TAU = ['45', '60', '75', '120'];                                       /* ms: the DC time constants of Table 5 */
var PEAK_TABLE = { '16.7': [2.1, 2.3, 2.4, 2.5], '25': [2.3, 2.4, 2.5, 2.6], '50': [2.5, 2.6, 2.7, 2.7], '60': [2.6, 2.7, 2.7, 2.7] };   /* Table 5 */

BENCH_NUM.fi = [0, PEAK_R10.length - 1, 1, 8]; BENCH_NUM.ft = [5, 200, 1, 45]; BENCH_NUM.fa = [0, 180, 5, 0]; BENCH_NUM.fr = [1, 100, 0.5, 40]; BENCH_NUM.fp = [1, 300, 0.5, 104];
BENCH_PICK.ff = ['16.7', '25', '50', '60']; BENCH_PICK.fc = PEAK_TAU; BENCH_PICK.fd = ['0.5', '1', '2', '3'];
BENCH_START.ff = '50'; BENCH_START.fc = '45'; BENCH_START.fd = '1';
TOOL_KEYS.peak = ['fi', 'ff', 'fc', 'fd', 'ft', 'fa', 'fr', 'fp'];

function peakIk(b) { return PEAK_R10[Math.max(0, Math.min(PEAK_R10.length - 1, Math.round(b.fi)))]; }
BENCH_SHOW.fi = function (b) { return tidy(peakIk(b)) + ' kA'; };
BENCH_SHOW.ft = function (b) { return b.ft + ' ms'; };
BENCH_SHOW.fa = function (b) { return b.fa + '°' + (b.fa === 0 || b.fa === 180 ? ' · a voltage zero' : b.fa === 90 ? ' · a voltage peak' : ''); };
BENCH_SHOW.fr = function (b) { return tidy(b.fr) + ' kA'; };
BENCH_SHOW.fp = function (b) { return tidy(b.fp) + ' kA'; };

function peakCalc(b) {
  var Ik = peakIk(b), f = +b.ff, factor = PEAK_TABLE[b.ff][PEAK_TAU.indexOf(b.fc)], Ip = factor * Ik, tk = +b.fd;
  /* the illustration: i(t) = √2 Ik [sin(ωt + α − φ) − sin(α − φ) e^(−t/τ)], with tan φ = ωτ and α the angle of the voltage when the fault starts */
  var w = 2 * Math.PI * f, tau = b.ft / 1000, phi = Math.atan(w * tau), al = b.fa * Math.PI / 180, T = 1 / f, amp = Math.SQRT2 * Ik, start = -amp * Math.sin(al - phi);
  function ac(t) { return amp * Math.sin(w * t + al - phi); }
  function dc(t) { return start * Math.exp(-t / tau); }
  var best = 0, at = 0, n = 4000, i, t, v;
  for (i = 0; i <= n; i++) { t = 2 * T * i / n; v = ac(t) + dc(t); if (Math.abs(v) > Math.abs(best)) { best = v; at = t; } }
  var listed = PEAK_TAU.indexOf(String(b.ft));
  return {
    Ik: Ik, f: f, factor: factor, Ip: Ip, tk: tk, sym: amp, joule: Ik * Ik * tk, top: Ip * 1.05,
    w: w, tau: tau, phi: phi, T: T, ac: ac, dc: dc, start: start, peak: Math.abs(best), signed: best, at: at, ratio: Math.abs(best) / Ik,
    left: Math.abs(start) > 1e-9 ? Math.abs(dc(at) / start) : 0, dcAt: Math.abs(dc(at)), xr: w * tau, half: Math.SQRT2 * (1 + Math.exp(-T / (2 * tau))),
    force: Math.pow(Math.abs(best) / amp, 2), listed: listed > -1 ? PEAK_TABLE[b.ff][listed] : 0,
    rmsOver: b.fr - Ik, peakOver: b.fp - Ip, study: b.fp / b.fr
  };
}
function fKA(a) { return fSig(Math.abs(a)) + ' kA'; }

/* ---- 1: the ratings, and Table 5 ---- */
function peakTable(b) {
  var o = '<div class="tbl t5"><table><caption>IEC 62271-1:2017, Table 5 · peak factors for rated peak withstand current</caption><thead><tr><th scope="col">DC time constant</th>' +
    PEAK_TAU.map(function (t) { return '<th scope="col"' + (t === b.fc ? ' class="on"' : '') + '>' + t + ' ms</th>'; }).join('') + '</tr></thead><tbody>';
  BENCH_PICK.ff.forEach(function (f) {
    o += '<tr><th scope="row"' + (f === b.ff ? ' class="on"' : '') + '>' + f + ' Hz</th>' + PEAK_TABLE[f].map(function (v, i) {
      return '<td' + (f === b.ff && PEAK_TAU[i] === b.fc ? ' class="hit"' : '') + '>' + v.toFixed(1) + '</td>';
    }).join('') + '</tr>';
  });
  return o + '</tbody></table></div>';
}
function peakOutA(b) {
  var r = peakCalc(b);
  var o = '<div class="plate" aria-label="Rating plate"><span class="plate-k">Switchgear · short-circuit ratings</span><span class="plate-r"><b>' + sy('I<sub>k</sub>') + ' ' + tidy(r.Ik) + ' kA</b><b>' + sy('t<sub>k</sub>') + ' ' + b.fd + ' s</b><b>' + sy('I<sub>p</sub>') + ' ' + fSig(r.Ip) + ' kA</b></span></div>';
  o += '<div class="bench-read">' + bigRead('Rated peak withstand current, ' + sy('I<sub>p</sub>'), fSig(r.Ip), 'kA', r.factor.toFixed(1) + ' × ' + tidy(r.Ik) + ' kA · ' + b.ff + ' Hz · DC time constant ' + b.fc + ' ms') +
    '<div class="read-side"><span class="read-l">Peak of the same current with no DC component, √2 × ' + sy('I<sub>k</sub>') + '</span><span class="read-t">' + fKA(r.sym) + '</span>' +
    '<span class="read-l gap">Peak of the test current in the type test</span><span class="read-t">' + fSig(r.Ip) + ' to ' + fSig(r.top) + ' kA</span></div></div>';
  o += '<p class="eq"><span>I<sub>p</sub> = peak factor × I<sub>k</sub></span><span class="eq-k">the factor depends on the DC time constant of the network and on the rated frequency</span></p>';
  o += peakTable(b);
  o += '<div class="tbl kv"><table><caption>The three ratings for one fault</caption><tbody>' + kvRows([
    ['Rated short-time withstand current, I<sub>k</sub> <small>(RMS)</small>', tidy(r.Ik) + ' kA'],
    ['Rated duration of short-circuit, t<sub>k</sub>', b.fd + ' s' + (b.fd === '1' ? ' <small>(the preferred value)</small>' : '')],
    ['Rated peak withstand current, I<sub>p</sub>', fSig(r.Ip) + ' kA'],
    ['Type test: the peak of the test current', 'at least ' + fSig(r.Ip) + ' kA <small>(not more than ' + fSig(r.top) + ' kA without the manufacturer\'s consent)</small>'],
    ['Type test: Joule integral of the AC component, I<sub>k</sub>² × t<sub>k</sub>', 'at least ' + fSig(r.joule) + ' kA²s']
  ]) + '</tbody></table></div>';
  return o;
}

/* ---- 2: where a first peak comes from (an illustration) ---- */
function peakWave(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 290 : 320, L = nar ? 64 : 78, R = nar ? 14 : 22, T = 22, B = 46, pw = W - L - R, ph = H - T - B, mid = T + ph / 2;
  var span = 5 * r.T, ymax = 2 * r.sym * 1.07;
  function X(t) { return L + t / span * pw; }
  function Y(v) { return mid - v / ymax * (ph / 2); }
  var n = nar ? 200 : 320, tot = [], ac = [], dc = [], i, t;
  for (i = 0; i <= n; i++) {
    t = span * i / n;
    tot.push(f1(X(t)) + ',' + f1(Y(r.ac(t) + r.dc(t)))); ac.push(f1(X(t)) + ',' + f1(Y(r.ac(t)))); dc.push(f1(X(t)) + ',' + f1(Y(r.dc(t))));
  }
  var o = '<svg class="bc cp' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The fault current over five periods: an AC component with a peak of ' + fKA(r.sym) +
    ' and a DC component that starts at ' + fKA(r.start) + ' and decays. The highest peak is ' + fKA(r.peak) + ', ' + fSig(r.at * 1000) + ' milliseconds after the start of the fault.">';
  [r.sym, 0, -r.sym].forEach(function (v) {
    o += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(v)) + 'H' + (W - R) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(v) + 4) + '" text-anchor="end">' + (v ? (v < 0 ? '−' : '') + fKA(v) : '0') + '</text>';
  });
  for (var k = 0; k <= 5; k += nar ? 2 : 1) {
    o += '<path class="bc-grid" d="M' + f1(X(k * r.T)) + ' ' + T + 'V' + (H - B) + '"/><text class="bc-ax" x="' + f1(X(k * r.T)) + '" y="' + (H - B + 18) + '" text-anchor="' + (k === 0 ? 'start' : k === 5 ? 'end' : 'middle') + '">' + fSig(k * r.T * 1000) + ' ms</text>';
  }
  o += '<polyline class="bc-other" points="' + ac.join(' ') + '"/><polyline class="pk-dc" points="' + dc.join(' ') + '"/><polyline class="bc-sel" points="' + tot.join(' ') + '"/>';
  var px = X(r.at), py = Y(r.signed), up = r.signed >= 0;
  o += '<circle class="bc-dot" cx="' + f1(px) + '" cy="' + f1(py) + '" r="6"/><text class="cp-v" x="' + f1(px + 12) + '" y="' + f1(up ? Math.max(T + 15, py - 4) : Math.min(H - B - 6, py + 16)) + '">' + fKA(r.peak) + '</text>';
  o += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  o += '<text class="bc-ax dim" x="' + (L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Time after the start of the fault</text>';
  return o + '</svg>';
}
function peakOutB(b) {
  var r = peakCalc(b), none = Math.abs(r.start) < 0.005 * r.sym;
  var o = '<div class="bench-read">' + bigRead('Highest peak in this circuit', fSig(r.peak), 'kA', fSig(r.ratio) + ' × ' + tidy(r.Ik) + ' kA, ' + fSig(r.at * 1000) + ' ms after the start of the fault') +
    '<div class="read-side"><span class="read-l">Table 5 for ' + b.ff + ' Hz and ' + b.ft + ' ms</span><span class="read-t">' + (r.listed ? r.listed.toFixed(1) + ' <small>(this circuit: ' + fSig(r.half) + ' after half a cycle from a voltage zero)</small>' : 'no column for ' + b.ft + ' ms') + '</span>' +
    '<span class="read-l gap">DC component at the start</span><span class="read-t">' + (none ? 'almost none: the AC component starts near zero' : fKA(r.start) + ' <small>(' + fSig(r.left * 100) + ' % of it is left at the peak)</small>') + '</span></div></div>';
  o += '<p class="eq"><span>current = AC component + DC component</span><span>DC component = its starting value × e<sup>−t ÷ τ</sup></span><span class="eq-k">τ = L ÷ R · X ÷ R = ωτ = ' + fSig(r.xr) + '</span></p>';
  o += '<div class="bench-chart">' + peakWave(b, r) + '</div>' + chartKey([['key-sel', 'Fault current'], ['key-other', 'AC component'], ['key-dc', 'DC component']]);
  o += '<div class="tbl kv"><table><caption>The circuit of the illustration: a source, a resistance and an inductance</caption><tbody>' + kvRows([
    ['AC component, peak √2 × ' + tidy(r.Ik) + ' kA', fKA(r.sym)],
    ['DC component when the fault starts', none ? 'almost none' : fKA(r.start)],
    ['DC component left at the highest peak', none ? 'almost none' : fKA(r.dcAt) + ' <small>(' + fSig(r.left * 100) + ' %)</small>'],
    ['Highest peak', fKA(r.peak) + ' <small>(' + fSig(r.ratio) + ' × the RMS value)</small>'],
    ['Half a cycle after a fault at a voltage zero, √2 × (1 + e<sup>−T ÷ 2τ</sup>)', fSig(r.half) + ' × the RMS value'],
    ['No DC component when the fault starts at', fSig(r.phi * 180 / Math.PI) + '° <small>(' + fSig(90 - r.phi * 180 / Math.PI) + '° before the voltage peak)</small>'],
    ['Force at this peak, against the peak with no DC component', fSig(r.force) + ' times']
  ]) + '</tbody></table></div>';
  return o;
}

/* ---- 3: the two comparisons of a project ---- */
function peakVerdict(over, rated) {
  return over > 1e-9 ? fSig(over) + ' kA above the rating of ' + fSig(rated) + ' kA' : over > -1e-9 ? 'equal to the rating of ' + fSig(rated) + ' kA' : fSig(-over) + ' kA below the rating of ' + fSig(rated) + ' kA';
}
function peakOutC(b) {
  var r = peakCalc(b), bad = r.peakOver > 1e-9, badR = r.rmsOver > 1e-9;
  var o = '<div class="bench-read">' + bigRead('Peak from your study, against ' + sy('I<sub>p</sub>'), tidy(b.fp), 'kA', '<span class="' + (bad ? 'warn' : '') + '">' + peakVerdict(r.peakOver, r.Ip) + '</span>') +
    '<div class="read-side"><span class="read-l">RMS from your study, against ' + sy('I<sub>k</sub>') + '</span><span class="read-t' + (badR ? ' warn' : '') + '">' + tidy(b.fr) + ' kA: ' + peakVerdict(r.rmsOver, r.Ik) + '</span>' +
    '<span class="read-l gap">Peak ÷ RMS in your study</span><span class="read-t">' + fSig(r.study) + ' <small>(the rating: ' + r.factor.toFixed(1) + ')</small></span></div></div>';
  o += '<div class="tbl kv"><table><caption>Two comparisons, not one</caption><tbody>' + kvRows([
    ['RMS short-circuit current against I<sub>k</sub>, for the duration t<sub>k</sub> of ' + b.fd + ' s', tidy(b.fr) + ' kA against ' + tidy(r.Ik) + ' kA' + (badR ? ' <small class="warn">above the rating</small>' : '')],
    ['Peak short-circuit current against I<sub>p</sub>', tidy(b.fp) + ' kA against ' + fSig(r.Ip) + ' kA' + (bad ? ' <small class="warn">above the rating</small>' : '')]
  ]) + '</tbody></table></div>';
  return o;
}

function bPeak(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  function pick(key, label, unit) { return '<div><span class="ctl-l">' + label + '</span>' + benchPick(s, key, BENCH_PICK[key].map(function (v) { return [v, v + (unit || '')]; }), 'n4 txt') + '</div>'; }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-peak">' + toolHead(data, b, ctx, 'IEC 62271-1', page) +
    part(1, 'The three ratings, and Table 5', '',
      benchSlider(s, 'fi', 'Rated short-time withstand current, ' + sy('I<sub>k</sub>')) + pick('ff', 'Rated frequency, Hz') + pick('fc', 'DC time constant of the network, ms') + pick('fd', 'Rated duration of short-circuit, ' + sy('t<sub>k</sub>') + ', s'),
      'peak-out-a', peakOutA(s)) +
    part(2, 'Where a first peak comes from', 'an illustration, not text of the standard',
      benchSlider(s, 'ft', 'Time constant, ' + sy('τ = L ÷ R')) + benchSlider(s, 'fa', 'When the fault starts, on the voltage wave'), 'peak-out-b', peakOutB(s)) +
    part(3, 'Two comparisons on a project', '',
      benchSlider(s, 'fr', 'RMS short-circuit current from your study') + benchSlider(s, 'fp', 'Peak short-circuit current from your study') + benchReset('peak'), 'peak-out-c', peakOutC(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.peak = [['peak-out-a', peakOutA], ['peak-out-b', peakOutB], ['peak-out-c', peakOutC]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.peak = {
  eyebrow: 'IEC 62271-1:2017 · 5.6, 5.7, Table 5, 5.8, 7.6.3, 9.2',
  title: 'The first peak: why 40 kA means 100 kA',
  text: 'One fault, three ratings on the plate: the short-time withstand current, its duration and the peak withstand current. Choose the ratings and read the peak from Table 5. Then see where a first peak comes from, and make the two comparisons of a project.',
  notes: [
    'IEC 62271-1:2017, 5.6: the rated short-time withstand current Ik is an RMS value, the short-circuit current the switchgear can carry in the closed position during its rated duration. Its value is selected from the R 10 series. 5.8: the rated duration tk has a preferred value of 1 s; 0.5 s, 2 s and 3 s are given as examples of other values.',
    '5.7: the rated peak withstand current Ip is the peak current of the first major loop of the rated short-time withstand current. It is Ik multiplied by a peak factor that depends on the DC time constant of the network and on the rated frequency. A DC time constant of 45 ms covers the majority of cases: 2.5 at 50 Hz and 2.6 at 60 Hz. Table 5 lists the factors for 45, 60, 75 and 120 ms.',
    'Type test (7.6.3): the AC component of the test current equals that of Ik. Its peak is at least Ip, and not more than 5 % above it without the manufacturer\'s consent. In one of the two methods the Joule integral of the AC component is at least Ik² × tk.',
    'Part 2 is an illustration, not text of the standard: a source, a resistance and an inductance, with no current before the fault. The current is an AC component plus a DC component that decays with the time constant L ÷ R, and the highest peak is found by calculation along the wave. For 45 ms at 50 Hz it gives 2.55, where Table 5 lists 2.5.',
    'The force between conductors follows the square of the current. That is physics, shown as a comparison with the peak of a current that has no DC component.',
    'Part 3 is a reading of 5.6 to 5.8 and of the informative clause 9.2, which says that the fault duty should be found by calculating the fault currents at the place of installation and refers to IEC 60909-0. The two currents are values you enter: this bench calculates no network.'
  ]
};

/* ---------- the bench for episode 7: two knee points on one excitation curve ----------
   IEC 61869-2:2012: 3.4.215 (knee point voltage: a 10 % increase of the voltage causes a 50 % increase of the exciting current), 3.4.216 (knee point
   e.m.f., deemed equal to it) and 3.4.217 (rated knee point e.m.f. Ek: the lower limit of the knee point e.m.f.).
   IEEE Std C57.13-2016, 6.10.2 d): excitation curves on log-log paper with square decades; for nongapped cores the knee is the point where the tangent
   is at 45° to the abscissa. The 2016 text gives no angle for gapped cores.
   IEEE Std C37.110-2007, 3.11: for a gapped core the tangent makes an angle of 30° with the abscissa.
   Each statement was read in the text of its standard on 7 December 2026.
   The curve itself is an example with an assumed shape: exciting current = a V^p + b V^n. Its start values give the episode's two numbers. */

BENCH_NUM.kv = [100, 2000, 1, 419]; BENCH_NUM.ki = [10, 1000, 5, 100]; BENCH_NUM.ks = [48, 65, 1, 55]; BENCH_NUM.kn = [6, 25, 1, 8]; BENCH_NUM.ke = [50, 2000, 5, 350];
BENCH_PICK.kc = ['solid', 'gap'];
BENCH_START.kc = 'solid';
TOOL_KEYS.knee = ['kv', 'ki', 'ks', 'kn', 'kc', 'ke'];
BENCH_SHOW.kv = function (b) { return b.kv + ' V'; }; BENCH_SHOW.ki = function (b) { return b.ki + ' mA'; }; BENCH_SHOW.ks = function (b) { return b.ks + '°'; };
BENCH_SHOW.kn = function (b) { return String(b.kn); }; BENCH_SHOW.ke = function (b) { return b.ke + ' V'; };

function kneeCalc(b) {
  var p = 1 / Math.tan(b.ks * Math.PI / 180), n = b.kn, Vs = b.kv, Is = b.ki / 1000, a = Is / (2 * Math.pow(Vs, p));
  /* the example curve: I(V) = a V^p (1 + (V ÷ Vs)^(n − p)); at Vs its two parts are equal and the current is Is */
  function I(V) { return a * Math.pow(V, p) * (1 + Math.pow(V / Vs, n - p)); }
  /* the voltage at which the saturated part is `ratio` times the lower part */
  function at(ratio) { return Vs * Math.pow(ratio, 1 / (n - p)); }
  var angle = b.kc === 'gap' ? 30 : 45, m = 1 / Math.tan(angle * Math.PI / 180);     /* d(log I) ÷ d(log V) where the tangent has that angle */
  var Vt = at((m - p) / (n - m)), Vi = at((1.5 - Math.pow(1.1, p)) / (Math.pow(1.1, n) - 1.5));
  return {
    p: p, n: n, Vs: Vs, Is: Is, I: I, angle: angle, Vt: Vt, It: I(Vt), Vi: Vi, Ii: I(Vi), ratio: Vi / Vt,
    step: I(1.1 * Vi) / I(Vi), slope: Math.log(I(Vt * 1.0001) / I(Vt / 1.0001)) / Math.log(1.0001 * 1.0001),
    overI: Vi - b.ke, overT: Vt - b.ke
  };
}
function fMA(a) { return a >= 1 ? fSig(a) + ' A' : fSig(a * 1000) + ' mA'; }

function kneeChart(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 362 : 380, L = nar ? 50 : 62, T = 18, B = 46, R = nar ? 12 : 18;
  var ph = H - T - B, D = Math.min(ph / 2, (W - L - R) / (nar ? 2 : 2.4)), dx = nar ? 2 : 2.4, pw = D * dx;      /* square decades: D pixels for a decade on both axes */
  var vTop = 2 * r.Vs, iTop = r.Is * Math.pow(10, 0.9);
  function X(i) { return L + pw - Math.log(iTop / i) / Math.LN10 * D; }
  function Y(v) { return T + Math.log(vTop / v) / Math.LN10 * D; }
  var vBot = vTop / Math.pow(10, ph / D), iBot = iTop / Math.pow(10, dx), pts = [], k, v;
  for (k = 0; k <= 140; k++) { v = vBot * Math.pow(vTop / vBot, k / 140); pts.push(f1(X(r.I(v))) + ',' + f1(Y(v))); }
  function steps(lo, hi) { var out = [], d, q; for (d = Math.floor(Math.log(lo) / Math.LN10); d <= Math.ceil(Math.log(hi) / Math.LN10); d++) [1, 2, 5].forEach(function (s) { q = s * Math.pow(10, d); if (q >= lo * 0.999 && q <= hi * 1.001) out.push(q); }); return out; }
  var tang = r.angle * Math.PI / 180, len = nar ? 58 : 78, xt = X(r.It), yt = Y(r.Vt), xi = X(r.Ii), yi = Y(r.Vi);
  var o = '<svg class="bc cp kn' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="An example excitation curve on log-log axes with square decades: voltage against exciting current. ' +
    'The knee point by the IEC definition is at ' + fSig(r.Vi) + ' volts, and the point where the tangent is at ' + r.angle + ' degrees is at ' + fSig(r.Vt) + ' volts.">';
  o += '<defs><clipPath id="kn-clip"><rect x="' + L + '" y="' + T + '" width="' + f1(pw) + '" height="' + ph + '"/></clipPath></defs>';
  steps(vBot, vTop).forEach(function (q) { o += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(q)) + 'H' + f1(L + pw) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(q) + 4) + '" text-anchor="end">' + tidy(q) + '</text>'; });
  steps(iBot * 1000, iTop * 1000).forEach(function (q) { o += '<path class="bc-grid" d="M' + f1(X(q / 1000)) + ' ' + T + 'V' + (H - B) + '"/><text class="bc-ax" x="' + f1(X(q / 1000)) + '" y="' + (H - B + 17) + '" text-anchor="middle">' + tidy(q) + '</text>'; });
  o += '<g clip-path="url(#kn-clip)">';
  /* the required value, the two voltages read off on the axis, the tangent and the step of the IEC definition */
  if (b.ke > vBot && b.ke < vTop) o += '<path class="bc-other dash" d="M' + L + ' ' + f1(Y(b.ke)) + 'H' + f1(L + pw) + '"/>';
  o += '<path class="kn-g iec" d="M' + L + ' ' + f1(yi) + 'H' + f1(xi) + '"/><path class="kn-g ieee" d="M' + L + ' ' + f1(yt) + 'H' + f1(xt) + '"/>';
  o += '<path class="kn-tan" d="M' + f1(xt - len * Math.cos(tang)) + ' ' + f1(yt + len * Math.sin(tang)) + 'L' + f1(xt + len * Math.cos(tang)) + ' ' + f1(yt - len * Math.sin(tang)) + '"/>';
  o += '<polyline class="kn-curve" points="' + pts.join(' ') + '"/>';
  o += '<path class="kn-step" d="M' + f1(xi) + ' ' + f1(yi) + 'H' + f1(X(1.5 * r.Ii)) + 'V' + f1(Y(1.1 * r.Vi)) + '"/><circle class="kn-dot sm" cx="' + f1(X(1.5 * r.Ii)) + '" cy="' + f1(Y(1.1 * r.Vi)) + '" r="3.5"/>';
  o += '<circle class="kn-dot ieee" cx="' + f1(xt) + '" cy="' + f1(yt) + '" r="6"/><circle class="kn-dot" cx="' + f1(xi) + '" cy="' + f1(yi) + '" r="6"/></g>';
  o += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + f1(pw) + '" height="' + ph + '"/>';
  /* the two points named: beside the plot on a wide screen; on a phone in a box in the corner the curve never reaches (large current, low voltage) */
  var bw = 132, bh = 110, bx = L + pw - bw - 8, by = H - B - bh - 8;
  if (nar) o += '<rect class="kn-lb" x="' + f1(bx) + '" y="' + by + '" width="' + bw + '" height="' + bh + '"/>';
  var lx = nar ? bx + 10 : L + pw + 16, ly = nar ? by + 26 : Math.max(T + 30, Math.min(yi + 4, H - B - 96));
  o += '<circle class="kn-dot" cx="' + (lx + 5) + '" cy="' + (ly - 5) + '" r="5"/><text class="cp-r kn-li" x="' + (lx + 18) + '" y="' + ly + '">IEC</text><text class="cp-v" x="' + (lx + 18) + '" y="' + (ly + 22) + '">' + fSig(r.Vi) + ' V</text>';
  o += '<circle class="kn-dot ieee" cx="' + (lx + 5) + '" cy="' + (ly + 47) + '" r="5"/><text class="cp-r kn-le" x="' + (lx + 18) + '" y="' + (ly + 52) + '">Tangent at ' + r.angle + '°</text><text class="cp-v" x="' + (lx + 18) + '" y="' + (ly + 74) + '">' + fSig(r.Vt) + ' V</text>';
  o += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Exciting current, mA</text><text class="bc-ax dim" x="' + (L - 8) + '" y="' + (T - 5) + '" text-anchor="end">V</text>';
  return o + '</svg>';
}
function kneeWord(over) { return over >= 0 ? fSig(over) + ' V above it' : fSig(-over) + ' V below it'; }
function kneeOut(b) {
  var r = kneeCalc(b), split = (r.overI >= 0) !== (r.overT >= 0), core = b.kc === 'gap' ? 'gapped core' : 'non-gapped core';
  var o = '<div class="bench-read">' + bigRead('Knee point voltage by the IEC definition', fSig(r.Vi), 'V', 'at ' + fMA(r.Ii) + ': 10 % more voltage, 50 % more exciting current') +
    '<div class="read-side"><span class="read-l">Where the tangent is at ' + r.angle + '° <small>(' + core + ')</small></span><span class="read-t">' + fSig(r.Vt) + ' V <small>at ' + fMA(r.It) + '</small></span>' +
    '<span class="read-l gap">The first against the second</span><span class="read-t">' + fSig(r.ratio) + ' times</span></div></div>';
  o += '<p class="eq"><span>IEC: I(1.1 × V) = 1.5 × I(V)</span><span>IEEE: the tangent at ' + r.angle + '° on log-log paper with square decades</span></p>';
  o += '<div class="bench-chart">' + kneeChart(b, r) + '</div>' + chartKey([['key-sel', 'IEC: +10 % voltage, +50 % current'], ['key-ieee', 'Tangent at ' + r.angle + '°'], ['key-other', 'The value you require']]);
  o += '<div class="tbl kv"><table><caption>Two points on the same curve</caption><tbody>' + kvRows([
    ['IEC 61869-2, knee point voltage', fSig(r.Vi) + ' V <small>at ' + fMA(r.Ii) + '</small>'],
    ['10 % above it, ' + fSig(1.1 * r.Vi) + ' V, the exciting current is', fMA(r.I(1.1 * r.Vi)) + ' <small>(' + fSig(r.step) + ' times)</small>'],
    [(b.kc === 'gap' ? 'IEEE Std C37.110, gapped core: tangent at 30°' : 'IEEE Std C57.13, non-gapped core: tangent at 45°'), fSig(r.Vt) + ' V <small>at ' + fMA(r.It) + '</small>'],
    ['The IEC point against the tangent point', fSig(r.ratio) + ' times <small>(' + (r.ratio >= 1 ? fSig((r.ratio - 1) * 100) + ' % higher' : fSig((1 - r.ratio) * 100) + ' % lower') + ')</small>']
  ]) + '</tbody></table></div>';
  o += '<div class="tbl kv"><table><caption>Against a value you require</caption><tbody>' + kvRows([
    ['Required knee point voltage', b.ke + ' V'],
    ['The IEC point, ' + fSig(r.Vi) + ' V', '<span class="' + (r.overI < 0 ? 'warn' : '') + '">' + kneeWord(r.overI) + '</span>'],
    ['The tangent point, ' + fSig(r.Vt) + ' V', '<span class="' + (r.overT < 0 ? 'warn' : '') + '">' + kneeWord(r.overT) + '</span>'],
    ['Same curve, same requirement', split ? '<span class="warn">met by one definition, not by the other</span>' : 'the two definitions agree here']
  ]) + '</tbody></table></div>';
  return o;
}
function bKnee(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-knee">' + toolHead(data, b, ctx, 'IEC 61869-2', page) +
    '<div class="tool-grid"><form class="controls" autocomplete="off">' +
    '<fieldset class="grp"><legend>An example curve</legend>' + benchSlider(s, 'kv', 'Saturation level of the curve') + benchSlider(s, 'ki', 'Exciting current at that level') +
    benchSlider(s, 'ks', 'Angle of the lower part on the plot') + benchSlider(s, 'kn', 'Sharpness of the bend') + '</fieldset>' +
    '<fieldset class="grp"><legend>The tangent definition</legend><div><span class="ctl-l">Core</span>' + benchPick(s, 'kc', [['solid', 'Non-gapped, 45°'], ['gap', 'Gapped, 30°']], 'n2 txt') + '</div></fieldset>' +
    '<fieldset class="grp"><legend>One check</legend>' + benchSlider(s, 'ke', 'A knee point voltage you require') + '</fieldset>' +
    benchReset('knee') + '</form><div class="tool-out" id="knee-out" aria-live="polite">' + kneeOut(s) + '</div></div>' +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.knee = [['knee-out', kneeOut]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.knee = {
  eyebrow: 'IEC 61869-2:2012 · 3.4.215 to 3.4.217 · IEEE Std C57.13-2016 · 6.10.2 · IEEE Std C37.110-2007 · 3.11',
  title: 'Two knee points on one curve',
  text: 'Ask for the knee-point voltage of a current transformer and two standards answer with two different points on the same excitation curve. Shape an example curve, see where each definition lands, and test both against a value you require.',
  notes: [
    'IEC 61869-2:2012, 3.4.215: the knee point voltage is the r.m.s. sinusoidal voltage at rated frequency, applied to the secondary terminals with all other terminals open-circuited, whose increase by 10 % causes the r.m.s. exciting current to increase by 50 %. 3.4.216 defines the knee point e.m.f. in the same way and notes that the two values are deemed equal. 3.4.217: the rated knee point e.m.f., Ek, is the lower limit of the knee point e.m.f.',
    'IEEE Std C57.13-2016, 6.10.2 d): excitation curves are plotted on log-log paper with square decades, and for current transformers with non-gapped cores the knee is the point where the tangent is at 45° to the abscissa. A note there says that the 45° came from experience with conventional magnetic materials.',
    'IEEE Std C37.110-2007, 3.11: when the core is gapped, the knee-point voltage is the point where the tangent to the curve makes an angle of 30° with the abscissa. The 2016 text of C57.13 gives no angle for gapped cores.',
    'The curve is an example with an assumed shape, not text of a standard: two straight lines on the log-log plot, a steep lower part and a nearly flat saturated part, joined by a smooth bend (exciting current = a × V^p + b × V^n). Its start values give the two numbers of the episode, 272 V and about 400 V.',
    'The two points are found by calculation on that curve: the place where the tangent on the log-log plot has the stated angle, and the voltage whose increase by 10 % raises the exciting current by 50 %. How far apart they lie depends on the shape of the curve.',
    'The required value is a number you choose: this bench takes none from a standard.'
  ]
};

/* ---------- the bench for episode 21: the bias characteristic of a differential relay ----------
   IEC 60255-187-1:2021, read on 9 December 2026 (the Day 21 fact-check table in the Week 3 document; clause 3 and 4.4.2 in one full-text copy):
   3.10 restraining (bias) current: a combination of incoming and outgoing currents which restrains operation;
   3.12 start current: the differential current at which a differential function starts;
   3.13 restraint percentage: the ratio, in per cent, between differential and restraining current up to which the relay does not operate;
   4.4.2: typically the differential current is the vector sum of all the currents at the boundary of the protected zone, and the restraining current half
   their scalar sum; other definitions are equally valid. The start signal occurs when the measured differential current is greater than the differential
   current required on the operating characteristic. Unrestrained elements are not influenced by the restraining current and operate when the measured
   differential current exceeds their threshold.
   4.6.2: during CT saturation the relay shall operate for internal faults and remain stable for external faults.
   Figure 3, note: a positive primary current flows into the protected object.
   The characteristic (start current, then one percentage line), the CT mismatch and the saturated CT are the episode's illustration with assumed values,
   not Figure 4 of the standard. Currents are per unit after compensation, at two ends, in phase or in opposition. */

BENCH_NUM.xt = [0, 20, 0.1, 10]; BENCH_NUM.xa = [0, 20, 0.1, 0]; BENCH_NUM.xb = [0, 20, 0.1, 0];
BENCH_NUM.xm = [-10, 10, 0.5, 3]; BENCH_NUM.xs = [10, 100, 1, 100];
BENCH_NUM.xo = [0.1, 1, 0.05, 0.3]; BENCH_NUM.xp = [10, 80, 1, 30]; BENCH_NUM.xu = [2, 20, 0.5, 8]; BENCH_NUM.xf = [0.1, 1, 0.05, 0.2];
TOOL_KEYS.bias = ['xt', 'xa', 'xb', 'xm', 'xs', 'xo', 'xp', 'xu', 'xf'];
/* about three figures, rounding a half up as a person would: 2.955 shows as 2.96 (fSig would show the binary 2.9549… as 2.95) */
function fBi(x) { if (!isFinite(x)) return '–'; var a = Math.abs(x), d = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3, f = Math.pow(10, d), v = Math.round(a * f + 1e-6) / f; return (x < 0 && v ? '-' : '') + String(parseFloat(v.toFixed(d))); }
function fPu(x) { return fBi(x) + ' pu'; }
BENCH_SHOW.xt = function (b) { return fPu(b.xt); }; BENCH_SHOW.xa = function (b) { return fPu(b.xa); }; BENCH_SHOW.xb = function (b) { return fPu(b.xb); };
BENCH_SHOW.xm = function (b) { return (b.xm > 0 ? '−' : b.xm < 0 ? '+' : '') + tidy(Math.abs(b.xm)) + ' %'; };
BENCH_SHOW.xs = function (b) { return b.xs + ' %'; }; BENCH_SHOW.xo = function (b) { return fPu(b.xo); }; BENCH_SHOW.xp = function (b) { return b.xp + ' %'; };
BENCH_SHOW.xu = function (b) { return fPu(b.xu); }; BENCH_SHOW.xf = function (b) { return fPu(b.xf); };

function biasCalc(b) {
  var k = b.xp / 100;
  /* primary currents, positive into the protected object: the through current enters at end 1 and leaves at end 2; a fault inside is fed from either end */
  var I1 = b.xt + b.xa, I2 = -b.xt + b.xb;
  /* what the CTs report: end 1 as it is; end 2 with the mismatch (3 % = reports 3 % less) and, when saturated, only a share of that */
  var R1 = I1, R2 = I2 * (1 - b.xm / 100) * (b.xs / 100);
  var dif = Math.abs(R1 + R2), rest = (Math.abs(R1) + Math.abs(R2)) / 2;        /* 4.4.2: vector sum; half the scalar sum */
  var need = Math.max(b.xo, k * rest);                                           /* the example characteristic */
  var inside = b.xa + b.xb > 0;
  var unres = dif > b.xu, starts = dif > need, act = unres || starts, fixed = dif > b.xf;
  return {
    k: k, I1: I1, I2: I2, R1: R1, R2: R2, dif: dif, rest: rest, need: need, ratio: rest > 0 ? dif / rest * 100 : 0, bend: b.xo / k,
    inside: inside, unres: unres, starts: starts, act: act, right: act === inside, fixed: fixed, fixedRight: fixed === inside,
    primDif: Math.abs(I1 + I2), falseDif: inside ? null : dif
  };
}
function biasNice(v) { var list = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50]; for (var i = 0; i < list.length; i++) if (list[i] >= v) return list[i]; return 50; }

function biasView(b, r) { return biasNice(Math.max(1, 1.3 * r.dif, 1.3 * r.need, 1.3 * b.xf, 1.6 * b.xo)); }
function biasChart(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 300 : 360, L = nar ? 46 : 58, T = 16, B = 44, R = nar ? 12 : 22;
  var pw = W - L - R, ph = H - T - B;
  var XM = biasNice(Math.max(2, 1.25 * r.rest, 1.25 * r.bend)), YM = biasView(b, r);
  function X(v) { return L + v / XM * pw; }
  function Y(v) { return T + ph - v / YM * ph; }
  var o = '<svg class="bc cp bs' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The bias-differential plane: restraining current across, differential current up. ' +
    'The operating point is at a restraining current of ' + fBi(r.rest) + ' and a differential current of ' + fBi(r.dif) + ' per unit; the characteristic asks for ' + fBi(r.need) + ' per unit there.">';
  o += '<defs><clipPath id="bs-clip"><rect x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/></clipPath></defs>';
  for (var i = 0; i <= 5; i++) {
    var gx = XM * i / 5, gy = YM * i / 5;
    o += '<path class="bc-grid" d="M' + f1(X(gx)) + ' ' + T + 'V' + (T + ph) + '"/><text class="bc-ax" x="' + f1(X(gx)) + '" y="' + (T + ph + 17) + '" text-anchor="middle">' + tidy(gx) + '</text>';
    o += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(gy)) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(gy) + 4) + '" text-anchor="end">' + tidy(gy) + '</text>';
  }
  o += '<g clip-path="url(#bs-clip)">';
  /* where the relay starts: above the characteristic, and below the 200 % line, which no point can pass */
  var area = [], n = 40, x0 = b.xo / 2, xe = XM;
  for (i = 0; i <= n; i++) { var xx = x0 + (xe - x0) * i / n; area.push(f1(X(xx)) + ',' + f1(Y(Math.max(b.xo, r.k * xx)))); }
  area.push(f1(X(xe)) + ',' + f1(Y(2 * xe))); area.push(f1(X(x0)) + ',' + f1(Y(2 * x0)));
  o += '<polygon class="bs-zone" points="' + area.join(' ') + '"/>';
  o += '<path class="bc-other dash" d="M' + L + ' ' + (T + ph) + 'L' + f1(X(XM)) + ' ' + f1(Y(2 * XM)) + '"/>';
  if (b.xf <= YM) o += '<path class="bs-fix" d="M' + L + ' ' + f1(Y(b.xf)) + 'H' + (L + pw) + '"/>';
  if (b.xu <= YM) o += '<path class="bs-unr" d="M' + L + ' ' + f1(Y(b.xu)) + 'H' + (L + pw) + '"/>';
  o += '<polyline class="bs-char" points="' + L + ',' + f1(Y(b.xo)) + ' ' + f1(X(r.bend)) + ',' + f1(Y(b.xo)) + ' ' + f1(X(XM)) + ',' + f1(Y(r.k * XM)) + '"/>';
  /* the operating point, and how far the characteristic is from it */
  var px = X(r.rest), py = Y(r.dif);
  o += '<path class="bs-need" d="M' + f1(px) + ' ' + f1(py) + 'V' + f1(Y(Math.min(r.need, YM))) + '"/>';
  o += '<circle class="bs-dot' + (r.act ? ' act' : '') + '" cx="' + f1(px) + '" cy="' + f1(py) + '" r="7"/></g>';
  o += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  /* the point named above it (below it when it is near the top), on the side that has room */
  var right = px < L + pw * 0.6, lx = right ? px + 12 : px - 12, below = py < T + 64, ly = below ? py + 30 : py - 30, anc = right ? 'start' : 'end';
  o += '<text class="cp-v bs-lv" x="' + f1(lx) + '" y="' + f1(ly) + '" text-anchor="' + anc + '">' + (r.unres ? 'Unrestrained' : r.starts ? 'Starts' : 'Restrains') + '</text>';
  o += '<text class="bc-ax" x="' + f1(lx) + '" y="' + f1(below ? ly + 18 : ly + 16) + '" text-anchor="' + anc + '">' + fBi(r.ratio) + ' %</text>';
  o += '<text class="bc-ax dim" x="' + (L + 8) + '" y="' + (T + 16) + '">Differential current, pu</text>';
  o += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Restraining current, pu</text>';
  return o + '</svg>';
}
function biasVerdict(act, inside) {
  if (inside) return act ? 'operates: right for a fault inside the zone' : '<span class="warn">does not operate: a fault inside the zone is missed</span>';
  return act ? '<span class="warn">operates although no fault is inside the zone</span>' : 'remains stable: right with no fault inside the zone';
}
function biasOut(b) {
  var r = biasCalc(b);
  var head = r.unres ? 'The unrestrained element operates' : r.starts ? 'The biased element starts' : 'The relay restrains';
  var o = '<div class="bench-read">' + bigRead('Differential current the relay sees', fBi(r.dif), 'pu', 'needed on the characteristic: ' + fBi(r.need) + ' pu · ' + head) +
    '<div class="read-side"><span class="read-l">Restraining current</span><span class="read-t">' + fBi(r.rest) + ' pu</span>' +
    '<span class="read-l gap">Differential against restraining</span><span class="read-t">' + fBi(r.ratio) + ' % <small>(the line: ' + b.xp + ' %)</small></span></div></div>';
  o += '<p class="eq"><span>' + sy('I<sub>DIFF</sub>') + ' = |I<sub>1</sub> + I<sub>2</sub>|</span><span>' + sy('I<sub>REST</sub>') + ' = (|I<sub>1</sub>| + |I<sub>2</sub>|) ÷ 2</span><span>needed = the larger of ' + tidy(b.xo) + ' pu and ' + b.xp + ' % × ' + sy('I<sub>REST</sub>') + '</span></p>';
  o += '<div class="bench-chart">' + biasChart(b, r) + '</div>' + (b.xu > biasView(b, r) ? '<p class="chart-note">The unrestrained element, at ' + fPu(b.xu) + ', is above this view.</p>' : '') + chartKey([['key-sel', 'The example characteristic'], ['key-other', '200 %: every current flowing in'], ['key-unr', 'Unrestrained element'], ['key-fix', 'A fixed threshold, for comparison']]);
  o += '<div class="tbl kv"><table><caption>The currents</caption><tbody>' + kvRows([
    ['What happens', r.inside ? 'A fault inside the zone' + (b.xt > 0 ? ', with ' + fPu(b.xt) + ' passing through' : '') : b.xt > 0 ? 'Current passing through only: load, or a fault outside the zone' : 'No current'],
    ['End 1, primary (into the zone positive)', fPu(r.I1)],
    ['End 2, primary', fPu(r.I2)],
    ['End 2, as its CT reports it', fPu(r.R2) + (b.xm || b.xs < 100 ? ' <small>(' + (b.xm ? 'mismatch ' + BENCH_SHOW.xm(b) : '') + (b.xm && b.xs < 100 ? ', ' : '') + (b.xs < 100 ? 'saturated: ' + b.xs + ' % reported' : '') + ')</small>' : '')],
    ['Differential current in the primary', fPu(r.primDif)],
    ['Differential current the relay sees', fPu(r.dif) + (!r.inside && r.dif > 0 ? ' <small class="warn">all of it false</small>' : '')],
    ['Restraining current', fPu(r.rest)]
  ]) + '</tbody></table></div>';
  o += '<div class="tbl kv"><table><caption>What the relay does</caption><tbody>' + kvRows([
    ['Needed on the characteristic', fPu(r.need) + ' <small>(' + (r.k * r.rest > b.xo ? b.xp + ' % of ' + fBi(r.rest) + ' pu' : 'the start current') + ')</small>'],
    ['Biased element', r.starts ? 'starts: ' + fBi(r.dif) + ' pu is above ' + fBi(r.need) + ' pu' : 'restrains: ' + fBi(r.dif) + ' pu is not above ' + fBi(r.need) + ' pu'],
    ['Unrestrained element at ' + fPu(b.xu), r.unres ? 'operates: ' + fBi(r.dif) + ' pu is above it' : 'does not operate'],
    ['The relay', biasVerdict(r.act, r.inside)],
    ['A fixed threshold of ' + fPu(b.xf) + ' instead', biasVerdict(r.fixed, r.inside)]
  ]) + '</tbody></table></div>';
  return o;
}
function bBias(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-bias">' + toolHead(data, b, ctx, 'IEC 60255-187-1', page) +
    '<div class="tool-grid"><form class="controls" autocomplete="off">' +
    '<fieldset class="grp"><legend>The currents, per unit</legend>' + benchSlider(s, 'xt', 'Current passing through, end 1 to end 2') +
    benchSlider(s, 'xa', 'Fault inside the zone, fed from end 1') + benchSlider(s, 'xb', 'Fault inside the zone, fed from end 2') + '</fieldset>' +
    '<fieldset class="grp"><legend>What the CT at end 2 reports</legend>' + benchSlider(s, 'xm', 'Mismatch against end 1') + benchSlider(s, 'xs', 'Share reported when it saturates') + '</fieldset>' +
    '<fieldset class="grp"><legend>The example characteristic</legend>' + benchSlider(s, 'xo', 'Start current') + benchSlider(s, 'xp', 'Restraint percentage') +
    benchSlider(s, 'xu', 'Unrestrained element') + '</fieldset>' +
    '<fieldset class="grp"><legend>For comparison</legend>' + benchSlider(s, 'xf', 'A fixed threshold, with no bias') + '</fieldset>' +
    benchReset('bias') + '</form><div class="tool-out" id="bias-out" aria-live="polite">' + biasOut(s) + '</div></div>' +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.bias = [['bias-out', biasOut]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.bias = {
  eyebrow: 'IEC 60255-187-1:2021 · 3.10 to 3.13 · 4.4.2 · 4.6.2',
  title: 'Why a differential relay needs a bias',
  text: 'Put a current through the zone, let one CT report a little less, or saturate it, and put a fault inside. See where each case lands on the bias-differential plane, what the example characteristic does with it, and what a fixed threshold would have done.',
  notes: [
    'IEC 60255-187-1:2021, 4.4.2: typically the differential current is the vector sum of all the currents measured at the boundary of the protected zone, and the restraining (bias) current is half of the scalar sum of those currents. Other definitions are equally valid. This bench uses the typical ones, for one phase, with a current flowing into the protected object counted positive.',
    '3.12: the start current is the value of differential current at which a differential function starts. 3.13: the restraint percentage is the ratio, in per cent, between the differential current and the restraining current up to which the relay does not operate. 4.4.2: the start signal occurs when the measured differential current is greater than the differential current required on the operating characteristic.',
    '4.4.2: unrestrained elements are not influenced by the restraining current; they operate when the measured differential current exceeds their set threshold.',
    '4.6.2: during CT saturation, within the effective range of current and beyond it within the operating range, the relay shall operate for internal faults and remain stable for external faults. The words "right" and "missed" on this bench compare the example with that aim; the bench is not a test of the standard.',
    'An illustration with assumed values, not text of the standard: the characteristic (the start current, then one straight line at the restraint percentage) is the example drawn for the episode. Figure 4 of the standard shows a typical biased characteristic with two restraint percentages, K1 and K2; it is not drawn here. The currents are in per unit after compensation, at two ends, in phase or in opposition; a mismatch or a saturated CT is shown as the CT at end 2 reporting a share of its current.',
    'The start values are the episode\'s external fault: 10 pu passing through and a 3 % mismatch. For its internal fault set 1 pu passing through, 0.5 pu fed from end 1 and no mismatch; for its saturated CT set 10 pu, no mismatch and 60 % reported. No value here is a setting for any relay: the manufacturer declares the characteristic, how the two currents are derived and every setting parameter, with guidance (4.4.2).'
  ]
};

/* ---------- the bench for episode 32: the cooling letters of a transformer, and the temperature rise behind them ----------
   Read on 23 December 2026 (the fact-check table of the project doc day-32-cooling-letters.md):
   IEC 60076-2:2011 (edition 3.0), in the IEC's own sample, which ends at 7.2.1: 3.1, 3.2 (external and internal cooling medium), 3.3
   (temperature rise), 4.1 with its notes 1 and 2 (the four-letter code), 4.2 (alternative cooling methods, with the two examples ONAN/ONAF and
   ONAN/OFAF), 5.1 (normal cooling conditions for air), 6.1 (no plus tolerance), 6.2 with Table 1, 6.3.2 with Table 2 (a hotter site; altitude).
   IEC 60076-1:2011: 8.2, item m (the type of cooling on the plate, "ONAN/ONAF 70/100 %"), 5.1.1, 6.6, 11.1.3 a, 11.1.4 b, 3.11.2, 8.3 c.
   NOT read, and not on the bench: clause 7 (how the temperature rise test is made) and the annexes; water-cooled transformers (5.2, 6.3.3) and
   load cycles (6.4) were read and are only named; limits for liquids of the first letter K or L; IEC 60076-7.
   Not from a standard, and said so on the page: every start value; megavolt-amperes from a percentage; Table 1 less a correction; air
   temperature plus rise; the staircase of the altitude correction; the drawing of the transformer.
   Choices of the bench, said on the page: one excess for the three air temperatures of the site, as Table 2 lists them; an exact half kelvin
   of altitude correction is rounded up; the correction for a hotter site and the one for altitude are shown apart, because how the two
   combine was not read; the factory is taken below 1000 m. */

/* the letters of 4.1, in paraphrase: [what the table of part 1 says, a short form for the drawing's description] */
var COOL_1 = { O: 'mineral oil, or a synthetic insulating liquid, with a fire point of 300 °C or less', K: 'an insulating liquid with a fire point above 300 °C', L: 'an insulating liquid with no measurable fire point' };
var COOL_2 = { N: 'natural thermosiphon flow, through the cooling equipment and in the windings', F: 'forced circulation through the cooling equipment, thermosiphon flow in the windings', D: 'forced circulation through the cooling equipment, directed from it into at least the main windings' };
var COOL_3 = { A: 'air', W: 'water' };
var COOL_4 = { N: 'natural convection', F: 'forced circulation (fans, pumps)' };
/* round values of rated power in MVA for the slider of part 2; not taken from a standard */
var COOL_S = [0.1, 0.16, 0.25, 0.4, 0.63, 1, 1.6, 2.5, 4, 6.3, 10, 16, 20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000];
/* IEC 60076-2:2011, Table 2: recommended corrections for a site whose yearly average, monthly average of the hottest month and maximum are
   20/30/40, 25/35/45, 30/40/50 and 35/45/55 °C: 0, −5, −10 and −15 K */
var COOL_T2 = [0, 5, 10, 15];
BENCH_PICK.wa = ['O', 'K', 'L']; BENCH_START.wa = 'O'; BENCH_PICK.wb = ['N', 'F', 'D']; BENCH_START.wb = 'N';
BENCH_PICK.wc = ['A', 'W']; BENCH_START.wc = 'A'; BENCH_PICK.wd = ['N', 'F']; BENCH_START.wd = 'N';
BENCH_PICK.wp = ['af', 'of']; BENCH_START.wp = 'af';
BENCH_NUM.ws = [0, COOL_S.length - 1, 1, COOL_S.indexOf(50)]; BENCH_NUM.wl = [40, 100, 1, 70];
BENCH_NUM.we = [0, 20, 1, 0]; BENCH_NUM.wh = [0, 4000, 50, 1800];
TOOL_KEYS.cool = ['wa', 'wb', 'wc', 'wd', 'wp', 'ws', 'wl', 'we', 'wh'];
function coolLetter(v, set, start) { v = String(v); return set[v] ? v : start; }
function coolK(k) { return (k < 0 ? '−' + (-k) : String(k)) + ' K'; }
function coolCalc(b) {
  var a = coolLetter(b.wa, COOL_1, 'O'), m = coolLetter(b.wb, COOL_2, 'N'), c = coolLetter(b.wc, COOL_3, 'A'), d = coolLetter(b.wd, COOL_4, 'N');
  var S = COOL_S[Math.max(0, Math.min(COOL_S.length - 1, Math.round(b.ws)))], low = +b.wl, pair = b.wp === 'of' ? 'of' : 'af';
  /* Table 1, at continuous rated power: top liquid 60 K; average winding 65 K with ON.. and OF.., 70 K with OD..; winding hot spot 78 K */
  var top = 60, avg = m === 'D' ? 70 : 65, hot = 78, ex = Math.max(0, Math.round(+b.we)), row = COOL_T2.indexOf(ex);
  /* altitude: 1 K for every 400 m above 1000 m with natural air cooling, for every 250 m with forced air cooling; a half is rounded up here */
  var h = +b.wh, over = Math.max(0, h - 1000), kAN = Math.round(over / 400 + 1e-9), kAF = Math.round(over / 250 + 1e-9), step = c === 'A' ? (d === 'F' ? 250 : 400) : 0;
  var alt = step ? (d === 'F' ? kAF : kAN) : null;
  return {
    a: a, m: m, c: c, d: d, code: a + m + c + d, isO: a === 'O', isAir: c === 'A', forced: m !== 'N', directed: m === 'D', blown: d === 'F',
    S: S, low: low, Slow: S * low / 100, pair: pair, first: 'ONAN', second: pair === 'of' ? 'OFAF' : 'ONAF', plate: 'ONAN/' + (pair === 'of' ? 'OFAF' : 'ONAF') + ' ' + tidy(low) + '/100 %',
    top: top, avg: avg, hot: hot, ex: ex, row: row, topX: top - ex, avgX: avg - ex, hotX: hot - ex, siteY: 20 + ex, siteM: 30 + ex, siteMax: 40 + ex, liquid: 40 + ex + top - ex,
    h: h, over: over, kAN: kAN, kAF: kAF, rawAN: over / 400, rawAF: over / 250, step: step, alt: alt, topA: alt == null ? null : top - alt, avgA: alt == null ? null : avg - alt, hotA: alt == null ? null : hot - alt
  };
}
BENCH_SHOW.ws = function (b) { return pctPow(coolCalc(b).S); };
BENCH_SHOW.wl = function (b) { var C = coolCalc(b); return tidy(C.low) + ' % · ' + pctPow(C.Slow); };
BENCH_SHOW.we = function (b) { return coolCalc(b).ex + ' K'; };
BENCH_SHOW.wh = function (b) { return tidy(b.wh) + ' m'; };

/* part 1: a transformer that follows the four letters. A sketch: tank, core and windings, a cooler, and what moves the two media. */
function coolSketch(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 200 : 236, g = '';
  function head(x, y, dir, cls) {
    var p = dir === 'r' ? [x + 6, y, x - 3, y - 5, x - 3, y + 5] : dir === 'l' ? [x - 6, y, x + 3, y - 5, x + 3, y + 5] : dir === 'u' ? [x, y - 6, x - 5, y + 3, x + 5, y + 3] : [x, y + 6, x - 5, y - 3, x + 5, y - 3];
    return '<path class="' + cls + '" d="M' + p[0] + ' ' + p[1] + 'L' + p[2] + ' ' + p[3] + 'L' + p[4] + ' ' + p[5] + 'Z"/>';
  }
  function fan(x, y) { return '<circle class="cl-act" cx="' + x + '" cy="' + y + '" r="9"/><path class="cl-act" d="M' + (x - 6) + ' ' + (y - 6) + 'L' + (x + 6) + ' ' + (y + 6) + 'M' + (x - 6) + ' ' + (y + 6) + 'L' + (x + 6) + ' ' + (y - 6) + '"/>'; }
  function pump(x, y, dir) { return '<circle class="cl-act fill" cx="' + x + '" cy="' + y + '" r="10"/>' + head(x, y, dir, 'cl-actf'); }
  /* tank, core and two windings */
  g += '<rect class="cl-tank" x="34" y="30" width="136" height="126" rx="3"/><path class="cl-core" d="M52 50H152M52 136H152"/>';
  g += '<rect class="cl-wind" x="58" y="56" width="30" height="74" rx="2"/><rect class="cl-wind" x="116" y="56" width="30" height="74" rx="2"/>';
  /* the liquid loop: out at the top, back at the bottom */
  g += '<path class="cl-pipe" d="M170 48H236M236 142H170"/>' + head(204, 48, 'r', 'cl-pipef');
  if (C.forced) g += pump(204, 142, 'l') + '<text class="cl-t on" x="204" y="126" text-anchor="middle">pump</text>';
  else g += head(204, 142, 'l', 'cl-pipef');
  /* in the windings: thermosiphon (N, F), or a flow directed into them (D) */
  if (C.directed) g += '<path class="cl-act" d="M170 148H73V136M131 148V136"/>' + head(73, 132, 'u', 'cl-actf') + head(131, 132, 'u', 'cl-actf');
  else g += '<path class="cl-nat" d="M47 124V66M105 124V66"/>' + head(47, 62, 'u', 'cl-natf') + head(105, 62, 'u', 'cl-natf');
  /* the cooler, and the medium outside */
  if (C.isAir) {
    g += '<rect class="cl-tank" x="236" y="36" width="64" height="112" rx="3"/><path class="cl-fin" d="M249 42V142M262 42V142M275 42V142M288 42V142"/>';
    if (C.blown) g += fan(253, 166) + fan(283, 166) + '<path class="cl-act" d="M253 30V16M268 30V16M283 30V16"/>' + head(253, 12, 'u', 'cl-actf') + head(268, 12, 'u', 'cl-actf') + head(283, 12, 'u', 'cl-actf') + '<text class="cl-t on" x="306" y="170">fans</text>';
    else g += '<path class="cl-nat" d="M253 30V18M268 30V18M283 30V18"/>' + head(253, 14, 'u', 'cl-natf') + head(268, 14, 'u', 'cl-natf') + head(283, 14, 'u', 'cl-natf');
    g += '<text class="cl-t" x="306" y="24">air</text>';
  } else {
    g += '<rect class="cl-tank" x="236" y="36" width="64" height="112" rx="3"/><path class="cl-coil" d="M300 124H252V106H284V88H252V70H300"/>';
    g += '<path class="cl-coil" d="M300 124H338M300 70H338"/>' + head(334, 70, 'r', 'cl-coilf');
    if (C.blown) g += pump(322, 124, 'l') + '<text class="cl-t on" x="322" y="150" text-anchor="middle">pump</text>';
    else g += head(318, 124, 'l', 'cl-coilf');
    g += '<text class="cl-t" x="306" y="56">water</text>';
  }
  g += '<text class="cl-t dim" x="34" y="176">inside: ' + C.a + ', ' + C.m + '</text><text class="cl-t dim" x="236" y="' + (C.isAir && C.blown ? 194 : 176) + '">outside: ' + C.c + ', ' + C.d + '</text>';
  var said = 'A sketch of a transformer cooled as ' + C.code + ': the liquid inside is ' + COOL_1[C.a] + ', moved by ' + COOL_2[C.m] + '; the medium outside is ' + COOL_3[C.c] + ', moved by ' + COOL_4[C.d] + '.';
  return '<svg class="bc cp cl' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + said + '">' + (nar ? '<g>' : '<g transform="translate(96 6) scale(1.12)">') + g + '</g></svg>';
}
function coolOutA(b) {
  var C = coolCalc(b), note = '';
  if (!C.isO) note += '<span class="read-l gap">Note 1 of 4.1</span><span class="read-t">' + C.a + ' <small>K and L are considered only for safety and environmental reasons</small></span>';
  if (C.m !== 'N') note += '<span class="read-l gap">Note 2 of 4.1</span><span class="read-t">' + C.m + ' <small>' + (C.directed ? 'the pumps set the flow of liquid through the main windings' : 'the flow of liquid through the windings varies with the loading') + '</small></span>';
  var out = '<div class="bench-read">' + bigRead('The cooling method, as the plate writes it', C.code, '', 'the liquid inside: ' + C.a + ', ' + C.m + ' · the medium outside: ' + C.c + ', ' + C.d) +
    '<div class="read-side"><span class="read-l">Read letter by letter</span><span class="read-t">' + C.a + ' · ' + C.m + ' · ' + C.c + ' · ' + C.d + ' <small>which liquid · what moves it · which medium outside · what moves that</small></span>' + note + '</div></div>';
  out += '<div class="bench-chart">' + coolSketch(C) + '</div>' + chartKey([['key-sel', 'Forced: a pump, fans, a directed flow'], ['key-fix', 'Natural: thermosiphon, natural convection']]);
  out += '<p class="chart-note">The drawing is a sketch that follows the letters. It is not a figure of the standard.</p>';
  out += '<div class="tbl kv wrap"><table><caption>The four letters of ' + C.code + '</caption><tbody>' + kvRows([
    ['1st, the liquid inside: ' + COOL_1[C.a], C.a],
    ['2nd, what moves it: ' + COOL_2[C.m], C.m],
    ['3rd, the medium outside: ' + COOL_3[C.c], C.c],
    ['4th, what moves that: ' + COOL_4[C.d], C.d]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> the cooling method is identified by a four-letter code (IEC 60076-2:2011, 4.1). The internal cooling medium is the liquid in contact with the windings, which carries the heat of the losses to the external cooling medium; the external one, air or water, is outside the transformer\'s cooling system (3.2, 3.1). ' +
    'The rating plate gives the type of cooling in all cases (IEC 60076-1:2011, 8.2, item m). <b>The bench reads any combination letter by letter,</b> as the episode reads ONAN, ONAF, OFAF, ODAF and OFWF. It does not say which combinations are built.</p>';
  return out;
}
function coolOutB(b) {
  var C = coolCalc(b), low = tidy(C.low) + ' %';
  var what = C.pair === 'of' ? 'pumps and fans; under natural cooling a reduced power, for example when auxiliary power fails' : 'a set of fans, put into service at high loading; the liquid moves by thermosiphon in both cases';
  var out = '<div class="bench-read">' + bigRead('Under ' + C.first + ', the first method', pctPow(C.Slow).split(' ')[0], pctPow(C.Slow).split(' ')[1], low + ' of the rated power of ' + pctPow(C.S)) +
    '<div class="read-side"><span class="read-l">Under ' + C.second + '</span><span class="read-t">' + pctPow(C.S) + ' <small>the rated power: the value with the highest cooling capacity (4.2)</small></span>' +
    '<span class="read-l gap">As the plate may write it</span><span class="read-t">' + C.plate + ' <small>IEC 60076-1:2011, 8.2, item m</small></span></div></div>';
  out += '<div class="bench-chart">' + pctBars([
    { head: C.first, full: 'rated power: ' + pctPow(C.S), frac: C.low / 100, label: pctPow(C.Slow) + ' · ' + low },
    { head: C.second, full: 'the highest cooling capacity', frac: 1, label: pctPow(C.S) + ' · 100 %: the rated power' }
  ], 'Two bars against the rated power of ' + pctPow(C.S) + ': ' + pctPow(C.Slow) + ', ' + tidy(C.low) + ' per cent, under ' + C.first + ', and the full rated power under ' + C.second + '.') + '</div>' +
    chartKey([['key-other', 'The rated power, 100 %'], ['key-band', 'The power assigned to the cooling method']]);
  out += '<div class="tbl kv wrap"><table><caption>Two cooling methods on one plate</caption><tbody>' + kvRows([
    ['Under ' + C.first + ': ' + low + ' of ' + pctPow(C.S), pctPow(C.Slow)],
    ['Under ' + C.second + ': the rated power', pctPow(C.S)],
    ['The standard\'s example ' + C.first + '/' + C.second + ': ' + what, C.first + '/<br>' + C.second]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> a transformer may be specified with alternative cooling methods. The specification and the rating plate then carry a power value for each; the rated power is the value with the highest cooling capacity; and the methods are listed in rising order of cooling capacity (IEC 60076-2:2011, 4.2). ' +
    'Its two examples are ONAN/ONAF and ONAN/OFAF. On the plate the power values may be expressed as percentages of the rated power, for example ONAN/ONAF 70/100 % (IEC 60076-1:2011, 8.2, item m). <b>Arithmetic and assumed:</b> the megavolt-amperes, and the percentage and the rated power that you set.</p>';
  return out;
}

/* part 3: the three limits of Table 1 on one scale of kelvin, each with what is left of it after a correction */
function coolBars(rows, aria) {
  var nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 12 : 20, pw = W - 2 * x0, rh = 64, H = 30 + rows.length * rh, top = 80, i, r, y, k;
  function X(v) { return x0 + Math.max(0, Math.min(top, v)) / top * pw; }
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + aria + '">';
  for (k = 0; k <= top; k += 20) out += '<path class="bc-grid minor" d="M' + f1(X(k)) + ' 4V' + (H - 22) + '"/><text class="bc-ax" x="' + f1(X(k)) + '" y="' + (H - 6) + '" text-anchor="' + (k === 0 ? 'start' : k === top ? 'end' : 'middle') + '">' + k + ' K</text>';
  for (i = 0; i < rows.length; i++) {
    r = rows[i]; y = 4 + i * rh;
    out += '<text class="oh-t dim" x="' + x0 + '" y="' + (y + 13) + '">' + r.head + '</text><text class="oh-t ' + (r.cut ? 'on' : 'dim') + '" x="' + (x0 + pw) + '" y="' + (y + 13) + '" text-anchor="end">' + r.label + '</text>';
    out += '<rect class="pz-full" x="' + x0 + '" y="' + (y + 21) + '" width="' + f1(X(r.full) - x0) + '" height="20" rx="2"/><rect class="pz-part" x="' + x0 + '" y="' + (y + 21) + '" width="' + f1(Math.max(X(r.now) - x0, 2)) + '" height="20" rx="2"/>';
  }
  return out + '</svg>';
}
function coolOutC(b) {
  var C = coolCalc(b), ex = C.ex, less = ex ? ', less ' + ex + ' K for the site (6.3.2)' : '', wind = C.directed ? 'OD..' : 'ON.. and OF..';
  var t2 = C.row >= 0 ? coolK(-ex) : ex > 15 ? 'none: beyond its rows' : 'none: between its rows';
  function was(v) { return ex ? ' <small>' + v + ' K of Table 1' + less + '</small>' : ' <small>Table 1, at rated power</small>'; }
  /* on the narrow canvas the heading and the figure share one line: the figure is written shorter there */
  var nar = chartNarrow();
  function lab(full, now) { return !ex ? full + ' K' : nar ? full + ' − ' + ex + ' = ' + now + ' K' : full + ' K − ' + ex + ' K = ' + now + ' K'; }
  var out = '<div class="bench-read">' + bigRead('Top liquid: the limit of its rise', String(C.topX), 'K', ex ? '60 K of Table 1' + less : 'Table 1, at rated power · no plus tolerance is permitted (6.1)') +
    '<div class="read-side"><span class="read-l">Average winding, for ' + wind + '</span><span class="read-t">' + C.avgX + ' K' + was(C.avg) + '</span>' +
    '<span class="read-l gap">Hot spot of the winding</span><span class="read-t">' + C.hotX + ' K' + was(C.hot) + '</span>' +
    '<span class="read-l gap">The site these limits assume</span><span class="read-t">' + C.siteY + ' / ' + C.siteM + ' / ' + C.siteMax + ' °C <small>yearly average · monthly average of the hottest month · at any time' + (ex ? '' : ' (5.1)') + '</small></span></div></div>';
  out += '<div class="bench-chart">' + coolBars([
    { head: 'Top liquid', full: C.top, now: C.topX, cut: ex > 0, label: lab(C.top, C.topX) },
    { head: 'Average winding, ' + (C.directed ? 'OD..' : 'ON.., OF..'), full: C.avg, now: C.avgX, cut: ex > 0, label: lab(C.avg, C.avgX) },
    { head: 'Winding hot spot', full: C.hot, now: C.hotX, cut: ex > 0, label: lab(C.hot, C.hotX) }
  ], 'The three temperature rise limits on one scale of kelvin. Table 1 gives ' + C.top + ', ' + C.avg + ' and ' + C.hot + ' kelvin for the top liquid, the average winding and the winding hot spot' +
    (ex ? '; for a site ' + ex + ' kelvin above the normal values they become ' + C.topX + ', ' + C.avgX + ' and ' + C.hotX + ' kelvin.' : '.')) + '</div>' +
    chartKey([['key-other', 'The limit of Table 1'], ['key-band', 'The limit for this site']]);
  if (!C.isO) out += '<p class="chart-note">Your code starts with ' + C.a + '. Table 1, as read, is for a liquid of the first letter O: what applies to K and L liquids was not read.</p>';
  if (!C.isAir) out += '<p class="chart-note">Your code has W. The normal cooling conditions and the correction shown here are those for air (5.1, 6.3.2): water-cooled transformers (5.2, 6.3.3) are not covered.</p>';
  out += '<div class="tbl kv wrap"><table><caption>Table 1, and a hotter site</caption><tbody>' + kvRows([
    ['Top liquid' + (ex ? ': 60 K − ' + ex + ' K' : ' (Table 1)'), C.topX + ' K'],
    ['Average winding, ' + wind + (ex ? ': ' + C.avg + ' K − ' + ex + ' K' : ' (Table 1)'), C.avgX + ' K'],
    ['Winding hot spot' + (ex ? ': 78 K − ' + ex + ' K' : ' (Table 1)'), C.hotX + ' K'],
    ['The site: yearly average, hottest month, at any time', C.siteY + ' °C<br>' + C.siteM + ' °C<br>' + C.siteMax + ' °C'],
    ['Correction that Table 2 recommends for those three values', t2],
    ['Top liquid at its limit, with air at ' + C.siteMax + ' °C: ' + C.siteMax + ' °C + ' + C.topX + ' K', C.liquid + ' °C']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> a temperature rise is the temperature of the part considered minus that of the external cooling medium (3.3). At continuous rated power, with solid insulation of class 105 °C in a liquid of the first letter O, the limits are 60 K for the top liquid, 65 K for the average winding with ON.. and OF.. cooling and 70 K with OD.., and 78 K for the winding hot spot (6.2, Table 1); no plus tolerance is permitted (6.1). ' +
    'For air they assume a site not above 40 °C at any time, 30 °C as monthly average of the hottest month and 20 °C as yearly average (5.1). Where a site exceeds one or more of those values, every limit is reduced by the excess, rounded to a whole kelvin; Table 2 recommends 0 K, −5 K, −10 K and −15 K for 20/30/40, 25/35/45, 30/40/50 and 35/45/55 °C (6.3.2). Reduced limits are indicated on the rating plate. ' +
    '<b>Choice of the bench:</b> one excess for all three values of the site, as Table 2 lists them. <b>Arithmetic:</b> the reduced limits, and air temperature plus rise.</p>';
  return out;
}

/* part 4: the altitude correction as a staircase, 1 K for every 400 m (..AN) or 250 m (..AF) above 1000 m, rounded to a whole kelvin */
function coolAlt(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 240 : 260, L = nar ? 40 : 50, R = nar ? 14 : 20, T = 16, Bm = 44, pw = W - L - R, ph = H - T - Bm, hMax = 4000, kMax = 12, h, k, a = [], f = [];
  function X(m) { return L + m / hMax * pw; }
  function Y(v) { return T + v / kMax * ph; }
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The reduction of the limits in the factory test against the altitude of the site, from 0 to 4000 metres: nothing up to 1000 metres, then 1 kelvin for every 400 metres with natural air cooling and for every 250 metres with forced air cooling, rounded to a whole kelvin. At ' +
    tidy(C.h) + ' metres: ' + C.kAN + ' kelvin and ' + C.kAF + ' kelvin.">';
  for (k = 0; k <= kMax; k += 4) out += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(k)) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 7) + '" y="' + f1(Y(k) + 4) + '" text-anchor="end">' + (k ? '−' + k : '0') + ' K</text>';
  for (h = 0; h <= hMax; h += 1000) out += '<path class="bc-grid minor" d="M' + f1(X(h)) + ' ' + T + 'V' + (T + ph) + '"/><text class="bc-ax" x="' + f1(X(h)) + '" y="' + (T + ph + 17) + '" text-anchor="' + (h === 0 ? 'start' : h === hMax ? 'end' : 'middle') + '">' + h + ' m</text>';
  for (h = 0; h <= hMax; h += 10) { a.push(f1(X(h)) + ',' + f1(Y(Math.round(Math.max(0, h - 1000) / 400 + 1e-9)))); f.push(f1(X(h)) + ',' + f1(Y(Math.round(Math.max(0, h - 1000) / 250 + 1e-9)))); }
  var selAN = C.step === 400, selAF = C.step === 250;
  out += '<polyline class="' + (selAN ? 'bc-sel' : 'bc-other') + '" points="' + a.join(' ') + '"/><polyline class="' + (selAF ? 'bc-sel' : 'bc-other') + '" points="' + f.join(' ') + '"/>';
  var x = X(C.h), kNow = C.alt == null ? null : C.alt;
  if (kNow != null) out += '<path class="zn-proj" d="M' + L + ' ' + f1(Y(kNow)) + 'H' + f1(x) + 'V' + (T + ph) + '"/><circle class="bc-dot" cx="' + f1(x) + '" cy="' + f1(Y(kNow)) + '" r="6.5"/>';
  else out += '<path class="zn-proj" d="M' + f1(x) + ' ' + T + 'V' + (T + ph) + '"/>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/><text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Altitude of the site above sea level</text>';
  return out + '</svg>';
}
function coolOutD(b) {
  var C = coolCalc(b), hT = tidy(C.h) + ' m', overT = tidy(C.over) + ' m', air = C.alt != null, kind = C.blown ? '..AF' : '..AN';
  var out = '<div class="bench-read">' + (air ?
    bigRead('Limits in the factory test, for ' + C.code, C.alt ? '−' + C.alt : '0', 'K', C.over ? hT + ': ' + overT + ' above 1000 m, 1 K for every ' + C.step + ' m (' + kind + ')' : hT + ': not above 1000 m, no correction') :
    bigRead('Limits in the factory test, for ' + C.code, '–', '', 'the rule that was read is for air cooling: ..AN and ..AF')) +
    '<div class="read-side"><span class="read-l">Natural air, ..AN</span><span class="read-t">' + coolK(-C.kAN) + ' <small>' + (C.over ? overT + ' ÷ 400 m = ' + tidy(C.rawAN) + (C.rawAN === C.kAN ? '' : ', rounded') : 'not above 1000 m') + '</small></span>' +
    '<span class="read-l gap">Forced air, ..AF</span><span class="read-t">' + coolK(-C.kAF) + ' <small>' + (C.over ? overT + ' ÷ 250 m = ' + tidy(C.rawAF) + (C.rawAF === C.kAF ? '' : ', rounded') : 'not above 1000 m') + '</small></span>' +
    (air ? '<span class="read-l gap">Table 1 in the factory test, ' + C.code + '</span><span class="read-t">' + C.topA + ' · ' + C.avgA + ' · ' + C.hotA + ' K <small>top liquid · average winding · winding hot spot</small></span>' : '') + '</div></div>';
  out += '<div class="bench-chart">' + coolAlt(C) + '</div>' + chartKey([[C.step === 400 ? 'key-sel' : 'key-other', 'Natural air, ..AN, 1 K for every 400 m: ' + coolK(-C.kAN).replace(' ', '&nbsp;')], [C.step === 250 ? 'key-sel' : 'key-other', 'Forced air, ..AF, 1 K for every 250 m: ' + coolK(-C.kAF).replace(' ', '&nbsp;')]].concat(air ? [['key-ring', 'This site, with ' + C.code]] : []));
  if (!C.isO) out += '<p class="chart-note">Your code starts with ' + C.a + '. Table 1, as read, is for a liquid of the first letter O: what applies to K and L liquids was not read.</p>';
  var rows = [
    ['Above 1000 m: ' + hT + ' − 1000 m', overT],
    ['Natural air (..AN): ' + overT + ' ÷ 400 m' + (C.rawAN === C.kAN ? '' : ' = ' + tidy(C.rawAN)), coolK(-C.kAN)],
    ['Forced air (..AF): ' + overT + ' ÷ 250 m' + (C.rawAF === C.kAF ? '' : ' = ' + tidy(C.rawAF)), coolK(-C.kAF)]
  ];
  if (air) rows = rows.concat([
    ['Top liquid in the factory test, ' + C.code + ': ' + C.top + ' K − ' + C.alt + ' K', C.topA + ' K'],
    ['Average winding: ' + C.avg + ' K − ' + C.alt + ' K', C.avgA + ' K'],
    ['Winding hot spot: ' + C.hot + ' K − ' + C.alt + ' K', C.hotA + ' K']
  ]);
  out += '<div class="tbl kv wrap"><table><caption>A site above 1000 m, a factory below</caption><tbody>' + kvRows(rows) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> where the site is more than 1000 m above sea level and the factory is not, the limits in the factory test (top liquid, average winding, hot spot) are reduced by 1 K for every 400 m above 1000 m with natural air cooling (..AN), and by 1 K for every 250 m with forced air cooling (..AF), rounded to a whole kelvin. Reduced limits are indicated on the rating plate (6.3.2). ' +
    'The temperature-rise test is a type test, made on a transformer that is representative of others (IEC 60076-1:2011, 11.1.3 a, 3.11.2). <b>Choices of the bench:</b> the factory is taken below 1000 m; an exact half kelvin is rounded up; and this correction is shown apart from the one for a hotter site, because how the two combine was not read. <b>Arithmetic:</b> the steps and the reduced limits.</p>';
  return out;
}
function bCool(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  function group(legend, inner) { return '<fieldset class="grp"><legend>' + legend + '</legend>' + inner + '</fieldset>'; }
  function letters(key, label, cls) { return '<div><span class="ctl-l">' + label + '</span>' + benchPick(s, key, BENCH_PICK[key].map(function (v) { return [v, v]; }), cls + ' gd-seg') + '</div>'; }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-cool">' + toolHead(data, b, ctx, 'IEC 60076-2', page) +
    part(1, 'Read the four letters', 'IEC 60076-2:2011, 4.1',
      group('The liquid inside', letters('wa', '1st letter: which liquid', 'n3') + letters('wb', '2nd letter: what moves it', 'n3')) +
      group('The medium outside', letters('wc', '3rd letter: which medium', 'n2') + letters('wd', '4th letter: what moves that', 'n2')), 'cool-out-a', coolOutA(s)) +
    part(2, 'Two cooling methods on one plate', '4.2 · IEC 60076-1, 8.2 m · arithmetic',
      '<div><span class="ctl-l">The standard\'s two examples</span>' + benchPick(s, 'wp', [['af', 'ONAN/ONAF'], ['of', 'ONAN/OFAF']], 'n2 txt') + '</div>' +
      benchSlider(s, 'ws', 'Rated power') + benchSlider(s, 'wl', 'Power under ONAN, share of rated'), 'cool-out-b', coolOutB(s)) +
    part(3, 'The rise the cooling must hold', 'Table 1 · 5.1 · a hotter site, 6.3.2',
      benchSlider(s, 'we', 'Site air, above the normal values'), 'cool-out-c', coolOutC(s)) +
    part(4, 'A site above 1000 m', '6.3.2 · the factory test',
      benchSlider(s, 'wh', 'Altitude of the site') + benchReset('cool'), 'cool-out-d', coolOutD(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.cool = [['cool-out-a', coolOutA], ['cool-out-b', coolOutB], ['cool-out-c', coolOutC], ['cool-out-d', coolOutD]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.cool = {
  eyebrow: 'IEC 60076-2:2011, official sample · IEC 60076-1:2011 · assumed values',
  title: 'ONAN / ONAF: the letters, and the 60 K behind them',
  text: 'Four letters on a transformer\'s rating plate, and each one answers one question about the heat. Choose the letters and read the code; put two cooling methods on one plate; then see the temperature rise the cooling must hold, for a hotter site and for a site above 1000 m. Of IEC 60076-2 the official sample was read, which ends before the test clause: the bench says nothing about how the temperature rise test is made.',
  notes: [
    'What was read of IEC 60076-2:2011 (edition 3.0, the current edition): the IEC\'s own sample, which runs to the end of 7.2.1. From it: 3.1 to 3.3, 4.1 with its two notes, 4.2, 5.1, 6.1, 6.2 with Table 1, and 6.3.2 with Table 2. Not read: the rest of clause 7, on how the temperature rise test is made, and the annexes. IEC 60076-1:2011 was read in the full text of one copy.',
    'The code (4.1). First letter, the internal cooling medium: O, mineral oil or a synthetic insulating liquid with a fire point of 300 °C or less; K, an insulating liquid with a fire point above 300 °C; L, an insulating liquid with no measurable fire point. Note 1: K and L are considered only for safety and environmental reasons. Second letter, what moves it: N, natural thermosiphon flow through the cooling equipment and in the windings; F, forced circulation through the cooling equipment, thermosiphon flow in the windings; D, forced circulation through the cooling equipment, directed from it into at least the main windings.',
    'Note 2 of 4.1: with D the pumps set the flow of liquid through the main windings; with F the flow through the windings varies with the loading. Third letter, the external cooling medium: A, air; W, water. Fourth letter, what moves that: N, natural convection; F, forced circulation (fans, pumps).',
    'Alternative cooling methods (4.2): a transformer may be specified with them; the specification and the rating plate carry a power value for each; the rated power is the value with the highest cooling capacity; the methods are listed in rising order of cooling capacity. The standard\'s examples: ONAN/ONAF, a set of fans put into service at high loading, the liquid moving by thermosiphon in both cases; ONAN/OFAF, pumps and fans, and a reduced power under natural cooling, for example when auxiliary power fails. On the plate (IEC 60076-1:2011, 8.2, item m): the type of cooling, with the powers as percentages of the rated power, for example ONAN/ONAF 70/100 %.',
    'Temperature rise (3.3): the temperature of the part considered minus the temperature of the external cooling medium. Table 1, at continuous rated power, for solid insulation of class 105 °C in a liquid of the first letter O: top insulating liquid 60 K; average winding 65 K for ON.. and OF.., 70 K for OD..; winding hot spot 78 K. No plus tolerance is permitted (6.1). Limits for K and L liquids were not read.',
    'Normal cooling conditions for air at the site (5.1): not above 40 °C at any time, 30 °C as monthly average of the hottest month, 20 °C as yearly average. A site that exceeds one or more of those values (6.3.2): every limit of Table 1 is reduced by the excess, rounded to a whole kelvin. Table 2 recommends 0 K for 20/30/40 °C, −5 K for 25/35/45 °C, −10 K for 30/40/50 °C and −15 K for 35/45/55 °C. The bench takes one excess for all three values, as Table 2 lists them; for a site where the three differ, read 6.3.2 in the full text.',
    'Altitude (6.3.2): where the site is more than 1000 m above sea level and the factory is not, the limits in the factory test are reduced by 1 K for every 400 m above 1000 m with natural air cooling (..AN), and by 1 K for every 250 m with forced air cooling (..AF), rounded to a whole kelvin. Reduced limits, for a hot site or for altitude, are indicated on the rating plate. The clause that was read gives the rule and no reason. The bench rounds an exact half kelvin up, takes the factory below 1000 m, and shows this correction apart from the one for a hotter site: how the two combine was not read.',
    'Who proves it (IEC 60076-1:2011): the temperature-rise test is a type test (11.1.3 a), made on a transformer that is representative of others (3.11.2). It shall demonstrate that the cooling equipment can dissipate the maximum total loss on any tapping, and that the winding temperature rise at any tapping stays within the specified maximum (6.6). Winding hot-spot temperature-rise measurements are a special test (11.1.4 b).',
    'Arithmetic, assumed values and the drawing: the megavolt-amperes of each cooling method; Table 1 less a correction; the top liquid at its limit as air temperature plus rise, which is the definition of 3.3 read backwards; the steps of altitude. The start values are the episode\'s: ONAN; ONAN/ONAF 70/100 % of an assumed 50 MVA, so 35 MVA without the fans; the normal cooling conditions, so 60, 65 and 78 K and a top liquid at 100 °C with air at 40 °C; and an assumed site at 1800 m, so −2 K for ..AN and −3 K for ..AF. The transformer of part 1 is a sketch. The slider for the rated power steps through round values that are not taken from a standard.',
    'Not here: how the temperature rise test is made (clause 7); hot-spot calculation and loading (IEC 60076-7 was not read); water-cooled transformers (5.2, 6.3.3) and limits for a load cycle (6.4), which were read and are only named; dry-type transformers (IEC 60076-11); the IEEE cooling classes. This is not a design, a specification or a test procedure: those are made from the full text of the standards.'
  ]
};

/* ---------- the bench for episode 27: tolerable touch and step voltage ----------
   Read on 17 December 2026 (the fact-check table of the project doc day-27-step-touch-voltage.md): IEEE Std 80-2013 with Cor 1-2015.
   Clause 3 and 8.1: ground potential rise = maximum grid current × grid resistance; touch, step and mesh voltage. 4.1: a low ground
   resistance is not in itself a guarantee of safety. 5.2: the effects of current. 6.1, 6.2: IB = k / √ts, 99.5 % of persons, k = 0.116
   (50 kg) or 0.157 (70 kg), tests from 0.03 s to 3.0 s, when 0.157 may be used. 7.1: RB = 1000 Ω. 7.3: a foot as a disc of 0.08 m
   radius, Rf = ρ / (4b); 1.5ρ (touch) and 6.0ρ (step). 7.4: Cs = 1 − 0.09 (1 − ρ/ρs) / (2 hs + 0.09), Eq. (27); with no surface layer
   Cs = 1 and ρs = ρ; a layer of 0.08 m to 0.15 m. 8.4: Etouch = (1000 + 1.5 Cs ρs) k / √ts, Estep = (1000 + 6 Cs ρs) k / √ts, metal to
   metal 116 / √ts or 157 / √ts volts. 16.4: Steps 7 to 12 of the design procedure. 16.6: the remedies.
   Annex B (informative): 0.5 s, 400 Ω·m, wet crushed rock 2500 Ω·m at 0.102 m, 70 kg, Cs ≈ 0.74, Etouch70 = 838.2 V, Estep70 = 2686.6 V;
   B.1: IG = 1908 A, Rg = 2.78 Ω, GPR = 5304 V, Em = 1002.1 V; B.2 (twenty 7.5 m ground rods): Rg = 2.75 Ω, GPR = 5247 V, Em = 747.4 V,
   Es = 548.9 V, a safe design. The printed limits come from Cs rounded to 0.74 (Eq. 27 gives 0.743), so the bench rounds Cs to two
   decimals too and says so on the page.
   Not from the guide, and said so on the page: the bare-soil comparison, the circuit bars and the curve of IB against time (arithmetic
   on the printed equations). The bench does not calculate the mesh or step voltage of a grid: the equations of 16.5 were not used for
   the episode. A visitor's own grid voltages are the visitor's numbers. */

var EARTH_K = { '50': 0.116, '70': 0.157 };
/* the two grids of the guide's worked example, as printed (no step voltage was read for the first one) */
var EARTH_GRID = { b1: { ig: 1908, rg: 2.78, gpr: 5304, em: 1002.1, es: null }, b2: { ig: 1908, rg: 2.75, gpr: 5247, em: 747.4, es: 548.9 } };
BENCH_NUM.gt = [0.03, 3, 0.01, 0.5]; BENCH_NUM.gr = [10, 3000, 10, 400]; BENCH_NUM.gs = [100, 10000, 10, 2500]; BENCH_NUM.gh = [0.05, 0.3, 0.002, 0.102];
BENCH_NUM.gi = [100, 20000, 4, 1908]; BENCH_NUM.gg = [0.05, 20, 0.01, 2.78]; BENCH_NUM.gm = [0, 5000, 1, 1002]; BENCH_NUM.ge = [0, 5000, 1, 549];
BENCH_PICK.gw = ['50', '70']; BENCH_START.gw = '70';
BENCH_PICK.gl = ['layer', 'bare']; BENCH_START.gl = 'layer';
BENCH_PICK.gd = ['b1', 'b2', 'own']; BENCH_START.gd = 'b1';
TOOL_KEYS.earth = ['gt', 'gw', 'gr', 'gl', 'gs', 'gh', 'gd', 'gi', 'gg', 'gm', 'ge'];
/* the surface layer and the grid to check change which sliders the tool shows */
BENCH_REDRAW.gl = 1; BENCH_REDRAW.gd = 1;
BENCH_SHOW.gt = function (b) { return tidy(b.gt) + ' s'; };
BENCH_SHOW.gr = function (b) { return earthInt(b.gr) + ' Ω·m'; }; BENCH_SHOW.gs = function (b) { return earthInt(b.gs) + ' Ω·m'; };
BENCH_SHOW.gh = function (b) { return num(b.gh, 3) + ' m'; };
BENCH_SHOW.gi = function (b) { return earthInt(b.gi) + ' A'; }; BENCH_SHOW.gg = function (b) { return num(b.gg, 2) + ' Ω'; };
BENCH_SHOW.gm = function (b) { return earthInt(b.gm) + ' V'; }; BENCH_SHOW.ge = function (b) { return earthInt(b.ge) + ' V'; };
/* whole numbers as the guide prints them (5304, 2500), grouped only from 10,000; volts with one decimal (838.2); milliamperes */
function earthInt(x) { return x >= 9999.5 ? fNum(x) : String(Math.round(x)); }
function earthV(v) { var t = (+v).toFixed(1); return +t >= 10000 ? fNum(Math.floor(+t)) + t.slice(t.indexOf('.')) : t; }
function earthMa(a) { return fBi(a * 1000); }
function earthOhm(r) { return earthInt(r); }

/* part 1: the tolerable body current (6.1, 6.2) and, across the 1000 Ω of the body alone, the metal-to-metal limit (8.4) */
function earthBody(b) {
  var k = EARTH_K[b.gw] || 0.157, ko = k === 0.157 ? 0.116 : 0.157, ts = +b.gt, ib = k / Math.sqrt(ts);
  return { k: k, ko: ko, ts: ts, ib: ib, other: ko / Math.sqrt(ts), mm: ib * 1000 };
}
/* part 2: the resistance under the feet and the two limits (7.3, 7.4, 8.4). Cs is rounded to two decimals, as in Annex B. */
function earthLimits(b) {
  var B = earthBody(b), rho = +b.gr, layer = b.gl !== 'bare', rs = layer ? Math.max(+b.gs, rho) : rho, hs = +b.gh;
  var csRaw = layer ? 1 - 0.09 * (1 - rho / rs) / (2 * hs + 0.09) : 1, cs = Math.round(csRaw * 100) / 100;
  var feetT = 1.5 * cs * rs, feetS = 6 * cs * rs;
  return {
    body: B, rho: rho, layer: layer, rs: rs, hs: hs, csRaw: csRaw, cs: cs, feetT: feetT, feetS: feetS, rT: 1000 + feetT, rS: 1000 + feetS,
    touch: (1000 + feetT) * B.ib, step: (1000 + feetS) * B.ib, bareT: (1000 + 1.5 * rho) * B.ib, bareS: (1000 + 6 * rho) * B.ib,
    gain: (1000 + feetT) / (1000 + 1.5 * rho), thin: layer && (hs < 0.08 - 1e-9 || hs > 0.15 + 1e-9), flat: layer && rs <= rho
  };
}
/* part 3: the comparisons of 16.4. Step 7: GPR against the tolerable touch voltage. Steps 8 and 9: mesh voltage against it.
   Step 10: step voltage against its limit. */
function earthCheck(b) {
  var L = earthLimits(b), g = EARTH_GRID[b.gd], own = !g;
  var ig = own ? +b.gi : g.ig, rg = own ? +b.gg : g.rg, gpr = own ? ig * rg : g.gpr, em = own ? +b.gm : g.em, es = own ? +b.ge : g.es;
  var res = gpr < L.touch ? 'gpr' : !(em < L.touch) ? 'mesh' : es === null ? 'nostep' : !(es < L.step) ? 'step' : 'ok';
  return {
    L: L, own: own, ig: ig, rg: rg, gpr: gpr, em: em, es: es, res: res,
    /* the guide's grid under the guide's own conditions, or under others */
    asPrinted: !own && L.rho === 400 && L.body.ts === 0.5 && L.body.k === 0.157 && L.layer && L.rs === 2500 && Math.abs(L.hs - 0.102) < 1e-9,
    moved: !own && (L.rho !== 400 || L.body.ts !== 0.5)
  };
}
function earthCalc(b) { var c = earthCheck(b); return { body: c.L.body, lim: c.L, check: c }; }

function earthCurve(b, B) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 286 : 300, L = nar ? 58 : 70, T = 16, Bm = 44, R = nar ? 12 : 22, pw = W - L - R, ph = H - T - Bm;
  var lg = function (x) { return Math.log(x) / Math.LN10; }, xa = lg(0.03), xb = lg(3), ya = lg(0.05), yb = lg(1);
  function X(t) { return L + (lg(t) - xa) / (xb - xa) * pw; }
  function Y(i) { return T + (yb - lg(i)) / (yb - ya) * ph; }
  function line(k, cls) { return '<path class="' + cls + '" d="M' + f1(X(0.03)) + ' ' + f1(Y(k / Math.sqrt(0.03))) + 'L' + f1(X(3)) + ' ' + f1(Y(k / Math.sqrt(3))) + '"/>'; }
  var kg = b.gw, okg = kg === '70' ? '50' : '70', px = X(B.ts), py = Y(B.ib);
  var out = '<svg class="bc cp eb' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Tolerable body current against shock duration on logarithmic axes, for 50 kg and for 70 kg. At ' + tidy(B.ts) +
    ' s the ' + kg + ' kg curve gives ' + earthMa(B.ib) + ' mA.">';
  [[0.05, '50 mA'], [0.1, '100 mA'], [0.2, '200 mA'], [0.5, '500 mA'], [1, '1 A']].forEach(function (t) {
    out += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(t[0])) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(t[0]) + 4) + '" text-anchor="end">' + t[1] + '</text>';
  });
  [0.03, 0.1, 0.3, 1, 3].forEach(function (t, i) {
    out += '<path class="bc-grid" d="M' + f1(X(t)) + ' ' + T + 'V' + (T + ph) + '"/><text class="bc-ax" x="' + f1(X(t)) + '" y="' + (T + ph + 17) + '" text-anchor="' + (i === 4 ? 'end' : i === 0 ? 'start' : 'middle') + '">' + t + '</text>';
  });
  out += line(B.ko, 'bc-other') + line(B.k, 'bc-sel');
  out += '<path class="eb-drop" d="M' + f1(px) + ' ' + f1(py) + 'V' + (T + ph) + 'M' + f1(px) + ' ' + f1(py) + 'H' + L + '"/><circle class="bc-dot" cx="' + f1(px) + '" cy="' + f1(py) + '" r="6"/>';
  out += '<text class="eb-t on" x="' + (L + pw - 8) + '" y="' + (T + 22) + '" text-anchor="end">' + kg + ' kg: ' + earthMa(B.ib) + ' mA</text>' +
    '<text class="eb-t" x="' + (L + pw - 8) + '" y="' + (T + 42) + '" text-anchor="end">' + okg + ' kg: ' + earthMa(B.other) + ' mA</text>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Shock duration, s (log scale)</text>';
  return out + '</svg>';
}
function earthOutA(b) {
  var B = earthBody(b), kg = b.gw, okg = kg === '70' ? '50' : '70', ts = tidy(B.ts);
  var out = '<div class="bench-read">' + bigRead('Tolerable body current I<sub>B</sub>', earthMa(B.ib), 'mA', B.k + ' ÷ √' + ts + ' s · a ' + kg + ' kg body') +
    '<div class="read-side"><span class="read-l">With the constant for ' + okg + ' ' + sy('kg') + '</span><span class="read-t">' + earthMa(B.other) + ' mA</span>' +
    '<span class="read-l gap">Metal to metal (8.4)</span><span class="read-t">' + earthV(B.mm) + ' V</span></div></div>';
  out += '<div class="bench-chart">' + earthCurve(b, B) + '</div>' + chartKey([['key-sel', kg + ' kg: k = ' + B.k], ['key-other', okg + ' kg: k = ' + B.ko]]);
  out += '<p class="chart-note">The lines are drawn from I<sub>B</sub> = k ÷ √t<sub>s</sub>, over the 0.03 s to 3.0 s of the tests behind the equation (6.1).</p>';
  out += '<div class="tbl kv wrap"><table><caption>IEEE Std 80-2013, 6.1, 6.2, 7.1 and 8.4</caption><tbody>' + kvRows([
    ['I<sub>B</sub> = k ÷ √t<sub>s</sub> (6.1)', B.k + ' ÷ √' + ts + ' = ' + B.ib.toFixed(3) + ' A'],
    ['The constant k (6.2)', '0.116 for 50 kg · 0.157 for 70 kg'],
    ['Who withstands it (6.1)', '99.5 % of persons, without ventricular fibrillation'],
    ['Printed in the guide, for 50 kg', '116 mA for 1 s · 367 mA for 0.1 s'],
    ['Body resistance R<sub>B</sub> (7.1)', '1000 Ω'],
    ['Metal to metal (8.4): I<sub>B</sub> × R<sub>B</sub>', Math.round(B.k * 1000) + ' ÷ √' + ts + ' = ' + earthV(B.mm) + ' V']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>Which constant (6.2):</b> 0.157 may be used where the average weight can be expected to be at least 70 kg, typically places not accessible to the public, such as fenced switchyards. For areas outside the fence the 50 kg criterion is a matter of judgment. ' +
    '<b>What a current does (5.2), at 50 Hz or 60 Hz:</b> about 1 mA is perceived; 1 mA to 6 mA are let-go currents; 9 mA to 25 mA may be painful and impossible to release; at 60 mA to 100 mA ventricular fibrillation may occur.</p>';
  return out;
}
function earthBars(b, L) {
  var nar = chartNarrow(), W = nar ? 360 : 600, rowH = 88, H = 2 * rowH + 8, x0 = nar ? 8 : 16, wMax = W - 2 * x0, sc = wMax / L.rS, ma = earthMa(L.body.ib);
  var rows = [['Touch · two feet in parallel', L.feetT, L.rT, L.touch], ['Step · two feet in series', L.feetS, L.rS, L.step]];
  var out = '<svg class="bc cp eb' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The accidental circuit as two bars. Touch: body 1000 ohms plus ' + earthOhm(L.feetT) +
    ' ohms under the feet, tolerable touch voltage ' + earthV(L.touch) + ' V. Step: body 1000 ohms plus ' + earthOhm(L.feetS) + ' ohms, tolerable step voltage ' + earthV(L.step) + ' V.">';
  rows.forEach(function (r, i) {
    var y = 8 + i * rowH, wb = 1000 * sc, wf = r[1] * sc;
    out += '<text class="bc-ax eb-n" x="' + x0 + '" y="' + (y + 14) + '">' + r[0] + '</text>';
    out += '<rect class="eb-body" x="' + x0 + '" y="' + (y + 24) + '" width="' + f1(wb) + '" height="24"/><rect class="eb-feet" x="' + f1(x0 + wb) + '" y="' + (y + 24) + '" width="' + f1(Math.max(wf, 0.5)) + '" height="24"/>';
    out += '<text class="bc-ax" x="' + x0 + '" y="' + (y + 68) + '">' + (nar ? '1000 + ' + earthOhm(r[1]) + ' = ' + earthOhm(r[2]) + ' Ω' : 'body 1000 Ω + feet ' + earthOhm(r[1]) + ' Ω = ' + earthOhm(r[2]) + ' Ω') + '</text>' +
      '<text class="eb-v" x="' + (x0 + wMax) + '" y="' + (y + 68) + '" text-anchor="end">' + (nar ? '' : '× ' + ma + ' mA = ') + earthV(r[3]) + ' V</text>';
  });
  return out + '</svg>';
}
function earthOutB(b) {
  var L = earthLimits(b), ma = earthMa(L.body.ib), cs = L.cs.toFixed(2), rs = earthInt(L.rs), prod = L.layer ? cs + ' × ' + rs : rs;
  var out = '<div class="bench-read">' + bigRead('Tolerable touch voltage', earthV(L.touch), 'V', '(1000 + 1.5 × ' + prod + ') Ω × ' + ma + ' mA') +
    '<div class="read-side"><span class="read-l">Tolerable step voltage</span><span class="read-t">' + earthV(L.step) + ' V</span>' +
    (L.layer ? '<span class="read-l gap">The layer, against bare soil</span><span class="read-t">' + L.gain.toFixed(1) + ' times the touch limit</span>'
      : '<span class="read-l gap">Surface layer</span><span class="read-t">none: C<sub>s</sub> = 1</span>') + '</div></div>';
  out += '<div class="bench-chart">' + earthBars(b, L) + '</div>' + chartKey([['key-other', 'The body, 1000 Ω'], ['key-sel', 'The ground under the feet']]);
  out += '<p class="chart-note">The accidental circuit as two bars, drawn to the same scale: an illustration of 7.3. The limit is the circuit resistance × I<sub>B</sub>.</p>';
  out += '<div class="tbl kv wrap"><table><caption>IEEE Std 80-2013, 7.3, 7.4 and 8.4</caption><tbody>' + kvRows([
    ['Surface layer factor C<sub>s</sub> (Eq. 27)', L.layer ? L.csRaw.toFixed(3) + ' · used as ' + cs : '1 · no layer, so ρ<sub>s</sub> = ρ'],
    ['Under the feet, touch: 1.5 C<sub>s</sub> ρ<sub>s</sub>', '1.5 × ' + prod + ' = ' + earthOhm(L.feetT) + ' Ω'],
    ['Under the feet, step: 6 C<sub>s</sub> ρ<sub>s</sub>', '6 × ' + prod + ' = ' + earthOhm(L.feetS) + ' Ω'],
    ['E<sub>touch</sub> = (1000 + 1.5 C<sub>s</sub> ρ<sub>s</sub>) × I<sub>B</sub>', earthOhm(L.rT) + ' Ω × ' + ma + ' mA = ' + earthV(L.touch) + ' V'],
    ['E<sub>step</sub> = (1000 + 6 C<sub>s</sub> ρ<sub>s</sub>) × I<sub>B</sub>', earthOhm(L.rS) + ' Ω × ' + ma + ' mA = ' + earthV(L.step) + ' V']
  ].concat(L.layer ? [['The same on bare soil <small>(arithmetic, not printed in the guide)</small>', 'touch ' + earthV(L.bareT) + ' V · step ' + earthV(L.bareS) + ' V']] : [])) + '</tbody></table></div>';
  out += '<p class="fine"><b>The foot (7.3):</b> a metal disc of 0.08 m radius, ρ ÷ (4 × 0.08) = 3.125 ρ, about 3 ρ. Two feet in parallel give 1.5 ρ, two in series 6 ρ. ' +
    '<b>The layer (7.4):</b> 0.08 m to 0.15 m of high-resistivity material raises the resistance under the feet.' + (L.layer ? ' C<sub>s</sub> is rounded to two decimals here, as in the guide\'s example.' : '') +
    (L.thin ? ' This thickness is outside the 0.08 m to 0.15 m that the guide names.' : '') + (L.flat ? ' The surface material is set no higher than the soil, so C<sub>s</sub> = 1: the same as bare soil.' : '') + '</p>';
  return out;
}
function earthCheckChart(b, C) {
  var L = C.L, nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 8 : 16, wMax = W - 2 * x0, rowH = 44;
  var rows = [['Ground potential rise', C.gpr, 'ec-gpr', 0], ['Tolerable step voltage', L.step, 'ec-lim', 0], ['Tolerable touch voltage', L.touch, 'ec-lim', 0],
    ['Mesh voltage of the grid', C.em, C.em < L.touch ? 'ec-ok' : 'ec-bad', L.touch], ['Step voltage of the grid', C.es, C.es !== null && C.es < L.step ? 'ec-ok' : 'ec-bad', L.step]];
  var top = Math.max(C.gpr, L.step, L.touch, C.em, C.es || 0, 1), H = rows.length * rowH + 6;
  var out = '<svg class="bc cp eb' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Bars: ground potential rise ' + earthInt(C.gpr) + ' V, tolerable step voltage ' + earthV(L.step) +
    ' V, tolerable touch voltage ' + earthV(L.touch) + ' V, mesh voltage ' + (C.own ? earthInt(C.em) : earthV(C.em)) + ' V' + (C.es === null ? '' : ', step voltage ' + (C.own ? earthInt(C.es) : earthV(C.es)) + ' V') + '.">';
  rows.forEach(function (r, i) {
    var y = 6 + i * rowH, none = r[1] === null, w = none ? 0 : Math.max(r[1] / top * wMax, 1);
    out += '<text class="bc-ax eb-n" x="' + x0 + '" y="' + (y + 13) + '">' + r[0] + '</text><text class="eb-v' + (r[2] === 'ec-bad' && !none ? ' bad' : r[2] === 'ec-ok' ? '' : ' plain') + '" x="' + (x0 + wMax) + '" y="' + (y + 13) + '" text-anchor="end">' +
      (none ? (nar ? 'not read' : 'not read for this grid') : (i === 0 || (C.own && i > 2) ? earthInt(r[1]) : earthV(r[1])) + ' V') + '</text>';
    if (!none) out += '<rect class="' + r[2] + '" x="' + x0 + '" y="' + (y + 20) + '" width="' + f1(w) + '" height="12"/>';
    if (r[3] && !none) out += '<path class="ec-tick" d="M' + f1(x0 + r[3] / top * wMax) + ' ' + (y + 16) + 'V' + (y + 36) + '"/>';
  });
  return out + '</svg>';
}
function earthOutC(b) {
  var C = earthCheck(b), L = C.L, tv = earthV(L.touch), sv = earthV(L.step), gpr = earthInt(C.gpr), bad = function (t) { return '<span class="warn">' + t + '</span>'; };
  var em = C.own ? earthInt(C.em) : earthV(C.em), es = C.es === null ? '' : C.own ? earthInt(C.es) : earthV(C.es);
  var head = C.res === 'gpr' ? bigRead('Ground potential rise against the touch limit', gpr, 'V', 'below ' + tv + ' V: no further analysis is necessary (Step 7)')
    : bigRead('Mesh voltage against the tolerable touch voltage', C.res === 'mesh' ? bad(em) : em, 'V', C.res === 'mesh' ? bad('above ' + tv + ' V: too high, revise the design (Step 11)') : 'below ' + tv + ' V');
  var stepSide = C.res === 'gpr' || C.res === 'mesh' ? '<span class="read-t">not reached</span>' : C.es === null ? '<span class="read-t">not read for this grid</span>'
    : '<span class="read-t' + (C.res === 'step' ? ' warn' : '') + '">' + es + ' V <small>(' + (C.res === 'step' ? 'above ' : 'below ') + sv + ' V)</small></span>';
  var out = '<div class="bench-read">' + head + '<div class="read-side"><span class="read-l">Ground potential rise</span><span class="read-t">' + gpr + ' V <small>(' + earthInt(C.ig) + ' A × ' + num(C.rg, 2) + ' Ω)</small></span>' +
    '<span class="read-l gap">Step voltage against its limit</span>' + stepSide + '</div></div>';
  out += '<div class="bench-chart">' + earthCheckChart(b, C) + '</div>' + chartKey([['key-other', 'Ground potential rise'], ['key-lim', 'The two limits, from part 2'], ['key-sel', 'Grid voltage below its limit'], ['key-unr', 'Grid voltage above its limit']]);
  var result = C.res === 'gpr' ? 'no further analysis is necessary' : C.res === 'mesh' || C.res === 'step' ? bad('revise the design (Step 11)')
    : C.res === 'nostep' ? 'Step 10 cannot be finished here' : C.asPrinted ? 'a safe design, in the guide\'s words' : 'both below their limits';
  var more = C.res === 'mesh' || C.res === 'step' ? 'Step 11 names smaller conductor spacings and additional ground rods as examples of a revision. '
    : C.res === 'nostep' ? 'No step voltage was read for the guide\'s first grid, so Step 10 cannot be finished for it here. '
    : C.res === 'ok' ? 'With both voltages below their limits, what remains is Step 12: the details and the transferred potentials. ' : '';
  out += '<div class="tbl kv wrap"><table><caption>IEEE Std 80-2013, 16.4: the design procedure, Steps 7 to 11</caption><tbody>' + kvRows([
    ['Step 7: ground potential rise against the tolerable touch voltage', gpr + ' V is ' + (C.res === 'gpr' ? 'below ' : 'above ') + tv + ' V'],
    ['Steps 8 and 9: mesh voltage against the tolerable touch voltage', C.res === 'gpr' ? 'not needed' : em + ' V is ' + (C.res === 'mesh' ? bad('above ' + tv + ' V') : 'below ' + tv + ' V')],
    ['Step 10: step voltage against the tolerable step voltage', C.res === 'gpr' ? 'not needed' : C.res === 'mesh' ? 'not reached' : C.es === null ? 'not read for this grid' : es + ' V is ' + (C.res === 'step' ? bad('above ' + sv + ' V') : 'below ' + sv + ' V')],
    ['Result', result]
  ]) + '</tbody></table></div>';
  out += '<p class="fine">' + (C.own ? '<b>Your own values:</b> the mesh and step voltages of a grid come from a grid study. The bench does not calculate them (the equations of 16.5 are not used here); it only compares. '
    : '<b>The guide\'s example (Annex B):</b> ' + (b.gd === 'b1' ? 'the first grid, 1908 A × 2.78 Ω = 5304 V, with a mesh voltage of 1002.1 V. ' : 'the grid with twenty 7.5 m ground rods: 2.75 Ω, 5247 V, mesh voltage 747.4 V and step voltage 548.9 V. ') +
      (C.moved ? '<span class="warn">The guide calculated this grid for soil of 400 Ω·m and a fault of 0.5 s. With another soil or duration its voltages would differ, and the bench does not recalculate them.</span> ' : '')) + more +
    '<b>Among the remedies of 16.6:</b> closer grid spacings; a shorter fault clearing time, a higher-resistivity surface material or a thicker layer, which raise the tolerable voltages; a lower grid resistance; diverting or limiting the fault current; barring access. ' +
    '<b>4.1:</b> a low ground resistance is not in itself a guarantee of safety.</p>';
  return out;
}
function bEarth(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults(), r = BENCH_NUM.gs;
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-earth">' + toolHead(data, b, ctx, 'IEEE Std 80', page) +
    part(1, 'The current a body tolerates', 'IEEE Std 80-2013, 6.1 and 6.2',
      benchSlider(s, 'gt', 'Shock duration ' + sy('t<sub>s</sub>')) +
      '<div><span class="ctl-l">Body weight</span>' + benchPick(s, 'gw', [['50', '50 kg'], ['70', '70 kg']], 'n2 txt') + '</div>', 'earth-out-a', earthOutA(s)) +
    part(2, 'The circuit and the two limits', '7.3, 7.4 and 8.4',
      benchSlider(s, 'gr', 'Soil resistivity ' + sy('ρ')) +
      '<div><span class="ctl-l">On the surface</span>' + benchPick(s, 'gl', [['layer', 'Surface layer'], ['bare', 'Bare soil']], 'n2 txt') + '</div>' +
      (s.gl !== 'bare' ? slider('bench-gs', 'Surface material ' + sy('ρ<sub>s</sub>'), Math.max(s.gs, s.gr), r[0], r[1], r[2], BENCH_SHOW.gs({ gs: Math.max(s.gs, s.gr) })) +
        benchSlider(s, 'gh', 'Thickness of the layer ' + sy('h<sub>s</sub>')) : ''), 'earth-out-b', earthOutB(s)) +
    part(3, 'A grid against the limits', '16.4 and Annex B',
      '<div><span class="ctl-l">The grid to check</span>' + benchPick(s, 'gd', [['b1', 'First grid'], ['b2', 'With 20 rods'], ['own', 'My values']], 'n3 txt') + '</div>' +
      (s.gd === 'own' ? benchSlider(s, 'gi', 'Maximum grid current') + benchSlider(s, 'gg', 'Grid resistance') + benchSlider(s, 'gm', 'Mesh voltage of your grid') + benchSlider(s, 'ge', 'Step voltage of your grid') : '') +
      benchReset('earth'), 'earth-out-c', earthOutC(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.earth = [['earth-out-a', earthOutA], ['earth-out-b', earthOutB], ['earth-out-c', earthOutC]];
/* the surface material is never less resistive than the soil: the slider is brought back to the soil's value */
BENCH_AFTER.earth = function (b) {
  var e = IS_BROWSER ? document.getElementById('bench-gs') : null;
  if (e && +e.value !== b.gs) e.value = b.gs;
};

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.earth = {
  eyebrow: 'IEEE Std 80-2013 · clauses 6 to 8 · 16.4 · Annex B',
  title: 'Step and touch voltage: the two limits',
  text: 'Set the shock duration, the body weight, the soil and the surface layer, and read the tolerable touch and step voltages of IEEE Std 80. Then hold a grid against them: the two grids of the guide\'s own example, or your own values.',
  notes: [
    'IEEE Std 80-2013, IEEE Guide for Safety in AC Substation Grounding, with Corrigendum 1-2015, is the latest published edition. IEEE lists it as inactive-reserved since 21 March 2024, and a revision project (P80) was approved on 10 September 2025.',
    'Clause 3 and 8.1: the ground potential rise is the maximum potential the grid may attain against a distant point at remote earth potential, and equals the maximum grid current × the grid resistance. Touch voltage: the ground potential rise minus the surface potential where a person stands with a hand on a grounded structure. Step voltage: the difference in surface potential across 1 m, bridged by the feet, with no grounded object touched. Mesh voltage: the maximum touch voltage within a mesh of the grid; 16.1 calls it usually the worst touch voltage inside the substation, transferred potentials excluded, and the basis of the design procedure.',
    '6.1 and 6.2: IB = k ÷ √ts is a current that 99.5 % of persons withstand without ventricular fibrillation, with k = 0.116 for 50 kg and 0.157 for 70 kg; it is based on tests from 0.03 s to 3.0 s, the range of the slider. 7.1: the body is taken as 1000 Ω from hand to feet, hand to hand or foot to foot, with the contact resistances of hand and foot and the resistances of gloves and shoes taken as zero.',
    '7.3 and 7.4: a foot is taken as a metal disc of 0.08 m radius, ρ ÷ (4b); two feet in parallel give 1.5ρ (touch) and two in series 6.0ρ (step). With a surface layer, Cs = 1 − 0.09 (1 − ρ ÷ ρs) ÷ (2 hs + 0.09), Eq. (27), which the guide gives as within 5 % of the analytical method; with no surface layer Cs = 1 and ρs = ρ. The bench keeps the surface material at least as resistive as the soil.',
    '8.4: Etouch = (1000 + 1.5 Cs ρs) × k ÷ √ts and Estep = (1000 + 6 Cs ρs) × k ÷ √ts; between two metal objects the limit is 116 ÷ √ts or 157 ÷ √ts volts. The actual voltages should stay below these limits. A transferred voltage may equal or exceed the full ground potential rise (8.2).',
    '16.4, the design procedure. Step 7: if the ground potential rise is below the tolerable touch voltage, no further analysis is necessary. Steps 8 and 9: the mesh voltage is calculated and compared with the tolerable touch voltage. Step 10: touch and step voltages both below their limits. Step 11: revise the design, for example with smaller conductor spacings or additional ground rods. Step 12: details and transferred potentials.',
    'The start values are the guide\'s own example (Annex B, informative): 0.5 s, soil 400 Ω·m, wet crushed rock 2500 Ω·m at 0.102 m, 70 kg, giving a tolerable touch voltage of 838.2 V and a tolerable step voltage of 2686.6 V. First grid: 1908 A × 2.78 Ω = 5304 V and a mesh voltage of 1002.1 V, too high. With twenty 7.5 m ground rods: 2.75 Ω, 5247 V, mesh voltage 747.4 V and step voltage 548.9 V, both below their limits. The printed limits use Cs rounded to 0.74 (Eq. 27 gives 0.743), so the bench rounds Cs to two decimals as well.',
    'Arithmetic and illustrations, not printed in the guide: the bare-soil comparison (355.3 V and 754.9 V for the example), the two circuit bars and the lines of IB against time. Not here: the mesh and step voltage of a grid (the equations of 16.5), the decrement and split factors, conductor sizing, soil models, GIS, IEC 61936-1 and EN 50522. This is not a design procedure: a design works from the full text of the guide.'
  ]
};

/* ---------- the bench for episode 34: the earth fault factor, or what the two healthy phases do when one phase touches earth ----------
   Read on 26 December 2026 (the fact-check table of the project doc day-34-earth-fault-factor.md):
   IEC 60071-1:2019 (edition 9.0), in the IEC's own sample, which runs to 3.34: 3.9 (highest voltage of a system Us), 3.11 to 3.14 (the four
   treatments of the neutral), 3.15 (earth fault factor), 3.17.1 (temporary overvoltage).
   IEC 60071-2:2023 (edition 5.0), in the full text in one copy: 5.3.2.2 (what an earth fault does to the two other phases, and for how long),
   5.3.2.6.2 (a factor below 1), 5.3.2.8 (surge arresters), 9.1.2 (overhead lines, 1,3), 9.2.2 and 9.3.2 (cables, GIL and GIB, 1,4), Annex A
   (k from Z1 and Z0 with the fault resistance, for the location of the fault; curves, no formula and no value), Annex G (G.2: 245 kV, k = 1,5,
   212 kV; G.4: 24 kV).
   IEC 61869-1:2007, 3.2.7 (effectively earthed neutral: k does not exceed 1,4; approximately X0/X1 < 3 and R0/X1 < 1): AN EDITION REPLACED
   IN 2023. It is shown as replaced wherever it appears.
   COMPUTED, and said so on the page: every factor. The circuit of a fault of one phase to earth is solved with symmetrical components, the
   negative sequence impedance taken equal to Z1. With E the voltage to earth before the fault and a a turn of 120 degrees:
     m = (Z0 - Z1) / (Z0 + 2 Z1 + 3 Rf);  L2 = (a^2 - m) E;  L3 = (a - m) E;  L1 = 3 Rf / (Z0 + 2 Z1 + 3 Rf) E;  k = max(|L2|, |L3|) / |E|.
   The episode's figures come out of it: 1.00 for Z0 = Z1, 1.25 at X0/X1 = 3, 1.52 at 10, 0.92 at 0.5, 1.73 with no path to earth, 1.76 at -100,
   1.88 at -20, 1.35 (the phase that leads) and 1.19 (the phase that lags) for X0/X1 = 3 with R0/X1 = 1, and 1.50 at X0/X1 = 0 with R0/X1 = 1.
   Choices of the bench, said on the page: one fault of one phase to earth, at the location of the fault; the fault resistance is the one the
   visitor sets (no search for the resistance that gives the highest factor, as Figures A.2 to A.5 are drawn); the slider for X0/X1 runs from 0
   through "no path to earth" to the negative side and stops at -20; the list of system voltages was not read in a standard.
   Not on the bench: faults of two phases to earth, the curves of Figures A.2 to A.5, IEC 60099-5, the IEEE terms. */

/* the stops of the slider for X0/X1: from a solid connection, through no path at all (Infinity), to a capacitive zero sequence */
var EFK_X = [0, 0.25, 0.5, 1, 1.5, 2, 3, 4, 5, 7, 10, 20, 50, 100, Infinity, -100, -50, -20];
/* highest voltages of a system in kV for the slider of part 3: values in common use; the list was not read in a standard for this bench */
var EFK_U = [3.6, 7.2, 12, 17.5, 24, 36, 52, 72.5, 123, 145, 170, 245, 300, 362, 420, 550, 800];
BENCH_NUM.ex = [0, EFK_X.length - 1, 1, 6];
BENCH_NUM.eo = [0, 5, 0.25, 0];
BENCH_PICK.ei = ['0', '0.5', '1', '2']; BENCH_START.ei = '0';
BENCH_NUM.ef = [0, 5, 0.25, 0];
BENCH_NUM.eu = [0, EFK_U.length - 1, 1, 11];
BENCH_PICK.es = ['own', 'calc']; BENCH_START.es = 'own';
BENCH_NUM.ek = [0.8, 2, 0.05, 1.5];
BENCH_PICK.et = ['earthed', 'resonant', 'hours']; BENCH_START.et = 'earthed';
TOOL_KEYS.efk = ['ex', 'eo', 'ei', 'ef', 'eu', 'es', 'ek', 'et'];
var EFK_H = Math.sqrt(3) / 2, EFK_MEMO = { key: '', ks: null };
/* the three phases to earth during a fault of L1 to earth, in units of the voltage to earth before the fault.
   x0, r0, r1, rf: X0, R0, R1 and Rf in units of X1; x0 = Infinity: no path from the neutral to earth at all */
function efkAt(x0, r0, r1, rf) {
  var mr = 1, mi = 0, ar = 0, ai = 0, nr, ni, dr, di, den;
  if (isFinite(x0)) {
    nr = r0 - r1; ni = x0 - 1; dr = r0 + 2 * r1 + 3 * rf; di = x0 + 2; den = dr * dr + di * di;
    mr = (nr * dr + ni * di) / den; mi = (ni * dr - nr * di) / den;
    ar = 3 * rf * dr / den; ai = -3 * rf * di / den;
  }
  var o = { mr: mr, mi: mi, ar: ar, ai: ai, br: -0.5 - mr, bi: -EFK_H - mi, cr: -0.5 - mr, ci: EFK_H - mi };
  o.a = Math.sqrt(o.ar * o.ar + o.ai * o.ai); o.b = Math.sqrt(o.br * o.br + o.bi * o.bi); o.c = Math.sqrt(o.cr * o.cr + o.ci * o.ci);
  o.k = Math.max(o.b, o.c);
  return o;
}
/* where, for X0/X1 from 0 to 100, the computed factor is not above a figure: the longest unbroken stretch, with its ends rounded inwards */
function efkRun(ks, th) {
  var best = null, i, s = -1;
  for (i = 0; i <= ks.length; i++) {
    if (i < ks.length && ks[i] <= th + 1e-9) { if (s < 0) s = i; }
    else if (s >= 0) { if (!best || i - 1 - s > best[1] - best[0]) best = [s, i - 1]; s = -1; }
  }
  if (!best) return null;
  var lo = best[0] / 100, hi = best[1] / 100, a = Math.ceil(lo * 10 - 1e-6) / 10, z = Math.floor(hi * 10 + 1e-6) / 10;
  return { lo: lo, hi: hi, a: a, z: z, fine: z < a, whole: best[0] === 0 && best[1] === ks.length - 1, toEnd: best[1] === ks.length - 1 };
}
function efkCalc(b) {
  var xi = Math.max(0, Math.min(EFK_X.length - 1, Math.round(Number(b.ex) || 0))), x0 = EFK_X[xi];
  var r0 = Number(b.eo) || 0, r1 = Number(b.ei) || 0, rf = Number(b.ef) || 0, P = efkAt(x0, r0, r1, rf), ks = EFK_MEMO.ks, key = r0 + '|' + r1 + '|' + rf, i;
  /* the factor at every X0/X1 from 0 to 100 in steps of 0.01, kept until a resistance changes */
  if (EFK_MEMO.key !== key) { ks = []; for (i = 0; i <= 10000; i++) ks.push(efkAt(i / 100, r0, r1, rf).k); EFK_MEMO = { key: key, ks: ks }; }
  var ui = Math.max(0, Math.min(EFK_U.length - 1, Math.round(Number(b.eu) || 0))), Us = EFK_U[ui], base = Us / Math.sqrt(3);
  var own = String(b.es) !== 'calc', kOwn = Number(b.ek) || 0, kUse = own ? kOwn : P.k;
  var t = BENCH_PICK.et.indexOf(String(b.et)) < 0 ? BENCH_START.et : String(b.et);
  return {
    xi: xi, x0: x0, none: !isFinite(x0), neg: isFinite(x0) && x0 < 0, r0: r0, r1: r1, rf: rf, P: P, k: P.k,
    run13: efkRun(ks, 1.3), run14: efkRun(ks, 1.4),
    in07: isFinite(x0) && x0 >= 0 && x0 < 3 && r0 < 1, le14: P.k <= 1.4 + 1e-9,
    Us: Us, base: base, own: own, kOwn: kOwn, kUse: kUse, tov: kUse * base, share: kUse / Math.sqrt(3) * 100, t: t,
    le13u: kUse <= 1.3 + 1e-9, le14u: kUse <= 1.4 + 1e-9, ge14u: kUse >= 1.4 - 1e-9
  };
}
function efkSign(x, d) { return (x < 0 ? '−' : '') + Math.abs(x).toFixed(d); }
function efkXName(x0) { return isFinite(x0) ? (x0 < 0 ? '−' + (-x0) : String(x0)) : 'no path to earth'; }
function efkKv(x) { return x >= 10 ? x.toFixed(1) : x.toFixed(2); }
function efkCx(re, im) { return Math.abs(im) < 0.005 ? efkSign(re, 2) : efkSign(re, 2) + (im < 0 ? ' − j ' : ' + j ') + Math.abs(im).toFixed(2); }
BENCH_SHOW.ex = function (b) { return efkXName(efkCalc(b).x0); };
BENCH_SHOW.eo = function (b) { return tidy(b.eo); };
BENCH_SHOW.ef = function (b) { return tidy(b.ef); };
BENCH_SHOW.eu = function (b) { return tidy(efkCalc(b).Us) + ' kV'; };
BENCH_SHOW.ek = function (b) { return num(b.ek, 2); };

/* part 1: the three phasors to earth, before the fault and during it. Computed; a sketch, not a figure of the standard */
function efkPhasors(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 316 : 320, oy = H / 2, P = C.P;
  /* the drawing is as large as the longest phasor allows: the dashed circle, the voltage before the fault, shows the scale */
  var lx = Math.max(0.55, -P.br, -P.cr, -P.ar), rx = Math.max(1, P.ar), yx = Math.max(0.9, Math.abs(P.bi), Math.abs(P.ci), Math.abs(P.ai));
  var R = Math.min(nar ? 128 : 120, (W - 78) / (lx + rx), (H / 2 - 30) / yx), ox = 20 + (W - 64 - (lx + rx) * R) / 2 + lx * R;
  function X(v) { return ox + v * R; }
  function Y(v) { return oy - v * R; }
  function ray(cls, x, y) { return '<path class="' + cls + '" d="M' + f1(ox) + ' ' + f1(oy) + 'L' + f1(X(x)) + ' ' + f1(Y(y)) + '"/>'; }
  function tip(cls, x, y) {
    var len = Math.sqrt(x * x + y * y), ux, uy, px, py, tx = X(x), ty = Y(y);
    if (len < 0.08) return '';
    ux = x / len; uy = -y / len; px = -uy; py = ux;
    return '<path class="' + cls + '" d="M' + f1(tx) + ' ' + f1(ty) + 'L' + f1(tx - 11 * ux + 5 * px) + ' ' + f1(ty - 11 * uy + 5 * py) + 'L' + f1(tx - 11 * ux - 5 * px) + ' ' + f1(ty - 11 * uy - 5 * py) + 'Z"/>';
  }
  function lab(t, x, y, up, on) {
    return '<text class="oh-t' + (on ? ' on' : '') + '" x="' + f1(Math.max(34, Math.min(W - 34, X(x)))) + '" y="' + f1(Y(y) + (up ? -9 : 19)) + '" text-anchor="middle">' + t + '</text>';
  }
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The three phases to earth as phasors. Before the fault they are equal and 120 degrees apart. During a fault of L1 to earth, computed: L2 at ' +
    num(P.b, 2) + ' and L3 at ' + num(P.c, 2) + ' times the voltage before the fault, L1 at ' + num(P.a, 2) + '.">';
  out += '<circle class="zn-proj" cx="' + f1(ox) + '" cy="' + f1(oy) + '" r="' + f1(R) + '"/>';
  out += ray('bc-other', 1, 0) + ray('bc-other', -0.5, -EFK_H) + ray('bc-other', -0.5, EFK_H);
  /* the move of the two healthy phasors, from where they stood to where they stand */
  out += '<path class="zn-proj" d="M' + f1(X(-0.5)) + ' ' + f1(Y(-EFK_H)) + 'L' + f1(X(P.br)) + ' ' + f1(Y(P.bi)) + 'M' + f1(X(-0.5)) + ' ' + f1(Y(EFK_H)) + 'L' + f1(X(P.cr)) + ' ' + f1(Y(P.ci)) + '"/>';
  out += ray('bc-sel', P.br, P.bi) + tip('ef-tip', P.br, P.bi) + ray('bc-sel', P.cr, P.ci) + tip('ef-tip', P.cr, P.ci);
  if (P.a >= 0.005) out += ray('oh-lim', P.ar, P.ai);
  out += '<circle class="bc-dot" cx="' + f1(ox) + '" cy="' + f1(oy) + '" r="5"/>';
  out += lab('L3 ' + num(P.c, 2), P.cr, P.ci, true, P.c >= P.b - 0.005) + lab('L2 ' + num(P.b, 2), P.br, P.bi, false, P.b >= P.c - 0.005);
  /* L1 during the fault always lies on the right-hand side, where the two healthy phasors never go: its value is written beside its tip */
  out += '<text class="bc-ax" x="' + f1(X(1) + 6) + '" y="' + f1(oy + 4) + '">L1</text><text class="bc-ax dim" x="' + f1(ox + 12) + '" y="' + f1(P.ai < -0.02 ? oy - 9 : oy + 20) + '">' + (P.a >= 0.005 ? 'earth' : 'earth · L1') + '</text>';
  if (P.a >= 0.005) out += '<text class="oh-t ef-l1" x="' + f1(X(P.ar) + 9) + '" y="' + f1(Y(P.ai) + (P.ai < 0 ? 15 : -6)) + '">L1 ' + num(P.a, 2) + '</text>';
  out += '<text class="bc-ax dim" x="' + f1(X(0.71) + 4) + '" y="' + f1(Y(0.71) - 4) + '">1.00</text>';
  return out + '</svg>';
}
function efkOutA(b) {
  var C = efkCalc(b), P = C.P, same = Math.abs(P.b - P.c) < 0.005;
  var which = C.none ? 'both healthy phases at the phase-to-phase voltage: √3' : same ? 'the two healthy phases alike' : P.c > P.b ? 'the higher of the two: L3, the phase that leads' : 'the higher of the two: L2, the phase that lags';
  var z0 = C.none ? 'no path' : tidy(C.r0) + (C.x0 < 0 ? ' − j ' : ' + j ') + tidy(Math.abs(C.x0));
  var out = '<div class="bench-read">' + bigRead('Earth fault factor at the fault, computed', num(P.k, 2), '', which) +
    '<div class="read-side"><span class="read-l">L2, the phase that lags</span><span class="read-t">' + num(P.b, 2) + ' <small>times its voltage to earth before the fault</small></span>' +
    '<span class="read-l gap">L3, the phase that leads</span><span class="read-t">' + num(P.c, 2) + ' <small>times its voltage to earth before the fault</small></span>' +
    '<span class="read-l gap">L1, the phase at fault</span><span class="read-t">' + num(P.a, 2) + ' <small>' + (P.a < 0.005 ? 'at earth: no voltage across the fault' : 'the voltage across the fault resistance') + '</small></span></div></div>';
  out += '<div class="bench-chart">' + efkPhasors(C) + '</div>' + chartKey([['key-sel', 'L2 and L3 to earth, during the fault'], ['key-other', 'The three phases to earth, before the fault'], ['key-lim', 'L1 to earth, during the fault']]);
  if (C.none) out += '<p class="chart-note">No path at all from the neutral to earth: the triangle of the three voltages stays as it was, earth moves to the faulted phase, and the healthy phases stand at the phase-to-phase voltage. This is a limit; the resistances do not change it.</p>';
  if (C.neg) out += '<p class="chart-note">A negative X0/X1 is a capacitive zero sequence: an isolated system tied to earth only by the capacitance of its lines (an illustration). Without resistance the computed factor then lies above √3: 1.76 at −100 and 1.88 at −20. Annex A calls low negative values not suitable for practical application, because of resonant conditions, so the slider stops at −20.</p>';
  if (P.k < 1 - 1e-9) out += '<p class="chart-note">A factor below 1 is not an error: IEC 60071-2:2023 itself speaks of an earth fault factor below 1 (5.3.2.6.2).</p>';
  out += '<div class="tbl kv wrap"><table><caption>The calculation, in units of ' + sy('X1') + ' and of the voltage before the fault</caption><tbody>' + kvRows([
    ['Positive sequence, Z1 ÷ X1', tidy(C.r1) + ' + j 1'],
    ['Zero sequence, Z0 ÷ X1', z0],
    ['Fault resistance, Rf ÷ X1', tidy(C.rf)],
    ['The move of the two healthy phasors, m = (Z0 − Z1) ÷ (Z0 + 2 Z1 + 3 Rf)', efkCx(P.mr, P.mi)],
    ['L2 to earth, | a² − m |', num(P.b, 2)],
    ['L3 to earth, | a − m |', num(P.c, 2)],
    ['Earth fault factor: the higher of the two', num(P.k, 2)]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standards:</b> the earth fault factor is, at a given location and for a given system configuration, the ratio of the highest r.m.s. phase-to-earth power-frequency voltage on a healthy phase during a fault to earth, to the voltage there without the fault (IEC 60071-1:2019, 3.15). It is calculated from the complex impedances Z1 and Z0 of the positive and zero sequence systems, taking the fault resistance into account, for the location of the fault (IEC 60071-2:2023, Annex A). Annex A prints curves, and no formula and no value. ' +
    '<b>Computed, not printed in the standard:</b> every figure here, by circuit theory for a fault of one phase to earth, with the negative sequence impedance taken equal to Z1. The letter a is a turn of 120°. The fault resistance is the one you set: the bench does not look for the resistance that gives the highest factor.</p>';
  return out;
}

/* part 2: the computed factor along X0/X1 for the resistances of part 1. To scale from 0 to 10, then by steps through no path to earth to the negative side */
function efkCurve(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 264 : 284, L = nar ? 38 : 50, R = nar ? 38 : 44, T = 16, B = 46, pw = W - L - R, ph = H - T - B;
  var lin = 0.5, xl = L + pw * lin, far = [20, 50, 100, Infinity, -100, -50, -20], step = pw * (1 - lin) / far.length, y0 = 0.8, y1 = 2.1, i, x, p, hi = '', lo = '', differ = false, k;
  function X(v) { return isFinite(v) && v >= 0 && v <= 10 ? L + v / 10 * pw * lin : xl + (far.indexOf(v) + 1) * step; }
  function Y(v) { return T + (y1 - Math.min(y1, Math.max(y0, v))) / (y1 - y0) * ph; }
  /* the lower of the two healthy phases can fall below the foot of the chart: its line is cut there, not bent along the foot */
  var was = null, low, sx, cut, hiP = [], loP = [];
  function add(v) {
    p = efkAt(v, C.r0, C.r1, C.rf); low = Math.min(p.b, p.c); sx = X(v);
    hiP.push([sx, Y(p.k)]); loP.push([sx, low >= y0 ? Y(low) : null]);
    hi += (hi ? 'L' : 'M') + f1(sx) + ' ' + f1(Y(p.k));
    if (was && (was[1] >= y0) !== (low >= y0)) { cut = was[0] + (sx - was[0]) * (y0 - was[1]) / (low - was[1]); lo += (was[1] >= y0 ? 'L' : 'M') + f1(cut) + ' ' + f1(Y(y0)); }
    if (low >= y0) lo += (was && was[1] >= y0 ? 'L' : (was ? 'L' : 'M')) + f1(sx) + ' ' + f1(Y(low));
    was = [sx, low];
    if (Math.abs(p.b - p.c) > 0.005) differ = true;
  }
  for (i = 0; i <= 100; i++) add(i / 10);
  for (i = 0; i < far.length; i++) add(far[i]);
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The computed earth fault factor against X0 over X1, for the resistances of part 1: to scale from 0 to 10, then by steps through 20, 50, 100, no path to earth, minus 100, minus 50 and minus 20. Lines mark 1.3, 1.4 and the square root of three. Your point: ' +
    (C.none ? 'no path to earth' : 'X0 over X1 = ' + efkXName(C.x0)) + ', factor ' + num(C.k, 2) + '.">';
  for (k = 0.8; k < 2.05; k += 0.2) out += '<path class="bc-grid' + (Math.abs(k - 1) < 1e-6 ? ' strong' : ' minor') + '" d="M' + L + ' ' + f1(Y(k)) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 6) + '" y="' + f1(Y(k) + 4) + '" text-anchor="end">' + k.toFixed(1) + '</text>';
  for (x = 0; x <= 10; x += (nar ? 5 : 2)) out += '<text class="bc-ax" x="' + f1(X(x)) + '" y="' + (T + ph + 16) + '" text-anchor="middle">' + x + '</text>';
  for (i = 0; i < far.length; i++) {
    out += '<path class="bc-grid minor" d="M' + f1(X(far[i])) + ' ' + T + 'V' + (T + ph) + '"/>';
    if ((i === 0 && !nar) || i === 2 || i === 3 || i === 4 || i === 6) out += '<text class="bc-ax" x="' + f1(X(far[i])) + '" y="' + (T + ph + 16) + '" text-anchor="' + (i === far.length - 1 ? 'end' : 'middle') + '">' + (isFinite(far[i]) ? efkXName(far[i]) : '∞') + '</text>';
  }
  out += '<path class="bc-grid strong" d="M' + f1(xl) + ' ' + T + 'V' + (T + ph + 6) + '"/>';
  out += '<path class="tc-thr" d="M' + L + ' ' + f1(Y(1.3)) + 'H' + (L + pw) + 'M' + L + ' ' + f1(Y(1.4)) + 'H' + (L + pw) + '"/><path class="zn-proj" d="M' + L + ' ' + f1(Y(Math.sqrt(3))) + 'H' + (L + pw) + '"/>';
  /* the three lines are named in the right-hand margin, where no curve can run */
  out += '<text class="bc-ax ef-fix" x="' + (L + pw + 10) + '" y="' + f1(Y(1.3) + 4.5) + '">1.3</text><text class="bc-ax ef-fix" x="' + (L + pw + 10) + '" y="' + f1(Y(1.4) + 4.5) + '">1.4</text><text class="bc-ax dim" x="' + (L + pw + 10) + '" y="' + f1(Y(Math.sqrt(3)) + 4.5) + '">√3</text>';
  if (differ) out += '<path class="bc-other" d="' + lo + '"/>';
  out += '<path class="bc-sel" d="' + hi + '"/><rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  x = X(C.x0);
  out += '<path class="zn-proj" d="M' + f1(x) + ' ' + f1(Y(C.k)) + 'V' + (T + ph) + '"/><circle class="bc-dot" cx="' + f1(x) + '" cy="' + f1(Y(C.k)) + '" r="6.5"/>';
  /* the value is written where neither curve runs: above the point, or beside it, or below it; where no place is free, above it, on a plate of its own */
  function yAt(P, at) {
    var j;
    for (j = 1; j < P.length; j++) if (at <= P[j][0] + 1e-9) return P[j - 1][1] === null || P[j][1] === null ? null : P[j - 1][1] + (P[j][1] - P[j - 1][1]) * (at - P[j - 1][0]) / Math.max(1e-9, P[j][0] - P[j - 1][0]);
    return null;
  }
  function free(a, z, top, bot) {
    var at, y;
    if (a < L + 2 || z > L + pw - 2 || top < T + 2 || bot > T + ph - 1) return false;
    for (at = a; at <= z; at += 2) {
      y = yAt(hiP, at); if (y !== null && y > top - 4 && y < bot + 4) return false;
      y = differ ? yAt(loP, at) : null; if (y !== null && y > top - 3 && y < bot + 3) return false;
    }
    return true;
  }
  var py = Y(C.k), tw = nar ? 32 : 36, spots = [['middle', x, py - 12], ['end', x - 3, py - 9], ['start', x + 3, py - 9], ['start', x + 12, py + 4], ['end', x - 12, py + 4], ['start', x + 11, py + 19], ['end', x - 11, py + 19]], spot = null, bx;
  for (i = 0; i < spots.length && !spot; i++) {
    bx = spots[i][0] === 'middle' ? spots[i][1] - tw / 2 : spots[i][0] === 'end' ? spots[i][1] - tw : spots[i][1];
    if (free(bx, bx + tw, spots[i][2] - 11, spots[i][2] + 2)) spot = spots[i];
  }
  if (!spot) spot = ['middle', Math.max(L + 22, Math.min(L + pw - 22, x)), Math.max(T + 14, py - 12)];
  out += '<text class="oh-t on ef-v" x="' + f1(spot[1]) + '" y="' + f1(spot[2]) + '" text-anchor="' + spot[0] + '">' + num(C.k, 2) + '</text>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw * lin / 2) + '" y="' + (H - 8) + '" text-anchor="middle">X0/X1, to scale</text><text class="bc-ax dim" x="' + f1(xl + pw * (1 - lin) / 2) + '" y="' + (H - 8) + '" text-anchor="middle">by steps</text>';
  return out + '</svg>';
}
function efkRunText(r) {
  if (!r) return ['Nowhere', 'the factor is above it for every X0/X1 from 0 to 100'];
  if (r.whole) return ['0 to 100', 'and further: the whole stretch that was computed'];
  return [(r.fine ? num(r.lo, 2) + ' to ' + num(r.hi, 2) : tidy(r.a) + ' to ' + (r.toEnd ? '100' : tidy(r.z))), r.toEnd ? 'and further' : 'on the positive side'];
}
function efkOutB(b) {
  var C = efkCalc(b), a = efkRunText(C.run13), z = efkRunText(C.run14);
  var where = C.none ? 'with no path to earth' : 'at X0/X1 = ' + efkXName(C.x0);
  var out = '<div class="bench-read">' + bigRead('Not above 1.3 for X0/X1 from', a[0], '', a[1] + ' · computed, for the resistances of part 1').replace('class="read-v"', 'class="read-v ts-w"') +
    '<div class="read-side"><span class="read-l">Not above 1.4 for X0/X1 from</span><span class="read-t">' + z[0] + ' <small>' + z[1] + '</small></span>' +
    '<span class="read-l gap">Your point, ' + where + '</span><span class="read-t">' + num(C.k, 2) + ' <small>' + (C.k <= 1.3 + 1e-9 ? 'not above 1.3' : C.k <= 1.4 + 1e-9 ? 'above 1.3, not above 1.4' : 'above 1.4') + '</small></span>' +
    '<span class="read-l gap">With no path to earth</span><span class="read-t">1.73 <small>√3, where the curve goes as X0/X1 grows; at X0/X1 = −20 the factor is ' + num(efkAt(-20, C.r0, C.r1, C.rf).k, 2) + '</small></span></div></div>';
  out += '<div class="bench-chart">' + efkCurve(C) + '</div>' + chartKey([['key-sel', 'The computed factor: the higher of the two healthy phases'], ['key-other', 'The other healthy phase, where the two differ'], ['key-fix', '1.3 and 1.4, the figures of 9.1.2, 9.2.2 and 9.3.2'], ['key-ring', 'Your point']]);
  out += '<p class="chart-note">Annex A, on its own Figure A.1, which is drawn for R1/X1 = Rf = 0: high values of X0/X1, positive and/or negative, are those of resonant earthed or isolated neutral systems; low positive values, those of earthed neutral systems; low negative values are not suitable for practical application, because of resonant conditions. The curve here is computed. It is not copied from that figure.</p>';
  out += '<div class="tbl kv wrap"><table><caption>A replaced definition, shown as replaced</caption><tbody>' + kvRows([
    ['IEC 61869-1:2007, 3.2.7: an effectively earthed neutral, where the earth fault factor does not exceed 1.4. Your point', C.le14 ? 'not above 1.4' : 'above 1.4'],
    ['Its note: approximately when X0/X1 is less than 3 and R0/X1 is less than one. Your point, read for X0/X1 from 0', C.in07 ? 'inside both' : 'outside'],
    ['That edition was replaced by IEC 61869-1:2023. The current glossary, IEC 61869-99:2022, carries no such note', 'replaced']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>Computed:</b> the curve, and the stretches of X0/X1 over which it stays at or below 1.3 and 1.4; their ends are rounded inwards to one decimal. They hold for the resistances of part 1, for a fault of one phase to earth and at the location of the fault. <b>From the standard:</b> 1.3 and 1.4 are the figures that IEC 60071-2:2023 uses for overhead lines (9.1.2) and for cables, GIL and GIB (9.2.2, 9.3.2); part 3 gives the sentences. ' +
    '<b>Why “approximately”:</b> the note does not say that every point of its region stays at 1.4 or below. At X0/X1 = 0 with R0/X1 = 1, on the edge of that region, the calculation finds 1.50.</p>';
  return out;
}

/* part 3: the voltage to earth of a healthy phase before and during the fault, beside the voltage between two phases */
function efkBars(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 12 : 20, pw = W - 2 * x0, rh = 46, top = Math.max(C.Us, C.tov) * 1.02, i, r, y;
  var rows = [['To earth, before the fault', efkKv(C.base) + ' kV', C.base, 'ts-bar', false], ['A healthy phase to earth, during the fault', efkKv(C.tov) + ' kV', C.tov, 'pz-part', true], ['Between two phases, ' + (nar ? 'Us' : 'the highest voltage of the system'), tidy(C.Us) + ' kV', C.Us, 'pz-full', false]];
  if (nar) { rows[0][0] = 'To earth, before'; rows[1][0] = 'Healthy phase, during'; }
  var H = 8 + rows.length * rh;
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Three voltages as bars. A phase to earth before the fault: ' + efkKv(C.base) + ' kilovolts. A healthy phase to earth during the fault: ' + efkKv(C.tov) +
    ' kilovolts. Between two phases: ' + tidy(C.Us) + ' kilovolts.">';
  for (i = 0; i < rows.length; i++) {
    r = rows[i]; y = 4 + i * rh;
    out += '<text class="oh-t ' + (r[4] ? 'on' : 'dim') + '" x="' + x0 + '" y="' + (y + 13) + '">' + r[0] + '</text><text class="oh-t ' + (r[4] ? 'on' : 'dim') + '" x="' + (x0 + pw) + '" y="' + (y + 13) + '" text-anchor="end">' + r[1] + '</text>';
    out += '<rect class="' + r[3] + '" x="' + x0 + '" y="' + (y + 20) + '" width="' + f1(Math.max(2, r[2] / top * pw)) + '" height="16" rx="2"/>';
  }
  return out + '</svg>';
}
function efkOutC(b) {
  var C = efkCalc(b), kT = num(C.kUse, 2);
  var dur = C.t === 'hours' ? ['Several hours', 'without earth-fault clearing; the overvoltage may then have to be defined as the continuous power-frequency voltage (5.3.2.2)'] :
    C.t === 'resonant' ? ['Generally less than 10 s', 'in resonant earthed systems with fault clearing (5.3.2.2)'] : ['Generally less than 1 s', 'in earthed neutral systems (5.3.2.2)'];
  var out = '<div class="bench-read">' + bigRead('A healthy phase to earth, during the fault', efkKv(C.tov), 'kV', kT + ' × ' + tidy(C.Us) + ' kV ÷ √3 · arithmetic') +
    '<div class="read-side"><span class="read-l">To earth, before the fault</span><span class="read-t">' + efkKv(C.base) + ' kV <small>Us ÷ √3</small></span>' +
    '<span class="read-l gap">The factor used</span><span class="read-t">' + kT + ' <small>' + (C.own ? 'a factor you entered' : 'the factor computed in part 1') + '</small></span>' +
    '<span class="read-l gap">For how long: as long as the fault</span><span class="read-t">' + dur[0] + ' <small>' + dur[1] + '</small></span></div></div>';
  out += '<div class="bench-chart">' + efkBars(C) + '</div>';
  if (!C.own) out += '<p class="chart-note">The factor of part 1 holds at the location of the fault, for the impedances set there. In extended resonant earthed networks the factor may be higher at other locations than the fault (Annex A).</p>';
  out += '<div class="tbl kv wrap"><table><caption>The temporary overvoltage, and where the factor is used</caption><tbody>' + kvRows([
    ['Highest voltage of the system, Us, between phases (3.9)', tidy(C.Us) + ' kV'],
    ['A phase to earth before the fault: Us ÷ √3', efkKv(C.base) + ' kV'],
    ['A healthy phase to earth during the fault: k × Us ÷ √3', efkKv(C.tov) + ' kV'],
    ['The same, as a share of the voltage between two phases', num(C.share, 1) + ' %'],
    ['Overhead lines, 9.1.2: the sentence on factors of 1.3 and below', C.le13u ? '1.3 or below' : 'above 1.3'],
    ['Cables, GIL and GIB, 9.2.2 and 9.3.2: 1.4 and below; 1.4 and above', C.le14u && C.ge14u ? 'at 1.4' : C.le14u ? 'below 1.4' : 'above 1.4']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard (IEC 60071-2:2023):</b> an earth fault can raise the voltage to earth of the two other phases; the highest voltage on a sound phase depends on the earth fault factor and on the operating voltage, generally taken as the highest system voltage (5.3.2.2). The overvoltage lasts as long as the fault: generally less than 1 s in earthed neutral systems, generally less than 10 s in resonant earthed systems with fault clearing, several hours without earth-fault clearing. ' +
    'Annex G takes Us = 245 kV and k = 1.5 for its example (not greater than 1.3 is normally expected at that level) and gives 212 kV phase to earth (G.2). 9.1.2: in directly earthed neutral systems with earth fault factors of 1.3 and below, it is usually sufficient to design the insulators of overhead lines for the highest system voltage phase to earth. 9.2.2 and 9.3.2 write 1.4 for cables and for GIL and GIB: for 1.4 and above, consideration of temporary overvoltages could be required. ' +
    '5.3.2.8: the rated voltage of a surge arrester is usually selected from the envelope of the expected temporary overvoltages; episode #24 reads the two voltages of an arrester. <b>Arithmetic:</b> the two voltages and the share. <b>Not said here:</b> that any value is acceptable for a system. The rows show on which side of 1.3 and 1.4 the factor lies, and nothing more.</p>';
  return out;
}
function bEfk(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-efk">' + toolHead(data, b, ctx, 'IEC 60071', page) +
    part(1, 'One phase touches earth: the other two', 'IEC 60071-1:2019, 3.15 · IEC 60071-2:2023, Annex A · computed',
      benchSlider(s, 'ex', 'Zero sequence reactance, ' + sy('X0 ÷ X1')) + benchSlider(s, 'eo', 'Zero sequence resistance, ' + sy('R0 ÷ X1')) +
      '<div><span class="ctl-l">Positive sequence resistance, ' + sy('R1 ÷ X1') + '</span>' + benchPick(s, 'ei', [['0', '0'], ['0.5', '0.5'], ['1', '1'], ['2', '2']], 'n4') + '</div>' +
      benchSlider(s, 'ef', 'Fault resistance, ' + sy('Rf ÷ X1')), 'efk-out-a', efkOutA(s)) +
    part(2, 'The factor along X0/X1', 'computed for the resistances of part 1',
      '<p class="fine">This part has no setting of its own. It draws the factor of part 1 for every X0/X1, with your point on it.</p>', 'efk-out-b', efkOutB(s)) +
    part(3, 'The temporary overvoltage', 'IEC 60071-2:2023, 5.3.2.2 · Annex G · arithmetic',
      benchSlider(s, 'eu', 'Highest voltage of the system, ' + sy('Us')) +
      '<div><span class="ctl-l">The earth fault factor</span>' + benchPick(s, 'es', [['own', 'One I enter'], ['calc', 'That of part 1']], 'n2 txt') + '</div>' +
      benchSlider(s, 'ek', 'The factor I enter, ' + sy('k')) +
      '<div><span class="ctl-l">The neutral, and the clearing of the fault</span>' + benchPick(s, 'et', [['earthed', 'Earthed neutral'], ['resonant', 'Resonant earthed, with fault clearing'], ['hours', 'No earth-fault clearing']], 'n1 txt') + '</div>' +
      benchReset('efk'), 'efk-out-c', efkOutC(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.efk = [['efk-out-a', efkOutA], ['efk-out-b', efkOutB], ['efk-out-c', efkOutC]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.efk = {
  eyebrow: 'IEC 60071-1:2019 · IEC 60071-2:2023 · computed values',
  title: 'One phase touches earth: what do the other two do?',
  text: 'In one system the two healthy phases do not move; in another they rise to the voltage between phases, and can stay there for hours. The number behind it is the earth fault factor. Set the zero sequence and positive sequence impedances and the fault resistance, and watch the phasors; follow the factor along X0/X1; then turn it into a voltage for your system. The standard defines the factor and prints curves for it: every figure on this bench is computed, and marked so.',
  notes: [
    'What was read. IEC 60071-1:2019 (edition 9.0, 8 August 2019; current), in the IEC\'s own sample, which runs to 3.34: the definitions 3.9, 3.11 to 3.15 and 3.17.1. IEC 60071-2:2023 (edition 5.0, 24 May 2023; current), in the full text in one copy: 5.3.2.2, 5.3.2.6.2, 5.3.2.8, 9.1.2, 9.2.2, 9.3.2, Annex A and the examples G.2 and G.4 of Annex G; sentences of Annex A and of 9.1.2 were found again in the editions of 2018 and 1996.',
    'The definitions (IEC 60071-1:2019). Highest voltage of a system, Us: the highest phase-to-phase operating voltage (r.m.s.) under normal operating conditions, at any time and at any point (3.9). Earth fault factor, k: at a given location, for a given system configuration, the ratio of the highest r.m.s. phase-to-earth power-frequency voltage on a healthy phase during a fault to earth affecting one or more phases at any point, to the voltage there without the fault (3.15). Temporary overvoltage: a power-frequency overvoltage of relatively long duration (3.17.1).',
    'The neutral (3.11 to 3.14). Isolated neutral system: the neutral point is not intentionally connected to earth, except for high impedance connections for protection or measurement. Solidly earthed neutral system: the neutral point or points are earthed directly. Impedance earthed system: earthed through impedances to limit earth fault currents. Resonant earthed system: earthed through reactances which approximately compensate the capacitive component of a single-phase-to-earth fault current.',
    'Annex A of IEC 60071-2:2023. The factor is calculated from the complex impedances Z1 and Z0 of the positive and zero sequence systems, taking the fault resistance into account, for the location of the fault. The annex prints curves: Figure A.1 on a base of X0/X1 for R1/X1 = Rf = 0, and Figures A.2 to A.5 as curves of constant k on R0/X1 and X0/X1 for R1 = 0, 0.5 X1, X1 and 2 X1, valid for the fault resistance giving the highest factors. It prints no formula and no value of k. In extended resonant earthed networks the factor may be higher at other locations than the fault.',
    'Computed, not printed in the standard: every factor on this bench. The circuit of a fault of one phase to earth is solved with symmetrical components, the negative sequence impedance taken equal to Z1: the two healthy phasors move by m = (Z0 − Z1) ÷ (Z0 + 2 Z1 + 3 Rf), and the factor is the larger of | a² − m | and | a − m |, where a is a turn of 120°. The figures of the episode come out of it: 1.00 for Z0 = Z1, 1.25 at X0/X1 = 3, 1.52 at 10, 0.92 at 0.5, 1.73 with no path to earth, 1.76 at −100, 1.88 at −20, and 1.35 with 1.19 for X0/X1 = 3 and R0/X1 = 1.',
    '√3 is not a maximum. It is the limit with no path from the neutral to earth at all. With a capacitive zero sequence, a negative X0/X1, and no resistance, the computed factor is higher: 1.76 at −100 and 1.88 at −20. Annex A calls low negative values not suitable for practical application, because of resonant conditions; the slider stops at X0/X1 = −20.',
    'The temporary overvoltage (IEC 60071-2:2023, 5.3.2.2). An earth fault can raise the voltage to earth of the two other phases; the amplitude depends on the neutral earthing and on the fault location; the highest voltage on a sound phase depends on k and on the operating voltage, generally taken as the highest system voltage. Its duration is that of the fault: generally less than 1 s in earthed neutral systems, generally less than 10 s in resonant earthed systems with fault clearing, several hours without earth-fault clearing. Parts of a system with unearthed neutrals in a normally earthed neutral system are an abnormal configuration, dealt with separately.',
    'Where the factor is used (IEC 60071-2:2023). Overhead lines, 9.1.2: in directly earthed neutral systems with earth fault factors of 1.3 and below, it is usually sufficient to design the insulators for the highest system voltage phase to earth. Cables, 9.2.2, and GIL or GIB, 9.3.2: the figure is 1.4, and for 1.4 and above, consideration of temporary overvoltages could be required. Surge arresters, 5.3.2.8: the rated voltage is usually selected from the envelope of the expected temporary overvoltages. Annex G: Us = 245 kV with k = 1.5, taken for the example, gives 212 kV phase to earth (G.2); Us = 24 kV gives 24 kV phase to earth (G.4).',
    'A replaced definition, shown as replaced. IEC 61869-1:2007, 3.2.7, called a neutral effectively earthed when the earth fault factor does not exceed 1.4, with the note that this is approximately the case when X0/X1 is less than 3 and R0/X1 is less than one. That edition was replaced in 2023, and the current glossary (IEC 61869-99:2022) carries no such note. Part 2 shows where a point lies against that note, and why it says approximately.',
    'Choices of the bench, and what is not here. One fault of one phase to earth, at the location of the fault; faults of two phases to earth are not calculated. The fault resistance is the one you set: the bench does not search for the resistance that gives the highest factor, as Figures A.2 to A.5 are drawn. The sliders for X0/X1 and for Us step through values chosen for the bench; the list of voltages was not read in a standard. The start values are X0/X1 = 3 with no resistance, and the example of G.2. Not here: IEC 60099-5 on the choice of an arrester, the IEEE terms, insulation levels. This is not a design or a specification: those are made from the full text of the standards and from the data of the system.'
  ]
};

/* ---------- the bench for episode 22: transformer SFRA, IEC 60076-18:2012 ----------
   Read on 10 December 2026 (the Day 22 fact-check table in the Week 4 document):
   4.1 and note 2: the response is measured across 50 Ω; amplitude = 20 × log10(Vout/Vin) in dB.
   4.3.4: instrument check when in doubt: channels joined, 0 dB ± 0,3 dB; source and reference joined, response open, less than −90 dB.
   4.5 (EN sample, one copy, read three times): lowest frequency at or below 20 Hz; minimum highest frequency 1 MHz for a highest voltage above
   72,5 kV, 2 MHz at or below; at least 2 MHz recommended for all; below 100 Hz intervals not exceeding 10 Hz; above 100 Hz at least 200
   measurements in each decade, evenly spaced on a linear or logarithmic scale.
   5.1.1 (EN sample, one copy): minimum dynamic range of the measuring instrument +10 dB to −90 dB.
   Part 2's divider and all of part 3 are the episode's illustrations from a circuit model, not text or figures of the standard. */

BENCH_NUM.qu = [1, 800, 0.5, 420]; BENCH_NUM.ql = [1, 100, 1, 20]; BENCH_NUM.qh = [0.5, 10, 0.1, 2]; BENCH_NUM.qs = [1, 50, 1, 10]; BENCH_NUM.qn = [20, 1000, 10, 200];
BENCH_NUM.qd = [-110, 20, 0.5, -20]; BENCH_NUM.qz = [0, 100000, 50, 450];
BENCH_NUM.qi = [0.5, 50, 0.5, 5]; BENCH_NUM.qk = [0.05, 5, 0.05, 0.35]; BENCH_NUM.qc = [-50, 100, 1, 20]; BENCH_NUM.qp = [10, 1000, 10, 20];
TOOL_KEYS.fra = ['qu', 'ql', 'qh', 'qs', 'qn', 'qd', 'qz', 'qi', 'qk', 'qc', 'qp'];
BENCH_SHOW.qu = function (b) { return tidy(b.qu) + ' kV'; }; BENCH_SHOW.ql = function (b) { return b.ql + ' Hz'; }; BENCH_SHOW.qh = function (b) { return tidy(b.qh) + ' MHz'; };
BENCH_SHOW.qs = function (b) { return b.qs + ' Hz'; }; BENCH_SHOW.qn = function (b) { return String(b.qn); }; BENCH_SHOW.qd = function (b) { return tidy(b.qd) + ' dB'; };
BENCH_SHOW.qz = function (b) { return fNum(b.qz) + ' Ω'; }; BENCH_SHOW.qi = function (b) { return tidy(b.qi) + ' mH'; }; BENCH_SHOW.qk = function (b) { return tidy(b.qk) + ' nF'; };
BENCH_SHOW.qc = function (b) { return (b.qc > 0 ? '+' : b.qc < 0 ? '−' : '') + Math.abs(b.qc) + ' %'; }; BENCH_SHOW.qp = function (b) { return String(b.qp); };
function fNum(x) { return Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function f4(x) { var d = x >= 100 ? 1 : x >= 10 ? 2 : 3; return String(parseFloat((Math.round(x * Math.pow(10, d) + 1e-6) / Math.pow(10, d)).toFixed(d))); }
function fHz(f) { return f >= 1e6 ? f4(f / 1e6) + ' MHz' : f >= 1e3 ? f4(f / 1e3) + ' kHz' : f4(f) + ' Hz'; }
function fTick(f) { return f >= 1e6 ? fBi(f / 1e6) + ' MHz' : f >= 1e3 ? fBi(f / 1e3) + ' kHz' : fBi(f) + ' Hz'; }
function fDb(x) { return (x < 0 ? '−' : x > 0 ? '+' : '') + Math.abs(x).toFixed(1) + ' dB'; }

/* part 1: the frequency range and points of 4.5 */
function fraSweep(b) {
  var hiMin = b.qu > 72.5 ? 1 : 2, below = b.ql < 100 ? Math.floor((100 - b.ql) / b.qs + 1e-9) + 1 : 1;
  var dec = Math.log10(b.qh * 1e6 / 100), above = Math.ceil(b.qn * dec - 1e-9);
  return {
    hiMin: hiMin, below: below, above: above, total: below + above, decades: dec, ratio: Math.pow(10, 1 / b.qn),
    okLow: b.ql <= 20, okHigh: b.qh >= hiMin, okRec: b.qh >= 2, okStep: b.qs <= 10, okPts: b.qn >= 200
  };
}
/* part 2: decibels, the instrument's range, and the divider of the illustration */
function fraDb(b) {
  var ratio = Math.pow(10, b.qd / 20), div = 50 / (b.qz + 50);
  return { ratio: ratio, inRange: b.qd <= 10 && b.qd >= -90, div: div, divDb: 20 * Math.log10(div) };
}
/* part 3: one resonance of the model: R 200 kΩ, L and C in parallel, in series with 30 Ω, response across 50 Ω */
function fraDbAt(f, L, C) {
  var w = 2 * Math.PI * f, gr = 1 / 200e3, gi = w * C - 1 / (w * L), den = gr * gr + gi * gi;
  var zr = 30 + 50 + gr / den, zi = -gi / den;
  return 20 * Math.log10(50 / Math.sqrt(zr * zr + zi * zi));
}
function fraRes(b) {
  var L = b.qi * 1e-3, C = b.qk * 1e-9, C2 = C * (1 + b.qc / 100);
  var f0 = 1 / (2 * Math.PI * Math.sqrt(L * C)), f1 = 1 / (2 * Math.PI * Math.sqrt(L * C2));
  function sampled(Cx, fc) {           /* the lowest point a sweep of qp points per decade, from 100 Hz, finds near the dip */
    var k0 = Math.floor(b.qp * Math.log10(fc / 3 / 100)), k1 = Math.ceil(b.qp * Math.log10(fc * 3 / 100)), best = null;
    for (var k = Math.max(0, k0); k <= k1; k++) { var f = 100 * Math.pow(10, k / b.qp), v = fraDbAt(f, L, Cx); if (!best || v < best.db) best = { f: f, db: v }; }
    return best;
  }
  return { L: L, C: C, C2: C2, f0: f0, f1: f1, shift: (f1 / f0 - 1) * 100, min0: fraDbAt(f0, L, C), min1: fraDbAt(f1, L, C2), s0: sampled(C, f0), s1: sampled(C2, f1) };
}
function fraCalc(b) { return { sweep: fraSweep(b), db: fraDb(b), res: fraRes(b) }; }

function fraOk(ok, yes, no) { return ok ? yes : '<span class="warn">' + no + '</span>'; }
function fraOutA(b) {
  var r = fraSweep(b);
  var o = '<div class="bench-read">' + bigRead('Measurement points in the sweep', fNum(r.total), '', fNum(r.below) + ' from ' + b.ql + ' Hz to 100 Hz, ' + fNum(r.above) + ' above 100 Hz') +
    '<div class="read-side"><span class="read-l">Highest frequency at least</span><span class="read-t">' + r.hiMin + ' MHz <small>(' + (b.qu > 72.5 ? 'above' : 'at or below') + ' 72.5 kV)</small></span>' +
    '<span class="read-l gap">Each point above 100 Hz</span><span class="read-t">× ' + r.ratio.toFixed(5) + ' <small>(' + fBi((r.ratio - 1) * 100) + ' % higher)</small></span></div></div>';
  o += '<div class="tbl kv"><table><caption>Your sweep against 4.5</caption><tbody>' + kvRows([
    ['Lowest frequency, at or below 20 Hz', fraOk(r.okLow, b.ql + ' Hz: met', b.ql + ' Hz: above 20 Hz')],
    ['Highest frequency, at least ' + r.hiMin + ' MHz', fraOk(r.okHigh, tidy(b.qh) + ' MHz: met', tidy(b.qh) + ' MHz: below ' + r.hiMin + ' MHz')],
    ['At least 2 MHz, recommended for all', r.okRec ? tidy(b.qh) + ' MHz: as recommended' : tidy(b.qh) + ' MHz: below the recommended 2 MHz'],
    ['Below 100 Hz, steps of at most 10 Hz', fraOk(r.okStep, b.qs + ' Hz: met', b.qs + ' Hz: larger than 10 Hz')],
    ['Above 100 Hz, at least 200 points in each decade', fraOk(r.okPts, b.qn + ' per decade: met', b.qn + ' per decade: fewer than 200')],
    ['Decades above 100 Hz', fBi(r.decades)]
  ]) + '</tbody></table></div>';
  return o;
}
function fraOutB(b) {
  var r = fraDb(b), one = r.ratio < 1 ? '1 in ' + fNum(1 / r.ratio) : fBi(r.ratio) + ' times';
  var o = '<div class="bench-read">' + bigRead('Vout ÷ Vin at ' + tidy(b.qd) + ' dB', r.ratio >= 0.001 ? fBi(r.ratio) : r.ratio.toExponential(2).replace('e', ' × 10^').replace('^-', '^−'), '', one) +
    '<div class="read-side"><span class="read-l">Instrument range of 5.1.1</span><span class="read-t">+10 dB to −90 dB</span>' +
    '<span class="read-l gap">This reading</span><span class="read-t">' + (r.inRange ? 'inside it' : '<span class="warn">outside it</span>') + '</span></div></div>';
  o += '<p class="eq"><span>dB = 20 × log<sub>10</sub>(V<sub>out</sub> ÷ V<sub>in</sub>)</span><span>V<sub>out</sub> ÷ V<sub>in</sub> = 10<sup>dB ÷ 20</sup></span></p>';
  o += '<div class="tbl kv"><table><caption>The instrument checks of 4.3.4</caption><tbody>' + kvRows([
    ['Reference and response channels joined', '0 dB ± 0.3 dB <small>(a ratio of 0.966 to 1.035)</small>'],
    ['Source and reference joined, response open', 'less than −90 dB <small>(below 1 in 31,623)</small>']
  ]) + '</tbody></table></div>';
  o += '<div class="tbl kv"><table><caption>The divider: an illustration, not text of the standard</caption><tbody>' + kvRows([
    ['The path between the terminals, drawn as one impedance', fNum(b.qz) + ' Ω'],
    ['In series with the 50 Ω of the response channel', 'V<sub>out</sub> ÷ V<sub>in</sub> = 50 ÷ (' + fNum(b.qz) + ' + 50) = ' + (r.div >= 0.001 ? fBi(r.div) : r.div.toExponential(2))],
    ['In decibels', fDb(r.divDb)]
  ]) + '</tbody></table></div>';
  return o;
}
function fraChart(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 300 : 340, L = nar ? 46 : 58, T = 14, B = 44, R = nar ? 12 : 22, pw = W - L - R, ph = H - T - B;
  var fa = Math.min(r.f0, r.f1) / 4, fb = Math.max(r.f0, r.f1) * 3, la = Math.log10(fa), lb = Math.log10(fb);
  var pts0 = [], pts1 = [], lo = 0, hi = -200, n = 220, i, f, v;
  for (i = 0; i <= n; i++) {
    f = Math.pow(10, la + (lb - la) * i / n);
    v = fraDbAt(f, r.L, r.C); pts0.push([f, v]); lo = Math.min(lo, v); hi = Math.max(hi, v);
    v = fraDbAt(f, r.L, r.C2); pts1.push([f, v]); lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  lo = Math.min(lo, r.min0, r.min1);
  var ya = Math.floor((lo - 4) / 10) * 10, yb = Math.ceil((hi + 2) / 10) * 10;
  function X(f) { return L + (Math.log10(f) - la) / (lb - la) * pw; }
  function Y(d) { return T + (yb - d) / (yb - ya) * ph; }
  var o = '<svg class="bc cp fr' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Frequency response near one resonance of the model, in dB against frequency on a log axis. The resonance is at ' +
    fHz(r.f0) + '; with the capacitance changed it moves to ' + fHz(r.f1) + '.">';
  for (var d = ya; d <= yb; d += 10) o += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(d)) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(d) + 4) + '" text-anchor="end">' + (d < 0 ? '−' + (-d) : d) + '</text>';
  for (var e = Math.ceil(la); e <= Math.floor(lb); e++) for (var m = 1; m <= 9; m++) {
    f = m * Math.pow(10, e); if (f < fa || f > fb) continue;
    o += '<path class="bc-grid' + (m === 1 ? '' : ' minor') + '" d="M' + f1(X(f)) + ' ' + T + 'V' + (T + ph) + '"/>';
    if (m === 1 || (!nar && (m === 2 || m === 5))) o += '<text class="bc-ax" x="' + f1(X(f)) + '" y="' + (T + ph + 17) + '" text-anchor="middle">' + fTick(f).replace(' ', ' ') + '</text>';
  }
  pts0.push([r.f0, r.min0]); pts1.push([r.f1, r.min1]); pts0.sort(function (a, c) { return a[0] - c[0]; }); pts1.sort(function (a, c) { return a[0] - c[0]; });
  function poly(p, cls) { return '<polyline class="' + cls + '" points="' + p.map(function (q) { return f1(X(q[0])) + ',' + f1(Y(q[1])); }).join(' ') + '"/>'; }
  o += poly(pts0, 'fr-base') + poly(pts1, 'fr-moved');
  /* the points a sweep of qp per decade would measure on the baseline */
  var k0 = Math.ceil(b.qp * Math.log10(fa / 100)), k1 = Math.floor(b.qp * Math.log10(fb / 100)), dots = '';
  if (k1 - k0 < 400) for (var k = Math.max(0, k0); k <= k1; k++) { f = 100 * Math.pow(10, k / b.qp); dots += '<circle class="fr-pt" cx="' + f1(X(f)) + '" cy="' + f1(Y(fraDbAt(f, r.L, r.C))) + '" r="' + (b.qp > 100 ? 1.6 : 3) + '"/>'; }
  o += dots + '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  o += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Frequency (log scale)</text><text class="bc-ax dim" x="' + (L + 8) + '" y="' + (T + 16) + '">dB</text>';
  return o + '</svg>';
}
function fraOutC(b) {
  var r = fraRes(b);
  var o = '<div class="bench-read">' + bigRead('The resonance moves to', f4(r.f1 / 1e3), 'kHz', 'from ' + fHz(r.f0) + ': ' + (r.shift < 0 ? fBi(-r.shift) + ' % lower' : fBi(r.shift) + ' % higher')) +
    '<div class="read-side"><span class="read-l">Depth of the dip</span><span class="read-t">' + fDb(r.min0) + '</span>' +
    '<span class="read-l gap">Lowest point found with ' + b.qp + ' per decade</span><span class="read-t">' + fDb(r.s0.db) + ' <small>at ' + fHz(r.s0.f) + '</small></span></div></div>';
  o += '<p class="eq"><span>f = 1 ÷ (2π √(L C))</span><span>C × ' + fBi(1 + b.qc / 100) + ' → f × ' + (1 / Math.sqrt(1 + b.qc / 100)).toFixed(4) + '</span></p>';
  o += '<div class="bench-chart">' + fraChart(b, r) + '</div>' + chartKey([['key-other', 'Baseline'], ['key-sel', 'Capacitance changed ' + BENCH_SHOW.qc(b)], ['key-pts', b.qp + ' points per decade, from 100 Hz']]);
  o += '<div class="tbl kv"><table><caption>The model: an illustration, not a transformer and not a figure of the standard</caption><tbody>' + kvRows([
    ['Resonance of the baseline', fHz(r.f0) + ' <small>(L ' + tidy(b.qi) + ' mH, C ' + tidy(b.qk) + ' nF)</small>'],
    ['After the change', fHz(r.f1) + ' <small>(C ' + fBi(b.qk * (1 + b.qc / 100)) + ' nF)</small>'],
    ['True bottom of the dip, baseline and changed', fDb(r.min0) + ' and ' + fDb(r.min1)],
    ['Lowest measured point, baseline', fDb(r.s0.db) + ' at ' + fHz(r.s0.f) + (r.s0.db - r.min0 > 3 ? ' <span class="warn">the dip looks ' + fBi(r.s0.db - r.min0) + ' dB shallower</span>' : '')],
    ['Lowest measured point, changed', fDb(r.s1.db) + ' at ' + fHz(r.s1.f)]
  ]) + '</tbody></table></div>';
  return o;
}
function bFra(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-fra">' + toolHead(data, b, ctx, 'IEC 60076-18', page) +
    part(1, 'The frequency range and the points', '4.5',
      benchSlider(s, 'qu', 'Highest voltage of the transformer') + benchSlider(s, 'ql', 'Lowest frequency') + benchSlider(s, 'qh', 'Highest frequency') +
      benchSlider(s, 'qs', 'Step below 100 Hz') + benchSlider(s, 'qn', 'Points in each decade above 100 Hz'), 'fra-out-a', fraOutA(s)) +
    part(2, 'Decibels and the instrument', '4.1, 4.3.4, 5.1.1',
      benchSlider(s, 'qd', 'A reading') + benchSlider(s, 'qz', 'Impedance between the terminals (illustration)'), 'fra-out-b', fraOutB(s)) +
    part(3, 'Why a moved winding shows', 'an illustration, not text of the standard',
      benchSlider(s, 'qi', 'Inductance L') + benchSlider(s, 'qk', 'Capacitance C') + benchSlider(s, 'qc', 'Change of that capacitance') +
      benchSlider(s, 'qp', 'Points in each decade') + benchReset('fra'), 'fra-out-c', fraOutC(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.fra = [['fra-out-a', fraOutA], ['fra-out-b', fraOutB], ['fra-out-c', fraOutC]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.fra = {
  eyebrow: 'IEC 60076-18:2012 · 4.1 · 4.3.4 · 4.5 · 5.1.1',
  title: 'The SFRA curve: points, decibels and a moved resonance',
  text: 'Plan a sweep and check it against the frequency range and points of 4.5. Turn decibels into a voltage ratio and see the instrument\'s range. Then, on a circuit model, change one capacitance and watch its resonance move, and see how many points it takes to find the bottom of a dip.',
  notes: [
    'IEC 60076-18:2012, 4.1: a low voltage signal is applied to one terminal with respect to the tank; the voltage there is the reference, Vin; the response, Vout, is measured at a second terminal across 50 Ω. Note 2: the amplitude in dB is 20 × log10(Vout/Vin).',
    '4.5: the lowest frequency is at or below 20 Hz; the highest is at least 1 MHz for a highest voltage above 72.5 kV and 2 MHz at or below it, and at least 2 MHz is recommended for all. Below 100 Hz the intervals do not exceed 10 Hz; above 100 Hz there are at least 200 measurements in each decade, evenly spaced on a linear or logarithmic scale. 4.5 and 5.1.1 were read in the sample text of the identical EN 60076-18:2012, one copy.',
    '4.3.4: when the instrument is in doubt, it is checked with the channels joined (0 dB ± 0.3 dB) and with the source and reference joined and the response open (less than −90 dB), or by the manufacturer\'s procedure. 5.1.1: the minimum dynamic range of the instrument is +10 dB to −90 dB.',
    'The number of points counts every step from the lowest frequency to 100 Hz and a log-spaced sweep above it. The standard allows linear spacing too; this is one way to meet it, not the only one.',
    'Part 2\'s divider and all of part 3 are illustrations from the episode\'s circuit model, not a transformer and not text or figures of the standard: one resonance (L and C in parallel with 200 kΩ, in series with 30 Ω, response across 50 Ω). Its start values give the episode\'s numbers: 120.3 kHz, moving 8.7 % lower to 109.8 kHz when the capacitance rises 20 %; a dip of −72.0 dB that 20 points per decade find only as −58.2 dB.',
    'The interpretation of a result is not part of the normative text (clause 1); informative Annex B gives guidance. This bench states no pass or fail for any curve.'
  ]
};

/* ---------- the bench for episode 28: the grading margin between two inverse-time relays ----------
   Read on 19 December 2026 (the fact-check table of the project doc day-28-grading-margin.md):
   IEC 60255-151:2009: 3.2 limit curves of the maximum and minimum operate time; 3.6 operate time; 3.9 overshoot time; 4.4.1.3,
   equation (1), t(G) = TMS × [k / ((G/GS)^α − 1) + c] with the constants of Table A.1 (confirmed for episode 16); 5.2 and Table 1: the
   manufacturer declares an assigned error, multiplied by 2.5 from 2 to 5 × GS, by 1.5 from 5 to 10 × GS and by 1 from 10 × GS to GD;
   5.4.2 the manufacturer shall declare the overshoot time; 6.5.3 its test. The minimum value of GD is 20 × GS (episode 16).
   IEC 60050-441: 441-17-36 opening time, 441-17-38 arcing time, 441-17-39 break-time.
   IEEE Std 242-1986 (superseded), as reprinted in TM 5-811-14: usually 0.3 to 0.4 s; 0.08 s + 0.10 s + 0.22 s; taken at the largest
   current both relays can see together or at the downstream instantaneous setting, the lower of the two. Shown as history.
   Not from a standard, and said so on the page: the sum itself (the upstream relay at its earliest after the downstream relay at its
   latest, the break time, the overshoot time and an allowance), the allowance, and every value of the example. "Grading margin" is the
   usual working name; IEC 60255-151 does not define it. Where two ranges of Table 1 meet, the bench takes the larger multiplier. */

BENCH_NUM.hi = [400, 20000, 100, 4800];
BENCH_NUM.hs = [100, 2000, 10, 400]; BENCH_NUM.ht = [0.05, 1.5, 0.01, 0.1]; BENCH_PICK.hc = CURVE_IDS; BENCH_START.hc = 'A';
BENCH_NUM.hu = [100, 3000, 10, 600]; BENCH_NUM.hv = [0.05, 1.5, 0.01, 0.15]; BENCH_PICK.hd = CURVE_IDS; BENCH_START.hd = 'A';
BENCH_NUM.he = [1, 10, 0.5, 5]; BENCH_NUM.hb = [20, 200, 5, 60]; BENCH_NUM.ho = [0, 150, 5, 30]; BENCH_NUM.ha = [0, 300, 5, 50];
TOOL_KEYS.grade = ['hi', 'hs', 'ht', 'hc', 'hu', 'hv', 'hd', 'he', 'hb', 'ho', 'ha'];
BENCH_SHOW.hi = function (b) { return gradeA(b.hi) + ' A'; };
BENCH_SHOW.hs = function (b) { return gradeA(b.hs) + ' A'; }; BENCH_SHOW.hu = function (b) { return gradeA(b.hu) + ' A'; };
BENCH_SHOW.ht = function (b) { return num(b.ht, 2); }; BENCH_SHOW.hv = function (b) { return num(b.hv, 2); };
BENCH_SHOW.he = function (b) { return tidy(b.he) + ' %'; };
BENCH_SHOW.hb = function (b) { return tidy(b.hb) + ' ms'; }; BENCH_SHOW.ho = function (b) { return tidy(b.ho) + ' ms'; }; BENCH_SHOW.ha = function (b) { return tidy(b.ha) + ' ms'; };
/* seconds as milliseconds with one decimal (288.5), seconds with three decimals (0.275), a multiple of the setting (12, 13.3) */
function gradeMs(t) { return (Math.abs(t) * 1000).toFixed(1); }
function gradeS(t) { return (t < 0 ? '−' : '') + Math.abs(t).toFixed(3); }
function gradeX(m) { return String(parseFloat(m.toFixed(1))); }
/* amperes as the episode writes them (4800 A): digits are grouped only from 10,000 up */
function gradeA(a) { a = Math.round(a); return a >= 10000 ? fNum(a) : String(a); }
function gradeAmp(a) { return a >= 1000 ? tidy(a / 1000) + ' kA' : gradeA(a) + ' A'; }
/* Table 1: the multiplier on the assigned error; where two ranges meet, the larger one */
function gradeMult(m) { return m <= 5 + 1e-9 ? 2.5 : m <= 10 + 1e-9 ? 1.5 : 1; }
/* one relay at one current: the multiple of its setting, the theoretical operate time, and the time for TMS = 1 */
function gradeRelay(id, gs, tms, cur) {
  var m = cur / gs, ok = m >= 2 - 1e-9 && m <= 20 + 1e-9;
  return { m: m, ok: ok, low: m < 2 - 1e-9, t: ok ? opTime(id, m, tms) : NaN, unit: ok ? opTime(id, m, 1) : NaN, mult: gradeMult(m), id: id, gs: gs, tms: tms };
}
/* the sum at one current: R1 (nearest the fault) at its latest, the break time, the overshoot time of R2 and the allowance; R2 at its earliest */
function gradeAt(b, cur) {
  var r1 = gradeRelay(b.hc, +b.hs, +b.ht, cur), r2 = gradeRelay(b.hd, +b.hu, +b.hv, cur), e = b.he / 100, e2 = e * r2.mult;
  var late = r1.t * e * r1.mult, clear = r1.t + late + b.hb / 1000, need = clear + (+b.ho + +b.ha) / 1000, t2min = need / (1 - e2), early = r2.t * e2;
  return {
    cur: cur, r1: r1, r2: r2, ok: r1.ok && r2.ok, e: e, e2: e2, late: late, latest: r1.t + late, clear: clear, need: need, t2min: t2min, tmsMin: t2min / r2.unit,
    tmsShow: Math.ceil(t2min / r2.unit * 1000 - 1e-9) / 1000, early: early, earliest: r2.t - early, margin: r2.t - r1.t, reserve: r2.t - early - need,
    parts: late + (+b.hb + +b.ho + +b.ha) / 1000 + early
  };
}
/* the currents at which both relays are inside 2 × GS to 20 × GS, and the smallest reserve from the lowest of them up to the fault current.
   The steps of Table 1 are looked at exactly: the current at which a relay reaches 5 or 10 times its setting, and the current just above it. */
function gradeRange(b) {
  var lo = Math.max(2 * b.hs, 2 * b.hu), hi = Math.min(20 * b.hs, 20 * b.hu), top = Math.min(+b.hi, hi), cs = [], pts = [], min = null, i, n = 160;
  if (top > lo) {
    for (i = 0; i <= n; i++) cs.push(i === n ? top : lo * Math.pow(top / lo, i / n));
    [5 * b.hs, 10 * b.hs, 5 * b.hu, 10 * b.hu].forEach(function (c) { if (c > lo && c < top) cs.push(c, c * 1.000001); });
    cs.sort(function (x, y) { return x - y; });
    cs.forEach(function (c) {
      var g = gradeAt(b, c);
      pts.push([c, g.reserve]);
      if (min === null || g.reserve < min[1] - 1e-12) min = [c, g.reserve];
    });
  }
  return { lo: lo, hi: hi, top: top, pts: pts, min: min, some: top > lo, atTop: !!min && min[0] === top };
}
function gradeCalc(b) { var g = gradeAt(b, +b.hi); g.range = gradeRange(b); return g; }
function gradeWarn(t) { return '<span class="warn">' + t + '</span>'; }
function gradeWhy(r, name) { return name + ' sees ' + gradeX(r.m) + ' × its setting: ' + (r.low ? 'below 2 × GS' : 'above 20 × GS') + ', outside what this bench covers'; }
/* the nearest 1, 2 or 5 below and above a value, for the ends of a logarithmic axis */
function grade125(v, up) {
  var e = Math.floor(Math.log(v) / Math.LN10 + 1e-9), list = [1, 2, 5, 10], i, x;
  if (up) { for (i = 0; i < 4; i++) { x = list[i] * Math.pow(10, e); if (x >= v * 0.999) return x; } return 10 * Math.pow(10, e); }
  for (i = 3; i >= 0; i--) { x = list[i] * Math.pow(10, e); if (x <= v * 1.001) return x; }
  return Math.pow(10, e);
}
function gradeTick(v) { return v >= 1 ? fNum(v) : String(parseFloat(v.toPrecision(1))); }

/* part 1: the two curves on logarithmic axes, each over 2 to 20 times its relay's setting, and the gap at the fault current */
function gradeCurves(b, g) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 320 : 340, L = nar ? 50 : 62, R = nar ? 12 : 18, T = 16, Bm = 46, pw = W - L - R, ph = H - T - Bm;
  var lg = function (x) { return Math.log(x) / Math.LN10; }, ca = Math.min(2 * b.hs, 2 * b.hu), cb = Math.max(20 * b.hs, 20 * b.hu), xa = lg(ca), xb = lg(cb);
  var ends = [opTime(b.hc, 2, b.ht), opTime(b.hc, 20, b.ht), opTime(b.hd, 2, b.hv), opTime(b.hd, 20, b.hv)];
  var ta = grade125(Math.min.apply(null, ends), false), tb = grade125(Math.max.apply(null, ends), true), ya = lg(ta), yb = lg(tb);
  function X(c) { return L + (lg(c) - xa) / (xb - xa) * pw; }
  function Y(t) { var d = Math.max(ya, Math.min(yb, lg(Math.max(t, 1e-9)))); return T + (yb - d) / (yb - ya) * ph; }
  function pts(id, gs, tms) { var p = [], i, c; for (i = 0; i <= 48; i++) { c = 2 * gs * Math.pow(10, i / 48); p.push(f1(X(c)) + ',' + f1(Y(opTime(id, c / gs, tms)))); } return p.join(' '); }
  var out = '<svg class="bc cp gd' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Operate time against current on logarithmic axes for the two relays, each from 2 to 20 times its setting.' +
    (g.ok ? ' At ' + gradeA(g.cur) + ' A, R1 operates in ' + gradeS(g.r1.t) + ' s and R2 in ' + gradeS(g.r2.t) + ' s.' : '') + '">';
  var e, v, many = yb - ya > 2.2;
  for (e = Math.floor(ya) - 1; e <= Math.ceil(yb); e++) {
    [1, 2, 5].forEach(function (k) {
      v = k * Math.pow(10, e);
      if (v < ta * 0.999 || v > tb * 1.001) return;
      out += '<path class="bc-grid' + (k === 1 ? '' : ' minor') + '" d="M' + L + ' ' + f1(Y(v)) + 'H' + (L + pw) + '"/>' +
        (k === 1 || !many ? '<text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(v) + 4) + '" text-anchor="end">' + gradeTick(v) + ' s</text>' : '');
    });
  }
  for (e = Math.floor(xa); e <= Math.ceil(xb); e++) {
    [1, 2, 5].forEach(function (k) {
      v = k * Math.pow(10, e);
      if (v < ca * 0.999 || v > cb * 1.001) return;
      out += '<path class="bc-grid' + (k === 1 ? '' : ' minor') + '" d="M' + f1(X(v)) + ' ' + T + 'V' + (T + ph) + '"/>' +
        (k === 1 || !nar ? '<text class="bc-ax" x="' + f1(X(v)) + '" y="' + (T + ph + 17) + '" text-anchor="middle">' + gradeAmp(v) + '</text>' : '');
    });
  }
  out += '<polyline class="gd-c1" points="' + pts(b.hc, b.hs, b.ht) + '"/><polyline class="bc-sel" points="' + pts(b.hd, b.hu, b.hv) + '"/>';
  if (g.cur >= ca && g.cur <= cb) {
    var x = X(g.cur);
    out += '<path class="bc-mark" d="M' + f1(x) + ' ' + T + 'V' + (T + ph) + '"/>';
    if (g.ok) {
      var y1 = Y(g.r1.t), y2 = Y(g.r2.t), up = Math.min(y1, y2), dn = Math.max(y1, y2), right = x < L + pw - (nar ? 72 : 88);
      out += '<path class="gd-gap" d="M' + f1(x) + ' ' + f1(y1) + 'V' + f1(y2) + '"/><circle class="gd-d1" cx="' + f1(x) + '" cy="' + f1(y1) + '" r="6"/><circle class="bc-dot" cx="' + f1(x) + '" cy="' + f1(y2) + '" r="6"/>';
      /* the figure: up and to the right of the upper dot, where the curves fall away; with no room there, to the left of a tall gap or under the lower dot */
      out += '<text class="gd-t" x="' + f1(right ? x + 10 : x - 10) + '" y="' + f1(right ? Math.max(up - 12, T + 16) : dn - up >= 64 ? (up + dn) / 2 + 5 : Math.min(dn + 24, T + ph - 8)) + '" text-anchor="' + (right ? 'start' : 'end') + '">' + gradeS(g.margin) + ' s</text>';
    }
  }
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Current (logarithmic scale)</text>';
  return out + '</svg>';
}
function gradeOutA(b) {
  var g = gradeAt(b, +b.hi), r1 = g.r1, r2 = g.r2, q1 = CURVES[b.hc], q2 = CURVES[b.hd], cur = gradeA(g.cur);
  var head = !g.ok ? bigRead('Gap between the two operate times', '–', '', gradeWarn(!r1.ok ? gradeWhy(r1, 'R1') : gradeWhy(r2, 'R2')))
    : bigRead('Gap between the two operate times', g.margin > 0 ? gradeS(g.margin) : gradeWarn(gradeS(g.margin)), 's',
      g.margin > 0 ? 'R2 ' + gradeS(r2.t) + ' s − R1 ' + gradeS(r1.t) + ' s, at ' + cur + ' A' : gradeWarn('at ' + cur + ' A, R2 does not wait for R1'));
  function side(r) { return r.ok ? gradeS(r.t) + ' s <small>at ' + gradeX(r.m) + ' × its setting</small>' : '– <small>at ' + gradeX(r.m) + ' × its setting</small>'; }
  var out = '<div class="bench-read">' + head + '<div class="read-side"><span class="read-l">R1, nearest the fault</span><span class="read-t">' + side(r1) + '</span>' +
    '<span class="read-l gap">R2, upstream</span><span class="read-t">' + side(r2) + '</span></div></div>';
  out += '<div class="bench-chart">' + gradeCurves(b, g) + '</div>' + chartKey([['key-lim', 'R1, nearest the fault'], ['key-sel', 'R2, upstream'], ['key-unr', 'The gap at the fault current']]);
  out += '<p class="chart-note">Each curve is equation (1), drawn over 2 to 20 times its own relay\'s setting: R1 from ' + gradeAmp(2 * b.hs) + ' to ' + gradeAmp(20 * b.hs) + ', R2 from ' + gradeAmp(2 * b.hu) + ' to ' + gradeAmp(20 * b.hu) + '.</p>';
  function row(name, r) {
    return [name + ' at ' + gradeX(r.m) + ' × ' + sy('G<sub>S</sub>'), r.ok ? num(r.tms, 2) + ' × ' + r.unit.toFixed(4) + ' s = ' + gradeS(r.t) + ' s' : gradeWarn(r.low ? 'below 2 × GS' : 'above 20 × GS')];
  }
  function consts(id, q) { return ['Curve ' + id + ' <small>(Table A.1)</small>', 'k = ' + q.k + ' · c = ' + q.c + ' · α = ' + q.a]; }
  out += '<div class="tbl kv wrap"><table><caption>IEC 60255-151:2009, equation (1) and Table A.1</caption><tbody>' +
    '<tr><th scope="row" colspan="2" class="kv-eq">Equation (1): ' + sy('t(G) = TMS × [k ÷ ((G/G<sub>S</sub>)<sup>α</sup> − 1) + c]') + '</th></tr>' +
    kvRows([consts(b.hc, q1)].concat(b.hc === b.hd ? [] : [consts(b.hd, q2)], [row('R1', r1), row('R2', r2)])) + '</tbody></table></div>';
  return out;
}

/* part 2: the sum on a time line, one row for each part, and R2 at its earliest under it */
function gradeSum(b, g) {
  var nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 8 : 16, wMax = W - 2 * x0, rowH = 40, top0 = 4, H = top0 + 6 * rowH + 30;
  var end = Math.max(g.r2.t, g.need) * 1.04, ok = g.reserve >= 0;
  function X(t) { return x0 + t / end * wMax; }
  var over = g.clear + b.ho / 1000;
  var rows = [
    ['R1 operates', 0, g.r1.t, 'gs-r1', gradeMs(g.r1.t) + ' ms'],
    [nar ? 'R1 late' : 'R1 late: its error', g.r1.t, g.latest, 'gs-err', '+ ' + gradeMs(g.late) + ' ms'],
    ['Break time', g.latest, g.clear, 'gs-brk', '+ ' + tidy(b.hb) + ' ms'],
    [nar ? 'Overshoot' : 'Overshoot time of R2', g.clear, over, 'gs-ov', '+ ' + tidy(b.ho) + ' ms'],
    ['Allowance', over, g.need, 'gs-al', '+ ' + tidy(b.ha) + ' ms = ' + gradeMs(g.need) + ' ms'],
    [nar ? 'R2, earliest' : 'R2 at its earliest', 0, Math.min(g.earliest, g.need), 'gs-r2', gradeMs(g.earliest) + ' ms']
  ];
  var out = '<svg class="bc cp gd' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The sum on a time line. R1 operates at ' + gradeMs(g.r1.t) + ' ms, at its latest ' + gradeMs(g.latest) +
    ' ms. The current is out by ' + gradeMs(g.clear) + ' ms. With the overshoot time and the allowance: ' + gradeMs(g.need) + ' ms. R2 at its earliest operates at ' + gradeMs(g.earliest) + ' ms.">';
  var yb = top0 + 6 * rowH, step = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter(function (s) { return end * 1000 / s <= (nar ? 5 : 8); })[0] || 50000, t;
  for (t = 0; t <= end * 1000; t += step) {
    out += '<path class="bc-grid" d="M' + f1(X(t / 1000)) + ' ' + top0 + 'V' + yb + '"/><text class="bc-ax dim" x="' + f1(X(t / 1000)) + '" y="' + (yb + 17) + '" text-anchor="' + (t === 0 ? 'start' : 'middle') + '">' + t + (t === 0 ? ' ms' : '') + '</text>';
  }
  out += '<path class="gs-need" d="M' + f1(X(g.need)) + ' ' + (top0 + 4 * rowH + 19) + 'V' + (top0 + 5 * rowH + 1) + 'M' + f1(X(g.need)) + ' ' + (top0 + 5 * rowH + 18) + 'V' + (yb + 2) + '"/>';
  rows.forEach(function (r, i) {
    var y = top0 + i * rowH, xa = X(r[1]), xb = X(r[2]);
    out += '<text class="gs-n" x="' + x0 + '" y="' + (y + 14) + '">' + r[0] + '</text><text class="gs-v' + (i === 5 ? (ok ? ' on' : ' bad') : '') + '" x="' + (x0 + wMax) + '" y="' + (y + 14) + '" text-anchor="end">' + r[4] + '</text>';
    if (i === 5) out += '<rect class="gs-early" x="' + f1(X(g.earliest)) + '" y="' + (y + 20) + '" width="' + f1(Math.max(X(g.r2.t) - X(g.earliest), 1)) + '" height="13"/>';
    out += '<rect class="' + r[3] + '" x="' + f1(xa) + '" y="' + (y + 20) + '" width="' + f1(Math.max(xb - xa, 1.5)) + '" height="13"/>';
    if (i === 5) {
      out += ok ? '<rect class="gs-res" x="' + f1(X(g.need)) + '" y="' + (y + 20) + '" width="' + f1(Math.max(X(g.earliest) - X(g.need), 1.5)) + '" height="13"/>'
        : '<rect class="gs-short" x="' + f1(X(g.earliest)) + '" y="' + (y + 24) + '" width="' + f1(Math.max(X(g.need) - X(g.earliest), 1.5)) + '" height="5"/>';
    }
  });
  return out + '</svg>';
}
function gradeOutB(b) {
  var g = gradeAt(b, +b.hi);
  if (!g.ok) return '<p class="fine">' + gradeWarn('The sum needs a current at which both relays are between 2 and 20 times their settings. Change the fault current or a setting in part 1.') + '</p>';
  var ok = g.reserve >= 0, r1 = g.r1, r2 = g.r2, pc = tidy(b.he), need = gradeMs(g.need);
  var out = '<div class="bench-read">' + (ok ? bigRead('In reserve', gradeMs(g.reserve), 'ms', 'R2 at its earliest, ' + gradeMs(g.earliest) + ' ms, comes after the ' + need + ' ms of the sum')
    : bigRead('Short by', gradeWarn(gradeMs(g.reserve)), 'ms', gradeWarn('R2 at its earliest, ' + gradeMs(g.earliest) + ' ms, comes before the ' + need + ' ms of the sum'))) +
    '<div class="read-side"><span class="read-l">Smallest ' + sy('TMS') + ' of R2 for this sum</span><span class="read-t' + (ok ? '' : ' warn') + '">' + g.tmsShow.toFixed(3) + ' <small>set: ' + num(b.hv, 2) + '</small></span>' +
    '<span class="read-l gap">The five parts</span><span class="read-t">' + gradeMs(g.parts) + ' ms <small>in a gap of ' + gradeS(g.margin) + ' s</small></span></div></div>';
  out += '<div class="bench-chart">' + gradeSum(b, g) + '</div>' + chartKey(ok ? [['key-gsres', 'Reserve'], ['key-band', 'R2 early: its error']] : [['key-gsshort', 'Short by this much'], ['key-band', 'R2 early: its error']]);
  out += '<p class="chart-note">The dashed line is the end of the sum: R2 must not operate before it. The last bar runs on, pale, to R2\'s theoretical time.</p>';
  var over = gradeMs(g.clear + b.ho / 1000), e2pc = tidy(b.he * r2.mult), gs = sy('G<sub>S</sub>');
  out += '<div class="tbl kv wrap"><table><caption>The sum, part by part: arithmetic on the values set here</caption><tbody>' + kvRows([
    ['R1 operates (3.6)', gradeMs(r1.t) + ' ms'],
    ['+ ' + gradeMs(g.late) + ' ms: R1 late, ' + pc + ' % × ' + r1.mult + ' <small>(Table 1 at ' + gradeX(r1.m) + ' × ' + gs + ')</small>', gradeMs(g.latest) + ' ms'],
    ['+ ' + tidy(b.hb) + ' ms: break time of the breaker', gradeMs(g.clear) + ' ms'],
    ['+ ' + tidy(b.ho) + ' ms: overshoot time of R2 (3.9)', over + ' ms'],
    ['+ ' + tidy(b.ha) + ' ms: allowance', need + ' ms'],
    ['÷ ' + parseFloat((1 - g.e2).toFixed(4)) + ': R2 may be ' + e2pc + ' % early, ' + pc + ' % × ' + r2.mult + ' <small>(Table 1 at ' + gradeX(r2.m) + ' × ' + gs + ')</small>', gradeMs(g.t2min) + ' ms'],
    ['Smallest ' + sy('TMS') + ' of R2 <small>(' + gradeMs(g.t2min) + ' ms ÷ ' + r2.unit.toFixed(4) + ' s = ' + g.tmsMin.toFixed(4) + ')</small>', g.tmsShow.toFixed(3)],
    ['R2 with ' + sy('TMS') + ' ' + num(b.hv, 2), gradeMs(r2.t) + ' ms'],
    ['R2 at its earliest: − ' + e2pc + ' %', gradeMs(g.earliest) + ' ms'],
    [(ok ? 'In reserve: ' : 'Short: ') + gradeMs(g.earliest) + ' − ' + need, ok ? gradeMs(g.reserve) + ' ms' : gradeWarn('−' + gradeMs(g.reserve) + ' ms')]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>Where each part comes from:</b> the operate time and its limits are IEC 60255-151 (3.6, 3.2, and 5.2 with Table 1). The overshoot time is the figure the manufacturer shall declare (3.9, 5.4.2). The break time is the opening time plus the arcing time of the breaker (IEV 441-17-36, -38, -39). The allowance is a figure you choose. ' +
    '<b>The sum itself is arithmetic</b>, not a requirement of a standard, and “grading margin” is the usual working name: IEC 60255-151 does not define it. ' +
    '<b>For history:</b> the 1986 IEEE Buff Book text lists 0.08 s breaker opening time + 0.10 s relay overtravel + 0.22 s safety factor = 0.40 s, and says the interval is usually 0.3 to 0.4 s. That edition is superseded.</p>';
  return out;
}

/* part 3: the reserve of part 2 at every current from where both relays have reached 2 × GS up to the fault current */
function gradeLine(b, g, rg) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 270 : 280, L = nar ? 54 : 66, R = nar ? 14 : 20, T = 16, Bm = 44, pw = W - L - R, ph = H - T - Bm;
  var lg = function (x) { return Math.log(x) / Math.LN10; }, xa = lg(rg.lo), xb = lg(rg.top), lo = 0, hi = 0;
  rg.pts.forEach(function (p) { lo = Math.min(lo, p[1] * 1000); hi = Math.max(hi, p[1] * 1000); });
  var span = Math.max(hi - lo, 1), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].filter(function (s) { return span / s <= 5; })[0] || 100000;
  var ya = Math.floor(lo / step + 1e-9) * step, yb = Math.ceil(hi / step - 1e-9) * step;
  if (yb === ya) yb = ya + step;
  function X(c) { return L + (lg(c) - xa) / (xb - xa) * pw; }
  function Y(ms) { return T + (yb - ms) / (yb - ya) * ph; }
  var out = '<svg class="bc cp gd' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The reserve against current, from ' + gradeA(rg.lo) + ' A up to ' + gradeA(rg.top) + ' A. The smallest reserve is ' +
    (rg.min[1] < 0 ? 'minus ' : '') + gradeMs(rg.min[1]) + ' ms at ' + gradeA(rg.min[0]) + ' A.">';
  var v, e, m, n = 0;
  if (ya < 0) out += '<rect class="gl-neg" x="' + L + '" y="' + f1(Y(0)) + '" width="' + pw + '" height="' + f1(Y(ya) - Y(0)) + '"/>';
  for (v = ya; v <= yb + 1e-9; v += step) out += '<path class="bc-grid' + (v === 0 ? ' strong' : '') + '" d="M' + L + ' ' + f1(Y(v)) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(v) + 4) + '" text-anchor="end">' + (v < 0 ? '−' + (-v) : v) + '</text>';
  var ticks = [[1, 1.5, 2, 3, 4, 5, 6, 8], [1, 2, 5], [1]].map(function (set) {
    var list = [];
    for (e = Math.floor(xa); e <= Math.ceil(xb); e++) set.forEach(function (k) { m = k * Math.pow(10, e); if (m >= rg.lo * 0.999 && m <= rg.top * 1.001) list.push(m); });
    return list;
  }).filter(function (list) { return list.length <= (nar ? 5 : 8); })[0] || [];
  ticks.forEach(function (m) {
    n++;
    out += '<path class="bc-grid minor" d="M' + f1(X(m)) + ' ' + T + 'V' + (T + ph) + '"/><text class="bc-ax" x="' + f1(X(m)) + '" y="' + (T + ph + 17) + '" text-anchor="' + (X(m) < L + 22 ? 'start' : X(m) > L + pw - 22 ? 'end' : 'middle') + '">' + gradeAmp(m) + '</text>';
  });
  if (!n) out += '<text class="bc-ax" x="' + L + '" y="' + (T + ph + 17) + '">' + gradeAmp(rg.lo) + '</text><text class="bc-ax" x="' + (L + pw) + '" y="' + (T + ph + 17) + '" text-anchor="end">' + gradeAmp(rg.top) + '</text>';
  out += '<polyline class="bc-sel" points="' + rg.pts.map(function (p) { return f1(X(p[0])) + ',' + f1(Y(p[1] * 1000)); }).join(' ') + '"/>';
  if (!rg.atTop) out += '<circle class="gl-min" cx="' + f1(X(rg.min[0])) + '" cy="' + f1(Y(rg.min[1] * 1000)) + '" r="6"/>';
  out += '<circle class="bc-dot" cx="' + f1(X(rg.top)) + '" cy="' + f1(Y(rg.pts[rg.pts.length - 1][1] * 1000)) + '" r="6"/>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Current (logarithmic scale)</text><text class="bc-ax dim" x="' + (L + pw - 10) + '" y="' + (Y(rg.pts[rg.pts.length - 1][1] * 1000) < T + ph / 2 ? T + ph - 10 : T + 18) + '" text-anchor="end">Reserve, ms</text>';
  return out + '</svg>';
}
function gradeSigned(t) { return (t < 0 ? '−' : '+') + gradeMs(t) + ' ms'; }
function gradeOutC(b) {
  var g = gradeAt(b, +b.hi), rg = gradeRange(b);
  if (!rg.some) return '<p class="fine">' + gradeWarn('There is no current here at which both relays are between 2 and 20 times their settings and which is not above the fault current of part 1.') + '</p>';
  var half = gradeAt(b, b.hi / 2), min = rg.min, neg = min[1] < 0, cut = rg.top < +b.hi;
  function at(x) { return x.ok ? (x.reserve < 0 ? gradeWarn(gradeSigned(x.reserve)) : gradeSigned(x.reserve)) : '–'; }
  var out = '<div class="bench-read">' + bigRead('Smallest reserve up to ' + gradeA(rg.top) + ' ' + sy('A'), neg ? gradeWarn('−' + gradeMs(min[1])) : gradeMs(min[1]), 'ms',
    (neg ? gradeWarn('at ' + gradeA(min[0]) + ' A the sum is not covered') : 'at ' + gradeA(min[0]) + ' A') + ' · looked for from ' + gradeA(rg.lo) + ' A') +
    '<div class="read-side"><span class="read-l">At the fault current, ' + gradeA(g.cur) + ' ' + sy('A') + '</span><span class="read-t">' + at(g) + '</span>' +
    '<span class="read-l gap">At half of it, ' + gradeA(b.hi / 2) + ' ' + sy('A') + '</span><span class="read-t">' + at(half) + '</span></div></div>';
  out += '<div class="bench-chart">' + gradeLine(b, g, rg) + '</div>' + chartKey([['key-sel', 'Reserve of part 2 at each current']].concat(rg.atTop ? [['key-ring', 'At ' + gradeA(rg.top) + ' A: the smallest']] : [['key-ring', 'At ' + gradeA(rg.top) + ' A'], ['key-you', 'The smallest']]));
  out += '<p class="chart-note">Arithmetic on equation (1) and Table 1. The line steps where a relay passes 5 or 10 times its setting: there the multiplier of Table 1 changes.</p>';
  out += '<p class="fine"><b>Where the margin is checked:</b> the 1986 IEEE text takes the interval where both relays carry the same current: at the largest short-circuit current both can see together, or at the instantaneous setting of the downstream relay if that is lower. That edition is superseded, and the sentence is here as history. ' +
    '<b>What the bench does:</b> it repeats the sum of part 2 from ' + gradeA(rg.lo) + ' A, where both relays have reached 2 times their settings, up to ' + gradeA(rg.top) + ' A, ' +
    (cut ? 'where a relay reaches 20 times its setting.' : 'the fault current of part 1.') + '</p>';
  return out;
}
function bGrade(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults(), ids = CURVE_IDS.map(function (id) { return [id, id]; });
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  function relay(legend, gs, tms, curve) {
    return '<fieldset class="grp"><legend>' + legend + '</legend>' + benchSlider(s, gs, 'Setting, ' + sy('G<sub>S</sub>')) + benchSlider(s, tms, 'Time multiplier, ' + sy('TMS')) +
      '<div><span class="ctl-l">Curve of Table A.1</span>' + benchPick(s, curve, ids, 'gd-seg') + '</div></fieldset>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-grade">' + toolHead(data, b, ctx, 'IEC 60255-151', page) +
    part(1, 'Two relays, one fault', 'IEC 60255-151:2009, equation (1)',
      '<fieldset class="grp"><legend>The fault</legend>' + benchSlider(s, 'hi', 'Largest current through both relays') + '</fieldset>' +
      relay('R1, nearest the fault', 'hs', 'ht', 'hc') + relay('R2, upstream', 'hu', 'hv', 'hd'), 'grade-out-a', gradeOutA(s)) +
    part(2, 'What the gap must cover', '3.2, 3.9, 5.2 with Table 1 · the sum is arithmetic',
      benchSlider(s, 'he', 'Assigned error of both relays') + benchSlider(s, 'hb', 'Break time of the breaker') +
      benchSlider(s, 'ho', 'Overshoot time of R2') + benchSlider(s, 'ha', 'Allowance'), 'grade-out-b', gradeOutB(s)) +
    part(3, 'Below the largest current', 'arithmetic on equation (1) and Table 1',
      '<p class="ctl-h">No settings of its own: this part takes the relays of part 1 and the sum of part 2, and repeats the sum at every current up to the fault current.</p>' +
      benchReset('grade'), 'grade-out-c', gradeOutC(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.grade = [['grade-out-a', gradeOutA], ['grade-out-b', gradeOutB], ['grade-out-c', gradeOutC]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.grade = {
  eyebrow: 'IEC 60255-151:2009 · 3.6 · 3.9 · 5.2, Table 1 · IEC 60050-441',
  title: 'The grading margin, part by part',
  text: 'Two inverse-time relays in series see the same fault. Set both relays and the fault current, then build the wait of the upstream relay part by part: the errors of the two relays, the break time, the overshoot time and an allowance. The start values are the episode\'s example, and every one of them is assumed.',
  notes: [
    'IEC 60255-151:2009, edition 1.0, the current edition. The operate time runs from the change of the characteristic quantity, with the relay in reset, to the instant the relay operates (3.6). The dependent time characteristic is t(G) = TMS × [k ÷ ((G/GS)^α − 1) + c], equation (1), with the constants of Table A.1 for curves A to F.',
    '3.2 and 5.2: limit curves on either side of the theoretical curve give the maximum and the minimum operate time. The manufacturer declares an assigned error, as a percentage of the theoretical time, and Table 1 multiplies it by 2.5 from 2 to 5 times the setting, by 1.5 from 5 to 10 times, and by 1 from 10 times the setting to GD. Where two ranges meet, the bench takes the larger multiplier. It covers 2 to 20 times each setting: the minimum value of GD is 20 × GS.',
    '3.9 and 5.4.2: the overshoot time is the operate time minus the longest application of the current that still causes no operation, and the manufacturer shall declare it. The test of 6.5.3 finds it: at 5 × GS the injection is shortened in steps of 5 ms until five successive injections cause no operation.',
    'IEC 60050-441: the opening time runs from the start of the opening operation until the arcing contacts have parted in every pole (441-17-36). The arcing time runs from the first arc until the arc is finally out in every pole (441-17-38). The break time is the first followed by the second (441-17-39): the fault current flows until its end.',
    'The sum is arithmetic, not a requirement of a standard: the upstream relay at its earliest has to come after the downstream relay at its latest, the break time, the overshoot time of the upstream relay and an allowance. “Grading margin” is the usual working name. IEC 60255-151 does not define it, and IEEE texts say coordination time interval.',
    'The start values are the episode\'s example, every one assumed: R1 400 A and TMS 0.10, R2 600 A and TMS 0.15, both on curve A with an assigned error of 5 %, break time 60 ms, overshoot time 30 ms, allowance 50 ms, 4800 A through both. R1 operates in 0.275 s, at its latest 288.5 ms. The current is out by 348.5 ms. With the overshoot time and the allowance: 428.5 ms. R2 needs TMS ≥ 0.141. With 0.15 it operates in 0.495 s, at its earliest 457.4 ms, with 28.9 ms in reserve. At 2400 A the reserve is 101 ms.',
    'For history: the 1986 edition of IEEE Std 242 (the Buff Book) says the interval between inverse-time overcurrent relays is usually 0.3 to 0.4 s, and lists 0.08 s breaker opening time, 0.10 s relay overtravel and a safety factor of 0.22 s. That edition is superseded by IEEE Std 242-2001, which IEEE lists as inactive-reserved since 25 March 2021. With 100 ms in place of the 30 ms of overshoot time, as in the episode, the example needs TMS ≥ 0.164.',
    'Not here: the tables of IEEE Std 242-2001, the text of IEEE Std C37.230-2020, manufacturers\' margin formulas, breaker times from IEC 62271-100, fuses, instantaneous elements, earth-fault relays and directional schemes. This is not a setting procedure: a setting study works from the full text of the standards and from the declared data of the relays and breakers.'
  ]
};

/* ---------- the bench for episode 29: the micro-ohm test (the resistance of the main circuit) ----------
   Read on 20 December 2026 (the fact-check table of the project doc day-29-micro-ohm-test.md), IEC 62271-1:2017 with Amendment 1:2021:
   8.1 c) the measurement of the resistance of the main circuit is a routine test; 8.4 the DC voltage drop or the resistance of each pole,
   under conditions as similar as possible to the measurement before the continuous current test, with a test current in the range of
   7.4.4, not above 1.2 × Ru; for assemblies the expected resistance may have to be calculated from the relevant type tests.
   7.4.4.1 the procedure: nearest accessible points, the average of three measurements with one no-load open-and-close cycle of each
   switching device between them, DC; rated continuous current of 50 A or less: that current, −20 % to 0 %; above 50 A: any convenient
   value from 50 A (included) up to the rated continuous current; after a test: the identical procedure, both measurements at ambient
   temperature and no more than 10 K apart, the increase being the difference between the two averages.
   7.4.4.2 not above 100 % for each phase after making and breaking tests; 7.4.4.3 not above 20 % for each phase after other tests, and
   above it a continuous current test (7.5); both are default values by their notes. 7.5.5 Ru is measured before the continuous current
   test at ambient air temperature by 7.4.4. 11.3.7 and 11.5.3 d) the manufacturer's documents for site tests and maintenance limits.
   IEC 60050-441: 441-15-02 and 441-13-02, main circuit. IEC 62271-1:2007, 6.4.1 note (replaced in 2017): shown as history.
   Not from a standard, and said so on the page: every start value, the voltage I × R, the percentages and the heat I² × R. */

/* round values for the two current sliders; the rule of 7.4.4.1 itself works for any value */
var OHM_IR = [10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300];
var OHM_IT = [5, 8, 10, 13, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 300, 400, 500, 600, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300];
BENCH_NUM.ji = [0, OHM_IR.length - 1, 1, OHM_IR.indexOf(2000)]; BENCH_NUM.jt = [0, OHM_IT.length - 1, 1, OHM_IT.indexOf(100)];
BENCH_NUM.ja = [5, 200, 0.1, 39.6]; BENCH_NUM.jb = [5, 200, 0.1, 40.3]; BENCH_NUM.jc = [5, 200, 0.1, 40.1];
BENCH_NUM.jp = [5, 260, 0.1, 41.5]; BENCH_NUM.jq = [5, 260, 0.1, 42.3]; BENCH_NUM.jr = [5, 260, 0.1, 44];
BENCH_NUM.je = [5, 200, 0.1, 40]; BENCH_NUM.jf = [5, 500, 0.1, 46]; BENCH_NUM.jd = [0, 30, 1, 4];
BENCH_PICK.jk = ['other', 'mb']; BENCH_START.jk = 'other';
TOOL_KEYS.ohm = ['ji', 'jt', 'ja', 'jb', 'jc', 'jp', 'jq', 'jr', 'je', 'jf', 'jk', 'jd'];
function ohmIr(b) { return OHM_IR[Math.max(0, Math.min(OHM_IR.length - 1, Math.round(b.ji)))]; }
function ohmIt(b) { return OHM_IT[Math.max(0, Math.min(OHM_IT.length - 1, Math.round(b.jt)))]; }
/* micro-ohms with one decimal as they are read (40.0), an average with two (40.00), a percentage with one, rounded half up */
function ohmR(r) { return (Math.round(r * 10 + 1e-7) / 10).toFixed(1); }
function ohmR2(r) { return (Math.round(r * 100 + 1e-7) / 100).toFixed(2); }
function ohmPct(p) { return (Math.round(Math.abs(p) * 10 + 1e-7) / 10).toFixed(1); }
function ohmA(a) { return a >= 10000 ? fNum(a) : String(parseFloat(a.toFixed(1))); }
function ohmVolt(v) { return v >= 1 ? v.toFixed(2) + ' V' : v >= 1e-4 ? (v * 1000).toFixed(2) + ' mV' : (v * 1e6).toFixed(1) + ' µV'; }
BENCH_SHOW.ji = function (b) { return ohmA(ohmIr(b)) + ' A'; }; BENCH_SHOW.jt = function (b) { return ohmA(ohmIt(b)) + ' A'; };
['ja', 'jb', 'jc', 'jp', 'jq', 'jr', 'je', 'jf'].forEach(function (k) { BENCH_SHOW[k] = function (b) { return ohmR(+b[k]) + ' µΩ'; }; });
BENCH_SHOW.jd = function (b) { return tidy(b.jd) + ' K'; };

function ohmCalc(b) {
  var Ir = ohmIr(b), It = ohmIt(b), small = Ir <= 50, lo = small ? Math.round(Ir * 0.8 * 1e6) / 1e6 : 50, hi = Ir;
  var why = It < lo - 1e-9 ? 'low' : It > hi + 1e-9 ? 'high' : '';
  var ru = Math.round((+b.ja + +b.jb + +b.jc) / 3 * 1e6) / 1e6, limit = Math.round(ru * 1.2 * 1e6) / 1e6;
  var poles = [['A', +b.jp], ['B', +b.jq], ['C', +b.jr]].map(function (p) { return { name: p[0], r: p[1], pct: p[1] / ru * 100, ok: p[1] <= limit + 1e-9 }; });
  var before = +b.je, after = +b.jf, inc = (after - before) / before * 100, mb = b.jk === 'mb', crit = mb ? 100 : 20;
  return {
    Ir: Ir, It: It, small: small, lo: lo, hi: hi, inside: !why, why: why, ru: ru, limit: limit, poles: poles,
    within: poles.filter(function (p) { return p.ok; }).length, top: poles.reduce(function (m, p) { return p.r > m.r ? p : m; }, poles[0]),
    volt: It * ru * 1e-6, voltLo: lo * ru * 1e-6, voltHi: hi * ru * 1e-6, heatRu: Ir * Ir * ru * 1e-6, heatLim: Ir * Ir * limit * 1e-6,
    before: before, after: after, diff: after - before, inc: inc, mb: mb, crit: crit, incOk: inc <= crit + 1e-9, dT: +b.jd, dTok: +b.jd <= 10
  };
}
function ohmWarn(t) { return '<span class="warn">' + t + '</span>'; }

/* part 1: the range of the test current on a logarithmic axis, 1 A to 10 kA, and the chosen current on it */
function ohmRange(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = 150, x0 = nar ? 14 : 24, pw = W - 2 * x0;
  function X(a) { return x0 + Math.log(a) / Math.LN10 / 4 * pw; }
  var xa = X(C.lo), xb = X(C.hi), xt = X(C.It), cw = nar ? 7.7 : 8.6, la = ohmA(C.lo) + ' A', lb = ohmA(C.hi) + ' A', e;
  var out = '<svg class="bc cp oh' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The test current on a logarithmic axis from 1 A to 10 kA. Allowed: ' + ohmA(C.lo) + ' A to ' + ohmA(C.hi) +
    ' A. Chosen: ' + ohmA(C.It) + ' A, ' + (C.inside ? 'inside' : 'outside') + ' the range.">';
  for (e = 0; e <= 4; e++) {
    out += '<path class="bc-grid" d="M' + f1(X(Math.pow(10, e))) + ' 56V104"/><text class="bc-ax" x="' + f1(X(Math.pow(10, e))) + '" y="124" text-anchor="' + (e === 0 ? 'start' : e === 4 ? 'end' : 'middle') + '">' +
      ['1 A', '10 A', '100 A', '1 kA', '10 kA'][e] + '</text>';
  }
  out += '<path class="bc-frame" d="M' + x0 + ' 104H' + (x0 + pw) + '"/>';
  out += '<rect class="oh-band" x="' + f1(xa) + '" y="62" width="' + f1(Math.max(xb - xa, 2)) + '" height="34"/><path class="oh-edge" d="M' + f1(xa) + ' 56V102M' + f1(xb) + ' 56V102"/>';
  /* the two ends of the range are written outside the band where there is room, so that they stay clear of each other */
  var outA = xa - 6 - la.length * cw >= x0, outB = xb + 6 + lb.length * cw <= x0 + pw;
  out += '<text class="oh-t" x="' + f1(outA ? xa - 6 : xa + 6) + '" y="50" text-anchor="' + (outA ? 'end' : 'start') + '">' + la + '</text>' +
    '<text class="oh-t" x="' + f1(outB ? xb + 6 : xb - 6) + '" y="50" text-anchor="' + (outB ? 'start' : 'end') + '">' + lb + '</text>';
  out += '<path class="' + (C.inside ? 'oh-mark' : 'oh-mark out') + '" d="M' + f1(xt) + ' 56V104"/><circle class="' + (C.inside ? 'bc-dot' : 'oh-dot-out') + '" cx="' + f1(xt) + '" cy="79" r="7"/>';
  out += '<text class="oh-t' + (C.inside ? ' on' : ' bad') + '" x="' + f1(Math.max(x0 + 2, Math.min(x0 + pw - 2, xt))) + '" y="22" text-anchor="' + (xt < x0 + 70 ? 'start' : xt > x0 + pw - 70 ? 'end' : 'middle') + '">test: ' + ohmA(C.It) + ' A</text>';
  out += '<text class="bc-ax dim" x="' + f1(W / 2) + '" y="' + (H - 4) + '" text-anchor="middle">Direct current (logarithmic scale)</text>';
  return out + '</svg>';
}
function ohmOutA(b) {
  var C = ohmCalc(b), range = ohmA(C.lo) + ' to ' + ohmA(C.hi), it = ohmA(C.It) + ' A';
  var verdict = C.inside ? 'inside the range' : C.why === 'low' ? ohmWarn('below ' + ohmA(C.lo) + ' A: outside the range') : ohmWarn('above the rated continuous current: outside the range');
  var out = '<div class="bench-read">' + bigRead('Test current of 7.4.4.1, ' + sy('DC'), range, 'A', C.small ? 'the rated continuous current itself, −20 % to 0 %' : 'any convenient value from 50 A up to the rated continuous current') +
    '<div class="read-side"><span class="read-l">Chosen test current</span><span class="read-t">' + it + ' <small>' + verdict + '</small></span>' +
    '<span class="read-l gap">Voltage across the pole</span><span class="read-t">' + ohmVolt(C.volt) + ' <small>at ' + ohmR2(C.ru) + ' µΩ, arithmetic</small></span></div></div>';
  out += '<div class="bench-chart">' + ohmRange(C) + '</div>' + chartKey([['key-band', 'Allowed by 7.4.4.1'], [C.inside ? 'key-ring' : 'key-you', 'The chosen test current']]);
  out += '<div class="tbl kv wrap"><table><caption>IEC 62271-1:2017, 7.4.4.1: the test current</caption><tbody>' + kvRows([
    ['Rated continuous current of 50 A or less', 'that current, −20 % to 0 %'],
    ['Above 50 A', 'any convenient value from 50 A up to it'],
    ['Here: ' + ohmA(C.Ir) + ' A', range + ' A'],
    ['Chosen: ' + it, verdict],
    ['Voltage: ' + ohmA(C.It) + ' A × ' + ohmR2(C.ru) + ' µΩ <small>(arithmetic, with the R<sub>u</sub> of part 2)</small>', ohmVolt(C.volt)],
    ['At ' + ohmA(C.lo) + ' A, and at ' + ohmA(C.hi) + ' A', ohmVolt(C.voltLo) + '<br>' + ohmVolt(C.voltHi)]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> the measurement is made with direct current, and the two cases of the test current are those of 7.4.4.1. <b>Arithmetic:</b> the voltage I × R. The sliders step through round values; the rule itself holds for any value.</p>';
  return out;
}

/* part 2: the three poles of the routine test as bars against Ru and 1.2 × Ru */
function ohmBars(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 8 : 16, wMax = W - 2 * x0, rowH = 40, top0 = 26, H = top0 + 3 * rowH + 28;
  var end = Math.max(C.limit / 0.8, C.top.r * 1.05);
  function X(r) { return x0 + r / end * wMax; }
  var out = '<svg class="bc cp oh' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The three poles against the reference of ' + ohmR2(C.ru) + ' micro-ohms and the limit of ' + ohmR2(C.limit) +
    ' micro-ohms. ' + C.poles.map(function (p) { return 'Pole ' + p.name + ': ' + ohmR(p.r) + ' micro-ohms, ' + (p.ok ? 'within' : 'above') + ' the limit.'; }).join(' ') + '">';
  var yb = top0 + 3 * rowH, step = [1, 2, 5, 10, 20, 50, 100, 200, 500].filter(function (s) { return end / s <= (nar ? 5 : 8); })[0] || 1000, t;
  for (t = 0; t <= end; t += step) {
    out += '<path class="bc-grid" d="M' + f1(X(t)) + ' ' + top0 + 'V' + yb + '"/><text class="bc-ax dim" x="' + f1(X(t)) + '" y="' + (yb + 17) + '" text-anchor="' + (t === 0 ? 'start' : 'middle') + '">' + t + (t === 0 ? ' µΩ' : '') + '</text>';
  }
  var xr = f1(X(C.ru)), xl = f1(X(C.limit)), dr = 'M' + xr + ' 18V' + top0, dl = 'M' + xl + ' 18V' + top0;
  C.poles.forEach(function (p, i) {
    var y = top0 + i * rowH;
    /* the figures stand beside the pole's name, and the two lines cross the bars only, so that no line runs through a figure */
    out += '<text class="gs-n" x="' + x0 + '" y="' + (y + 16) + '">Pole ' + p.name + ' · <tspan class="gs-v' + (p.ok ? ' on' : ' bad') + '">' + ohmR(p.r) + ' µΩ · ' + ohmPct(p.pct) + ' %</tspan></text>';
    out += '<rect class="' + (p.ok ? 'ob-in' : 'ob-out') + '" x="' + x0 + '" y="' + (y + 22) + '" width="' + f1(Math.max(X(p.r) - x0, 1.5)) + '" height="13"/>';
    dr += 'M' + xr + ' ' + (y + 19) + 'V' + (y + 38); dl += 'M' + xl + ' ' + (y + 19) + 'V' + (y + 38);
  });
  out += '<path class="oh-ru" d="' + dr + '"/><path class="oh-lim" d="' + dl + '"/>';
  out += '<text class="oh-t dim" x="' + f1(X(C.ru) - 5) + '" y="14" text-anchor="end">Ru</text><text class="oh-t dim" x="' + f1(X(C.limit) + 5) + '" y="14">1.2 × Ru</text>';
  return out + '</svg>';
}
function ohmOutB(b) {
  var C = ohmCalc(b), all = C.within === 3;
  var out = '<div class="bench-read">' + bigRead('Routine limit, 1.2 × ' + sy('R<sub>u</sub>'), ohmR2(C.limit), 'µΩ', sy('R<sub>u</sub>') + ' = ' + ohmR2(C.ru) + ' µΩ, the average of the three reference readings') +
    '<div class="read-side"><span class="read-l">Poles not above the limit</span><span class="read-t">' + (all ? '3 of 3' : ohmWarn(C.within + ' of 3')) + '</span>' +
    '<span class="read-l gap">Highest pole</span><span class="read-t">' + (C.top.ok ? ohmR(C.top.r) + ' µΩ' : ohmWarn(ohmR(C.top.r) + ' µΩ')) + ' <small>' + ohmPct(C.top.pct) + ' % of ' + sy('R<sub>u</sub>') + '</small></span></div></div>';
  out += '<div class="bench-chart">' + ohmBars(C) + '</div>' + chartKey([['key-fix', 'Ru, the reference'], ['key-lim', '1.2 × Ru, the limit of 8.4']]);
  var ru = sy('R<sub>u</sub>');
  out += '<div class="tbl kv wrap"><table><caption>IEC 62271-1:2017, 7.5.5 and 8.4</caption><tbody>' + kvRows([
    [ru + ': the average of ' + ohmR(+b.ja) + ', ' + ohmR(+b.jb) + ' and ' + ohmR(+b.jc) + ' µΩ <small>(7.4.4.1, 7.5.5)</small>', ohmR2(C.ru) + ' µΩ'],
    ['Limit of the routine test: 1.2 × ' + ru + ' <small>(8.4)</small>', ohmR2(C.limit) + ' µΩ']
  ].concat(C.poles.map(function (p) {
    return ['Pole ' + p.name + ': ' + ohmR(p.r) + ' µΩ, ' + ohmPct(p.pct) + ' % of ' + ru, p.ok ? '≤ 1.2 × ' + ru : ohmWarn('> 1.2 × ' + ru)];
  }), [['Heat in one pole at ' + ohmA(C.Ir) + ' A, I² × R <small>(arithmetic)</small>: at ' + ru + ', and at the limit', fBi(C.heatRu) + ' W<br>' + fBi(C.heatLim) + ' W']])) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> ' + sy('R<sub>u</sub>') + ' is measured on the type-tested unit before its continuous current test, at ambient air temperature, by the procedure of 7.4.4: the average of three measurements (7.5.5). ' +
    'In the routine test the DC voltage drop or the resistance of each pole is measured under conditions as similar as possible, with a test current in the range of 7.4.4, and is not above 1.2 × ' + sy('R<sub>u</sub>') + ' (8.4). ' +
    'The limit is a ratio, not a fixed number of µΩ. For assemblies, the expected resistance may have to be calculated from the relevant type tests. <b>Arithmetic:</b> the percentages and the heat I² × R at the rated continuous current of part 1.</p>';
  return out;
}

/* part 3: the increase after a type test on a percentage axis, with the two default criteria */
function ohmRise(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = 128, x0 = nar ? 14 : 24, pw = W - 2 * x0, inc = Math.max(C.inc, 0), end = Math.max(120, inc * 1.12);
  var step = [20, 50, 100, 200, 500, 1000, 2000, 5000].filter(function (s) { return end / s <= (nar ? 4 : 8); })[0] || 10000, t;
  function X(p) { return x0 + p / end * pw; }
  var out = '<svg class="bc cp oh' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The increase of ' + (C.inc < 0 ? 'minus ' : '') + ohmPct(C.inc) + ' per cent against the criterion of ' + C.crit + ' per cent.">';
  for (t = 0; t <= end; t += step) {
    out += '<path class="bc-grid" d="M' + f1(X(t)) + ' 40V84"/><text class="bc-ax" x="' + f1(X(t)) + '" y="102" text-anchor="' + (t === 0 ? 'start' : X(t) > x0 + pw - 24 ? 'end' : 'middle') + '">' + t + ' %</text>';
  }
  out += '<path class="bc-frame" d="M' + x0 + ' 84H' + (x0 + pw) + '"/>';
  out += '<rect class="' + (C.incOk ? 'ob-in' : 'ob-out') + '" x="' + x0 + '" y="52" width="' + f1(Math.max(X(inc) - x0, 2)) + '" height="22"/>';
  [[20, !C.mb], [100, C.mb]].forEach(function (m) {
    if (m[0] > end) return;
    out += '<path class="' + (m[1] ? 'oh-lim' : 'oh-lim off') + '" d="M' + f1(X(m[0])) + ' 30V84"/><text class="oh-t' + (m[1] ? '' : ' dim') + '" x="' + f1(X(m[0])) + '" y="22" text-anchor="middle">' + m[0] + ' %</text>';
  });
  out += '<text class="bc-ax dim" x="' + f1(W / 2) + '" y="' + (H - 4) + '" text-anchor="middle">Increase of the resistance</text>';
  return out + '</svg>';
}
function ohmOutC(b) {
  var C = ohmCalc(b), sign = C.inc < -1e-9 ? '−' : '+', inc = sign + ohmPct(C.inc), kind = C.mb ? 'making and breaking tests' : 'other tests', clause = C.mb ? '7.4.4.2' : '7.4.4.3';
  var verdict = C.incOk ? 'not above the ' + C.crit + ' % of ' + clause : C.mb ? ohmWarn('above 100 %: the criterion of 7.4.4.2 is not met') : ohmWarn('above 20 %: a continuous current test follows (7.4.4.3)');
  var out = '<div class="bench-read">' + bigRead('Increase after the test', C.incOk ? inc : ohmWarn(inc), '%', ohmR(C.after) + ' µΩ after, ' + ohmR(C.before) + ' µΩ before · ' + verdict) +
    '<div class="read-side"><span class="read-l">Criterion for ' + kind + '</span><span class="read-t">' + C.crit + ' % <small>' + clause + ', a default value</small></span>' +
    '<span class="read-l gap">The two measurements</span><span class="read-t">' + (C.dTok ? tidy(C.dT) + ' K apart' : ohmWarn(tidy(C.dT) + ' K apart')) + ' <small>' + (C.dTok ? 'not more than 10 K' : ohmWarn('more than the 10 K of 7.4.4.1')) + '</small></span></div></div>';
  out += '<div class="bench-chart">' + ohmRise(C) + '</div>' + chartKey([['key-lim', 'The criterion that applies here'], ['key-other', 'The other criterion']]);
  out += '<div class="tbl kv wrap"><table><caption>IEC 62271-1:2017, 7.4.4.1 to 7.4.4.3</caption><tbody>' + kvRows([
    ['The increase: ' + ohmR(C.after) + ' − ' + ohmR(C.before) + ' = ' + (C.diff < -1e-9 ? '−' : '') + ohmR(Math.abs(C.diff)) + ' µΩ <small>(the difference of the two averages)</small>', inc + ' %'],
    ['After making and breaking tests, for each phase <small>(7.4.4.2)</small>', 'up to 100 %'],
    ['After other tests, for each phase <small>(7.4.4.3)</small>', 'up to 20 %'],
    ['Here: ' + kind + ', ' + inc + ' %', C.incOk ? 'not above ' + C.crit + ' %' : ohmWarn('above ' + C.crit + ' %')],
    ['The two measurements: ' + tidy(C.dT) + ' K apart <small>(7.4.4.1: no more than 10 K)</small>', C.dTok ? 'within 10 K' : ohmWarn('over 10 K')]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> after the test the measurement is repeated by the identical procedure, both measurements at ambient temperature and no more than 10 K apart; conditioning of the contacts is acceptable, as the manufacturer recommends (no-load operation cycles, or the rated continuous current for some time). ' +
    'Above 20 % after other tests, a continuous current test is applied to determine whether the test object can carry its rated continuous current. ' +
    '<b>Both figures are default values:</b> by their notes, a product standard can give its own method or criterion where the default does not suit a design. The criterion is applied to each phase on its own.</p>';
  return out;
}
function bOhm(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  function group(legend, inner) { return '<fieldset class="grp"><legend>' + legend + '</legend>' + inner + '</fieldset>'; }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-ohm">' + toolHead(data, b, ctx, 'IEC 62271-1', page) +
    part(1, 'With what current?', 'IEC 62271-1:2017, 7.4.4.1',
      benchSlider(s, 'ji', 'Rated continuous current, ' + sy('I<sub>r</sub>')) + benchSlider(s, 'jt', 'Test current, ' + sy('DC')), 'ohm-out-a', ohmOutA(s)) +
    part(2, 'Compared with what: the reference and the limit', '7.5.5 and 8.4',
      group('The reference: three readings on the type-tested unit', benchSlider(s, 'ja', 'First reading') + benchSlider(s, 'jb', 'Second reading') + benchSlider(s, 'jc', 'Third reading')) +
      group('The routine test: each pole', benchSlider(s, 'jp', 'Pole A') + benchSlider(s, 'jq', 'Pole B') + benchSlider(s, 'jr', 'Pole C')), 'ohm-out-b', ohmOutB(s)) +
    part(3, 'After a type test', '7.4.4.1 to 7.4.4.3',
      benchSlider(s, 'je', 'Before the test, the average') + benchSlider(s, 'jf', 'After the test, the average') +
      '<div><span class="ctl-l">Kind of test</span>' + benchPick(s, 'jk', [['other', 'Other tests'], ['mb', 'Making and breaking']], 'n2 txt') + '</div>' +
      benchSlider(s, 'jd', 'Ambient temperature: how far apart') + benchReset('ohm'), 'ohm-out-c', ohmOutC(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.ohm = [['ohm-out-a', ohmOutA], ['ohm-out-b', ohmOutB], ['ohm-out-c', ohmOutC]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.ohm = {
  eyebrow: 'IEC 62271-1:2017+AMD1:2021 · 7.4.4 · 7.5.5 · 8.4',
  title: 'The micro-ohm test: the current and the limit',
  text: 'A closed pole is measured with direct current. Set a rated continuous current and a test current to see the range of 7.4.4.1, give three reference readings and three poles for the limit of the routine test, and check an increase after a type test. The start values are the episode\'s example, and every one of them is assumed.',
  notes: [
    'IEC 62271-1:2017 with Amendment 1:2021 (consolidated edition 2.1), the current text. The measurement of the resistance of the main circuit is one of the routine tests (8.1 c). “Micro-ohm test” and “contact resistance test” are working names.',
    'The main circuit of a switching device is all its conducting parts in the circuit it is designed to close or open (IEV 441-15-02). The main circuit of an assembly is all its conducting parts in a circuit meant to transmit electrical energy (IEV 441-13-02).',
    '7.4.4.1, the procedure: measured with DC at the nearest accessible points on either side of the contacts or connections checked. The value is the average of three measurements, with one no-load open-and-close cycle of each switching device, and one remove-and-replace cycle of a removable part, between them. Test current: for a rated continuous current of 50 A or less, that current with a tolerance of −20 % to 0 %; above 50 A, any convenient value from 50 A up to the rated continuous current. In some designs only several contacts or connections in series, or the complete pole, can be measured.',
    '7.5.5 and 8.4: the reference Ru is measured before the continuous current test, with the test object at ambient air temperature, by that procedure. It serves to compare the type-tested unit with all the other units of the same type. In the routine test the DC voltage drop or the resistance of each pole is measured under conditions as similar as possible, with a test current in the range of 7.4.4, and is not above 1.2 × Ru. For assemblies, the expected resistance may have to be calculated from the relevant type tests.',
    '7.4.4.2 and 7.4.4.3, after type tests: the measurement is repeated by the identical procedure, both at ambient temperature and no more than 10 K apart, and the increase is the difference between the two averages. Not above 100 % for each phase after making and breaking tests. Not above 20 % for each phase after other tests; above that, a continuous current test is applied to determine whether the test object can carry its rated continuous current. Both figures are default values: a product standard can give its own.',
    'On site, Part 1 points to the manufacturer\'s documents. The installation instructions should include a schedule of recommended site tests and the measurements to record for future maintenance (11.3.7). The maintenance manual should give the limits of measurable values beyond which corrective action is necessary, and the resistance of the main circuits is on that list (11.5.3 d). The bench gives no site limit of its own.',
    'The start values are the episode\'s example, every one assumed: a pole rated 2000 A, a test current of 100 A, reference readings of 39.6, 40.3 and 40.1 µΩ (Ru 40.0 µΩ, limit 48.0 µΩ) and poles at 41.5, 42.3 and 44.0 µΩ. Move a pole to 52.0 µΩ to see one above the limit. Arithmetic, not figures of the standard: the voltage I × R (4.0 mV at 100 A), the percentages, and the heat I² × R (160 W at 2000 A through 40 µΩ, 192 W at the limit).',
    'For history: a note of the 2007 edition (6.4.1, replaced in 2017) said that a higher reading alone is not reliable evidence of a bad contact or connection, and that the test is then repeated with a higher current, as close as possible to the rated normal current. Not here: IEC 62271-203 (GIS) and its measurements on site, the additions of IEC 62271-100, -102 and -200, IEEE C37.09, temperature correction of a reading, typical resistance values and dynamic resistance measurement. This is not a test procedure: a test is carried out from the full text of the standards and from the manufacturer\'s instructions.'
  ]
};

/* ---------- the bench for episode 31: the percent on a transformer's rating plate ----------
   Read on 22 December 2026 (the fact-check table of the project doc day-31-percent-impedance.md):
   IEC 60076-1:2011 (edition 3.0): 3.7.1 with its notes 1 and 2 (the short-circuit impedance of a pair of windings, Z = R + jX in ohms, a phase
   impedance for a three-phase transformer, the principal tapping unless otherwise specified; z = 100 × Z ÷ Zref with Zref = U² ÷ Sr; the same
   value as the ratio of the short-circuit voltage to the rated voltage); 3.4.7 (rated current); 5.1.1 (the highest assigned power is the rated
   power); 8.2, item l (the plate carries the measured value, in percentage); 11.1.1, 11.1.2.1 c) and 11.4 (the routine measurement: the current
   should equal the rated current and shall not be less than 50 % of it); clause 10 with Table 1 (tolerances); 6.5 (tappings).
   IEC 60076-5:2006 (edition 3.0; a fourth edition is in draft and was NOT read): 3.2.2.2; 3.2.2.3 with Table 1 (recognized minimum values);
   3.2.2.4 with Table 2 (of which one row was read: Um 145 kV and 170 kV); 4.1.2, formulas 1 to 3, written for three-phase transformers with
   two separate windings. IEC 60050-421 (IEV): 421-07-01, 421-07-02.
   Not from a standard, and said so on the page: every start value; the ohms from both sides and their ratio; what the same ohms read on a
   lower power; the voltage at a lower test current (the impedance taken as constant); the multiple of the rated current, the current on the
   other side by the voltage ratio and 100 ÷ z with the system neglected; the two ends of the tolerance band; and that the system is at the
   rated voltage of the first winding with the fault at the terminals of the second. */

/* round values for four sliders; none of these lists is taken from a standard */
var PCT_S = [0.1, 0.16, 0.25, 0.4, 0.63, 1, 1.6, 2.5, 4, 6.3, 10, 16, 20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000]; /* rated power, MVA */
var PCT_U = [0.4, 0.69, 3.3, 6.6, 11, 13.8, 20, 22, 33, 66, 110, 132, 220, 230, 275, 380, 400, 500]; /* voltage of a winding, kV */
var PCT_K = [250, 500, 1000, 1500, 2500, 5000, 7500, 10000, 15000, 20000, 25000, 31500, 40000, 50000, 63000]; /* short-circuit apparent power of the system, MVA */
/* IEC 60076-5:2006, Table 1: recognized minimum values of short-circuit impedance, transformers with two separate windings:
   [rated power up to, in kVA; per cent]. The first row starts at 25 kVA; above 100 000 kVA the table reads "above 12.5 %". */
var PCT_MIN = [[630, 4], [1250, 5], [2500, 6], [6300, 7], [25000, 8], [40000, 10], [63000, 11], [100000, 12.5]];
BENCH_NUM.ys = [0, PCT_S.length - 1, 1, PCT_S.indexOf(50)]; BENCH_NUM.ya = [0, PCT_U.length - 1, 1, PCT_U.indexOf(132)]; BENCH_NUM.yb = [0, PCT_U.length - 1, 1, PCT_U.indexOf(33)];
BENCH_NUM.yz = [2, 30, 0.1, 12]; BENCH_NUM.yl = [50, 100, 1, 70]; BENCH_NUM.yi = [25, 100, 1, 100];
BENCH_NUM.yk = [0, PCT_K.length - 1, 1, PCT_K.indexOf(10000)]; BENCH_NUM.yq = [2, 30, 0.1, 12];
TOOL_KEYS.pct = ['ys', 'ya', 'yb', 'yz', 'yl', 'yi', 'yk', 'yq'];
function pctAt(list, i) { return list[Math.max(0, Math.min(list.length - 1, Math.round(i)))]; }
/* a figure as the episode writes it: 348.5, 41.82, 2.61, 0.261; whole numbers from 1000, grouped from 10,000; three figures below 0.01 */
function pctN(x) {
  var a = Math.abs(x);
  if (a >= 9999.5) return fNum(x);
  if (a < 0.009995) return a === 0 ? '0' : String(parseFloat(x.toPrecision(3)));
  var d = a >= 999.5 ? 0 : a >= 99.95 ? 1 : a >= 0.9995 ? 2 : a >= 0.09995 ? 3 : 4, k = Math.pow(10, d);
  return (Math.round(x * k + 1e-9) / k).toFixed(d);
}
/* a percentage with at most two decimals (12, 8.4, 11.38); a multiple of the rated current with two (8.00); a signed distance with one */
function pctP(p) { return String(parseFloat((Math.round(p * 100 + (p < 0 ? -1e-7 : 1e-7)) / 100).toFixed(2))); }
function pctX(m) { return (Math.round(m * 100 + 1e-7) / 100).toFixed(2); }
function pctSigned(p) { var v = Math.round(Math.abs(p) * 10 + 1e-7) / 10; return (v === 0 ? '' : p < 0 ? '−' : '+') + v.toFixed(1); }
function pctBig(n) { return n >= 10000 ? fNum(n) : tidy(n); }
function pctPow(mva) { return mva < 1 ? tidy(mva * 1000) + ' kVA' : pctBig(mva) + ' MVA'; }
function pctKv(u) { return tidy(u) + ' kV'; }
function pctVolt(kv) { return kv < 0.9995 ? [pctN(kv * 1000), 'V'] : [pctN(kv), 'kV']; }
function pctVoltT(kv) { var v = pctVolt(kv); return v[0] + ' ' + v[1]; }
/* the row of Table 1 for a rated power in kVA */
function pctMin(kva) {
  var i, from = 25;
  for (i = 0; i < PCT_MIN.length; i++) { if (kva <= PCT_MIN[i][0]) return { z: PCT_MIN[i][1], from: from, to: PCT_MIN[i][0], open: false }; from = PCT_MIN[i][0] + 1; }
  return { z: 12.5, from: 100001, to: null, open: true };
}
function pctMinRow(m) { return m.open ? 'above 100,000 kVA' : fNum(m.from) + ' to ' + fNum(m.to) + ' kVA'; }
function pctCalc(b) {
  var S = pctAt(PCT_S, b.ys), U1 = pctAt(PCT_U, b.ya), U2 = pctAt(PCT_U, b.yb), z = +b.yz, r3 = Math.sqrt(3);
  var zref1 = U1 * U1 / S, zref2 = U2 * U2 / S, Z1 = z * zref1 / 100, Z2 = z * zref2 / 100, I1 = S * 1000 / (r3 * U1), I2 = S * 1000 / (r3 * U2);
  var low = +b.yl, share = +b.yi, Sk = pctAt(PCT_K, b.yk), spec = +b.yq;
  var Zs = U1 * U1 / Sk, zsys = 100 * S / Sk, Ik = U1 / (r3 * (Z1 + Zs)), Ik0 = U1 / (r3 * Z1);
  var tol = spec >= 10 - 1e-9 ? 7.5 : 10, lo = spec * (1 - tol / 100), hi = spec * (1 + tol / 100), dev = (z - spec) / spec * 100;
  var min = pctMin(Math.round(S * 1000));
  return {
    S: S, U1: U1, U2: U2, z: z, zref1: zref1, zref2: zref2, Z1: Z1, Z2: Z2, hiU: Math.max(U1, U2), loU: Math.min(U1, U2), ratio: Math.pow(Math.max(U1, U2) / Math.min(U1, U2), 2),
    I1: I1, I2: I2, usc1: z * U1 / 100, usc2: z * U2 / 100, low: low, Slow: S * low / 100, zlow: z * low / 100,
    share: share, utest: z * U1 / 100 * share / 100, itest: I1 * share / 100, testOk: share >= 50 - 1e-9,
    Sk: Sk, Zs: Zs, zsys: zsys, Zt: Z1, Zsum: Z1 + Zs, Ik: Ik, times: 100 / (z + zsys), Ik2: Ik * U1 / U2, Ik0: Ik0, times0: 100 / z, Ik02: Ik0 * U1 / U2,
    kva: Math.round(S * 1000), min: min, below: min.open ? z <= 12.5 + 1e-9 : z < min.z - 1e-9,
    spec: spec, tol: tol, lo: lo, hi: hi, dev: dev, inTol: Math.abs(dev) <= tol + 1e-6, timesLo: 100 / lo, timesHi: 100 / hi
  };
}
BENCH_SHOW.ys = function (b) { return pctPow(pctAt(PCT_S, b.ys)); };
BENCH_SHOW.ya = function (b) { return pctKv(pctAt(PCT_U, b.ya)); }; BENCH_SHOW.yb = function (b) { return pctKv(pctAt(PCT_U, b.yb)); };
BENCH_SHOW.yz = function (b) { return pctP(+b.yz) + ' %'; }; BENCH_SHOW.yq = function (b) { return pctP(+b.yq) + ' %'; };
BENCH_SHOW.yl = function (b) { return tidy(b.yl) + ' % · ' + pctPow(pctAt(PCT_S, b.ys) * b.yl / 100); };
BENCH_SHOW.yi = function (b) { return tidy(b.yi) + ' % · ' + pctN(pctCalc(b).itest) + ' A'; };
BENCH_SHOW.yk = function (b) { return pctBig(pctAt(PCT_K, b.yk)) + ' MVA'; };
function pctWarn(t) { return '<span class="warn">' + t + '</span>'; }

/* bars that each stand for 100 % of something, with a share of it filled: the reference impedances of part 1 and the two gauges of part 2 */
function pctBars(rows, aria) {
  var nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 12 : 20, pw = W - 2 * x0, rh = 72, H = 6 + rows.length * rh, i, r, y, w;
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + aria + '">';
  for (i = 0; i < rows.length; i++) {
    r = rows[i]; y = 6 + i * rh; w = Math.max(0, Math.min(1, r.frac)) * pw;
    out += '<text class="oh-t dim" x="' + x0 + '" y="' + (y + 13) + '">' + r.head + '</text><text class="oh-t dim" x="' + (x0 + pw) + '" y="' + (y + 13) + '" text-anchor="end">' + r.full + '</text>';
    out += '<rect class="pz-full" x="' + x0 + '" y="' + (y + 21) + '" width="' + pw + '" height="20" rx="2"/><rect class="' + (r.bad ? 'pz-bad' : 'pz-part') + '" x="' + x0 + '" y="' + (y + 21) + '" width="' + f1(Math.max(w, 2)) + '" height="20" rx="2"/>';
    if (r.mark != null) out += '<path class="oh-ru" d="M' + f1(x0 + r.mark * pw) + ' ' + (y + 19) + 'V' + (y + 44) + '"/>';
    out += '<text class="oh-t ' + (r.bad ? 'bad' : 'on') + '" x="' + x0 + '" y="' + (y + 59) + '">' + r.label + '</text>';
  }
  return out + '</svg>';
}
function pctOutA(b) {
  var C = pctCalc(b), z = pctP(C.z) + ' %', u1 = pctKv(C.U1), u2 = pctKv(C.U2);
  var out = '<div class="bench-read">' + bigRead('Impedance seen from the ' + u1 + ' winding', pctN(C.Z1), 'Ω', z + ' of ' + pctN(C.zref1) + ' Ω · in each phase') +
    '<div class="read-side"><span class="read-l">Seen from the ' + u2 + ' winding</span><span class="read-t">' + pctN(C.Z2) + ' Ω <small>' + z + ' of ' + pctN(C.zref2) + ' Ω</small></span>' +
    '<span class="read-l gap">The same ohms, on ' + pctPow(C.Slow) + '</span><span class="read-t">' + pctP(C.zlow) + ' % <small>' + (C.low >= 100 - 1e-9 ? 'the rated power itself' : 'a lower assigned power, ' + tidy(C.low) + ' % of the rated power') + '</small></span></div></div>';
  out += '<div class="bench-chart">' + pctBars([
    { head: 'Seen from ' + u1, full: '100 %: ' + pctN(C.zref1) + ' Ω', frac: C.z / 100, label: z + ' of it: ' + pctN(C.Z1) + ' Ω' },
    { head: 'Seen from ' + u2, full: '100 %: ' + pctN(C.zref2) + ' Ω', frac: C.z / 100, label: z + ' of it: ' + pctN(C.Z2) + ' Ω' }
  ], 'Two bars, each the reference impedance of one winding: ' + pctN(C.zref1) + ' ohms seen from ' + u1 + ' and ' + pctN(C.zref2) + ' ohms seen from ' + u2 + '. The same ' + pctP(C.z) + ' per cent of each is filled: ' + pctN(C.Z1) + ' ohms and ' + pctN(C.Z2) + ' ohms.') + '</div>' +
    chartKey([['key-other', 'The reference impedance of the winding, 100 %'], ['key-band', 'The percent on the plate']]);
  out += '<p class="chart-note">Each bar is drawn to its own length of 100 %: two values in ohms, one value in per cent.</p>';
  out += '<div class="tbl kv wrap"><table><caption>Arithmetic on the values set here</caption><tbody>' + kvRows([
    ['Reference impedance at ' + u1 + ': ' + tidy(C.U1) + '² ÷ ' + tidy(C.S), pctN(C.zref1) + ' Ω'],
    [z + ' of it', pctN(C.Z1) + ' Ω'],
    ['Reference impedance at ' + u2 + ': ' + tidy(C.U2) + '² ÷ ' + tidy(C.S), pctN(C.zref2) + ' Ω'],
    [z + ' of it', pctN(C.Z2) + ' Ω'],
    ['Ratio of the two impedances: (' + tidy(C.hiU) + ' ÷ ' + tidy(C.loU) + ')²', pctBig(C.ratio)],
    ['The same ohms on ' + pctPow(C.Slow) + ': ' + z + ' × ' + tidy(C.low) + ' ÷ 100', pctP(C.zlow) + ' %']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> the short-circuit impedance of a pair of windings is an equivalent series impedance, Z = R + jX in ohms, at one winding with the other short-circuited, at rated frequency and reference temperature; for a three-phase transformer it is a phase impedance (IEC 60076-1:2011, 3.7.1). ' +
    'In relative form it is a share of the reference impedance of the same winding: z = 100 × Z ÷ Z<sub>ref</sub>, with Z<sub>ref</sub> = U² ÷ S<sub>r</sub> (note 2). If several values of power are assigned, for example with different methods of cooling, the highest is the rated power (5.1.1). ' +
    '<b>Arithmetic:</b> the ohms from both sides, with U in kV and S<sub>r</sub> in MVA, their ratio, and what the same ohms read on a lower power. The transformer is yours to set: the one of the start is assumed.</p>';
  return out;
}
function pctOutB(b) {
  var C = pctCalc(b), z = pctP(C.z) + ' %', u1 = pctKv(C.U1), u2 = pctKv(C.U2), share = tidy(C.share) + ' %', v1 = pctVolt(C.usc1);
  var test = C.share >= 100 - 1e-9 ? 'the rated current, as 11.4 asks' : C.testOk ? 'not less than 50 % of the rated current (11.4)' : pctWarn('below 50 % of the rated current: 11.4 does not allow it');
  var out = '<div class="bench-read">' + bigRead('Short-circuit voltage, ' + u1 + ' winding', v1[0], v1[1], z + ' of ' + u1 + ' drives the rated current, ' + pctN(C.I1) + ' A') +
    '<div class="read-side"><span class="read-l">At the ' + u2 + ' winding</span><span class="read-t">' + pctVoltT(C.usc2) + ' <small>' + z + ' of ' + u2 + ' drives ' + pctN(C.I2) + ' A</small></span>' +
    '<span class="read-l gap">A test at ' + share + ' of the rated current</span><span class="read-t">' + (C.testOk ? pctVoltT(C.utest) : pctWarn(pctVoltT(C.utest))) + ' <small>' + test + '</small></span></div></div>';
  out += '<div class="bench-chart">' + pctBars([
    { head: 'Voltage, ' + u1 + ' winding', full: 'rated: ' + u1, frac: C.z / 100 * C.share / 100, label: pctVoltT(C.utest) + ' · ' + pctP(C.z * C.share / 100) + ' % of rated', bad: !C.testOk },
    { head: 'Current in that winding', full: 'rated: ' + pctN(C.I1) + ' A', frac: C.share / 100, label: pctN(C.itest) + ' A · ' + share + ' of rated', mark: 0.5, bad: !C.testOk }
  ], 'Two gauges for the short-circuit measurement on the ' + u1 + ' winding. The voltage applied is ' + pctVoltT(C.utest) + ', ' + pctP(C.z * C.share / 100) + ' per cent of the rated voltage. The current is ' + pctN(C.itest) + ' amperes, ' + tidy(C.share) + ' per cent of the rated current; the lower limit of 50 per cent is marked.') + '</div>' +
    chartKey([[C.testOk ? 'key-band' : 'key-unr', 'What the test applies, and what flows'], ['key-fix', 'Test current: not less than 50 % of rated (11.4)']]);
  out += '<div class="tbl kv wrap"><table><caption>The same number, as a voltage</caption><tbody>' + kvRows([
    ['Rated current, ' + u1 + ' winding: ' + pctPow(C.S) + ' ÷ (√3 × ' + u1 + ')', pctN(C.I1) + ' A'],
    ['Rated current, ' + u2 + ' winding', pctN(C.I2) + ' A'],
    [z + ' of ' + u1, pctVoltT(C.usc1)],
    [z + ' of ' + u2, pctVoltT(C.usc2)],
    ['Check: ' + pctVoltT(C.usc1) + ' ÷ √3 ÷ ' + pctN(C.Z1) + ' Ω', pctN(C.I1) + ' A'],
    ['At ' + share + ' of the rated current: voltage, then current', (C.testOk ? pctVoltT(C.utest) : pctWarn(pctVoltT(C.utest))) + '<br>' + pctN(C.itest) + ' A']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> the relative value also equals the ratio of the voltage applied in a short-circuit measurement that makes the rated current flow, to the rated voltage. That applied voltage is the short-circuit voltage (3.7.1, note 2; IEV 421-07-01). ' +
    'The measurement is a routine test (11.1.2.1, item c): at rated frequency, with voltage applied to one winding and the other short-circuited; the current should equal the rated current and shall not be less than 50 % of it; it is made quickly, so that temperature rises cause no significant errors, and the result is corrected to the reference temperature (11.4). The plate carries the measured value, in percentage (8.2, item l). ' +
    '<b>Arithmetic:</b> the rated currents, from the rated power and the rated voltage (3.4.7), and the voltage at a lower test current, taken in proportion, with the impedance taken as constant.</p>';
  return out;
}

/* part 3: the fault current as a multiple of the rated current against the percent on the plate, from 2 % to 30 %, with and without the system */
function pctCurve(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 260 : 280, L = nar ? 44 : 54, R = nar ? 14 : 20, T = 16, Bm = 44, pw = W - L - R, ph = H - T - Bm, z0 = 2, z1 = 30, top = 50;
  function X(z) { return L + (z - z0) / (z1 - z0) * pw; }
  function Y(m) { return T + (1 - Math.min(m, top) / top) * ph; }
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The fault current as a multiple of the rated current, against the short-circuit impedance from 2 to 30 per cent. At ' + pctP(C.z) +
    ' per cent it is ' + pctX(C.times) + ' times with this system and ' + pctX(C.times0) + ' times with the system neglected.">';
  var m, z, i, a = [], n = [];
  for (m = 0; m <= top; m += 10) out += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(m)) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 7) + '" y="' + f1(Y(m) + 4) + '" text-anchor="end">' + m + ' ×</text>';
  for (z = 5; z <= z1; z += 5) out += '<path class="bc-grid minor" d="M' + f1(X(z)) + ' ' + T + 'V' + (T + ph) + '"/><text class="bc-ax" x="' + f1(X(z)) + '" y="' + (T + ph + 17) + '" text-anchor="' + (z === z1 ? 'end' : 'middle') + '">' + z + ' %</text>';
  for (i = 0; i <= 56; i++) { z = z0 + (z1 - z0) * i / 56; n.push(f1(X(z)) + ',' + f1(Y(100 / z))); a.push(f1(X(z)) + ',' + f1(Y(100 / (z + C.zsys)))); }
  /* the recognized minimum of Table 1 for this rated power: a line at that percent, kept below the two lines of lettering */
  out += '<path class="oh-ru" d="M' + f1(X(C.min.z)) + ' ' + (T + 54) + 'V' + (T + ph) + '"/>';
  out += '<polyline class="bc-other" points="' + n.join(' ') + '"/><polyline class="bc-sel" points="' + a.join(' ') + '"/>';
  var x = X(C.z), y = Y(C.times);
  out += '<path class="zn-proj" d="M' + L + ' ' + f1(y) + 'H' + f1(x) + 'V' + (T + ph) + '"/><circle class="bc-dot" cx="' + f1(x) + '" cy="' + f1(y) + '" r="6.5"/>';
  /* both curves fall from the top left to the bottom right, so the top right corner is always free for the figures */
  out += '<text class="zn-t on" x="' + (L + pw - 10) + '" y="' + (T + 22) + '" text-anchor="end">' + pctP(C.z) + ' %: ' + pctX(C.times) + ' × rated</text>';
  out += '<text class="zn-t dim" x="' + (L + pw - 10) + '" y="' + (T + 42) + '" text-anchor="end">system neglected: ' + pctX(C.times0) + ' ×</text>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Short-circuit impedance on the plate</text>';
  return out + '</svg>';
}
function pctOutC(b) {
  var C = pctCalc(b), z = pctP(C.z) + ' %', u1 = pctKv(C.U1), u2 = pctKv(C.U2), minT = C.min.open ? 'above 12.5 %' : C.min.z.toFixed(1) + ' %';
  var against = C.min.open ? (C.below ? 'not above 12.5 %' : 'above 12.5 %') : (C.below ? 'below it' : 'not below it');
  var out = '<div class="bench-read">' + bigRead('Fault current, with this system', pctX(C.times), 'times', 'the rated current · ' + z + ' + ' + pctP(C.zsys) + ' % = ' + pctP(C.z + C.zsys) + ' %') +
    '<div class="read-side"><span class="read-l">In the ' + u1 + ' winding</span><span class="read-t">' + pctN(C.Ik) + ' kA <small>' + pctN(C.Ik2) + ' kA on the ' + u2 + ' side, by the voltage ratio</small></span>' +
    '<span class="read-l gap">With the system neglected</span><span class="read-t">' + pctX(C.times0) + ' × <small>100 ÷ ' + pctP(C.z) + ' · arithmetic</small></span></div></div>';
  out += '<div class="bench-chart">' + pctCurve(C) + '</div>' + chartKey([['key-sel', 'With this system'], ['key-other', 'System neglected: 100 ÷ z'], ['key-ring', 'The value on the plate'], ['key-fix', 'Recognized minimum for this power: ' + minT.replace(' %', '&nbsp;%')]]);
  out += '<div class="tbl kv wrap"><table><caption>IEC 60076-5:2006, 4.1.2, with the values set here</caption><tbody>' + kvRows([
    ['Z<sub>t</sub> = ' + pctP(C.z) + ' × ' + tidy(C.U1) + '² ÷ (100 × ' + tidy(C.S) + '), formula 3', pctN(C.Zt) + ' Ω'],
    ['Z<sub>s</sub> = ' + tidy(C.U1) + '² ÷ ' + pctBig(C.Sk) + ', formula 2', pctN(C.Zs) + ' Ω'],
    ['I = ' + tidy(C.U1) + ' ÷ (√3 × ' + pctN(C.Zsum) + '), formula 1', pctN(C.Ik) + ' kA'],
    ['That is, times the rated current of ' + pctN(C.I1) + ' A', pctX(C.times) + ' ×'],
    ['On the ' + u2 + ' side: × ' + tidy(C.U1) + ' ÷ ' + tidy(C.U2), pctN(C.Ik2) + ' kA'],
    ['System neglected: ' + u1 + ' side, then ' + u2 + ' side', pctN(C.Ik0) + ' kA<br>' + pctN(C.Ik02) + ' kA'],
    ['Recognized minimum, ' + pctMinRow(C.min) + ' (Table 1)', minT],
    ['The ' + z + ' of the plate against it', against]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard</b> (the 2006 text; a fourth edition is in draft): for three-phase transformers with two separate windings, the symmetrical short-circuit current is I = U ÷ (√3 × (Z<sub>t</sub> + Z<sub>s</sub>)), in kA. Z<sub>s</sub> = U<sub>s</sub>² ÷ S, with S the short-circuit apparent power of the system. Z<sub>t</sub> = z<sub>t</sub> × U<sub>r</sub>² ÷ (100 × S<sub>r</sub>), with z<sub>t</sub> the measured short-circuit impedance, in per cent (IEC 60076-5:2006, 4.1.2). ' +
    'Where S is not specified, Table 2 gives values to use: for U<sub>m</sub> 145 kV and 170 kV, 10,000 MVA in current European practice (3.2.2.4). Table 1 lists commonly recognized minimum values of short-circuit impedance (3.2.2.3); what the standard asks below them was not read. ' +
    '<b>Assumed by the bench:</b> the system is at the rated voltage of the first winding, and the fault at the terminals of the second. <b>Arithmetic:</b> the multiple of the rated current, the current on the other side, and 100 ÷ z with the system neglected.</p>';
  return out;
}
function pctOutD(b) {
  var C = pctCalc(b), z = pctP(C.z) + ' %', spec = pctP(C.spec) + ' %', tol = '±' + tidy(C.tol) + ' %', range = pctP(C.lo) + ' to ' + pctP(C.hi), dev = pctSigned(C.dev) + ' %';
  var where = C.inTol ? 'inside the tolerance' : pctWarn('outside the tolerance');
  /* a range is a long figure: it is set smaller on the narrowest phones, and from 13 characters on everywhere, so that it stays on one line */
  var out = '<div class="bench-read">' + bigRead('Tolerance band for a specified ' + spec, range, '%', tol + ' of the specified value · principal tapping, two windings').replace('class="read-v"', 'class="read-v zn-range' + (range.length > 12 ? ' zn-long' : '') + '"') +
    '<div class="read-side"><span class="read-l">The measured value on the plate</span><span class="read-t">' + (C.inTol ? z : pctWarn(z)) + ' <small>' + dev + ' from the specified value · ' + where + '</small></span>' +
    '<span class="read-l gap">Fault current across the band</span><span class="read-t">' + pctX(C.timesLo) + ' × to ' + pctX(C.timesHi) + ' × <small>the rated current · system neglected · arithmetic</small></span></div></div>';
  var w = Math.max(C.tol * 1.6, Math.abs(C.dev) * 1.25, 2);
  out += '<div class="bench-chart">' + zoneStrip({ lo: C.spec * (1 - w / 100), hi: C.spec * (1 + w / 100), band: [C.lo, C.hi], set: C.spec, point: C.z, bad: !C.inTol, axis: 'Short-circuit impedance, in per cent',
    labels: { band: [pctP(C.lo) + ' %', pctP(C.hi) + ' %'], set: 'specified: ' + spec, point: 'measured: ' + z },
    aria: 'Around the specified value of ' + pctP(C.spec) + ' per cent: the tolerance band from ' + pctP(C.lo) + ' to ' + pctP(C.hi) + ' per cent, and the measured value of ' + pctP(C.z) + ' per cent, ' + (C.inTol ? 'inside' : 'outside') + ' the band.' }) + '</div>' +
    chartKey([['key-band', 'The tolerance of Table 1'], ['key-sel', 'The specified value'], [C.inTol ? 'key-fix' : 'key-you', 'The measured value on the plate']]);
  out += '<div class="tbl kv wrap"><table><caption>IEC 60076-1:2011, Table 1: measured against specified</caption><tbody>' + kvRows([
    ['Specified value: ' + (C.spec >= 10 - 1e-9 ? '10 % or more' : 'less than 10 %'), spec],
    ['Its tolerance on the principal tapping', tol],
    ['Lower end: ' + spec + ' × ' + parseFloat((1 - C.tol / 100).toFixed(3)), pctP(C.lo) + ' %'],
    ['Upper end: ' + spec + ' × ' + parseFloat((1 + C.tol / 100).toFixed(3)), pctP(C.hi) + ' %'],
    ['Measured value on the plate (part 1)', C.inTol ? z : pctWarn(z)],
    ['Its distance from the specified value', C.inTol ? dev : pctWarn(dev)],
    ['100 ÷ z at the two ends', pctX(C.timesLo) + ' ×<br>' + pctX(C.timesHi) + ' ×']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> the tolerance on the measured short-circuit impedance of a separate-winding transformer with two windings is, on the principal tapping, ±7.5 % of the specified value when the impedance is 10 % or more and ±10 % when it is less; on any other tapping of the pair, ±10 % and ±15 % (IEC 60076-1:2011, clause 10, Table 1). ' +
    'With a tapping range within ±5 % the impedance is specified at the principal tapping only; beyond ±5 % it is given, and measured, for the principal tapping and the extreme tappings (6.5, 11.4). IEC 60076-5 calculates the fault current with the measured value (3.2.2.2). ' +
    '<b>Arithmetic:</b> the two ends of the band, and 100 ÷ z at each with the system neglected.</p>';
  return out;
}
function bPct(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  function group(legend, inner) { return '<fieldset class="grp"><legend>' + legend + '</legend>' + inner + '</fieldset>'; }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-pct">' + toolHead(data, b, ctx, 'IEC 60076-1', page) +
    part(1, 'Percent of what: the reference impedance', 'IEC 60076-1, 3.7.1 · 5.1.1 · arithmetic',
      group('The transformer', benchSlider(s, 'ys', 'Rated power') + benchSlider(s, 'ya', 'Voltage of the first winding') + benchSlider(s, 'yb', 'Voltage of the second winding')) +
      group('On the rating plate', benchSlider(s, 'yz', 'Short-circuit impedance, measured')) +
      group('Another method of cooling', benchSlider(s, 'yl', 'A lower assigned power')), 'pct-out-a', pctOutA(s)) +
    part(2, 'The same number, as a voltage', '3.7.1, note 2 · the routine test of 11.4',
      benchSlider(s, 'yi', 'Test current, share of rated'), 'pct-out-b', pctOutB(s)) +
    part(3, 'When a fault comes', 'IEC 60076-5:2006, 4.1.2 · Tables 1 and 2',
      group('The system behind the first winding', benchSlider(s, 'yk', 'Short-circuit apparent power')), 'pct-out-c', pctOutC(s)) +
    part(4, 'How exact is the number', 'IEC 60076-1, Table 1 · the tolerance',
      benchSlider(s, 'yq', 'Specified value') + benchReset('pct'), 'pct-out-d', pctOutD(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.pct = [['pct-out-a', pctOutA], ['pct-out-b', pctOutB], ['pct-out-c', pctOutC], ['pct-out-d', pctOutD]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.pct = {
  eyebrow: 'IEC 60076-1:2011 · IEC 60076-5:2006 · IEC 60050-421 (IEV) · an assumed transformer',
  title: '12 % on the nameplate: percent of what?',
  text: 'The percent on a transformer\'s rating plate is a share of a reference impedance, and equally of the rated voltage. Set a transformer and the percent on its plate; see the ohms from both sides and the voltage that drives the rated current; then the fault current with a system behind it, and the tolerance on the number. The transformer of the start is assumed.',
  notes: [
    'IEC 60076-1:2011 (edition 3.0, the current edition), 3.7.1: the short-circuit impedance of a pair of windings is the equivalent series impedance Z = R + jX, in ohms, at rated frequency and reference temperature, across the terminals of one winding when the terminals of the other are short-circuited and further windings are open. For a three-phase transformer it is expressed as a phase impedance (equivalent star connection). With a tapped winding it is referred to the principal tapping, unless otherwise specified (note 1).',
    'Note 2 of 3.7.1: in relative form, z = 100 × Z ÷ Zref in per cent, with the reference impedance of the same winding, Zref = U² ÷ Sr. U is the voltage of that winding (rated voltage or tapping voltage) and Sr the reference value of rated power. The relative value also equals the ratio of the voltage applied in a short-circuit measurement that makes the rated current (or tapping current) flow, to the rated voltage (or tapping voltage): the short-circuit voltage (IEV 421-07-01, impedance voltage at rated current).',
    'Which power (5.1.1): if different values of apparent power are assigned, for example with different methods of cooling, the highest is the rated power. On the plate (8.2, item l): the short-circuit impedance, measured value in percentage. The measurement is a routine test (11.1.2.1, item c; 11.4): at rated frequency, with voltage applied to one winding and the other short-circuited; the current should equal the rated current and shall not be less than 50 % of it; it is made quickly, and the result is corrected to the reference temperature (11.1.1).',
    'IEC 60076-5:2006 (edition 3.0), 4.1.2, for three-phase transformers with two separate windings: I = U ÷ (√3 × (Zt + Zs)) in kA (formula 1); Zs = Us² ÷ S in ohms per phase, S being the short-circuit apparent power of the system (formula 2); Zt = zt × Ur² ÷ (100 × Sr), zt being the measured short-circuit impedance at rated current and frequency, at the principal tap and at reference temperature, in per cent (formula 3). A fourth edition of this part is in draft and was not read, so the formula and both tables are those of the 2006 text.',
    'Table 2 of IEC 60076-5:2006 gives the short-circuit apparent power of the system to use when it is not specified (3.2.2.4). The one row read for the episode: for Um 145 kV and 170 kV, 10,000 MVA in current European practice and 15,000 MVA in current North American practice. Any other value on the slider is your own.',
    'Table 1 of IEC 60076-5:2006, commonly recognized minimum values of short-circuit impedance for transformers with two separate windings (3.2.2.3), by rated power: 25 to 630 kVA 4.0 %; 631 to 1,250 kVA 5.0 %; 1,251 to 2,500 kVA 6.0 %; 2,501 to 6,300 kVA 7.0 %; 6,301 to 25,000 kVA 8.0 %; 25,001 to 40,000 kVA 10.0 %; 40,001 to 63,000 kVA 11.0 %; 63,001 to 100,000 kVA 12.5 %; above 100,000 kVA above 12.5 %. The bench says only whether the plate value is below the row for the rated power: what the standard asks in that case was not read.',
    'Tolerance (IEC 60076-1:2011, clause 10, Table 1) on the measured short-circuit impedance of a separate-winding transformer with two windings: on the principal tapping ±7.5 % of the specified value when the impedance is 10 % or more, ±10 % when it is less; on any other tapping of the pair ±10 % and ±15 %. With a tapping range within ±5 % the impedance is specified at the principal tapping only; beyond ±5 % it is given, and measured, for the principal tapping and the extreme tappings (6.5, 11.4). The bench works on the principal tapping only.',
    'Arithmetic and assumptions of the bench, not text of a standard: the ohms from both sides and their ratio; what the same ohms read on a lower power; the rated currents, from the rated power and the rated voltage (3.4.7); the voltage at a lower test current, with the impedance taken as constant; the multiple of the rated current, the current on the other side by the voltage ratio, and 100 ÷ z with the system neglected; the two ends of the tolerance band. The system is taken at the rated voltage of the first winding, and the fault at the terminals of the second. The sliders for the power, the voltages and the system step through round values that are not taken from a standard.',
    'The start values are the episode\'s example, an assumed transformer: three-phase, two windings, 50 MVA, 132/33 kV, 12 %, with a lower cooling stage of 35 MVA. So 348.5 Ω and 41.82 Ω at 132 kV, 21.78 Ω and 2.61 Ω at 33 kV, a ratio of 16; 8.4 % on 35 MVA; rated currents of 218.7 A and 874.8 A; a short-circuit voltage of 15.84 kV; with a system of 10,000 MVA, 12.5 % in total and 8.00 times the rated current, 1.75 kA at 132 kV and 7.00 kA at 33 kV; 8.33 times with the system neglected; and for a specified 12 %, 11.1 % to 12.9 %. That the 132 kV winding has Um 145 kV is assumed.',
    'Not here: voltage drop, regulation and parallel operation (IEC 60076-8 was not read); the peak value and the duration of the short-circuit current, and the thermal and dynamic withstand (the rest of IEC 60076-5); load loss and the split of the impedance into resistance and reactance; zero-sequence impedance; multi-winding and auto-connected transformers; IEEE C57 practice. This is not a design, a specification or a test procedure: those are made from the full text of the standards.'
  ]
};

/* The bench for episode 38: watts, vars and volt-amperes: three readings of power from one voltage and one current.
   Basis: the fact-check table of the day (project doc day-38-watts-vars-volt-amperes.md, 30 December 2026; confirmed-only rule).
   IEC 60050-131 (the International Electrotechnical Vocabulary), with the power entries as replaced by its Amendment 2:2013. Read on the
   entries' own pages on Electropedia: 131-11-39 (complex power), 131-11-41 (apparent power), 131-11-42 (active power), 131-11-43
   (non-active power), 131-11-48 (displacement angle), 131-11-49 (active factor), 131-11-50 (reactive factor). Read in the publisher's
   sample of the amendment, twice: 131-11-30 (instantaneous power), 131-11-44 (reactive power), 131-11-45 (var). IEV 141-02-14, note
   (Electropedia). The SI Brochure of the BIPM, 9th edition: Table 4, Table 8 with its footnote, 2.3.4 (French and English).
   IEC 60076-1:2011: 3.4.6 with its note (the IEC's own sample) and 3.4.7, note 1 (the full text, read for episode 31).
   The entry for the power factor (131-11-46) could not be opened on Electropedia; two databases that quote it agree. So the bench
   rests the cosine on the active factor (131-11-49) and names the power factor only in a note, with that status.
   Sine waves only: reactive power is defined for a linear two-terminal element under sinusoidal conditions.
   Computed, and marked so on the page: every figure; the curve p = P - S cos(2wt - phi); its split into a part with mean P that is
   never negative and a part with mean 0 and amplitude Q; the sign of Q (from S = U x I*); the sums of two elements on one voltage;
   every current. Readings of the episode, marked as readings: Q as the swing that carries no net energy; the unit as a label for
   the quantity; the same current in the winding as the reason for MVA on a plate.
   The bench calls no power factor good or bad, names no required power factor and designs no compensation. Nothing turns orange. */

BENCH_NUM.is = [1, 200, 1, 50];       /* part 1: the apparent power of the element, in MVA */
BENCH_NUM.ic = [0, 1, 0.01, 0.8];     /* part 1: the cosine of the displacement angle */
BENCH_PICK.iw = ['lag', 'lead']; BENCH_START.iw = 'lag';
BENCH_PICK.ig = ['whole', 'parts']; BENCH_START.ig = 'whole';
BENCH_PICK.ik = ['cap', 'coil', 'load']; BENCH_START.ik = 'cap';
BENCH_REDRAW.ik = 1; /* each kind of second element shows its own sliders */
BENCH_NUM.iq = [0, 100, 0.5, 30];     /* part 3: the capacitor bank or the shunt reactor, in Mvar */
BENCH_NUM.ia = [1, 200, 1, 20];       /* part 3: a second load, in MVA */
BENCH_NUM.ib = [0, 1, 0.01, 0.9];     /* part 3: its cosine, the current lagging */
BENCH_NUM.ir = [0, PCT_S.length - 1, 1, PCT_S.indexOf(50)];  /* part 4: the rated power of the winding, a position in the list of the pct bench */
BENCH_NUM.iv = [0, PCT_U.length - 1, 1, PCT_U.indexOf(132)]; /* part 4: its rated voltage, a position in the list of the pct bench */
BENCH_NUM.ie = [0.5, 1, 0.01, 0.95];  /* part 4: the same watts at another cosine */
TOOL_KEYS.pqs = ['is', 'ic', 'iw', 'ig', 'ik', 'iq', 'ia', 'ib', 'ir', 'iv', 'ie'];

function pqsCalc(b) {
  function within(v, lo, hi, d) { var x = Number(v); return isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function ang(c) { return Math.acos(Math.max(0, Math.min(1, c))); }
  var S = within(b.is, 1, 200, 50), c = r2(within(b.ic, 0, 1, 0.8)), lead = String(b.iw) === 'lead', a = ang(c);
  var P = S * c, Qabs = S * Math.sin(a), Q = lead ? -Qabs : Qabs;
  if (Qabs < 1e-9) { Qabs = 0; Q = 0; }
  if (P < 1e-9) P = 0;
  /* part 3: a second element on the same voltage */
  var kind = String(b.ik) === 'coil' ? 'coil' : String(b.ik) === 'load' ? 'load' : 'cap', q2 = within(b.iq, 0, 100, 30);
  var c2 = r2(within(b.ib, 0, 1, 0.9)), a2 = ang(c2), S2, P2, Q2;
  if (kind === 'load') { S2 = within(b.ia, 1, 200, 20); P2 = S2 * c2; Q2 = S2 * Math.sin(a2); } else { S2 = q2; P2 = 0; Q2 = kind === 'cap' ? -q2 : q2; }
  var Pt = P + P2, Qt = Q + Q2;
  if (Math.abs(Qt) < 1e-9) Qt = 0;
  var St = Math.sqrt(Pt * Pt + Qt * Qt);
  /* part 4: a three-phase winding at its rated voltage */
  var Sr = pctAt(PCT_S, within(b.ir, 0, PCT_S.length - 1, PCT_S.indexOf(50))), Ur = pctAt(PCT_U, within(b.iv, 0, PCT_U.length - 1, PCT_U.indexOf(132)));
  var amp = 1000 / (Math.sqrt(3) * Ur); /* amperes for each MVA at Ur kV */
  var c4 = r2(within(b.ie, 0.5, 1, 0.95)), a4 = ang(c4), S4 = P / c4, Q4 = S4 * Math.sin(a4);
  return {
    S: S, c: c, lead: lead, a: a, phi: lead ? -a : a, deg: a * 180 / Math.PI, P: P, Q: Q, Qabs: Qabs, pos: 1 - a / Math.PI, view: String(b.ig) === 'parts' ? 'parts' : 'whole',
    kind: kind, q2: q2, S2: S2, c2: c2, deg2: a2 * 180 / Math.PI, P2: P2, Q2: Q2, Pt: Pt, Qt: Qt, St: St, line: S + S2,
    Sr: Sr, Ur: Ur, Ir: Sr * amp, I1: S * amp, c4: c4, deg4: a4 * 180 / Math.PI, S4: S4, Q4: Q4, I4: S4 * amp
  };
}
/* a number with a true minus sign; a percentage or a share with one decimal at most */
function pqsQ(q) { return (q < -0.005 ? '−' : '') + tidy(Math.abs(q)); }
function pqsP1(x) { return x >= 9999.5 ? fNum(x) : String(parseFloat((+x).toFixed(1))); }
/* watts, vars or volt-amperes from a figure in mega: kilo below one */
function pqsPow(x, unit) { return x < 0.9995 ? tidy(x * 1000) + ' k' + unit : pctBig(x) + ' M' + unit; }
function pqsAmp(x) { return pctN(x) + ' A'; }
BENCH_SHOW.is = function (b) { return tidy(pqsCalc(b).S) + ' MVA'; };
BENCH_SHOW.ic = function (b) { var C = pqsCalc(b); return tidy(C.c) + ' · ' + tidy(C.deg) + '°'; };
BENCH_SHOW.iq = function (b) { return tidy(pqsCalc(b).q2) + ' Mvar'; };
BENCH_SHOW.ia = function (b) { return tidy(pqsCalc({ ik: 'load', ia: b.ia, ib: b.ib }).S2) + ' MVA'; };
BENCH_SHOW.ib = function (b) { var C = pqsCalc({ ik: 'load', ia: b.ia, ib: b.ib }); return tidy(C.c2) + ' · ' + tidy(C.deg2) + '°'; };
BENCH_SHOW.ir = function (b) { return pctPow(pqsCalc(b).Sr); };
BENCH_SHOW.iv = function (b) { return pctKv(pqsCalc(b).Ur); };
BENCH_SHOW.ie = function (b) { var C = pqsCalc(b); return tidy(C.c4) + ' · ' + tidy(C.deg4) + '°'; };

/* part 1: the instantaneous power over one period of the voltage, with its mean; or its two parts */
function pqsWave(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 230 : 250, L = nar ? 50 : 60, R = 14, T = 30, B = 30, pw = W - L - R, ph = H - T - B, TAU = 2 * Math.PI, i, k, y, ok;
  var parts = C.view === 'parts', hi = parts ? Math.max(2 * C.P, C.Qabs) : C.P + C.S, lo = parts ? -C.Qabs : Math.min(C.P - C.S, 0);
  if (hi - lo < 1e-9) hi = lo + 1;
  var pad = (hi - lo) * 0.08, y0 = lo - pad, y1 = hi + pad;
  function Y(v) { return T + (y1 - v) / (y1 - y0) * ph; }
  function X(a) { return L + a / TAU * pw; }
  function whole(a) { return C.P - C.S * Math.cos(2 * a - C.phi); }
  function act(a) { return C.P * (1 - Math.cos(2 * a)); }
  function rea(a) { return -C.Q * Math.sin(2 * a); }
  function line(f, a0, a1, m) { var s = '', j, a; for (j = 0; j <= m; j++) { a = a0 + (a1 - a0) * j / m; s += (j ? 'L' : 'M') + f1(X(a)) + ' ' + f1(Y(f(a))); } return s; }
  function lobe(a0, a1) { return '<path class="oh-band" d="M' + f1(X(a0)) + ' ' + f1(Y(0)) + line(whole, a0, a1, 18).replace(/^M/, 'L') + 'L' + f1(X(a1)) + ' ' + f1(Y(0)) + 'Z"/>'; }
  var way = C.lead ? 'leads' : 'lags', out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' +
    (parts ? 'The instantaneous power in two parts over one period of the voltage. The part carried by the current in step with the voltage swings between 0 and ' + tidy(2 * C.P) + ' MW around its mean of ' + tidy(C.P) +
      ' MW. The part carried by the current a quarter of a period away swings between ' + pqsQ(-C.Qabs) + ' and ' + tidy(C.Qabs) + ' MW around a mean of zero.'
      : 'The instantaneous power p over one period of the voltage. It swings twice between ' + pqsQ(C.P - C.S) + ' MW and ' + tidy(C.P + C.S) + ' MW around its mean of ' + tidy(C.P) + ' MW, the active power. The current ' + way +
        ' the voltage by ' + tidy(C.deg) + ' degrees. The power is positive for ' + pqsP1(C.pos * 100) + ' per cent of the period.') + '">';
  if (!parts && C.a > 1e-6) out += C.lead ? lobe(Math.PI - C.a, Math.PI) + lobe(TAU - C.a, TAU) : lobe(0, C.a) + lobe(Math.PI, Math.PI + C.a);
  for (i = 1; i < 4; i++) out += '<path class="bc-grid minor" d="M' + f1(X(TAU * i / 4)) + ' ' + T + 'V' + (T + ph) + '"/>';
  var marks = parts ? [[0, '0', '', ' strong'], [C.P, tidy(C.P), ' ef-fix', ''], [C.Qabs, tidy(C.Qabs), ' dim', ''], [-C.Qabs, pqsQ(-C.Qabs), ' dim', ''], [2 * C.P, tidy(2 * C.P), ' dim', '']]
    : [[0, '0', '', ' strong'], [C.P, tidy(C.P), ' ef-fix', ''], [C.P + C.S, tidy(C.P + C.S), ' dim', ''], [C.P - C.S, pqsQ(C.P - C.S), ' dim', '']];
  var placed = [];
  for (i = 0; i < marks.length; i++) {
    y = Y(marks[i][0]); ok = true;
    for (k = 0; k < placed.length; k++) if (Math.abs(placed[k] - y) < 14) ok = false;
    if (i !== 1) out += '<path class="bc-grid' + marks[i][3] + '" d="M' + L + ' ' + f1(y) + 'H' + (L + pw) + '"/>';
    if (ok) { placed.push(y); out += '<text class="bc-ax' + marks[i][2] + '" x="' + (L - 7) + '" y="' + f1(y + 4) + '" text-anchor="end">' + marks[i][1] + '</text>'; }
  }
  out += '<path class="oh-lim" d="M' + L + ' ' + f1(Y(C.P)) + 'H' + (L + pw) + '"/>';
  if (parts) out += '<path class="bc-other rs-ramp" d="' + line(rea, 0, TAU, 120) + '"/><path class="bc-sel" d="' + line(act, 0, TAU, 120) + '"/>';
  else out += '<path class="bc-sel" d="' + line(whole, 0, TAU, 120) + '"/>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="bc-ax dim" x="' + L + '" y="18">MW</text>';
  out += '<text class="oh-t on" x="' + (L + pw) + '" y="18" text-anchor="end">' + (parts ? 'mean ' + tidy(C.P) + ' MW · mean 0, ± ' + tidy(C.Qabs) : 'mean ' + tidy(C.P) + ' MW · swing ± ' + tidy(C.S)) + '</text>';
  out += '<text class="bc-ax dim" x="' + L + '" y="' + (H - 8) + '">0</text><text class="bc-ax dim" x="' + (L + pw) + '" y="' + (H - 8) + '" text-anchor="end">T</text>' +
    '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">one period of the voltage</text>';
  return out + '</svg>';
}
function pqsOutA(b) {
  var C = pqsCalc(b), sT = tidy(C.S), cT = tidy(C.c), siT = tidy(Math.sin(C.a)), posT = pqsP1(C.pos * 100), negT = pqsP1((1 - C.pos) * 100), parts = C.view === 'parts', way = C.lead ? 'leads' : 'lags';
  var out = '<div class="bench-read">' + bigRead('Active power P: the mean of the instantaneous power', tidy(C.P), 'MW', 'S × cos φ · ' + sT + ' MVA × ' + cT + ' · IEV 131-11-42, with the active factor of 131-11-49') +
    '<div class="read-side"><span class="read-l">Apparent power S</span><span class="read-t">' + sT + ' MVA <small>the rms voltage times the rms current · no angle in it · 131-11-41</small></span>' +
    '<span class="read-l gap">Reactive power Q</span><span class="read-t">' + pqsQ(C.Q) + ' Mvar <small>S × sin φ · ' + sT + ' MVA × ' + siT + (C.lead && C.Qabs > 0 ? ' · negative, because the current leads (computed from S = U × I*)' : '') + ' · 131-11-44</small></span>' +
    '<span class="read-l gap">The instantaneous power swings</span><span class="read-t">from ' + pqsQ(C.P - C.S) + ' to ' + tidy(C.P + C.S) + ' MW <small>from P − S to P + S, twice in each period of the voltage · computed</small></span>' +
    '<span class="read-l gap">It is positive for</span><span class="read-t">' + posT + ' % of the period <small>and negative for ' + negT + ' % · while p is positive, energy flows into the element (physics) · computed</small></span></div></div>';
  out += '<div class="bench-chart">' + pqsWave(C) + '</div>' + chartKey(parts
    ? [['key-sel', 'The part in step with the voltage: mean P, never negative'], ['key-other', 'The part a quarter of a period away: mean 0, amplitude Q'], ['key-lim', 'The active power P']]
    : [['key-sel', 'The instantaneous power, p = u × i'], ['key-lim', 'Its mean over one period: the active power P'], ['key-band', 'Below zero: energy on its way back (physics)']]);
  out += '<div class="tbl kv wrap"><table><caption>Three powers of one element (the definitions of IEC 60050-131; the figures assumed and computed)</caption><tbody>' + kvRows([
    ['Apparent power, S = U × I (assumed)', sT + ' MVA'],
    ['Cosine of the displacement angle (assumed)', cT],
    ['Displacement angle φ', tidy(C.deg) + '°' + (C.a > 1e-6 ? ', the current ' + way + ' the voltage' : '')],
    ['Active power, P = S × cos φ', tidy(C.P) + ' MW'],
    ['Reactive power, Q = S × sin φ', pqsQ(C.Q) + ' Mvar'],
    ['The instantaneous power swings between', pqsQ(C.P - C.S) + ' MW and ' + tidy(C.P + C.S) + ' MW'],
    ['It is positive, and negative, for', posT + ' % and ' + negT + ' % of the period']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the vocabulary (IEC 60050-131, the power entries as replaced in 2013; paraphrased):</b> the instantaneous power of an element with terminals A and B is p = u × i, with the current counted positive from A to B; unit watt (131-11-30). ' +
    'Active power P: the mean of the instantaneous power over one period, under periodic conditions; unit watt (131-11-42). Apparent power S: the rms voltage times the rms current, S = UI; unit voltampere (131-11-41). ' +
    'Reactive power Q: for a linear two-terminal element under sinusoidal conditions, S × sin φ, with φ the displacement angle; unit voltampere, with the special name var (131-11-44, 131-11-45). ' +
    'The displacement angle is the phase difference between the voltage on the element and the current in it (131-11-48); P ÷ S is its cosine, the active factor (131-11-49). ' +
    '<b>Computed from the definitions, not text of the vocabulary:</b> the curve, p = P − S cos(2ωt − φ); its swing from P − S to P + S; the shares of the period; and the two parts, one with a mean of P that is never negative, one with a mean of zero and an amplitude of Q. ' +
    'Reading Q as the size of the swing that carries no net energy is the episode\'s. <b>Physics:</b> while p is positive, energy flows into the element, with the current counted as the entry counts it. ' +
    '<b>Assumed:</b> the apparent power and the cosine, which open on the episode\'s example. Sine waves only: distorted waveforms are left out.</p>';
  return out;
}

/* part 2: the right triangle of P, Q and S, to scale */
function pqsTri(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 230 : 250, L = nar ? 22 : 40, R = nar ? 112 : 140, T = 30, B = 44, pw = W - L - R, ph = H - T - B, cw = nar ? 7.6 : 8.5;
  var s = Math.min(pw / Math.max(C.P, 1e-6), ph / Math.max(C.Qabs, 1e-6)), bx = C.P * s, by = C.Qabs * s, up = !C.lead;
  var x0 = L, x1 = L + bx, yb = up ? T + (ph + by) / 2 : T + (ph - by) / 2, ya = up ? yb - by : yb + by, mx = (x0 + x1) / 2, my = (yb + ya) / 2, t, w, r = 26;
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="A right triangle, to scale. One leg is the active power, ' + tidy(C.P) + ' MW. The other leg is the reactive power, ' + pqsQ(C.Q) +
    ' Mvar, drawn ' + (up ? 'upwards' : 'downwards') + '. The long side is the apparent power, ' + tidy(C.S) + ' MVA. The angle between the active power and the apparent power is ' + tidy(C.deg) + ' degrees.">';
  if (bx > 14 && by > 14) out += '<path class="bc-grid strong" d="M' + f1(x1 - 10) + ' ' + f1(yb) + 'V' + f1(yb + (up ? -10 : 10)) + 'H' + f1(x1) + '"/>';
  if (C.deg >= 12 && C.deg <= 80 && bx > 60 && by > 28) {
    out += '<path class="bc-grid strong" d="M' + f1(x0 + r) + ' ' + f1(yb) + 'A' + r + ' ' + r + ' 0 0 ' + (up ? 0 : 1) + ' ' + f1(x0 + r * Math.cos(C.a)) + ' ' + f1(yb + (up ? -1 : 1) * r * Math.sin(C.a)) + '"/>';
    out += '<text class="bc-ax" x="' + f1(x0 + (r + 9) * Math.cos(C.a / 2)) + '" y="' + f1(yb + (up ? -1 : 1) * (r + 9) * Math.sin(C.a / 2) + 4) + '">φ</text>';
  }
  out += '<path class="bc-other rs-ramp" d="M' + f1(x0) + ' ' + f1(yb) + 'L' + f1(x1) + ' ' + f1(ya) + '"/>';
  out += '<path class="oh-lim" d="M' + f1(x1) + ' ' + f1(yb) + 'V' + f1(ya) + '"/><path class="bc-sel" d="M' + f1(x0) + ' ' + f1(yb) + 'H' + f1(x1) + '"/>';
  t = 'P = ' + tidy(C.P) + ' MW'; if (bx < t.length * cw + 8) t = 'P';
  out += '<text class="oh-t on" x="' + f1(Math.max(mx, x0 + 6)) + '" y="' + f1(up ? yb + 19 : yb - 9) + '" text-anchor="middle">' + t + '</text>';
  t = 'Q = ' + pqsQ(C.Q) + ' Mvar'; if (x1 + 9 + t.length * cw > W - 3) t = 'Q';
  out += '<text class="oh-t ef-l1" x="' + f1(x1 + 9) + '" y="' + f1(my + 4) + '">' + t + '</text>';
  t = 'S = ' + tidy(C.S) + ' MVA'; w = t.length * cw;
  if (by < 44 || mx - 10 - w < 3) { if (by >= 30 && bx >= 30) out += '<text class="oh-t" x="' + f1(mx - 9) + '" y="' + f1(my + (up ? -7 : 16)) + '" text-anchor="end">S</text>'; }
  else out += '<text class="oh-t" x="' + f1(mx - 10) + '" y="' + f1(my + (up ? -8 : 17)) + '" text-anchor="end">' + t + '</text>';
  out += '<text class="bc-ax dim" x="' + f1(W / 2) + '" y="' + (H - 8) + '" text-anchor="middle">to scale · watts to the right · vars ' + (up ? 'upwards' : 'downwards') + '</text>';
  return out + '</svg>';
}
function pqsOutB(b) {
  var C = pqsCalc(b), pT = tidy(C.P), qT = tidy(C.Qabs), sT = tidy(C.S), sign = C.Qabs === 0 ? 'zero' : C.lead ? 'negative' : 'positive';
  var out = '<div class="bench-read">' + bigRead('Apparent power S: the long side of a right triangle', sT, 'MVA', '√(P² + Q²) · √(' + pT + '² + ' + qT + '²) · the modulus of the complex power P + jQ · IEV 131-11-39, 131-11-41') +
    '<div class="read-side"><span class="read-l">In line, the two legs would give</span><span class="read-t">' + tidy(C.P + C.Qabs) + ' <small>' + pT + ' + ' + qT + (C.P === 0 || C.Qabs === 0 ? ' · one leg is zero here, so the long side equals the other' : ' · but they stand at a right angle, and the long side is ' + sT) + ' · computed</small></span>' +
    '<span class="read-l gap">Active factor, P ÷ S</span><span class="read-t">' + tidy(C.c) + ' <small>the cosine of the displacement angle · 131-11-49 · in everyday use: the power factor (see the notes)</small></span>' +
    '<span class="read-l gap">Reactive factor, Q ÷ S</span><span class="read-t">' + pqsQ(C.Q / C.S) + ' <small>the sine of the displacement angle · 131-11-50</small></span>' +
    '<span class="read-l gap">The sign of Q</span><span class="read-t">' + sign + ' <small>' + (C.Qabs === 0 ? 'the current is in step with the voltage' : C.lead ? 'the current leads the voltage, as with a capacitor' : 'the current lags the voltage, as with a coil') + ' · computed from S = U × I*</small></span></div></div>';
  out += '<div class="bench-chart">' + pqsTri(C) + '</div>' + chartKey([['key-sel', 'Active power P, in watts'], ['key-lim', 'Reactive power Q, in vars'], ['key-other', 'Apparent power S, in volt-amperes']]);
  out += '<div class="tbl kv wrap"><table><caption>The right triangle (computed from the definitions; the squares from the unrounded figures)</caption><tbody>' + kvRows([
    ['P² + Q²: ' + pT + '² + ' + qT + '²', tidy(C.P * C.P) + ' + ' + tidy(C.Qabs * C.Qabs) + ' = ' + tidy(C.S * C.S)],
    ['S²: ' + sT + '²', tidy(C.S * C.S)],
    ['Active factor, P ÷ S: the cosine of ' + tidy(C.deg) + '°', tidy(C.c)],
    ['Reactive factor, Q ÷ S: its sine', pqsQ(C.Q / C.S)],
    ['Non-active power, √(S² − P²) (131-11-43)', qT + ' Mvar'],
    ['The two legs added as plain numbers', tidy(C.P + C.Qabs) + (Math.abs(C.P + C.Qabs - C.S) < 1e-9 ? '' : ', not ' + sT)]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the vocabulary (paraphrased):</b> under sinusoidal conditions the complex power of a linear two-terminal element is its voltage phasor times the complex conjugate of its current phasor, and it equals P + jQ (131-11-39). ' +
    'The active power is its real part (131-11-42), the reactive power its imaginary part (131-11-44) and the apparent power its modulus (131-11-41). So P and Q are the two legs of a right triangle, and S is its long side. ' +
    'The active factor is P ÷ S, the cosine of the displacement angle; the reactive factor is Q ÷ S, its sine (131-11-49, 131-11-50). The non-active power is the square root of S² − P² and, under sinusoidal conditions, the absolute value of Q (131-11-43). ' +
    '<b>Computed from S = U × I*:</b> with the conjugate on the current, a coil takes positive Q and a capacitor negative Q. ' +
    '<b>Everyday names:</b> “the power triangle”, and “power factor” for the cosine. The entry for the power factor (131-11-46) could not be opened on Electropedia; the notes say what is known of it. The bench rests on the active factor.</p>';
  return out;
}

/* part 3: two elements on one voltage: their complex powers one after the other, and the sum */
function pqsSum(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 230 : 250, L = nar ? 20 : 36, R = nar ? 20 : 36, T = 34, B = 34, pw = W - L - R, ph = H - T - B;
  var xm = Math.max(C.P, C.Pt, 1e-6), ymax = Math.max(0, C.Q, C.Qt), ymin = Math.min(0, C.Q, C.Qt), ys = ymax - ymin;
  var s = Math.min(pw / xm, ph / Math.max(ys, 1e-6)), ox = L + (pw - xm * s) / 2, oy = T + (ph - ys * s) / 2 + ymax * s;
  function X(p) { return f1(ox + p * s); }
  function Y(q) { return f1(oy - q * s); }
  var what = C.kind === 'cap' ? 'a capacitor bank of ' + tidy(C.S2) + ' Mvar' : C.kind === 'coil' ? 'a shunt reactor of ' + tidy(C.S2) + ' Mvar' : 'a second load of ' + tidy(C.S2) + ' MVA';
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Two complex powers drawn one after the other, to scale, with watts to the right and vars upwards. The load of part 1, ' + tidy(C.S) +
    ' MVA, is followed by ' + what + '. The line from the start to the end is the two together: ' + tidy(C.Pt) + ' MW, ' + pqsQ(C.Qt) + ' Mvar and ' + tidy(C.St) + ' MVA.">';
  out += '<path class="bc-grid strong" d="M' + L + ' ' + Y(0) + 'H' + (L + pw) + '"/>';
  out += '<path class="bc-other rs-ramp" d="M' + X(0) + ' ' + Y(0) + 'L' + X(C.P) + ' ' + Y(C.Q) + '"/><path class="oh-lim" d="M' + X(C.P) + ' ' + Y(C.Q) + 'L' + X(C.Pt) + ' ' + Y(C.Qt) + '"/>';
  out += '<path class="bc-sel" d="M' + X(0) + ' ' + Y(0) + 'L' + X(C.Pt) + ' ' + Y(C.Qt) + '"/>';
  out += '<circle class="bc-dot dim" cx="' + X(C.P) + '" cy="' + Y(C.Q) + '" r="4.5"/><circle class="bc-dot" cx="' + X(C.Pt) + '" cy="' + Y(C.Qt) + '" r="5.5"/>';
  out += '<text class="oh-t on" x="' + (W - R) + '" y="18" text-anchor="end">' + tidy(C.S) + ' MVA and ' + tidy(C.S2) + ' MVA → ' + tidy(C.St) + ' MVA</text>';
  out += '<text class="bc-ax dim" x="' + f1(W / 2) + '" y="' + (H - 8) + '" text-anchor="middle">to scale · watts to the right · vars upwards</text>';
  return out + '</svg>';
}
function pqsOutC(b) {
  var C = pqsCalc(b), name = C.kind === 'cap' ? 'A capacitor bank' : C.kind === 'coil' ? 'A shunt reactor' : 'A second load', same = Math.abs(C.St - C.line) < 1e-6;
  var degT = C.St > 1e-9 ? Math.acos(Math.min(1, C.Pt / C.St)) * 180 / Math.PI : 0;
  var out = '<div class="bench-read">' + bigRead('The two together: apparent power', tidy(C.St), 'MVA', '√(' + tidy(C.Pt) + '² + ' + tidy(Math.abs(C.Qt)) + '²) · ' +
      (same ? 'here the two add in line' : 'not ' + tidy(C.S) + ' + ' + tidy(C.S2) + ' = ' + tidy(C.line)) + ' · computed on assumed loads') +
    '<div class="read-side"><span class="read-l">Watts add</span><span class="read-t">' + tidy(C.Pt) + ' MW <small>' + tidy(C.P) + ' + ' + tidy(C.P2) + '</small></span>' +
    '<span class="read-l gap">Vars add, with their sign</span><span class="read-t">' + pqsQ(C.Qt) + ' Mvar <small>' + pqsQ(C.Q) + (C.Q2 < 0 ? ' − ' : ' + ') + tidy(Math.abs(C.Q2)) + '</small></span>' +
    '<span class="read-l gap">Volt-amperes, in line</span><span class="read-t">' + tidy(C.line) + ' MVA <small>' + tidy(C.S) + ' + ' + tidy(C.S2) + (same ? ' · the same as the two together: both have the same angle' : ' · not what the two take together') + '</small></span>' +
    '<span class="read-l gap">Together, P ÷ S</span><span class="read-t">' + (C.St > 1e-9 ? tidy(C.Pt / C.St) : '–') + ' <small>' + (C.St > 1e-9 ? 'the active factor of the sum · ' + tidy(degT) + '°' + (C.Qt < 0 ? ', the current leading' : C.Qt > 0 ? ', the current lagging' : '') : 'nothing is left of either') + '</small></span></div></div>';
  out += '<div class="bench-chart">' + pqsSum(C) + '</div>' + chartKey([['key-other', 'The load of part 1: ' + tidy(C.S) + ' MVA'], ['key-lim', name + ': ' + tidy(C.S2) + ' MVA'], ['key-sel', 'The two together: ' + tidy(C.St) + ' MVA']]);
  if (C.kind === 'cap' && C.Q > 0 && C.Qt < 0) out += '<p class="chart-note">This bank is larger than the vars of the load: the sum has changed its sign, and the volt-amperes stand above their lowest value, ' + tidy(C.Pt) + ' MVA, again.</p>';
  out += '<div class="tbl kv wrap"><table><caption>Two elements on one voltage (computed on assumed loads)</caption><tbody>' + kvRows([
    ['The load of part 1', tidy(C.P) + ' MW · ' + pqsQ(C.Q) + ' Mvar · ' + tidy(C.S) + ' MVA'],
    [name, tidy(C.P2) + ' MW · ' + pqsQ(C.Q2) + ' Mvar · ' + tidy(C.S2) + ' MVA'],
    ['Together, the watts: they add', tidy(C.Pt) + ' MW'],
    ['Together, the vars: they add, with their sign', pqsQ(C.Qt) + ' Mvar'],
    ['Together, the volt-amperes: worked out again', tidy(C.St) + ' MVA'],
    ['The two apparent powers in line', tidy(C.line) + ' MVA']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>Computed on assumed loads, not text of a standard:</b> two elements stand side by side on one voltage. Their currents add (Kirchhoff\'s current law), so their complex powers add: the watts add, the vars add with their sign, and the volt-amperes are worked out again from the two sums. ' +
    'In line, the apparent powers add only when both elements have the same angle. A capacitor bank and a shunt reactor are taken without loss. ' +
    '<b>From the SI Brochure (BIPM, 9th edition; paraphrased):</b> 1 var = 1 V A = 1 W, the var being a special name for the unit of reactive power (Table 8, with its footnote); the watt is J/s (Table 4). ' +
    'Several quantities can share one unit, so the unit alone should not be used to say which quantity is meant; special names help to tell quantities of the same dimension apart (2.3.4). ' +
    '<b>A reading of the episode, not text of a standard:</b> watt says active, volt-ampere says apparent, var says reactive. The Brochure gives the general rule and the vocabulary gives the units; putting the two together is the episode\'s.</p>';
  return out;
}

/* part 4: the rated power of a winding fixes its rated current */
function pqsOutD(b) {
  var C = pqsCalc(b), nar = chartNarrow(), srT = pctPow(C.Sr), urT = pctKv(C.Ur), more = C.S4 > C.S + 1e-9, chg = Math.abs(C.S4 - C.S) / C.S * 100, share = C.I1 / C.Ir * 100, share4 = C.I4 / C.Ir * 100;
  var dq = Math.abs(C.Qabs - C.Q4), same = 'The same ' + tidy(C.P) + ' MW at a cosine of ' + tidy(C.c4);
  var out = '<div class="bench-read">' + bigRead('Rated current of the winding', pctN(C.Ir), 'A', 'Sr ÷ (√3 × Ur) · ' + srT + ' ÷ (√3 × ' + urT + ') · IEC 60076-1:2011, 3.4.7, note 1 · computed') +
    '<div class="read-side"><span class="read-l">The load of part 1 draws</span><span class="read-t">' + pqsAmp(C.I1) + ' <small>' + tidy(C.S) + ' MVA at ' + urT + ' · ' + pqsP1(share) + ' % of the rated current, whatever the angle · computed</small></span>' +
    '<span class="read-l gap">' + same + '</span><span class="read-t">' + pqsAmp(C.I4) + ' <small>' + (C.P === 0 ? 'the load of part 1 delivers no watts' : tidy(C.S4) + ' MVA and ' + tidy(C.Q4) + ' Mvar · ' + (chg < 0.05 ? 'the same current' : pqsP1(chg) + ' % ' + (more ? 'more' : 'less') + ' current')) + ' · assumed and computed, not text of a standard</small></span>' +
    '<span class="read-l gap">The vars differ by</span><span class="read-t">' + tidy(dq) + ' Mvar <small>' + tidy(C.Qabs) + ' against ' + tidy(C.Q4) + (!C.lead && C.Qabs > C.Q4 + 1e-9 ? ' · the size of a capacitor bank that makes this difference' : '') + ' · arithmetic, not a design</small></span></div></div>';
  out += '<div class="bench-chart">' + pctBars([
    { head: nar ? 'Rated current' : 'Rated current of the winding', full: pqsAmp(C.Ir), frac: 1, label: srT + ' at ' + urT },
    { head: 'The load of part 1', full: pqsP1(share) + ' % of it', frac: share / 100, label: pqsAmp(C.I1) + ' · ' + tidy(C.S) + ' MVA · ' + tidy(C.P) + ' MW at ' + tidy(C.c) },
    { head: nar ? 'Same watts at ' + tidy(C.c4) : same, full: pqsP1(share4) + ' % of it', frac: share4 / 100, label: pqsAmp(C.I4) + ' · ' + tidy(C.S4) + ' MVA · ' + tidy(C.P) + ' MW at ' + tidy(C.c4) }
  ], 'Three bars of current. The rated current of a winding of ' + srT + ' at ' + urT + ' is ' + pqsAmp(C.Ir) + '. The load of part 1 draws ' + pqsAmp(C.I1) + ', ' + pqsP1(share) + ' per cent of it. The same watts at a cosine of ' + tidy(C.c4) + ' draw ' + pqsAmp(C.I4) + ', ' + pqsP1(share4) + ' per cent of it.') + '</div>';
  if (share > 100.05) out += '<p class="chart-note">The load of part 1 is above the rated power of this winding, so its bar is full. What a transformer may carry beyond its rated power was not read for the episode.</p>';
  out += '<div class="tbl kv wrap"><table><caption>Three loads of ' + srT + ', one current (computed)</caption><tbody>' + kvRows([
    [pqsPow(C.Sr, 'W') + ' alone, at a cosine of 1', srT + ' · ' + pqsAmp(C.Ir)],
    [pqsPow(0.8 * C.Sr, 'W') + ' and ' + pqsPow(0.6 * C.Sr, 'var') + ', at a cosine of 0.8', srT + ' · ' + pqsAmp(C.Ir)],
    [pqsPow(C.Sr, 'var') + ' alone, at a cosine of 0', srT + ' · ' + pqsAmp(C.Ir)],
    ['Rated power of the winding, Sr (assumed)', srT],
    ['Rated voltage of the winding, Ur (assumed)', urT]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard (IEC 60076-1:2011; paraphrased):</b> the rated power of a winding is an apparent power: a conventional value that fixes the rated current of the winding once its rated voltage is given; both windings of a two-winding transformer have the same rated power (3.4.6 with its note, read in the IEC\'s own sample). ' +
    'For a three-phase winding the rated current is the rated power divided by √3 times the rated voltage (3.4.7, note 1, read in the full text). ' +
    '<b>Computed:</b> every current; the three loads with one current; the same watts at another cosine. <b>Taken by the bench:</b> the load of part 1 is the three-phase load of the winding, at its rated voltage. ' +
    '<b>A reading of the episode, not text of the standard:</b> the winding carries the same current whether its volt-amperes are watts or vars, and that is why its plate says MVA. ' +
    '<b>Not said here:</b> what a transformer may carry beyond its rated power, any required power factor, a tariff, or the design of a compensation. The last figure at the side is arithmetic only.</p>';
  return out;
}
function bPqs(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults(), kind = String(s.ik) === 'coil' ? 'coil' : String(s.ik) === 'load' ? 'load' : 'cap';
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-pqs">' + toolHead(data, b, ctx, 'IEC 60050-131', page) +
    part(1, 'One voltage, one current: three powers', 'IEC 60050-131 · 131-11-30 · -41 · -42 · -44 · sine waves · assumed values',
      benchSlider(s, 'is', 'Apparent power, ' + sy('S = U × I')) + benchSlider(s, 'ic', 'Cosine of the displacement angle, ' + sy('cos φ')) +
      '<div><span class="ctl-l">The current, against the voltage</span>' + benchPick(s, 'iw', [['lag', 'Lags'], ['lead', 'Leads']], 'n2 txt') + '</div>' +
      '<div><span class="ctl-l">Draw</span>' + benchPick(s, 'ig', [['whole', 'The power p'], ['parts', 'Its two parts']], 'n2 txt') + '</div>', 'pqs-out-a', pqsOutA(s)) +
    part(2, 'The right triangle', '131-11-39 · 131-11-49 · 131-11-50 · computed',
      '<p class="fine">This part has no setting of its own. It draws the three powers of part 1 as the two legs and the long side of one triangle.</p>', 'pqs-out-b', pqsOutB(s)) +
    part(3, 'They do not add alike', 'computed on assumed loads · SI Brochure, Table 8 · 2.3.4',
      '<div><span class="ctl-l">Beside the load of part 1, on the same voltage</span>' + benchPick(s, 'ik', [['cap', 'A capacitor bank'], ['coil', 'A shunt reactor'], ['load', 'A second load']], 'n1 txt') + '</div>' +
      (kind === 'load' ? benchSlider(s, 'ia', 'The second load, ' + sy('S')) + benchSlider(s, 'ib', 'Its cosine, the current lagging') : benchSlider(s, 'iq', kind === 'cap' ? 'The capacitor bank' : 'The shunt reactor')), 'pqs-out-c', pqsOutC(s)) +
    part(4, 'On the plate: MVA fixes the current', 'IEC 60076-1:2011, 3.4.6 · 3.4.7 · computed',
      benchSlider(s, 'ir', 'Rated power of the winding, ' + sy('S<sub>r</sub>')) + benchSlider(s, 'iv', 'Rated voltage of the winding, ' + sy('U<sub>r</sub>')) + benchSlider(s, 'ie', 'The same watts at another cosine') + benchReset('pqs'), 'pqs-out-d', pqsOutD(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.pqs = [['pqs-out-a', pqsOutA], ['pqs-out-b', pqsOutB], ['pqs-out-c', pqsOutC], ['pqs-out-d', pqsOutD]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.pqs = {
  eyebrow: 'IEC 60050-131 · SI Brochure · IEC 60076-1:2011, 3.4.6 · sine waves only · computed figures marked',
  title: '40 MW, 30 Mvar, 50 MVA: why 40 + 30 is not 50',
  text: 'One feeder, one instant, three readings of power, and all three are right. Set an apparent power and a cosine, and read the other two as the vocabulary defines them: the watts as the mean of voltage times current, the vars as the part that carries no net energy. See the three as one right triangle. Add a capacitor bank, a shunt reactor or a second load, and find which of the three add up. Then read what the MVA on a transformer plate fixes: the current. Sine waves only. Every figure here is assumed or computed, and marked so.',
  notes: [
    'What was read. The International Electrotechnical Vocabulary, IEC 60050-131, with the entries on power as its Amendment 2:2013 replaced them. On the entries\' own pages on Electropedia: 131-11-39 (complex power), 131-11-41 (apparent power), 131-11-42 (active power), 131-11-43 (non-active power), 131-11-48 (displacement angle), 131-11-49 (active factor) and 131-11-50 (reactive factor). In the publisher\'s sample of the amendment, read twice: 131-11-30 (instantaneous power), 131-11-44 (reactive power) and 131-11-45 (var). The SI Brochure of the BIPM, 9th edition, in French and in English: Table 4, Table 8 with its footnote, and 2.3.4. IEC 60076-1:2011: 3.4.6 with its note in the IEC\'s own sample, and 3.4.7, note 1, in the full text. Everything is given in paraphrase.',
    'Sine waves only. The vocabulary defines reactive power for a linear two-terminal element under sinusoidal conditions. Distorted waveforms need more and are left out; IEEE Std 1459 was not read.',
    'One element, or three phases. The curve of part 1 is that of one two-terminal element, as the definitions are written. For a symmetric polyphase element under symmetric conditions the instantaneous power does not depend on time and equals the active power (IEV 141-02-14, note): the three pulsations cancel. The feeder at the opening of the episode is three-phase, and so is the winding of part 4.',
    'Three readings, marked as readings. They are the episode\'s, not text of a standard: Q as the size of the swing that carries no net energy (computed from the definitions); the unit as a label for the quantity (the SI Brochure gives the general rule, the vocabulary the units); and the same current in the winding as the reason for MVA on a plate.',
    'The power factor. Its entry in the vocabulary (131-11-46) could not be opened on Electropedia. Two databases that quote the entry agree: under periodic conditions, the ratio of the absolute value of the active power to the apparent power. The bench therefore rests the cosine on the active factor (131-11-49), which was read on Electropedia, and uses “power factor” only as the everyday name.',
    'The sign of Q. With the conjugate on the current in the complex power (131-11-39), a coil takes positive Q and a capacitor negative Q: computed from S = U × I*, not a sentence of the vocabulary. On the bench a lagging current gives a positive Q, drawn upwards.',
    'The units. The vocabulary writes “voltampere” and gives the var as its special name for reactive and non-active power: 1 var := 1 VA (131-11-45). The SI Brochure: 1 var = 1 V A = 1 W (Table 8). One dimension, three names.',
    'Other plates. A transformer winding carries a rated power that is an apparent power (IEC 60076-1:2011, 3.4.6). The rated power of a shunt reactor is the reactive power specified for operation at rated voltage and rated frequency (IEC 60076-6:2007, 7.3.3, read for episode #18). The rated output of a current transformer is given in VA (IEC 61869-2:2012, 5.5.201, read for episode #11). What a rating plate must carry (IEC 60076-1:2011, 8.2) was not read again for this episode.',
    'Choices of the bench, and what is not here. The start values are the episode\'s example, which is assumed: 50 MVA at a cosine of 0.8 with the current lagging (40 MW, 30 Mvar, 36.87°), a capacitor bank of 30 Mvar beside it, a winding of 50 MVA at 132 kV (218.7 A) and the same 40 MW at a cosine of 0.95. The lists of rated powers and voltages are round values of the bench, not read in a standard. Not here: who introduced the var, IEC 80000-6 and IEC 60027-1 (not read), tariffs, any required power factor, the design of a compensation, and what a transformer may carry beyond its rated power. The bench calls no power factor good or bad; it is not a design or a specification.'
  ]
};

/* The bench for episode 36: the voltage ratio test of a power transformer ("the turns ratio test"), tap by tap.
   Basis: the fact-check table of the day (project doc day-36-voltage-ratio-test.md, 28 December 2026; confirmed-only rule).
   IEC 60076-1:2011 (edition 3.0): 3.4.3 with note 1, 3.4.4 and 3.5.1 to 3.5.4 in the IEC's own sample pages, which run to 3.5.4;
   3.5.5, 3.5.8, 3.11.1, 6.1, clause 10 with Table 1 (item 2, three rows), 11.1.1, 11.1.2.1 and 11.3 in the full text in two copies
   that agree. IEC 60076-8:1997 (the application guide), clause 6 and 6.2: read only in search passages of one full-text copy; the
   formula of 6.2 was not seen, so part 4 uses the relation as the passages word it (the difference between the induced no-load
   voltages drives the current through the sum of the two impedances) and is marked "not a statement of the standard".
   The standard names no instrument, circuit, supply voltage or accuracy for the test, gives no reason for the rule of one tenth of
   the impedance, and clause 10 does not diagnose: the bench says "inside" or "outside" the tolerance and nothing about a cause.
   Earlier text of IEC 60076-1 ("declared ratio"; other tappings "to be agreed") is still in circulation and was not used.
   Assumed, and said to be: the design in whole turns (the turns of one phase of each winding, taken as giving the voltage ratio
   directly; the connection symbol is episode 17), the reading, and every start value. The lists of voltages and of tapping steps
   are round values that were not read in a standard.
   The reading of part 3 is set against its reference, the one that Table 1 names for the chosen tapping, so that "inside" or
   "outside" never depends on how the assumed turns happen to round; the same reading is then shown against the tapping voltage
   ratio of part 1, and the two figures differ. */

var RATIO_U = [0.4, 0.69, 3.3, 6.6, 11, 13.8, 20, 22, 33, 66, 110, 132, 220, 230, 275, 380, 400, 500]; /* rated voltage of a winding, kV */
var RATIO_STEP = [0.5, 0.625, 0.75, 1, 1.25, 1.5, 2, 2.5]; /* one tapping step, in per cent */
BENCH_NUM.lh = [0, RATIO_U.length - 1, 1, 11];
BENCH_NUM.ll = [0, RATIO_U.length - 1, 1, 8];
BENCH_NUM.ln = [0, 16, 1, 8];
BENCH_NUM.ls = [0, RATIO_STEP.length - 1, 1, 4];
BENCH_PICK.lw = ['hv', 'lv']; BENCH_START.lw = 'hv';
BENCH_NUM.lt = [1, 33, 1, 1];
BENCH_NUM.lz = [1, 25, 0.5, 12];
BENCH_NUM.lv = [50, 400, 1, 119];
BENCH_NUM.lr = [-1, 1, 0.01, 0.12];
BENCH_PICK.ld = ['tol', 'step', 'own']; BENCH_START.ld = 'tol';
BENCH_REDRAW.ld = 1; /* the slider of the own figure is shown only when that choice is made */
BENCH_NUM.le = [0.1, 3, 0.1, 1];
TOOL_KEYS.ratio = ['lh', 'll', 'ln', 'ls', 'lw', 'lt', 'lz', 'lv', 'lr', 'ld', 'le'];

function ratioCalc(b) {
  function pos(v, list) { return Math.max(0, Math.min(list.length - 1, Math.round(Number(v) || 0))); }
  function within(v, lo, hi, d) { var x = Number(v); return isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; }
  var u1 = RATIO_U[pos(b.lh, RATIO_U)], u2 = RATIO_U[pos(b.ll, RATIO_U)], HV = Math.max(u1, u2), LV = Math.min(u1, u2), rated = HV / LV;
  var n = Math.round(within(b.ln, 0, 16, 8)), step = RATIO_STEP[pos(b.ls, RATIO_STEP)], count = 2 * n + 1;
  var t = Math.round(within(b.lt, 1, count, 1)), k = n + 1 - t, f = 1 + k * step / 100, hvTap = String(b.lw) !== 'lv';
  function at(kk) { var ff = 1 + kk * step / 100; return hvTap ? rated * ff : rated / ff; }
  var tvr = at(k), z = within(b.lz, 1, 25, 12), tolP = Math.min(0.5, z / 10), win = z / 10 < 0.5 - 1e-9 ? 'b' : z / 10 > 0.5 + 1e-9 ? 'a' : 'ab';
  /* the assumed design: whole turns */
  var N2 = Math.round(within(b.lv, 50, 400, 119)), N1 = Math.max(1, Math.round(rated * N2)), base = hvTap ? N1 : N2, sExact = step / 100 * base, s = Math.max(1, Math.round(sExact));
  var turns = base + k * s, design = hvTap ? turns / N2 : N1 / turns, design0 = N1 / N2;
  var principal = k === 0, ref = principal ? rated : design, tol = principal ? tolP : 0.5;
  var r = Math.round(within(b.lr, -1, 1, 0.12) * 100) / 100, reading = ref * (1 + r / 100), dev = r, inside = Math.abs(dev) <= tol + 1e-9;
  var mode = BENCH_PICK.ld.indexOf(String(b.ld)) < 0 ? BENCH_START.ld : String(b.ld), own = within(b.le, 0.1, 3, 1);
  var diff = mode === 'tol' ? 2 * tolP : mode === 'step' ? step : own;
  return {
    HV: HV, LV: LV, rated: rated, n: n, step: step, count: count, t: t, k: k, f: f, hvTap: hvTap, tvr: tvr, top: at(n), bottom: at(-n), at: at,
    tapV: (hvTap ? HV : LV) * f, z: z, tolP: tolP, win: win, loP: rated * (1 - tolP / 100), hiP: rated * (1 + tolP / 100),
    N1: N1, N2: N2, sExact: sExact, s: s, turns: turns, design: design, design0: design0, principal: principal, ref: ref, tol: tol,
    lo: ref * (1 - tol / 100), hi: ref * (1 + tol / 100), r: r, reading: reading, dev: dev, inside: inside,
    nameDev: (reading - tvr) / tvr * 100, designDev: (design - tvr) / tvr * 100,
    mode: mode, own: own, diff: diff, circ: diff / (2 * z) * 100, circTol: tolP / z * 100, circStep: step / (2 * z) * 100, circHalf: 50 / z
  };
}
/* a ratio with four figures that mean something: 4.000, 12.008, 330.00, 1250.0 */
function ratioR(x) { return x < 100 ? num(x, 3) : x < 1000 ? num(x, 2) : num(x, 1); }
function ratioP(p) { return tidy(p) + ' %'; }
/* a tapping factor: 1.1, 1.0125, 0.99375 */
function ratioF(f) { return String(parseFloat(f.toFixed(5))); }
function ratioSigned(p) { var v = Math.round(Math.abs(p) * 100 + 1e-7) / 100; return (v === 0 ? '' : p < 0 ? '−' : '+') + v.toFixed(2) + ' %'; }
function ratioWarn(t) { return '<span class="warn">' + t + '</span>'; }
function ratioTapWords(C) {
  return C.principal ? 'the principal tapping' : (C.k > 0 ? 'a plus tapping, ' : 'a minus tapping, ') + Math.abs(C.k) + (Math.abs(C.k) === 1 ? ' step ' : ' steps ') + (C.k > 0 ? 'above' : 'below') + ' the principal one';
}
BENCH_SHOW.lh = function (b) { return tidy(RATIO_U[Math.max(0, Math.min(RATIO_U.length - 1, Math.round(Number(b.lh) || 0)))]) + ' kV'; };
BENCH_SHOW.ll = function (b) { return tidy(RATIO_U[Math.max(0, Math.min(RATIO_U.length - 1, Math.round(Number(b.ll) || 0)))]) + ' kV'; };
BENCH_SHOW.ln = function (b) { var C = ratioCalc(b); return '± ' + C.n + ' · ' + C.count + (C.count === 1 ? ' tapping' : ' tappings'); };
BENCH_SHOW.ls = function (b) { return ratioP(ratioCalc(b).step); };
BENCH_SHOW.lt = function (b) { var C = ratioCalc(b); return C.t + ' of ' + C.count; };
BENCH_SHOW.lz = function (b) { return ratioP(ratioCalc(b).z); };
BENCH_SHOW.lv = function (b) { return String(ratioCalc(b).N2); };
BENCH_SHOW.lr = function (b) { return ratioSigned(ratioCalc(b).r); };
BENCH_SHOW.le = function (b) { return ratioP(ratioCalc(b).own); };

/* part 1: the tapping voltage ratio of every tapping, as marks against the tapping number */
function ratioSteps(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 220 : 240, L = nar ? 50 : 58, R = 14, T = 30, B = 38, pw = W - L - R, ph = H - T - B, i, kk, v, x, y;
  var hi = Math.max(C.top, C.bottom), lo = Math.min(C.top, C.bottom), pad = (hi - lo) * 0.12 || hi * 0.02, y0 = lo - pad, y1 = hi + pad, slot = pw / C.count, half = Math.max(2, Math.min(9, slot * 0.36));
  function X(tt) { return L + (tt - 0.5) * slot; }
  function Y(q) { return T + (y1 - q) / (y1 - y0) * ph; }
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (C.count === 1 ? 'No tapping range: one connection, with the rated voltage ratio of ' + ratioR(C.rated) + '.' : 'The tapping voltage ratio of the ' + C.count + ' tappings, from ' + ratioR(C.top) +
    ' on tapping 1 to ' + ratioR(C.bottom) + ' on tapping ' + C.count + '. Tapping ' + C.t + ': ' + ratioR(C.tvr) + '.') + '">';
  var marks = C.count === 1 ? [C.rated] : [hi, C.rated, lo];
  for (i = 0; i < marks.length; i++) out += '<path class="bc-grid' + (marks[i] === C.rated ? ' strong' : '') + '" d="M' + L + ' ' + f1(Y(marks[i])) + 'H' + (L + pw) + '"/><text class="bc-ax' + (marks[i] === C.rated ? '' : ' dim') + '" x="' + (L - 7) + '" y="' + f1(Y(marks[i]) + 4) + '" text-anchor="end">' + ratioR(marks[i]) + '</text>';
  x = X(C.n + 1);
  out += '<path class="zn-proj" d="M' + f1(x) + ' ' + T + 'V' + (T + ph) + '"/>';
  for (i = 1; i <= C.count; i++) {
    kk = C.n + 1 - i; v = C.at(kk); x = X(i); y = Y(v);
    if (i !== C.t) out += '<path class="bc-other" d="M' + f1(x - half) + ' ' + f1(y) + 'H' + f1(x + half) + '"/>';
  }
  x = X(C.t); y = Y(C.tvr);
  out += '<path class="zn-proj" d="M' + f1(x) + ' ' + f1(y) + 'V' + (T + ph) + '"/><path class="bc-sel" d="M' + f1(x - half) + ' ' + f1(y) + 'H' + f1(x + half) + '"/><circle class="bc-dot" cx="' + f1(x) + '" cy="' + f1(y) + '" r="6.5"/>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  /* the marks run from one corner of the plot to the opposite one, so the figure of the chosen tapping stands above the frame */
  out += '<text class="oh-t on" x="' + (L + pw) + '" y="18" text-anchor="end">' + (C.count === 1 ? 'the only connection' : 'tapping ' + C.t) + ': ' + ratioR(C.tvr) + '</text>';
  out += '<text class="bc-ax" x="' + f1(X(1)) + '" y="' + (T + ph + 16) + '" text-anchor="' + (C.count === 1 ? 'middle' : 'start') + '">1</text>';
  if (C.count > 1) out += '<text class="bc-ax" x="' + f1(X(C.count)) + '" y="' + (T + ph + 16) + '" text-anchor="end">' + C.count + '</text><text class="bc-ax dim" x="' + f1(X(C.n + 1)) + '" y="' + (T + ph + 16) + '" text-anchor="middle">' + (C.n + 1) + '</text>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 5) + '" text-anchor="middle">' + (nar ? 'Tapping number · dashed: the principal one' : 'Tapping number · the dashed line is the principal tapping') + '</text>';
  return out + '</svg>';
}
function ratioOutA(b) {
  var C = ratioCalc(b), hv = tidy(C.HV) + ' kV', lv = tidy(C.LV) + ' kV', range = '± ' + C.n + ' × ' + ratioP(C.step);
  var note = C.n === 0 ? hv + ' / ' + lv : C.hvTap ? '(' + tidy(C.HV) + ' ' + range + ') / ' + lv : lv + ' ' + range + ', with ' + hv + ' untapped';
  var how = C.principal ? ratioR(C.rated) + ' · the rated voltage ratio itself' : ratioR(C.rated) + (C.hvTap ? ' × ' : ' ÷ ') + ratioF(C.f) + ' · rated voltage ratio ' + (C.hvTap ? '×' : '÷') + ' tapping factor';
  var out = '<div class="bench-read">' + bigRead(C.n === 0 ? 'Voltage ratio, with no tapping range' : 'Tapping voltage ratio on tapping ' + C.t, ratioR(C.tvr), '', how + (C.n === 0 ? ' · 3.4.4' : ' · 3.5.8')) +
    '<div class="read-side"><span class="read-l">' + (C.n === 0 ? 'The two windings' : C.hvTap ? 'Short notation (6.1)' : 'Tapping range') + '</span><span class="read-t">' + note + ' <small>' + (C.count === 1 ? 'no tapping range: one connection, and one measurement' : C.count + ' tappings; the principal one in the middle') + '</small></span>' +
    '<span class="read-l gap">Rated voltage ratio (3.4.4)</span><span class="read-t">' + ratioR(C.rated) + ' <small>' + hv + ' ÷ ' + lv + '</small></span>' +
    (C.n === 0 ? '' : '<span class="read-l gap">Tapping ' + C.t + ' is</span><span class="read-t">' + ratioTapWords(C) + ' <small>tapping factor ' + ratioF(C.f) + ': ' + tidy(C.tapV) + ' kV at no load on the tapped winding, with rated voltage on the other one (3.5.3)</small></span>') + '</div></div>';
  out += '<div class="bench-chart">' + ratioSteps(C) + '</div>' + chartKey([['key-other', 'Each tapping: its tapping voltage ratio'], ['key-ring', 'The tapping you chose']]);
  out += '<div class="tbl kv wrap"><table><caption>The ratio, tapping by tapping (computed from the definitions)</caption><tbody>' + kvRows(C.n === 0 ? [
    ['The only connection: the rated voltage ratio', ratioR(C.rated)],
    ['Measurements: the ratio is measured on each tapping (11.3)', '1']
  ] : [
    ['Tapping 1: the highest plus tapping (a numbering of the bench)', ratioR(C.top)],
    ['Tapping ' + (C.n + 1) + ': the principal tapping', ratioR(C.rated)],
    ['Tapping ' + C.count + ': the lowest minus tapping', ratioR(C.bottom)],
    ['Tappings, and so measurements: the ratio is measured on each tapping (11.3)', String(C.count)]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard (IEC 60076-1:2011):</b> the rated voltage ratio is the rated voltage of a winding divided by that of another winding with a lower or equal rated voltage (3.4.4). A tapping is a specific connection of a tapped winding, with a definite number of effective turns (3.5.1); the principal tapping is the one to which the rated quantities are related (3.5.2). ' +
    'The tapping factor expresses the relative number of effective turns: 1 on the principal tapping, above 1 on a plus tapping, below 1 on a minus tapping (3.5.3 to 3.5.5). The tapping voltage ratio is the rated voltage ratio multiplied by the tapping factor of the tapped winding if that is the high-voltage winding, and divided by it if that is the low-voltage winding (3.5.8). ' +
    'The short notation of a tapping range follows the standard\'s own example, (160 ± 10 × 1,5 %) / 66 kV, with the principal tapping in the middle of the range unless otherwise specified (6.1). <b>Arithmetic:</b> every ratio shown. <b>Not from a standard:</b> the values of the sliders, and the numbering of the tappings from the highest plus tapping.</p>';
  return out;
}

/* part 2: the tolerance on the principal tapping against the impedance: the lower of a) and b) */
function ratioTol(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 234 : 254, L = nar ? 50 : 58, R = 14, T = 30, B = 44, pw = W - L - R, ph = H - T - B, z1 = 25, top = 0.65, i, v;
  function X(z) { return L + z / z1 * pw; }
  function Y(p) { return T + (1 - Math.min(p, top) / top) * ph; }
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The tolerance on the principal tapping against the actual percentage impedance: one tenth of the impedance up to 5 per cent, then 0.5 per cent. At ' +
    tidy(C.z) + ' per cent it is plus or minus ' + tidy(C.tolP) + ' per cent.">';
  for (i = 0; i <= 3; i++) { v = i * 0.2; out += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(v)) + 'H' + (L + pw) + '"/><text class="bc-ax dim" x="' + (L - 7) + '" y="' + f1(Y(v) + 4) + '" text-anchor="end">' + tidy(v) + ' %</text>'; }
  for (i = 5; i <= z1; i += 5) out += '<path class="bc-grid minor" d="M' + f1(X(i)) + ' ' + T + 'V' + (T + ph) + '"/><text class="bc-ax" x="' + f1(X(i)) + '" y="' + (T + ph + 17) + '" text-anchor="' + (i === z1 ? 'end' : 'middle') + '">' + i + ' %</text>';
  /* a) and b) where each is not the lower one, dashed; the lower of the two, solid */
  out += '<path class="tc-thr" d="M' + L + ' ' + f1(Y(0.5)) + 'H' + f1(X(5)) + '"/><path class="tc-thr" d="M' + f1(X(5)) + ' ' + f1(Y(0.5)) + 'L' + f1(X(top * 10)) + ' ' + f1(Y(top)) + '"/>';
  out += '<path class="bc-sel" d="M' + L + ' ' + f1(Y(0)) + 'L' + f1(X(5)) + ' ' + f1(Y(0.5)) + 'H' + (L + pw) + '"/>';
  out += '<path class="zn-proj" d="M' + L + ' ' + f1(Y(C.tolP)) + 'H' + f1(X(C.z)) + 'V' + (T + ph) + '"/><circle class="bc-dot" cx="' + f1(X(C.z)) + '" cy="' + f1(Y(C.tolP)) + '" r="6.5"/>';
  /* the figures stand above the frame, where no line and no projection runs */
  out += '<text class="oh-t on" x="' + (L + pw) + '" y="18" text-anchor="end">' + tidy(C.z) + ' %: ± ' + tidy(C.tolP) + ' % · ' + (C.win === 'a' ? 'a) is the lower' : C.win === 'b' ? 'b) is the lower' : 'a) and b) are equal') + '</text>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + (nar ? 'Impedance on the principal tapping' : 'Actual percentage impedance on the principal tapping') + '</text>';
  return out + '</svg>';
}
function ratioOutB(b) {
  var C = ratioCalc(b), zT = ratioP(C.z), bT = '± ' + ratioP(C.z / 10), tT = '± ' + ratioP(C.tolP);
  var lower = C.win === 'a' ? 'a) is the lower of the two' : C.win === 'b' ? 'b) is the lower of the two' : 'the two are equal';
  var out = '<div class="bench-read">' + bigRead('Tolerance on the principal tapping', '± ' + tidy(C.tolP), '%', 'the lower of a) ± 0.5 % and b) ' + bT + ' · ' + lower + ' · Table 1') +
    '<div class="read-side"><span class="read-l">a) of the specified ratio</span><span class="read-t">± 0.5 %</span>' +
    '<span class="read-l gap">b) one tenth of the actual percentage impedance</span><span class="read-t">' + bT + ' <small>' + zT + ' ÷ 10</small></span>' +
    '<span class="read-l gap">The measured ratio may lie from</span><span class="read-t">' + ratioR(C.loP) + ' to ' + ratioR(C.hiP) + ' <small>around the specified ratio, ' + ratioR(C.rated) + ' · arithmetic</small></span></div></div>';
  out += '<div class="bench-chart">' + ratioTol(C) + '</div>' + chartKey([['key-sel', 'The lower of a) and b)'], ['key-fix', 'a) and b) where each is not the lower'], ['key-ring', 'Your impedance']]);
  if (C.win === 'b') out += '<p class="chart-note">Below 5 % impedance b) is the lower value: half a percent is a ceiling, not the rule (a reading of rows a) and b); the figure is computed from Table 1).</p>';
  out += '<p class="fine"><b>From the standard (IEC 60076-1:2011, Table 1, item 2):</b> the measured voltage ratio at no load on the principal tapping, for a specified first pair of windings (or on the extreme tappings, if specified): the lower of a) ± 0,5 % of the specified ratio and b) ± 1/10 of the actual percentage impedance on the principal tapping. ' +
    'Why a tolerance at all: turns ratios cannot always match the specified voltage ratios with high accuracy; a transformer complies when the quantities subject to tolerances are within Table 1, and the tolerances serve acceptance or rejection only (clause 10). ' +
    '<b>Not said by the standard:</b> a reason for the rule of one tenth of the impedance. <b>Taken by the bench:</b> the ratio of the two rated voltages as the specified ratio. Earlier text of IEC 60076-1 is still in circulation and words this table differently; it was not used.</p>';
  return out;
}

/* part 3: a reading against its reference */
function ratioRows(rows) { return rows.filter(function (r) { return !!r; }); }
function ratioOutC(b) {
  var C = ratioCalc(b), devT = ratioSigned(C.dev), tolT = '± ' + ratioP(C.tol), where = C.inside ? 'inside the tolerance of ' + tolT : 'outside the tolerance of ' + tolT;
  var frac = C.hvTap ? C.turns + ' ÷ ' + C.N2 : C.N1 + ' ÷ ' + C.turns;
  var refWords = C.principal ? 'the specified ratio' : 'the design value of turns ratio: ' + frac + ' turns, an assumed design';
  var out = '<div class="bench-read">' + bigRead((C.n === 0 ? 'The reading' : 'The reading on tapping ' + C.t) + ', against its reference', C.inside ? devT.replace(' %', '') : ratioWarn(devT.replace(' %', '')), '%', C.inside ? where : ratioWarn(where)) +
    '<div class="read-side"><span class="read-l">' + (C.n === 0 ? 'The reference' : 'The reference on this tapping') + '</span><span class="read-t">' + ratioR(C.ref) + ' <small>' + refWords + '</small></span>' +
    '<span class="read-l gap">The measured ratio may lie from</span><span class="read-t">' + ratioR(C.lo) + ' to ' + ratioR(C.hi) + ' <small>' + tolT + ' of the reference · Table 1</small></span>' +
    '<span class="read-l gap">The reading</span><span class="read-t">' + (C.inside ? ratioR(C.reading) : ratioWarn(ratioR(C.reading))) + ' <small>' + (C.principal ? 'as a ratio: the reference with the deviation applied' : ratioSigned(C.nameDev) + ' against the tapping voltage ratio of part 1, ' + ratioR(C.tvr)) + '</small></span></div></div>';
  out += '<div class="bench-chart">' + zoneStrip({ lo: -1.25, hi: 1.25, band: [-C.tol, C.tol], set: 0, point: C.dev, bad: !C.inside, axis: 'Deviation from the reference',
    tick: function (t) { return t === 0 ? '0' : (t < 0 ? '−' : '+') + tidy(Math.abs(t)) + ' %'; },
    labels: { band: ['−' + ratioP(C.tol), '+' + ratioP(C.tol)], set: 'reference: ' + ratioR(C.ref), point: 'reading: ' + devT },
    aria: 'Around the reference of ' + ratioR(C.ref) + ': the tolerance of plus or minus ' + tidy(C.tol) + ' per cent, and the reading at ' + devT.replace('−', 'minus ').replace('+', 'plus ').replace(' %', '') + ' per cent, ' + (C.inside ? 'inside' : 'outside') + ' the tolerance.' }) + '</div>' +
    chartKey([['key-band', 'The tolerance of Table 1'], ['key-sel', 'The reference'], [C.inside ? 'key-fix' : 'key-you', 'The reading']]);
  if (!C.inside) out += '<p class="chart-note">Clause 10: a transformer complies when the quantities subject to tolerances are within Table 1, and the tolerances serve acceptance or rejection only. The clause does not say what a deviation is a sign of, and neither does this bench.</p>';
  /* turns that do not divide well give an assumed design that lies far from the tapping voltage ratio: the bench says so, and passes no verdict on it */
  if (!C.principal && Math.abs(C.designDev) > 0.5 + 1e-9) out += '<p class="chart-note">About the assumed design: one tapping step of ' + ratioP(C.step) + ' of ' + (C.hvTap ? C.N1 : C.N2) + ' turns would be ' + tidy(C.sExact) + ' turns, and the bench takes ' + C.s + (C.s === 1 ? ' whole turn' : ' whole turns') +
    '. With these turns the design value of this tapping lies ' + ratioSigned(C.designDev) + ' from the tapping voltage ratio of part 1. Other turns in this part give another design value.</p>';
  out += '<div class="tbl kv wrap"><table><caption>The assumed design, in whole turns, and the reading</caption><tbody>' + kvRows(ratioRows([
    ['Turns of the low-voltage winding' + (C.hvTap || C.n === 0 ? '' : ' on the principal tapping') + ', one phase (assumed)', String(C.N2)],
    ['Turns of the high-voltage winding' + (C.hvTap && C.n > 0 ? ' on the principal tapping' : '') + ': ' + ratioR(C.rated) + ' × ' + C.N2 + ', in whole turns', String(C.N1)],
    C.n === 0 ? null : ['One tapping step: ' + ratioP(C.step) + ' of ' + (C.hvTap ? C.N1 : C.N2) + ' turns = ' + tidy(C.sExact) + ', in whole turns', String(C.s)],
    C.n === 0 ? null : ['Turns of the tapped winding on tapping ' + C.t, String(C.turns)],
    ['Design value of turns ratio' + (C.n === 0 ? '' : ' on this tapping') + ': ' + frac, ratioR(C.design)],
    C.n === 0 ? null : ['The tapping voltage ratio on this tapping (part 1; 3.5.8)', ratioR(C.tvr)],
    ['Table 1, for ' + (C.n === 0 ? 'the principal tapping' : 'this tapping'), C.principal ? 'the lower of a) and b), against the specified ratio' : '± 0.5 % of the design value of turns ratio'],
    ['Deviation: (reading − reference) ÷ reference', C.inside ? devT : ratioWarn(devT)],
    C.principal ? null : ['The same reading against the tapping voltage ratio of part 1', ratioSigned(C.nameDev)]
  ])) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard (Table 1, item 2):</b> on the other tappings of the same pair of windings, and for further pairs of windings: ± 0,5 % of the design value of turns ratio. On the principal tapping the reference is the specified ratio, with the tolerance of part 2. So the reference changes from the principal tapping to the others. ' +
    'The test itself (11.3) has three sentences: the voltage ratio is measured on each tapping; the polarity of single-phase transformers and the connection symbol of three-phase transformers are checked (episode #17); if a voltage measurement is used, the voltages of both windings are measured at the same time. It names no instrument, circuit, supply voltage or accuracy. ' +
    '<b>Assumed:</b> the design. The bench builds it in whole turns from the turns of the low-voltage winding, and takes the turns of one phase of each winding as giving the voltage ratio directly; the design value of a real transformer is its manufacturer\'s. The reading is a figure you set, as a deviation from the reference. ' +
    '<b>Taken by the bench:</b> no extreme tapping is specified, so every tapping other than the principal one is held against the design value. <b>Arithmetic:</b> the turns, the band, the reading as a ratio and the two deviations.</p>';
  return out;
}

/* part 4: two equal transformers in parallel: the circulating current against the impedance */
function ratioPar(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 254 : 274, L = nar ? 46 : 56, R = 14, T = 30, B = 44, pw = W - L - R, ph = H - T - B, z0 = 1, z1 = 25, top = 30, i, z, a = [], h = [], u = [];
  function X(v) { return L + (v - z0) / (z1 - z0) * pw; }
  function Y(p) { return T + (1 - Math.min(p, top) / top) * ph; }
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The circulating current between two equal transformers in parallel, in per cent of the rated current, against their impedance from 1 to 25 per cent. With a difference of ' +
    tidy(C.diff) + ' per cent between the two ratios at ' + tidy(C.z) + ' per cent impedance it is ' + num(C.circ, 1) + ' per cent. Computed; not a statement of the standard.">';
  for (i = 0; i <= top; i += 10) out += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(i)) + 'H' + (L + pw) + '"/><text class="bc-ax dim" x="' + (L - 7) + '" y="' + f1(Y(i) + 4) + '" text-anchor="end">' + i + ' %</text>';
  for (i = 5; i <= z1; i += 5) out += '<path class="bc-grid minor" d="M' + f1(X(i)) + ' ' + T + 'V' + (T + ph) + '"/><text class="bc-ax" x="' + f1(X(i)) + '" y="' + (T + ph + 17) + '" text-anchor="' + (i === z1 ? 'end' : 'middle') + '">' + i + ' %</text>';
  for (i = 0; i <= 96; i++) {
    z = z0 + (z1 - z0) * i / 96;
    a.push(f1(X(z)) + ',' + f1(Y(Math.min(0.5, z / 10) / z * 100)));
    if (50 / z <= top && z <= 5) h.push(f1(X(z)) + ',' + f1(Y(50 / z)));
    if (C.diff / (2 * z) * 100 <= top) u.push(f1(X(z)) + ',' + f1(Y(C.diff / (2 * z) * 100)));
  }
  /* with ± 0.5 % alone, below 5 % impedance: what row b) of Table 1 takes away (computed) */
  out += '<polyline class="tc-thr" points="' + h.join(' ') + '"/>';
  out += '<polyline class="' + (C.mode === 'tol' ? 'bc-sel' : 'bc-other') + '" points="' + a.join(' ') + '"/>';
  if (C.mode !== 'tol') out += '<polyline class="bc-sel" points="' + u.join(' ') + '"/>';
  out += '<path class="zn-proj" d="M' + L + ' ' + f1(Y(C.circ)) + 'H' + f1(X(C.z)) + 'V' + (T + ph) + '"/><circle class="bc-dot" cx="' + f1(X(C.z)) + '" cy="' + f1(Y(C.circ)) + '" r="6.5"/>';
  /* the figures stand above the frame: a large difference of your own sends its line through every corner of the plot */
  out += '<text class="oh-t on" x="' + (L + pw) + '" y="18" text-anchor="end">' + tidy(C.diff) + ' % apart at ' + tidy(C.z) + ' %: ' + num(C.circ, 1) + ' % · computed</text>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Impedance of each of the two units</text>';
  return out + '</svg>';
}
function ratioOutD(b) {
  var C = ratioCalc(b), zT = ratioP(C.z), dT = ratioP(C.diff);
  var from = C.mode === 'tol' ? 'both at opposite edges of the tolerance of part 2: 2 × ' + ratioP(C.tolP) : C.mode === 'step' ? 'one tapping step apart, the step of part 1' : 'your own figure';
  var keys = [[C.mode === 'tol' ? 'key-sel' : 'key-other', 'At opposite edges of the tolerance of Table 1'], ['key-fix', 'With ± 0.5 % alone, below 5 % impedance']];
  if (C.mode !== 'tol') keys.unshift(['key-sel', 'Your difference: ' + dT.replace(' %', '&nbsp;%')]);
  keys.push(['key-ring', 'Your point']);
  var out = '<div class="bench-read">' + bigRead('Circulating current between two equal units', num(C.circ, 1), '%', 'of the rated current · ' + dT + ' ÷ (' + zT + ' + ' + zT + ') · computed, not a statement of the standard') +
    '<div class="read-side"><span class="read-l">The difference between the two ratios</span><span class="read-t">' + dT + ' <small>' + from + '</small></span>' +
    '<span class="read-l gap">Impedance of each unit</span><span class="read-t">' + zT + ' <small>the value of part 2, taken for both</small></span>' +
    '<span class="read-l gap">The guide\'s own example</span><span class="read-t">1/20 of the rated current <small>1 % of difference, 10 % impedance (IEC 60076-8:1997, 6.2; passages of one copy)</small></span></div></div>';
  out += '<div class="bench-chart">' + ratioPar(C) + '</div>' + chartKey(keys);
  out += '<div class="tbl kv wrap"><table><caption>Two equal units in parallel, at ' + zT + ' impedance each (computed)</caption><tbody>' + kvRows([
    ['Your difference ÷ the sum of the two impedances: ' + dT + ' ÷ ' + ratioP(2 * C.z), num(C.circ, 1) + ' %'],
    ['Both at opposite edges of the tolerance of Table 1: ' + ratioP(2 * C.tolP) + ' apart', num(C.circTol, 1) + ' %'],
    ['One tapping step apart: ' + ratioP(C.step), num(C.circStep, 1) + ' %'],
    ['If the tolerance were ± 0.5 % at every impedance: 1 % apart', num(C.circHalf, 1) + ' %']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>Read in passages of one copy of IEC 60076-8:1997 (clause 6 and 6.2):</b> parallel operation means direct terminal-to-terminal connection in the same installation; for it to succeed the transformers need the same phase-angle relation (clock-hour number), the same ratio with some tolerance and a similar tapping range, and the same relative short-circuit impedance with some tolerance. ' +
    'Two transformers with slightly different ratios, energized in parallel, give a circulating current: the difference between the induced no-load voltages drives it through the sum of the two impedances, which are mainly inductive. With 1 % of difference and 10 % impedance it is 1/20 of the rated current. The formula of 6.2 itself was not seen. ' +
    '<b>Computed, not a statement of the standard:</b> everything else in this part, for two units of the same rated power and the same impedance. Two units at opposite edges of the tolerance circulate 4.2 % of the rated current at 12 % impedance and 10 % at 5 % and below; with ± 0.5 % alone it would be 12.5 % at 4 % and 25 % at 2 %. <b>Not said by the standard:</b> that this is why row b) exists.</p>';
  return out;
}
function bRatio(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-ratio">' + toolHead(data, b, ctx, 'IEC 60076-1', page) +
    part(1, 'A ratio for each tapping', 'IEC 60076-1:2011, 3.4.4 · 3.5.8 · 6.1',
      benchSlider(s, 'lh', 'Rated voltage of one winding') + benchSlider(s, 'll', 'Rated voltage of the other winding') +
      benchSlider(s, 'ln', 'Tapping steps on each side') + benchSlider(s, 'ls', 'One tapping step') +
      '<div><span class="ctl-l">The tapped winding</span>' + benchPick(s, 'lw', [['hv', 'High voltage'], ['lv', 'Low voltage']], 'n2 txt') + '</div>' +
      benchSlider(s, 'lt', 'The tapping', ratioCalc(s).count), 'ratio-out-a', ratioOutA(s)) +
    part(2, 'How close: the principal tapping', 'Table 1 · the lower of a) and b)',
      benchSlider(s, 'lz', 'Actual percentage impedance'), 'ratio-out-b', ratioOutB(s)) +
    part(3, 'A reading against its reference', 'Table 1 · an assumed design · arithmetic',
      benchSlider(s, 'lv', 'Turns of the low-voltage winding, assumed') + benchSlider(s, 'lr', 'The reading, against its reference'), 'ratio-out-c', ratioOutC(s)) +
    part(4, 'Why so close: two transformers in parallel', 'IEC 60076-8:1997, 6.2 · passages of one copy · computed',
      '<div><span class="ctl-l">The difference between the two ratios</span>' + benchPick(s, 'ld', [['tol', 'Both at opposite edges of the tolerance'], ['step', 'One tapping step apart'], ['own', 'My own figure']], 'n1 txt') + '</div>' +
      (ratioCalc(s).mode === 'own' ? benchSlider(s, 'le', 'My own figure') : '') + benchReset('ratio'), 'ratio-out-d', ratioOutD(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.ratio = [['ratio-out-a', ratioOutA], ['ratio-out-b', ratioOutB], ['ratio-out-c', ratioOutC], ['ratio-out-d', ratioOutD]];
/* the slider of the tapping ends at the last tapping of the range, and a tapping beyond it is brought back to it */
BENCH_AFTER.ratio = function (b) {
  var e = IS_BROWSER ? document.getElementById('bench-lt') : null, C = ratioCalc(b);
  if (e) { e.max = C.count; e.value = C.t; }
};

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.ratio = {
  eyebrow: 'IEC 60076-1:2011 · 11.3 · Table 1 · computed values marked',
  title: 'The turns ratio test: half a percent of what?',
  text: 'Every power transformer has its voltage ratio measured on each tapping: on site, the turns ratio test. Set the rated voltages and the tapping range and read the ratio of every tapping. Then read the tolerance of Table 1 on the principal tapping, where half a percent is a ceiling and not the rule; hold a reading against its reference, which changes on the other tappings; and see what a difference between two ratios does to two transformers in parallel. The design in turns is assumed, and every figure the bench works out is marked as computed.',
  notes: [
    'What was read. IEC 60076-1:2011, Power transformers – Part 1: General (edition 3.0, 20 April 2011): the definitions up to 3.5.4 in the IEC\'s own sample pages; 3.5.5, 3.5.8, 3.11.1, 6.1, clause 10 with Table 1, 11.1.1, 11.1.2.1 and 11.3 in the full text in two copies that agree. IEC 60076-8:1997, Power transformers – Application guide, clause 6 and 6.2: only in search passages of one full-text copy, and marked so wherever it appears.',
    'The name of the test. On site it is the turns ratio test. IEC 60076-1:2011 calls it the measurement of voltage ratio and check of phase displacement (11.3). It is a routine test, item b of the list of ten in 11.1.2.1: a test to which each individual transformer is subjected (3.11.1).',
    'The three sentences of 11.3. The voltage ratio is measured on each tapping. The polarity of single-phase transformers and the connection symbol of three-phase transformers are checked (the connection symbol is episode #17). If a voltage measurement is used, the voltages of both windings are measured at the same time. The clause names no instrument, circuit, supply voltage or accuracy, and gives no reason for measuring both voltages at the same time.',
    'On each tapping. In the other tests a tapped winding stays on the principal tapping unless the test clause requires otherwise (11.1.1, among other general requirements: tests at the manufacturer\'s works unless otherwise agreed, an external cooling medium between 10 °C and 40 °C, measuring systems of certified, traceable accuracy). The clause of this test does require otherwise: 17 tappings mean 17 measurements.',
    'The ratio and the tappings. Rated voltage ratio (3.4.4), tapping (3.5.1), principal tapping (3.5.2), tapping factor (3.5.3), plus and minus tappings (3.5.4, 3.5.5), tapping voltage ratio (3.5.8), and the short notation of a tapping range (6.1), each as quoted in part 1.',
    'Table 1, item 2. Principal tapping, for a specified first pair of windings, or the extreme tappings if specified: the lower of a) ± 0,5 % of the specified ratio and b) ± 1/10 of the actual percentage impedance on the principal tapping. Other tappings of the same pair, and further pairs of windings: ± 0,5 % of the design value of turns ratio. The standard gives no reason for the rule of one tenth of the impedance.',
    'What a tolerance is for (clause 10). Turns ratios cannot always match the specified voltage ratios with high accuracy, particularly in large multi-winding transformers with relatively low rated voltages. A transformer complies when the quantities subject to tolerances are within Table 1; the tolerances serve acceptance or rejection only. The clause does not diagnose: what a deviation is a sign of is not stated, and this bench does not state it either.',
    'A caution about editions. Earlier text of IEC 60076-1 is still in circulation and differs: it says “declared ratio” and leaves the other tappings “to be agreed, but not less than the lesser of a) and b)”. The bench follows the edition of 2011.',
    'In parallel: read in passages of one copy. IEC 60076-8:1997, clause 6 and 6.2, as quoted in part 4, with the guide\'s own example: 1 % of difference and 10 % impedance give 1/20 of the rated current. The formula of 6.2 itself was not seen. Everything else in part 4 is computed with that relation for two units of the same rated power and impedance, and is not a statement of the standard.',
    'Choices of the bench, and what is not here. The start values are the episode\'s example, which is assumed: (132 ± 8 × 1.25 %) / 33 kV with the high-voltage winding tapped, 12 % impedance, and a design of 476 and 119 turns with 6 turns to a step, so that tapping 1 is 524 ÷ 119 = 4.403. The bench numbers the tappings from the highest plus tapping, takes the ratio of the rated voltages as the specified ratio, and builds the assumed design in whole turns; the lists of voltages and of tapping steps are round values that were not read in a standard. Not here: test voltages, three-winding transformers and autotransformers, what an on-load tap-changer does during the test, the meaning of the connection symbol (episode #17) and IEEE C57.12.90. This is not a design or a specification.'
  ]
};

/* The bench for episode 37: the reset ratio of a voltage relay: where does the relay let go again?
   Basis: the fact-check table of the day (project doc day-37-reset-ratio.md, 29 December 2026; confirmed-only rule).
   IEC 60255-127:2010 (edition 1.0, current). Read in the publisher's sample pages, which run into 4.4.2.3: the scope with its
   five functions, 3.3 (the setting value (start), GS), 3.4 and 3.5 (start time, operate time), 3.10 with its note (the reset
   ratio; below 100 % for overvoltage, above 100 % for undervoltage), 4.4.1.2 (independent time: operates after the set time when
   G > GS, or G < GS for undervoltage), 4.4.2.2 (no intentional delay on reset: reset when G < reset ratio x GS, or G > for
   undervoltage) and 4.4.2.3 (definite time resetting, by name). Read in ONE full-text copy only, and marked "one copy" wherever
   they appear: 4.5.1 and 4.5.2 (the start and the operate signal), 5.1 (declared by the manufacturer), 6.1 (type tests),
   6.2.1 and 6.2.2 (the two slow ramps, with the standard's own example: 100 V, +/- 10 %, 20 ms).
   The standard prints no value and no limit for the reset ratio, and gives no reason why a relay lets go further back than it
   starts. So every value on this bench is assumed or computed and marked so, the bench passes no verdict on a ratio or a
   setting, and nothing on it turns orange. The word "hysteresis" is not used: the text read does not contain it.
   Each function has its own values, so that choosing "Undervoltage" shows the episode's other example and not an undervoltage
   relay set to 110 %: ts tr tp tv tc te belong to overvoltage, tw tq tx ty tk tj to undervoltage. */

BENCH_PICK.tf = ['ov', 'uv']; BENCH_START.tf = 'ov';
BENCH_REDRAW.tf = 1; /* each function shows its own sliders */
BENCH_PICK.tn = ['100', '110']; BENCH_START.tn = '110';
BENCH_NUM.ts = [100, 150, 1, 110];     /* overvoltage: the setting, in per cent of the rated voltage */
BENCH_NUM.tr = [90, 99.5, 0.5, 97];    /* overvoltage: the reset ratio, in per cent */
BENCH_NUM.tw = [20, 100, 1, 80];       /* undervoltage: the setting */
BENCH_NUM.tq = [100.5, 110, 0.5, 103]; /* undervoltage: the reset ratio */
BENCH_NUM.tu = [20, 150, 1, 100];      /* part 2: the setting of the test, in volts (the standard's example: 100 V) */
BENCH_NUM.ta = [0.5, 10, 0.5, 10];     /* part 2: the accuracy, plus and minus, in per cent of the setting (the example: 10 %) */
BENCH_NUM.tt = [5, 100, 5, 20];        /* part 2: the start time, in ms (the example: 20 ms) */
BENCH_NUM.td = [5, 100, 5, 20];        /* part 2: the disengaging time, in ms (assumed) */
BENCH_NUM.tp = [-2, 2, 0.1, 0.4];      /* part 3, overvoltage: the start found, in volts from the setting */
BENCH_NUM.tv = [0, 10, 0.1, 3.2];      /* part 3, overvoltage: the reset found, in volts below the setting */
BENCH_NUM.tx = [-2, 2, 0.1, -0.3];     /* part 3, undervoltage: the start found, in volts from the setting */
BENCH_NUM.ty = [0, 10, 0.1, 2.3];      /* part 3, undervoltage: the reset found, in volts above the setting */
BENCH_NUM.tc = [90, 110, 0.5, 103];    /* part 4, overvoltage: the service voltage, in per cent of the rated voltage */
BENCH_NUM.te = [100, 150, 1, 115];     /* part 4, overvoltage: the highest voltage of the swell */
BENCH_NUM.tk = [50, 100, 0.5, 92];     /* part 4, undervoltage: the voltage after the dip */
BENCH_NUM.tj = [0, 100, 1, 70];        /* part 4, undervoltage: the lowest voltage of the dip */
TOOL_KEYS.reset = ['tf', 'tn', 'ts', 'tr', 'tw', 'tq', 'tu', 'ta', 'tt', 'td', 'tp', 'tv', 'tx', 'ty', 'tc', 'te', 'tk', 'tj'];

function resetCalc(b) {
  function within(v, lo, hi, d) { var x = Number(v); return isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; }
  function r1(x) { return Math.round(x * 10) / 10; }
  var ov = String(b.tf) !== 'uv', un = String(b.tn) === '100' ? 100 : 110;
  var setP = ov ? within(b.ts, 100, 150, 110) : within(b.tw, 20, 100, 80), rr = ov ? within(b.tr, 90, 99.5, 97) : within(b.tq, 100.5, 110, 103);
  var gs = un * setP / 100, rv = gs * rr / 100;
  /* part 2: the two ramps, on a setting of their own (the standard's example) */
  var g2 = within(b.tu, 20, 150, 100), acc = within(b.ta, 0.5, 10, 10), a = g2 * acc / 100, step = a / 10;
  var tS = within(b.tt, 5, 100, 20), tD = within(b.td, 5, 100, 20), s0 = ov ? g2 - 2 * a : g2 + 2 * a, r0 = ov ? g2 + 2 * a : g2 - 2 * a, rv2 = g2 * rr / 100;
  /* part 3: one result */
  var A = gs + r1(ov ? within(b.tp, -2, 2, 0.4) : within(b.tx, -2, 2, -0.3)), B = ov ? gs - r1(within(b.tv, 0, 10, 3.2)) : gs + r1(within(b.ty, 0, 10, 2.3));
  var ratio = B / A * 100;
  /* part 4: a swell or a dip, and back. The element is taken as reset before the event. */
  var svc = ov ? within(b.tc, 90, 110, 103) : within(b.tk, 50, 100, 92), ext = ov ? within(b.te, 100, 150, 115) : within(b.tj, 0, 100, 70);
  var E = ov ? Math.max(ext, svc) : Math.min(ext, svc), rvP = setP * rr / 100, eps = 1e-9;
  var inService = ov ? svc > setP + eps : svc < setP - eps, reaches = ov ? E > setP + eps : E < setP - eps, back = ov ? svc < rvP - eps : svc > rvP + eps;
  var state = inService ? 'above' : !reaches ? 'none' : back ? 'resets' : 'stays';
  return {
    ov: ov, un: un, setP: setP, rr: rr, gs: gs, rv: rv, band: Math.abs(gs - rv), bandP: Math.abs(100 - rr),
    g2: g2, acc: acc, a: a, step: step, tS: tS, tD: tD, s0: s0, r0: r0, rv2: rv2, nReset: Math.abs(r0 - rv2) / step,
    A: A, B: B, ratio: ratio, bySet: B / gs * 100, startErr: (A - gs) / gs * 100, side: ov ? ratio < 100 - eps : ratio > 100 + eps,
    svc: svc, ext: E, rvP: rvP, state: state, meet: svc / rr * 100
  };
}
function resetV(x) { return tidy(x) + ' V'; }
function resetP(x) { return tidy(x) + ' %'; }
/* a small voltage with the figures that matter: an accuracy of 0.105 V, a step of 0.0105 V */
function resetVs(x, d) { return String(parseFloat(x.toFixed(d))) + ' V'; }
function resetSigned(p) { var v = Math.round(Math.abs(p) * 100 + 1e-7) / 100; return (v === 0 ? '' : p < 0 ? '−' : '+') + v.toFixed(2) + ' %'; }
function resetSpan(a, b) { return a >= 1000 ? tidy(a / 1000) + ' to ' + tidy(b / 1000) + ' s' : b < 1000 ? tidy(a) + ' to ' + tidy(b) + ' ms' : tidy(a) + ' ms to ' + tidy(b / 1000) + ' s'; }
function resetBoth(p, un) { return resetP(p) + ' · ' + resetV(un * p / 100); }
function resetKey(b, k, lo, hi, d) { var x = Number(b[k]); return isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; }
BENCH_SHOW.ts = function (b) { var C = resetCalc({ tf: 'ov', tn: b.tn, ts: b.ts, tr: b.tr }); return resetBoth(C.setP, C.un); };
BENCH_SHOW.tw = function (b) { var C = resetCalc({ tf: 'uv', tn: b.tn, tw: b.tw, tq: b.tq }); return resetBoth(C.setP, C.un); };
BENCH_SHOW.tr = function (b) { return resetP(resetKey(b, 'tr', 90, 99.5, 97)); };
BENCH_SHOW.tq = function (b) { return resetP(resetKey(b, 'tq', 100.5, 110, 103)); };
BENCH_SHOW.tu = function (b) { return resetV(resetKey(b, 'tu', 20, 150, 100)); };
BENCH_SHOW.ta = function (b) { var g = resetKey(b, 'tu', 20, 150, 100), p = resetKey(b, 'ta', 0.5, 10, 10); return '± ' + resetP(p) + ' · ± ' + resetVs(g * p / 100, 3); };
BENCH_SHOW.tt = function (b) { return tidy(resetKey(b, 'tt', 5, 100, 20)) + ' ms'; };
BENCH_SHOW.td = function (b) { return tidy(resetKey(b, 'td', 5, 100, 20)) + ' ms'; };
BENCH_SHOW.tp = function (b) { return resetV(resetCalc(b).A); };
BENCH_SHOW.tx = BENCH_SHOW.tp;
BENCH_SHOW.tv = function (b) { return resetV(resetCalc(b).B); };
BENCH_SHOW.ty = BENCH_SHOW.tv;
BENCH_SHOW.tc = function (b) { var C = resetCalc(b); return resetBoth(C.svc, C.un); };
BENCH_SHOW.tk = BENCH_SHOW.tc;
BENCH_SHOW.te = function (b) { var C = resetCalc(b); return resetBoth(C.ext, C.un); };
BENCH_SHOW.tj = BENCH_SHOW.te;

/* part 1: the voltage axis in three stretches: reset, between the two values, started */
function resetZones(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = 150, x0 = nar ? 14 : 24, pw = W - 2 * x0, cw = nar ? 7.7 : 8.6;
  var a = Math.min(C.gs, C.rv), b = Math.max(C.gs, C.rv), w = Math.max(1.25 * (b - a), C.gs * 0.03), lo = a - w, hi = b + w;
  function X(v) { return x0 + (v - lo) / (hi - lo) * pw; }
  var xa = X(a), xb = X(b), xm = (xa + xb) / 2, mid = 'as it was', half = mid.length * cw / 2;
  var out = '<svg class="bc cp zn' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The voltage at the relay in three stretches. ' +
    (C.ov ? 'Below the reset value of ' + resetV(C.rv) + ' the start signal is off; above the setting of ' + resetV(C.gs) + ' the relay is started'
      : 'Below the setting of ' + resetV(C.gs) + ' the relay is started; above the reset value of ' + resetV(C.rv) + ' the start signal is off') + '; between the two it stays as it was.">';
  out += '<path class="' + (C.ov ? 'rs-off' : 'rs-on') + '" d="M' + (x0 + 3) + ' 46H' + f1(xa - 3) + '"/><path class="' + (C.ov ? 'rs-on' : 'rs-off') + '" d="M' + f1(xb + 3) + ' 46H' + (x0 + pw - 3) + '"/>';
  out += '<rect class="oh-band" x="' + f1(xa) + '" y="34" width="' + f1(Math.max(xb - xa, 2)) + '" height="24"/><path class="oh-edge" d="M' + f1(xa) + ' 28V64M' + f1(xb) + ' 28V64"/>';
  out += '<text class="oh-t' + (C.ov ? ' dim' : ' on') + '" x="' + x0 + '" y="18">' + (C.ov ? 'start signal off' : 'started') + '</text>' +
    '<text class="oh-t' + (C.ov ? ' on' : ' dim') + '" x="' + (x0 + pw) + '" y="18" text-anchor="end">' + (C.ov ? 'started' : 'start signal off') + '</text>';
  /* the middle name is written only where it stands clear of the two outer ones */
  if (xm - half > x0 + 16 * cw + 5 && xm + half < x0 + pw - 16 * cw - 5) out += '<text class="oh-t" x="' + f1(xm) + '" y="18" text-anchor="middle">' + mid + '</text>';
  out += '<text class="oh-t" x="' + f1(xa - 5) + '" y="84" text-anchor="end">' + resetV(a) + '</text><text class="oh-t" x="' + f1(xb + 5) + '" y="84">' + resetV(b) + '</text>';
  out += '<text class="bc-ax" x="' + f1(xa - 5) + '" y="102" text-anchor="end">' + (C.ov ? 'reset value' : 'setting GS') + '</text><text class="bc-ax" x="' + f1(xb + 5) + '" y="102">' + (C.ov ? 'setting GS' : 'reset value') + '</text>';
  out += '<text class="bc-ax dim" x="' + f1(xa - 5) + '" y="120" text-anchor="end">' + (C.ov ? '← resets' : '← starts') + '</text><text class="bc-ax dim" x="' + f1(xb + 5) + '" y="120">' + (C.ov ? 'starts →' : 'resets →') + '</text>';
  out += '<text class="bc-ax dim" x="' + f1(W / 2) + '" y="' + (H - 4) + '" text-anchor="middle">Voltage at the relay, G · higher to the right</text>';
  return out + '</svg>';
}
function resetOutA(b) {
  var C = resetCalc(b), rule = C.ov ? 'an overvoltage relay resets when G is below it' : 'an undervoltage relay resets when G is above it';
  var out = '<div class="bench-read">' + bigRead('Reset value: where the start signal goes off again', tidy(C.rv), 'V', 'reset ratio × setting · ' + resetP(C.rr) + ' × ' + resetV(C.gs) + ' · ' + rule + ' · 4.4.2.2') +
    '<div class="read-side"><span class="read-l">Setting (start) value, GS</span><span class="read-t">' + resetV(C.gs) + ' <small>' + resetP(C.setP) + ' of ' + resetV(C.un) + ' · the function operates after its set time when G is ' + (C.ov ? 'above' : 'below') + ' GS (4.4.1.2)</small></span>' +
    '<span class="read-l gap">Between the two values</span><span class="read-t">' + resetV(C.band) + ' <small>' + resetP(C.bandP) + ' of the setting · a started relay stays started there, a reset one stays reset (a reading of 4.4.1.2 and 4.4.2.2)</small></span>' +
    '<span class="read-l gap">The reset ratio lies</span><span class="read-t">' + (C.ov ? 'below 100 %' : 'above 100 %') + ' <small>' + (C.ov ? 'for overvoltage; above 100 % for undervoltage' : 'for undervoltage; below 100 % for overvoltage') + ' (3.10, note)</small></span></div></div>';
  out += '<div class="bench-chart">' + resetZones(C) + '</div>' + chartKey([['key-sel', 'Started'], ['key-band', 'Between the two values: the start signal stays as it was'], ['key-other', 'Reset: the start signal is off']]);
  out += '<div class="tbl kv wrap"><table><caption>The two values (the rule of 4.4.2.2; the figures assumed and computed)</caption><tbody>' + kvRows([
    ['Rated voltage of the voltage input (assumed)', resetV(C.un)],
    ['Setting (start) value, GS: ' + resetP(C.setP) + ' of ' + resetV(C.un), resetV(C.gs)],
    ['Reset ratio (assumed: the standard prints no value)', resetP(C.rr)],
    ['Reset value: ' + resetP(C.rr) + ' × ' + resetV(C.gs), resetV(C.rv)],
    ['From the setting back to the reset value', resetV(C.band)]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard (IEC 60255-127:2010, the publisher\'s sample):</b> GS is the setting value (start) of the characteristic quantity G, the reference value that defines the theoretical curve (3.3, paraphrased). With independent time, an overvoltage function operates after the set time when G &gt; GS, an undervoltage function when G &lt; GS (4.4.1.2). ' +
    'The reset ratio is usually given as a percentage, below 100 % for overvoltage and above 100 % for undervoltage (3.10, note). With no intentional delay on reset, an overvoltage relay returns to its reset state when G &lt; (reset ratio) × GS, an undervoltage relay when G &gt; (reset ratio) × GS; this can apply to dependent and independent time relays (4.4.2.2). ' +
    '<b>Read in one copy:</b> the start signal is the output of the measuring and threshold elements, without any intentional time delay (4.5.1). <b>Assumed:</b> the rated voltage, the setting and the reset ratio. <b>Not said by the standard:</b> any value or limit for the reset ratio, or why a relay lets go further back than it starts.</p>';
  return out;
}

/* part 2: the two slow ramps as staircases against time (a sketch, not to scale in time) */
function resetStairs(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 230 : 250, L = nar ? 58 : 66, R = 14, T = 30, B = 30, pw = W - L - R, ph = H - T - B, i, n, x, y, d;
  var vals = [C.s0, C.g2, C.r0, C.rv2], lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) * 0.16, y0 = lo - pad, y1 = hi + pad; /* room for a name under the lowest line and over the highest */
  function Y(v) { return T + (y1 - v) / (y1 - y0) * ph; }
  function stairs(xa, xb, va, vb, steps) {
    var p = 'M' + f1(xa) + ' ' + f1(Y(va)), k, run = (xb - xa) / steps;
    if (steps > 60) return p + 'L' + f1(xb) + ' ' + f1(Y(vb));
    for (k = 1; k <= steps; k++) p += 'H' + f1(xa + k * run) + 'V' + f1(Y(va + (vb - va) * k / steps));
    return p;
  }
  var xs0 = L + pw * 0.03, xs1 = L + pw * 0.43, xr0 = L + pw * 0.55, xr1 = L + pw * 0.95, up = C.ov ? 'up' : 'down', down = C.ov ? 'down' : 'up';
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The two slow ramps as staircases, a sketch that is not to scale in time. The start ramp goes from ' + resetV(C.s0) + ' ' + up +
    'wards to the setting of ' + resetV(C.g2) + ' in steps of at most ' + resetVs(C.step, 4) + '. The reset ramp goes from ' + resetV(C.r0) + ' ' + down + 'wards to the reset value, drawn at ' + resetV(C.rv2) + ' with the reset ratio of part 1.">';
  var marks = [[C.s0, ''], [C.g2, ' strong'], [C.r0, '']];
  for (i = 0; i < marks.length; i++) {
    out += '<path class="bc-grid' + marks[i][1] + '" d="M' + L + ' ' + f1(Y(marks[i][0])) + 'H' + (L + pw) + '"/>';
    /* with a small accuracy the two ramps begin close to the setting: their figures then stand above the frame only */
    if (marks[i][1] || Math.abs(Y(marks[i][0]) - Y(C.g2)) >= 14) out += '<text class="bc-ax' + (marks[i][1] ? '' : ' dim') + '" x="' + (L - 7) + '" y="' + f1(Y(marks[i][0]) + 4) + '" text-anchor="end">' + resetV(marks[i][0]) + '</text>';
  }
  out += '<path class="tc-thr" d="M' + f1(xr0 - 8) + ' ' + f1(Y(C.rv2)) + 'H' + (L + pw) + '"/>';
  out += '<path class="bc-sel" d="' + stairs(xs0, xs1, C.s0, C.g2, 20) + '"/><circle class="bc-dot" cx="' + f1(xs1) + '" cy="' + f1(Y(C.g2)) + '" r="5.5"/>';
  n = Math.max(1, Math.round(C.nReset));
  out += '<path class="bc-other rs-ramp" d="' + stairs(xr0, xr1, C.r0, C.rv2, n) + '"/><circle class="bc-dot dim" cx="' + f1(xr1) + '" cy="' + f1(Y(C.rv2)) + '" r="5.5"/>';
  /* the names stand on the side each ramp does not come from */
  y = Y(C.g2) + (C.ov ? -10 : 19);
  out += '<text class="oh-t on" x="' + f1(xs1) + '" y="' + f1(y) + '" text-anchor="middle">start on</text>';
  y = Y(C.rv2) + (C.ov ? 19 : -10);
  out += '<text class="oh-t" x="' + (L + pw - 4) + '" y="' + f1(y) + '" text-anchor="end">start off · ' + resetV(C.rv2) + '</text>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="oh-t on" x="' + (L + pw) + '" y="18" text-anchor="end">from ' + resetV(C.s0) + ' ' + up + ' · from ' + resetV(C.r0) + ' ' + down + '</text>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">time, not to scale</text>';
  return out + '</svg>';
}
function resetOutB(b) {
  var C = resetCalc(b), accT = '± ' + resetP(C.acc), up = C.ov ? 'upwards' : 'downwards', down = C.ov ? 'downwards' : 'upwards';
  var out = '<div class="bench-read">' + bigRead('The start ramp begins at', tidy(C.s0), 'V', 'setting ' + (C.ov ? '−' : '+') + ' 2 × accuracy · ' + resetV(C.g2) + ' ' + (C.ov ? '−' : '+') + ' 2 × ' + resetVs(C.a, 3) + ' · then slowly ' + up + ' · 6.2.1, one copy') +
    '<div class="read-side"><span class="read-l">Each step, at most</span><span class="read-t">' + resetVs(C.step, 4) + ' <small>a tenth of the accuracy · ' + resetVs(C.a, 3) + ' ÷ 10</small></span>' +
    '<span class="read-l gap">Each step is held</span><span class="read-t">' + resetSpan(2 * C.tS, 5 * C.tS) + ' <small>2 to 5 times the start time of ' + tidy(C.tS) + ' ms</small></span>' +
    '<span class="read-l gap">The reset ramp begins at</span><span class="read-t">' + resetV(C.r0) + ' <small>setting ' + (C.ov ? '+' : '−') + ' 2 × accuracy, with the element forced to operate first; then slowly ' + down + ' · 6.2.2, one copy</small></span></div></div>';
  out += '<div class="bench-chart">' + resetStairs(C) + '</div>' + chartKey([['key-sel', 'The start ramp, to the start value'], ['key-other', 'The reset ramp, to the reset value'], ['key-fix', 'The reset value with the ratio of part 1: a sketch']]);
  out += '<div class="tbl kv wrap"><table><caption>The two ramps (the rules of 6.2.1 and 6.2.2, read in one copy; the figures computed)</caption><tbody>' + kvRows([
    ['Accuracy: ' + accT + ' of ' + resetV(C.g2), '± ' + resetVs(C.a, 3)],
    ['Start ramp: from the setting ' + (C.ov ? 'less' : 'plus') + ' twice the accuracy', resetV(C.s0) + ', ' + up],
    ['Steps of at most a tenth of the accuracy', resetVs(C.step, 4)],
    ['Steps of that size from there to the setting itself', '20'],
    ['Each step held: 2 to 5 times ' + tidy(C.tS) + ' ms', resetSpan(2 * C.tS, 5 * C.tS)],
    ['So the ramp reaches the setting after', resetSpan(40 * C.tS, 100 * C.tS)],
    ['Reset ramp: forced to operate, then from the setting ' + (C.ov ? 'plus' : 'less') + ' twice the accuracy', resetV(C.r0) + ', ' + down],
    ['Each step held: 2 to 5 times the disengaging time of ' + tidy(C.tD) + ' ms (assumed)', resetSpan(2 * C.tD, 5 * C.tD)]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>Read in one copy of IEC 60255-127:2010 (6.1, 6.2.1, 6.2.2):</b> these are type tests. The voltage is injected at the relay interface (the voltage transformer input terminals, or an equivalent signal), as a sinusoid of rated frequency for steady-state tests; operation is taken from output contacts where possible. ' +
    'Start value: the voltage is varied slowly and the start output is monitored; for overvoltage the initial value lies below the setting by at least twice the accuracy, the steps are at least ten times smaller than the accuracy, and each step is held for at least 2 and at most 5 times the start time; for undervoltage from above, downwards. ' +
    'Reset ratio: the element is forced to operate, then the voltage is varied slowly, with no intentional delay on reset; for overvoltage from at least twice the accuracy above the start value, downwards, each step held for 2 to 5 times the disengaging time; for undervoltage from below, upwards. ' +
    'The standard\'s own example: 100 V, ± 10 % and 20 ms give a start ramp from 80 V in steps of 1 V held 40 to 100 ms, and a reset ramp from 120 V in steps of 1 V. Each test point is made at least five times, at ten settings as a minimum: the minimum (0 %), 0.5, 1, 2, 3, 5, 10, 30 and 60 %, and the maximum (100 %) of the setting range. ' +
    '<b>Taken by the bench:</b> the two ramps begin exactly at twice the accuracy from the setting (start) value, as the example\'s numbers do, and the reset ramp keeps the step of the start ramp, as the example does. <b>Assumed:</b> the disengaging time. <b>Arithmetic:</b> the volts, the twenty steps and the times. <b>Not said in the text read:</b> what a test on site repeats of these type tests.</p>';
  return out;
}

/* part 3: one result: the ratio, and what it is divided by */
function resetOutC(b) {
  var C = resetCalc(b), frac = resetV(C.B) + ' ÷ ' + resetV(C.A) + ' = ' + num(C.B / C.A, 4), lo = Math.min(C.A, C.B), hi = Math.max(C.A, C.B);
  var all = [C.A, C.B, C.gs, C.rv], mn = Math.min.apply(null, all), mx = Math.max.apply(null, all), pad = Math.max((mx - mn) * 0.3, 0.6);
  var out = '<div class="bench-read">' + bigRead('Reset ratio found', num(C.ratio, 1), '%', 'reset found ÷ start found · ' + frac + ' · 3.10') +
    '<div class="read-side"><span class="read-l">Divided by the setting instead</span><span class="read-t">' + num(C.bySet, 1) + ' % <small>' + resetV(C.B) + ' ÷ ' + resetV(C.gs) + ' = ' + num(C.B / C.gs, 4) + ' · not the reference of the definition, which names the actual start voltage</small></span>' +
    '<span class="read-l gap">Start value found, against the setting</span><span class="read-t">' + resetSigned(C.startErr) + ' <small>' + resetV(C.A) + ' against ' + resetV(C.gs) + ' · arithmetic</small></span>' +
    '<span class="read-l gap">Reset ratio set in part 1</span><span class="read-t">' + resetP(C.rr) + ' <small>assumed · the manufacturer declares the accuracy and the reset ratio (5.1, one copy)</small></span></div></div>';
  out += '<div class="bench-chart">' + zoneStrip({ lo: mn - pad, hi: mx + pad, band: [lo, hi], set: C.gs, point: C.rv, axis: 'Voltage at the relay',
    tick: function (t) { return tidy(t) + ' V'; },
    labels: { band: [resetV(lo), resetV(hi)], set: 'setting: ' + resetV(C.gs), point: 'setting × ratio of part 1: ' + resetV(C.rv) },
    aria: 'On a voltage axis: the start found at ' + resetV(C.A) + ' and the reset found at ' + resetV(C.B) + ', beside the setting of ' + resetV(C.gs) + ' and the reset value of ' + resetV(C.rv) + ' that the rule of 4.4.2.2 gives with the reset ratio of part 1.' }) + '</div>' +
    chartKey([['key-band', 'From the ' + (C.ov ? 'reset found to the start found' : 'start found to the reset found')], ['key-sel', 'The setting'], ['key-fix', 'The reset value by the rule of 4.4.2.2, with the ratio of part 1']]);
  if (!C.side) out += '<p class="chart-note">With these two readings the ratio is ' + num(C.ratio, 1) + ' %. The note of 3.10 names a ratio ' + (C.ov ? 'below 100 % for overvoltage' : 'above 100 % for undervoltage') + '.</p>';
  out += '<div class="tbl kv wrap"><table><caption>One result (your two figures; the rest computed)</caption><tbody>' + kvRows([
    ['Start found: the start signal comes on', resetV(C.A)],
    ['Reset found: the start signal goes off', resetV(C.B)],
    ['Reset ratio: reset found ÷ start found (3.10)', num(C.ratio, 1) + ' %'],
    ['The same reset found, divided by the setting', num(C.bySet, 1) + ' %'],
    ['Error of the start value: (start found − setting) ÷ setting', resetSigned(C.startErr)],
    ['From the start found back to the reset found', resetV(Math.abs(C.A - C.B))]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard (3.10, the publisher\'s sample; paraphrased):</b> the reset ratio, also called the disengaging ratio, is the voltage at which the relay just ceases to start, where the start signal changes from ON to OFF, divided by the actual start voltage. So the ratio is taken on the start voltage found, not on the setting. ' +
    '<b>Read in one copy (6.2.1, 6.2.2):</b> with each test point made at least five times, the test reports the maximum and the average error of the start value, and for the reset ratio the minimum and the average for overvoltage, the maximum and the average for undervoltage. ' +
    '<b>Assumed:</b> the two readings, which open on the result of the episode. <b>Arithmetic:</b> the two divisions and the error. <b>Not said by the standard:</b> a value or a limit for the reset ratio. The bench therefore holds a ratio against no limit.</p>';
  return out;
}

/* part 4: the voltage of a swell or a dip against time (a sketch), with the setting and the reset value */
function resetTrace(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 230 : 250, L = nar ? 68 : 76, R = 14, T = 30, B = 30, pw = W - L - R, ph = H - T - B;
  var vals = [C.svc, C.ext, C.setP, C.rvP], lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = Math.max((hi - lo) * 0.12, 0.5), y0 = lo - pad, y1 = hi + pad;
  function Y(v) { return T + (y1 - v) / (y1 - y0) * ph; }
  var t0 = L + pw * 0.03, t1 = L + pw * 0.22, t2 = L + pw * 0.45, t3 = L + pw * 0.55, t4 = L + pw * 0.78, t5 = L + pw * 0.97, span = C.ext - C.svc;
  var xOn = span ? t1 + (C.setP - C.svc) / span * (t2 - t1) : t1, xOff = span ? t3 + (C.ext - C.rvP) / span * (t4 - t3) : t4;
  function P(x, v) { return f1(x) + ' ' + f1(Y(v)); }
  var whole = 'M' + P(t0, C.svc) + 'L' + P(t1, C.svc) + 'L' + P(t2, C.ext) + 'L' + P(t3, C.ext) + 'L' + P(t4, C.svc) + 'L' + P(t5, C.svc), on = '', word = C.ov ? 'swell' : 'dip';
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The voltage against time, a sketch that is not to scale in time: from ' + resetP(C.svc) + ' of the rated voltage to ' + resetP(C.ext) +
    ' in the ' + word + ' and back to ' + resetP(C.svc) + ', with the setting at ' + resetP(C.setP) + ' and the reset value at ' + resetP(C.rvP) + '. ' +
    (C.state === 'above' ? 'The relay is started at the service voltage itself.' : C.state === 'none' ? 'The relay does not start.' : C.state === 'resets' ? 'The relay starts in the ' + word + ' and resets on the way back.' : 'The relay starts in the ' + word + ' and stays started at the service voltage.') + '">';
  var ya = Y(C.setP), yb = Y(C.rvP), la = ya + 4, lb = yb + 4, gap = 15;
  if (Math.abs(la - lb) < gap) { if (la <= lb) { la = (ya + yb) / 2 + 4 - gap / 2; lb = la + gap; } else { lb = (ya + yb) / 2 + 4 - gap / 2; la = lb + gap; } }
  out += '<rect class="oh-band" x="' + L + '" y="' + f1(Math.min(ya, yb)) + '" width="' + pw + '" height="' + f1(Math.max(Math.abs(ya - yb), 1)) + '"/>';
  out += '<path class="oh-lim" d="M' + L + ' ' + f1(ya) + 'H' + (L + pw) + '"/><path class="tc-thr" d="M' + L + ' ' + f1(yb) + 'H' + (L + pw) + '"/>';
  out += '<text class="bc-ax" x="' + (L - 7) + '" y="' + f1(la) + '" text-anchor="end">' + resetP(C.setP) + '</text><text class="bc-ax ef-fix" x="' + (L - 7) + '" y="' + f1(lb) + '" text-anchor="end">' + resetP(C.rvP) + '</text>';
  out += '<path class="bc-other" d="' + whole + '"/>';
  if (C.state === 'above') on = whole;
  else if (C.state === 'resets') on = 'M' + P(xOn, C.setP) + 'L' + P(t2, C.ext) + 'L' + P(t3, C.ext) + 'L' + P(xOff, C.rvP);
  else if (C.state === 'stays') on = 'M' + P(xOn, C.setP) + 'L' + P(t2, C.ext) + 'L' + P(t3, C.ext) + 'L' + P(t4, C.svc) + 'L' + P(t5, C.svc);
  if (on) out += '<path class="bc-sel" d="' + on + '"/>';
  if (C.state === 'resets' || C.state === 'stays') out += '<circle class="bc-dot" cx="' + f1(xOn) + '" cy="' + f1(ya) + '" r="5.5"/>';
  if (C.state === 'resets') out += '<circle class="bc-dot dim" cx="' + f1(xOff) + '" cy="' + f1(yb) + '" r="5.5"/>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="oh-t on" x="' + (L + pw) + '" y="18" text-anchor="end">' + tidy(C.svc) + ' % → ' + tidy(C.ext) + ' % → ' + tidy(C.svc) + ' %</text>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">time, not to scale</text>';
  return out + '</svg>';
}
function resetOutD(b) {
  var C = resetCalc(b), word = C.ov ? 'swell' : 'dip', un = C.un, setT = resetP(C.setP), rvT = resetP(C.rvP), svcT = resetP(C.svc), way = C.ov ? 'up' : 'down', past = C.ov ? 'above' : 'below', short = C.ov ? 'below' : 'above';
  var head = C.state === 'above' ? 'Started in service' : C.state === 'none' ? 'No start' : C.state === 'resets' ? 'Reset' : 'Still started';
  var why = C.state === 'above' ? 'the service voltage of ' + svcT + ' itself lies ' + past + ' the setting of ' + setT
    : C.state === 'none' ? 'the ' + word + ' does not go ' + past + ' the setting of ' + setT
    : C.state === 'resets' ? 'the start signal goes off on the way back, ' + short + ' the reset value of ' + rvT + ' (' + resetV(un * C.rvP / 100) + ')'
    : svcT + ' lies between the reset value, ' + rvT + ', and the setting, ' + setT + ': the start signal stays on';
  var out = '<div class="bench-read">' + bigRead('After the ' + word + ', back at ' + svcT, head, '', why + ' · computed, in an assumed example').replace('class="read-v"', 'class="read-v ts-w"') +
    '<div class="read-side"><span class="read-l">Setting</span><span class="read-t">' + setT + ' <small>' + resetV(C.gs) + ' · of part 1</small></span>' +
    '<span class="read-l gap">Reset value</span><span class="read-t">' + rvT + ' <small>' + resetV(C.rv) + ' · ' + resetP(C.rr) + ' of the setting</small></span>' +
    '<span class="read-l gap">The reset value meets this service voltage at a setting of</span><span class="read-t">' + resetP(C.meet) + ' <small>' + svcT + ' ÷ ' + String(parseFloat((C.rr / 100).toFixed(3))) + ' · arithmetic, not a recommendation</small></span></div></div>';
  out += '<div class="bench-chart">' + resetTrace(C) + '</div>' + chartKey([['key-sel', 'Started'], ['key-other', 'Not started'], ['key-lim', 'The setting'], ['key-fix', 'The reset value'], ['key-band', 'Between the two']]);
  if (C.state === 'stays') out += '<p class="chart-note">In the episode\'s example an element that stays started goes on to operate, because its time delay keeps running. That is said inside the example, which is assumed; it is not text of the standard.</p>';
  out += '<div class="tbl kv wrap"><table><caption>The ' + word + ' against the two values (an assumed example; computed)</caption><tbody>' + kvRows([
    ['Service voltage, before and after', resetBoth(C.svc, un)],
    [(C.ov ? 'Highest' : 'Lowest') + ' voltage in the ' + word, resetBoth(C.ext, un)],
    ['Setting', resetBoth(C.setP, un)],
    ['Reset value: ' + resetP(C.rr) + ' of the setting', resetBoth(C.rvP, un)],
    ['The start signal comes on', C.state === 'above' ? 'at the service voltage itself' : C.state === 'none' ? 'not in this ' + word : 'on the way ' + way + ', ' + past + ' ' + setT],
    ['The start signal goes off', C.state === 'none' ? 'it never came on' : C.state === 'resets' ? 'on the way back, ' + short + ' ' + rvT : 'not at this service voltage']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>An example of the bench, after Step 4 of the episode: assumed and computed, not text of the standard.</b> It uses the two conditions that were read in the publisher\'s sample: the function operates after its set time when G is ' + past + ' GS (4.4.1.2), and with no intentional delay on reset the relay returns to its reset state when G is ' + short + ' (reset ratio) × GS (4.4.2.2). ' +
    '<b>Taken by the bench:</b> the relay is reset before the ' + word + ', and the voltage moves in straight lines; the drawing is a sketch that is not to scale in time. <b>Not said by the standard:</b> any distance between a setting, a reset value and a service voltage. The bench names none, and the last figure at the side is arithmetic only.</p>';
  return out;
}
function bReset(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults(), ov = String(s.tf) !== 'uv';
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-reset">' + toolHead(data, b, ctx, 'IEC 60255-127', page) +
    part(1, 'Two values, not one', 'IEC 60255-127:2010, 3.10 · 4.4.2.2 · assumed values',
      '<div><span class="ctl-l">The function</span>' + benchPick(s, 'tf', [['ov', 'Overvoltage'], ['uv', 'Undervoltage']], 'n2 txt') + '</div>' +
      '<div><span class="ctl-l">Rated voltage of the voltage input, assumed</span>' + benchPick(s, 'tn', [['100', '100 V'], ['110', '110 V']], 'n2') + '</div>' +
      (ov ? benchSlider(s, 'ts', 'Setting (start) value, GS') + benchSlider(s, 'tr', 'Reset ratio, assumed') : benchSlider(s, 'tw', 'Setting (start) value, GS') + benchSlider(s, 'tq', 'Reset ratio, assumed')), 'reset-out-a', resetOutA(s)) +
    part(2, 'The test: two slow ramps', '6.2.1 · 6.2.2 · one copy · the standard\'s own example',
      benchSlider(s, 'tu', 'Setting (start) value on test') + benchSlider(s, 'ta', 'Accuracy') + benchSlider(s, 'tt', 'Start time') + benchSlider(s, 'td', 'Disengaging time, assumed'), 'reset-out-b', resetOutB(s)) +
    part(3, 'A result: divided by what?', '3.10 · the setting of part 1 · arithmetic',
      (ov ? benchSlider(s, 'tp', 'Start found') + benchSlider(s, 'tv', 'Reset found') : benchSlider(s, 'tx', 'Start found') + benchSlider(s, 'ty', 'Reset found')), 'reset-out-c', resetOutC(s)) +
    part(4, ov ? 'On site: a swell, and back' : 'On site: a dip, and back', 'an assumed example · computed · not text of the standard',
      (ov ? benchSlider(s, 'tc', 'Service voltage') + benchSlider(s, 'te', 'Highest voltage in the swell') : benchSlider(s, 'tk', 'Service voltage after the dip') + benchSlider(s, 'tj', 'Lowest voltage in the dip')) + benchReset('reset'), 'reset-out-d', resetOutD(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.reset = [['reset-out-a', resetOutA], ['reset-out-b', resetOutB], ['reset-out-c', resetOutC], ['reset-out-d', resetOutD]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.reset = {
  eyebrow: 'IEC 60255-127:2010 · 3.10 · 4.4.2.2 · assumed values · computed figures marked',
  title: 'The reset ratio: back below the setting, and still started?',
  text: 'A voltage relay starts at its setting. It does not let go there. Choose overvoltage or undervoltage, set the setting and the reset ratio, and read the value at which the start signal goes off again. Then follow the two slow ramps with which the standard finds the start value and the reset ratio on test, work out one result with the right reference, and hold both values against the voltage that your system returns to after a swell or a dip. The standard prints no value for the reset ratio: every figure here is assumed or computed, and marked so.',
  notes: [
    'What was read. IEC 60255-127:2010, Measuring relays and protection equipment, Part 127: Functional requirements for over/under voltage protection (edition 1.0, 27 April 2010; the current edition at the IEC webstore on 29 December 2026). In the publisher\'s sample pages, which run into 4.4.2.3: the scope, 3.3, 3.4, 3.5, 3.10 with its note, 4.4.1.2, 4.4.2.2 and 4.4.2.3. In one full-text copy only, and marked "one copy" wherever they appear: 4.5.1, 4.5.2, 5.1, 6.1, 6.2.1 and 6.2.2.',
    'The functions of the scope, as it prints them: phase undervoltage (27, PTUV), positive sequence undervoltage (27D, PTUV), phase overvoltage (59, PTOV), residual or zero-sequence overvoltage (59N/59G, PTOV) and negative sequence or unbalance overvoltage (47, PTOV). The device numbers and the logical nodes are shown as the scope gives them; IEEE C37.2 and IEC 61850 were not read. The bench shows the two directions, over and under.',
    'G and GS. G is the characteristic quantity; GS is its setting value (start), the reference value that defines the theoretical curve of time against the characteristic quantity (3.3, paraphrased). With independent time, an overvoltage function operates after the set time when G > GS, an undervoltage function when G < GS (4.4.1.2).',
    'Two signals (4.5.1 and 4.5.2, one copy). The start signal is the output of the measuring and threshold elements, without any intentional time delay; the operate signal follows after the intentional operating delay. The start time runs from the change of the characteristic quantity to the start signal, the operate time to the operate signal (3.4, 3.5, paraphrased).',
    'The reset ratio (3.10, paraphrased), also called the disengaging ratio: the voltage at which the relay just ceases to start, where the start signal changes from ON to OFF, divided by the actual start voltage. Its note: usually a percentage, below 100 % for overvoltage and above 100 % for undervoltage.',
    'The rule (4.4.2.2). With no intentional delay on reset, an undervoltage relay returns to its reset state when G > (reset ratio) × GS, an overvoltage relay when G < (reset ratio) × GS; the option can apply to dependent and independent time relays. Definite time resetting, where the relay returns to its reset state after a user-defined reset time delay tr (4.4.2.3), is named here and is not on the bench: its figures were not seen.',
    'Who gives the number (5.1, one copy). The manufacturer declares the accuracy and the reset ratio. The standard prints no value and no limit for the reset ratio. The 97 % and the 103 % of the episode are assumed, and no manufacturer\'s figure is used here.',
    'The tests (6.1, 6.2.1 and 6.2.2, one copy), as quoted in part 2, are type tests. Each test point is made at least five times: for the start value the maximum and the average error are reported, for the reset ratio the minimum and the average for overvoltage and the maximum and the average for undervoltage; as a minimum at ten settings across the setting range.',
    'Not said by the standard: why a relay lets go further back than it starts. The episode\'s picture of a voltage that rests on the setting line and switches the start signal on and off is an illustration, not text of the standard. Nor does the standard name a distance between a setting and a service voltage; part 4 is an example after Step 4 of the episode, assumed and computed.',
    'Choices of the bench, and what is not here. The start values are the episode\'s examples, which are assumed: 110 V; an overvoltage relay at 110 % with 97 % (121 V and 117.37 V, found on test at 121.4 V and 117.8 V); an undervoltage relay at 80 % with 103 % (88 V and 90.64 V, found at 87.7 V and 90.3 V). Part 2 opens on the standard\'s own example. Each function keeps its own values, and the two rated voltages are choices of the bench. Not here: dependent time characteristics, the reset time and its tests (6.4, Annex A), overshoot (6.5), influencing quantities, the requirements for voltage transformers (5.5) and IEEE practice. The bench gives no setting for any relay; it is not a design or a specification.'
  ]
};

/* The bench for episode 35: the rated voltage factor of a voltage transformer, "1.9 for 8 hours".
   Basis: the fact-check table of the day (project doc day-35-rated-voltage-factor.md, 27 December 2026; confirmed-only rule).
   IEC 61869-3:2011 (edition 1.0), read in the publisher's sample pages, which run to 5.301.3: 3.1.308, 3.2.303, 5.5.304 NOTE 301,
   5.6.301 with Table 301, 5.6.302 with Table 302, 5.6.302.4, 5.301.1 with NOTE 301 and 5.301.2; in two copies that agree: 5.302 with
   Table 304 and its two notes, and 6.13.302.1; in one full-text copy: 7.2.2, the temperature-rise test.
   The titles of Tables 301 and 302 ("Limits of voltage error and phase displacement …") were read in the contents of the IEC's own
   preview on 27 December 2026, so that the two limits of a class can be called by their names.
   IEC 61869-1:2007, 3.2.4, 3.2.5 and 3.2.7 (the kinds of system): an edition replaced in 2023, shown as replaced.
   IEC 60071-2:2023, 5.3.2.2 (several hours without earth-fault clearing): read for episode 34.
   The standard gives no reason for 1,5, for 1,9 or for 8 h, and no relation to the square root of three: part 3 is arithmetic, and says so.
   Not read, so not on the bench: the rated voltages of residual windings (Table 303), the temperature-rise limits (Table 5 of
   IEC 61869-1), the limit values of the measuring classes, and how the rated primary voltage of a transformer between phases is chosen. */

/* system voltage and highest voltage for equipment, in kV: pairs in common use; the list was not read in a standard for this bench */
var RVF_U = [[3.3, 3.6], [6.6, 7.2], [11, 12], [22, 24], [33, 36], [66, 72.5], [110, 123], [132, 145], [220, 245], [380, 420], [400, 420]];
/* earth fault factors for the slider of part 3: the visitor's own number; √3 is the value with no path from the neutral to earth (episode 34) */
var RVF_K = [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, Math.sqrt(3), 1.8, 1.9, 2];
/* the three rows of Table 304 for a transformer between phase and earth: factor, rated time, row of the table */
var RVF_SYS = {
  eff: { f: 1.5, t: '30 s', row: 1, name: 'Effectively earthed neutral', small: 'between phase and earth' },
  trip: { f: 1.9, t: '30 s', row: 2, name: 'Non-effectively earthed neutral', small: 'with automatic earth-fault tripping' },
  iso: { f: 1.9, t: '8 h', row: 3, name: 'Isolated neutral, or resonant earthed', small: 'without automatic earth-fault tripping' }
};
/* the two limits of a protective class, Table 302: voltage error in per cent, phase displacement in minutes */
var RVF_CLS = { '3P': [3, 120], '6P': [6, 240] };
BENCH_PICK.by = ['eff', 'trip', 'iso']; BENCH_START.by = 'iso';
BENCH_NUM.bu = [0, RVF_U.length - 1, 1, 4];
BENCH_PICK.bs = ['100', '110', '200']; BENCH_START.bs = '110';
BENCH_NUM.bk = [0, RVF_K.length - 1, 1, 8];
BENCH_PICK.bo = ['u', 'm']; BENCH_START.bo = 'm';
BENCH_PICK.bp = ['3P', '6P']; BENCH_START.bp = '3P';
TOOL_KEYS.rvf = ['by', 'bu', 'bs', 'bk', 'bo', 'bp'];

function rvfCalc(b) {
  var R3 = Math.sqrt(3);
  var ui = Math.max(0, Math.min(RVF_U.length - 1, Math.round(Number(b.bu) || 0))), U = RVF_U[ui][0], Um = RVF_U[ui][1], Upr = U / R3;
  var sec = BENCH_PICK.bs.indexOf(String(b.bs)) < 0 ? BENCH_START.bs : String(b.bs), secV = Number(sec), Usr = secV / R3;
  var sys = BENCH_PICK.by.indexOf(String(b.by)) < 0 ? BENCH_START.by : String(b.by), S = RVF_SYS[sys], F = S.f;
  var cont = 1.2 * Upr, atF = F * Upr, umE = Um / R3;
  var ki = Math.max(0, Math.min(RVF_K.length - 1, Math.round(Number(b.bk) || 0))), k = RVF_K[ki];
  var opM = String(b.bo) !== 'u', op = opM ? Um : U, tov = k * op / R3, mult = k * op / U;
  var cls = String(b.bp) === '6P' ? '6P' : '3P';
  return {
    U: U, Um: Um, Upr: Upr, sec: sec, secV: secV, Usr: Usr, ratio: U * 1000 / secV, sys: sys, S: S, F: F, t: S.t,
    cont: cont, atF: atF, umE: umE, ceil: Math.min(umE, cont), ceilUm: umE <= cont,
    k: k, opM: opM, op: op, tov: tov, mult: mult,
    refU: R3, refM: R3 * Um / U, odd: sys === 'eff' && k > 1.4 + 1e-9,
    cls: cls, lim: RVF_CLS[cls], m80: 0.8 * Upr, m120: 1.2 * Upr, p5: 0.05 * Upr, p2: 0.02 * Upr
  };
}
/* a voltage of the primary side: volts below 1 kV, else kilovolts with two decimals at most (one from 100 kV) */
function rvfKv(x) { return x < 1 ? Math.round(x * 1000) + ' V' : (x >= 100 ? tidy(Math.round(x * 10) / 10) : tidy(x)) + ' kV'; }
function rvfK(k) { return Math.abs(k - Math.sqrt(3)) < 1e-9 ? '1.73 (√3)' : num(k, 2); }
function rvfF(f) { return num(f, 1); }
BENCH_SHOW.bu = function (b) { var C = rvfCalc(b); return tidy(C.U) + ' / ' + tidy(C.Um) + ' kV'; };
BENCH_SHOW.bk = function (b) { return rvfK(rvfCalc(b).k); };

/* part 1: Table 304, with the row of the chosen system lit */
function rvfTable(C) {
  var rows = [
    ['1.2', 'Continuous', 'Between phases, in any network. Between a transformer star-point and earth, in any network'],
    ['1.2<br>1.5', 'Continuous<br>30 s', 'Between phase and earth, in an effectively earthed neutral system'],
    ['1.2<br>1.9', 'Continuous<br>30 s', 'Between phase and earth, in a non-effectively earthed neutral system with automatic earth-fault tripping'],
    ['1.2<br>1.9', 'Continuous<br>8 h', 'Between phase and earth, in an isolated neutral system, or a resonant earthed system, without automatic earth-fault tripping']
  ], i;
  var o = '<div class="tbl t304"><table><caption>IEC 61869-3:2011, Table 304 · rated voltage factors</caption><thead><tr><th scope="col">Factor</th><th scope="col">Rated time</th>' +
    '<th scope="col">Primary winding, and the earthing of the system</th></tr></thead><tbody>';
  for (i = 0; i < rows.length; i++) o += '<tr' + (i === C.S.row ? ' class="on"' : '') + '><td>' + rows[i][0] + '</td><td>' + rows[i][1] + '</td><td>' + rows[i][2] + '</td></tr>';
  return o + '</tbody></table></div>';
}
/* part 1: the factor against time. A sketch: time is not to scale */
function rvfProfile(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 196 : 206, L = 40, R = 12, T = 22, B = 30, pw = W - L - R, ph = H - T - B, lo = 0.9, hi = 2.05;
  function Y(v) { return T + (hi - v) / (hi - lo) * ph; }
  var long = C.t === '8 h', x1 = L + pw * 0.3, x2 = x1 + pw * (long ? 0.46 : 0.13), xe = L + pw, i, v, ticks = [1, 1.2, 1.5, 1.9];
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The rated voltage factor against time, a sketch that is not to scale in time: 1.2 times the rated primary voltage continuously, and ' +
    rvfF(C.F) + ' times for ' + C.t + '.">';
  for (i = 0; i < ticks.length; i++) {
    v = ticks[i];
    out += '<path class="bc-grid' + (v === 1 ? ' strong' : '') + '" d="M' + L + ' ' + f1(Y(v)) + 'H' + xe + '"/><text class="bc-ax' + (v === C.F || v === 1.2 ? '' : ' dim') + '" x="' + (L - 7) + '" y="' + f1(Y(v) + 4) + '" text-anchor="end">' + rvfF(v) + '</text>';
  }
  out += '<rect class="bc-band" x="' + f1(x1) + '" y="' + f1(Y(C.F)) + '" width="' + f1(x2 - x1) + '" height="' + f1(Y(1.2) - Y(C.F)) + '"/>';
  out += '<path class="bc-sel" d="M' + L + ' ' + f1(Y(1.2)) + 'H' + f1(x1) + 'V' + f1(Y(C.F)) + 'H' + f1(x2) + 'V' + f1(Y(1.2)) + 'H' + xe + '"/>';
  out += '<text class="oh-t on" x="' + f1((x1 + x2) / 2) + '" y="' + f1(Y(C.F) - 8) + '" text-anchor="middle">' + rvfF(C.F) + ' · for ' + C.t + '</text>';
  out += '<text class="oh-t dim" x="' + f1(L + (x1 - L) / 2) + '" y="' + f1(Y(1.2) - 8) + '" text-anchor="middle">continuous</text>';
  out += '<text class="bc-ax dim" x="' + (xe - 4) + '" y="' + f1(Y(1) - 6) + '" text-anchor="end">rated primary voltage</text>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">time, not to scale</text>';
  return out + '</svg>';
}
function rvfOutA(b) {
  var C = rvfCalc(b), S = C.S;
  var why = C.sys === 'iso' ? 'Without earth-fault clearing a fault can last several hours (IEC 60071-2:2023, 5.3.2.2)' :
    'The time that Table 304 gives for this system';
  var out = '<div class="bench-read">' + bigRead('Rated voltage factor, and its rated time', rvfF(C.F), 'for ' + C.t, 'and 1.2 continuously · Table 304') +
    '<div class="read-side"><span class="read-l">The system you picked</span><span class="read-t">' + S.name + ' <small>' + S.small + '</small></span>' +
    '<span class="read-l gap">Continuously</span><span class="read-t">1.2 <small>in every row of the table</small></span>' +
    '<span class="read-l gap">The rated time</span><span class="read-t">' + C.t + ' <small>' + why + '. The standard gives no reason for the number</small></span></div></div>';
  out += '<div class="bench-chart">' + rvfProfile(C) + '</div>' + chartKey([['key-sel', 'The factor: a multiple of the rated primary voltage'], ['key-band', 'The rated time of the higher factor']]);
  out += rvfTable(C);
  out += '<p class="fine"><b>From the standard (IEC 61869-3:2011):</b> the voltage factor is determined by the maximum operating voltage, which depends on the system and on the earthing conditions of the primary winding; Table 304 gives the factors with the permissible duration of the maximum operating voltage, the rated time (5.302). ' +
    'Note 2 of the table: reduced rated times are permissible by agreement between manufacturer and purchaser. <b>The names of the systems</b> are those of IEC 61869-1:2007 (3.2.4, 3.2.5, 3.2.7), the edition that part 3 names; it was replaced in 2023, and is shown here as a replaced edition: a neutral system is effectively earthed where the earth fault factor does not exceed 1.4, and non-effectively earthed where it may exceed 1.4. ' +
    '<b>Not said by the standard:</b> why 1.5, why 1.9, why 30 s or 8 h. This bench follows a transformer between one phase and earth; the first row of the table is shown for completeness.</p>';
  return out;
}

/* parts 2 and 4: voltages as bars on one scale; each row is [words, value, kV, class, lit] */
function rvfBars(rows, top, label) {
  var nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 12 : 20, pw = W - 2 * x0, rh = 46, i, r, y, H = 8 + rows.length * rh;
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + label + '">';
  for (i = 0; i < rows.length; i++) {
    r = rows[i]; y = 4 + i * rh;
    out += '<text class="oh-t ' + (r[4] ? 'on' : 'dim') + '" x="' + x0 + '" y="' + (y + 13) + '">' + r[0] + '</text><text class="oh-t ' + (r[4] ? 'on' : 'dim') + '" x="' + (x0 + pw) + '" y="' + (y + 13) + '" text-anchor="end">' + r[1] + '</text>';
    out += '<rect class="' + r[3] + '" x="' + x0 + '" y="' + (y + 20) + '" width="' + f1(Math.max(2, r[2] / top * pw)) + '" height="16" rx="2"/>';
  }
  return out + '</svg>';
}
function rvfOutB(b) {
  var C = rvfCalc(b), nar = chartNarrow(), fT = rvfF(C.F);
  var rows = [
    [nar ? 'Rated primary voltage' : 'Rated primary voltage: the system voltage ÷ √3', rvfKv(C.Upr), C.Upr, 'ts-bar', false],
    [nar ? 'Highest voltage ÷ √3' : 'Highest voltage for equipment ÷ √3', rvfKv(C.umE), C.umE, 'ts-bar', false],
    ['1.2 times · continuously', rvfKv(C.cont), C.cont, 'ts-bar', false],
    [fT + ' times · for ' + C.t, rvfKv(C.atF), C.atF, 'pz-part', true],
    [nar ? 'System voltage, between phases' : 'The system voltage, between two phases', tidy(C.U) + ' kV', C.U, 'pz-full', false]
  ];
  var out = '<div class="bench-read">' + bigRead(fT + ' times the rated primary voltage', rvfKv(C.atF).replace(/ (kV|V)$/, ''), rvfKv(C.atF).replace(/^.* /, ''), fT + ' × ' + tidy(C.U) + ' kV ÷ √3 · for ' + C.t + ' · arithmetic') +
    '<div class="read-side"><span class="read-l">Rated primary voltage</span><span class="read-t">' + rvfKv(C.Upr) + ' <small>' + tidy(C.U) + ' kV ÷ √3 (5.301.1)</small></span>' +
    '<span class="read-l gap">Continuously: 1.2 times</span><span class="read-t">' + rvfKv(C.cont) + ' <small>Table 304</small></span>' +
    '<span class="read-l gap">Highest continuous operating voltage</span><span class="read-t">' + rvfKv(C.ceil) + ' <small>note 1: the lowest of ' + tidy(C.Um) + ' kV ÷ √3 = ' + rvfKv(C.umE) + ' and 1.2 times = ' + rvfKv(C.cont) + '</small></span></div></div>';
  out += '<div class="bench-chart">' + rvfBars(rows, Math.max(C.atF, C.U, C.umE) * 1.02, 'Five voltages as bars. Rated primary voltage: ' + rvfKv(C.Upr) + '. Highest voltage for equipment divided by the square root of three: ' + rvfKv(C.umE) +
    '. 1.2 times the rated primary voltage: ' + rvfKv(C.cont) + '. ' + fT + ' times: ' + rvfKv(C.atF) + '. The system voltage between two phases: ' + tidy(C.U) + ' kilovolts.') + '</div>';
  out += '<div class="tbl kv wrap"><table><caption>The plate, in volts</caption><tbody>' + kvRows([
    ['Rated primary voltage, between one line and earth: ' + tidy(C.U) + ' kV ÷ √3 (5.301.1)', rvfKv(C.Upr)],
    ['Rated secondary voltage: ' + C.sec + ' V ÷ √3 (5.301.2)', num(C.Usr, 1) + ' V'],
    ['Rated ratio: the one divided by the other (arithmetic)', tidy(C.ratio)],
    ['At the secondary terminals at 1.2 times, at the rated ratio', num(1.2 * C.Usr, 1) + ' V'],
    ['At the secondary terminals at ' + fT + ' times, at the rated ratio', num(C.F * C.Usr, 1) + ' V'],
    ['NOTE 301 of 5.301.1: the performance is based on', 'the rated primary voltage'],
    ['…and the rated insulation level on', 'a highest voltage for equipment']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> the rated voltage factor is the multiplying factor applied to the rated primary voltage that gives the maximum voltage at which the transformer must comply with the relevant thermal requirements for a specified time, and with the relevant accuracy requirements (3.2.303). ' +
    'The rated primary voltage of a single-phase transformer between one line and earth is 1/√3 times a system voltage (5.301.1). Rated secondary voltages are 100 V and 110 V, and 200 V for extended circuits, divided by √3 for a transformer between phase and earth (5.301.2). ' +
    'Note 1 of Table 304: the highest continuous operating voltage is the highest voltage for equipment (divided by √3 for a transformer between phase and earth) or 1.2 times the rated primary voltage, whichever is the lowest. ' +
    '<b>Arithmetic:</b> every voltage shown; the secondary voltages are at the rated ratio, the errors of the transformer left aside. <b>Not from a standard:</b> the pairs of system voltage and highest voltage for equipment on the slider, which are values in common use.</p>';
  return out;
}

/* part 3: a healthy phase during an earth fault, as a multiple of the rated primary voltage, on a line with the two factors.
   The bench shows where the figure falls and passes no verdict: Table 304 gives the factor by the kind of system, and the standard
   gives no derivation. With k = √3 at the highest voltage for equipment the figure is 1.89 for 33/36 kV and 1.94 for 110/123 kV. */
function rvfLine(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = 122, L = 14, pw = W - 28, lo = 0.8, hi = 2.6, y = 46, h = 22, i, v, fT = rvfF(C.F);
  function X(v) { return L + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * pw; }
  var px = X(C.mult), ticks = [1, 1.2, C.F];
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="A line in multiples of the rated primary voltage. Up to 1.2: continuous. From 1.2 to ' + fT + ': for ' + C.t +
    '. A healthy phase during the fault: ' + num(C.mult, 2) + ' times the rated primary voltage.">';
  out += '<rect class="ts-bar" x="' + L + '" y="' + y + '" width="' + f1(X(1.2) - L) + '" height="' + h + '"/><rect class="pz-part" x="' + f1(X(1.2)) + '" y="' + y + '" width="' + f1(X(C.F) - X(1.2)) + '" height="' + h + '"/>';
  out += '<rect class="pz-full" x="' + L + '" y="' + y + '" width="' + pw + '" height="' + h + '" rx="2"/>';
  for (i = 0; i < ticks.length; i++) {
    v = ticks[i];
    out += '<path class="bc-grid strong" d="M' + f1(X(v)) + ' ' + (y + h) + 'v6"/><text class="bc-ax' + (v === C.F ? '' : ' dim') + '" x="' + f1(X(v)) + '" y="' + (y + h + 20) + '" text-anchor="middle">' + rvfF(v) + '</text>';
  }
  out += '<text class="bc-ax dim" x="' + f1((L + X(1.2)) / 2) + '" y="' + (y + h + 40) + '" text-anchor="middle">continuous</text><text class="bc-ax" x="' + f1(X(1.2) + 7) + '" y="' + (y + h + 40) + '">for ' + C.t + '</text>';
  out += '<path class="zn-proj" d="M' + f1(px) + ' 24V' + y + '"/><circle class="bc-dot" cx="' + f1(px) + '" cy="' + (y + h / 2) + '" r="6.5"/>';
  out += '<text class="oh-t on" x="' + f1(Math.max(L + 4, Math.min(L + pw - 4, px))) + '" y="16" text-anchor="' + (px < L + 90 ? 'start' : px > L + pw - 90 ? 'end' : 'middle') + '">a healthy phase: ' + num(C.mult, 2) + '</text>';
  return out + '</svg>';
}
function rvfOutC(b) {
  var C = rvfCalc(b), fT = rvfF(C.F), kT = rvfK(C.k), opT = tidy(C.op) + ' kV';
  var out = '<div class="bench-read">' + bigRead('A healthy phase, in rated primary voltages', num(C.mult, 2), 'times', kT + ' × ' + opT + ' ÷ ' + tidy(C.U) + ' kV · arithmetic') +
    '<div class="read-side"><span class="read-l">The same, to earth</span><span class="read-t">' + rvfKv(C.tov) + ' <small>k × the operating voltage ÷ √3</small></span>' +
    '<span class="read-l gap">The factor of part 1</span><span class="read-t">' + fT + ' <small>' + rvfKv(C.atF) + ', for ' + C.t + '</small></span>' +
    '<span class="read-l gap">With no path from the neutral to earth</span><span class="read-t">' + num(C.refU, 2) + ' and ' + num(C.refM, 2) + ' <small>k = √3, at ' + tidy(C.U) + ' kV and at ' + tidy(C.Um) + ' kV</small></span></div></div>';
  out += '<div class="bench-chart">' + rvfLine(C) + '</div>' + chartKey([['key-other', 'Up to 1.2: continuous'], ['key-band', 'Up to the factor: for its rated time'], ['key-ring', 'A healthy phase during the fault']]);
  if (C.odd) out += '<p class="chart-note">IEC 61869-1:2007, a replaced edition, calls a neutral system effectively earthed where the earth fault factor does not exceed 1.4. A factor of ' + kT + ' does not go with the system picked in part 1.</p>';
  out += '<div class="tbl kv wrap"><table><caption>One phase at earth: the voltage on a healthy phase</caption><tbody>' + kvRows([
    ['Earth fault factor, k: your value (the bench of episode #34 computes one)', kT],
    ['Operating voltage during the fault, between phases', opT + ' <small>' + (C.opM ? 'the highest voltage for equipment' : 'the system voltage') + '</small>'],
    ['A healthy phase to earth: k × that voltage ÷ √3', rvfKv(C.tov)],
    ['The same, in rated primary voltages', num(C.mult, 2)],
    ['The factor of part 1, for ' + C.t, fT + ' <small>' + rvfKv(C.atF) + '</small>'],
    ['With no path from the neutral to earth, k = √3: at the system voltage, ' + tidy(C.U) + ' kV', num(C.refU, 2)],
    ['…and at the highest voltage for equipment, ' + tidy(C.Um) + ' kV', num(C.refM, 2)]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>Arithmetic, not text of the standard:</b> during a fault of one phase to earth a healthy phase stands at k times the operating voltage divided by √3 (episode #34); the bench divides that by the rated primary voltage. With no path from the neutral to earth a healthy phase stands at the voltage between phases, which is √3 = 1.73 rated primary voltages at the system voltage, and more at the highest voltage for equipment. ' +
    '<b>From the standard:</b> the factor times the rated primary voltage is the maximum voltage at which the transformer must comply with the thermal requirements, for the rated time, and with the accuracy requirements (3.2.303). ' +
    '<b>Not said by the standard:</b> any reason for 1.5, for 1.9 or for 8 h, or any relation to √3. Table 304 gives the factor by the kind of system, not by this arithmetic, and the bench passes no verdict on a figure. In the episode\'s example, a 33 kV system with 36 kV, the two figures for no path to earth are 1.73 and 1.89, and 1.9 lies above both.</p>';
  return out;
}

/* part 4: the voltages at which the classes are held, as bars and marks on a logarithmic scale from 1 % to 200 % of the rated voltage */
function rvfBands(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 12 : 20, pw = W - 2 * x0, rh = 46, H = 8 + 3 * rh + 16, fP = Math.round(C.F * 100);
  function X(p) { return x0 + Math.log(Math.max(1, Math.min(200, p))) / Math.log(200) * pw; }
  function row(i, words, value, on) {
    var y = 4 + i * rh;
    return '<text class="oh-t ' + (on ? 'on' : 'dim') + '" x="' + x0 + '" y="' + (y + 13) + '">' + words + '</text><text class="oh-t ' + (on ? 'on' : 'dim') + '" x="' + (x0 + pw) + '" y="' + (y + 13) + '" text-anchor="end">' + value + '</text>' +
      '<rect class="pz-full" x="' + x0 + '" y="' + (y + 20) + '" width="' + pw + '" height="16" rx="2"/>';
  }
  function mark(i, p, cls) { return '<rect class="' + cls + '" x="' + f1(X(p) - 2) + '" y="' + (4 + i * rh + 17) + '" width="4" height="22" rx="1"/>'; }
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Where the accuracy classes are held, in per cent of the rated voltage on a logarithmic scale. Measuring classes: from 80 to 120 per cent. Class ' + C.cls +
    ': at 5 per cent and at ' + fP + ' per cent. At 2 per cent the limits are doubled.">';
  out += row(0, 'Measuring classes', '80 % to 120 %', false) + '<rect class="ts-bar" x="' + f1(X(80)) + '" y="24" width="' + f1(X(120) - X(80)) + '" height="16"/>';
  out += row(1, 'Class ' + C.cls + ': ' + C.lim[0] + ' %, ' + C.lim[1] + ' min', 'at 5 % and ' + fP + ' %', true) + mark(1, 5, 'rv-mk') + mark(1, fP, 'rv-mk');
  out += row(2, 'Class ' + C.cls + ': the limits doubled', 'at 2 %', false) + mark(2, 2, 'rv-mk dim');
  /* the rated voltage, marked on each bar only, so that the dashed line does not run through the words above the bars */
  out += '<path class="zn-proj" d="M' + f1(X(100)) + ' 21v22M' + f1(X(100)) + ' ' + (21 + rh) + 'v22M' + f1(X(100)) + ' ' + (21 + 2 * rh) + 'V' + (H - 14) + '"/><text class="bc-ax dim" x="' + f1(X(100) - 6) + '" y="' + (H - 5) + '" text-anchor="end">100 %</text>';
  out += '<text class="bc-ax dim" x="' + x0 + '" y="' + (H - 5) + '">' + (nar ? 'log scale: 1 % to 200 % of rated' : 'logarithmic scale: 1 % to 200 % of the rated voltage') + '</text>';
  return out + '</svg>';
}
function rvfOutD(b) {
  var C = rvfCalc(b), fT = rvfF(C.F), l = C.lim;
  var out = '<div class="bench-read">' + bigRead('Class ' + C.cls + ' at ' + fT + ' times the rated voltage', l[0] + ' %', 'and ' + l[1] + ' min', 'voltage error and phase displacement · Table 302').replace('class="read-v"', 'class="read-v ts-w"') +
    '<div class="read-side"><span class="read-l">Class ' + C.cls + ': its limits hold at</span><span class="read-t">' + rvfKv(C.p5) + ' and ' + rvfKv(C.atF) + ' <small>5 % of the rated voltage, and the rated voltage × ' + fT + ' (5.6.302)</small></span>' +
    '<span class="read-l gap">At 2 % of the rated voltage</span><span class="read-t">' + (2 * l[0]) + ' % and ' + (2 * l[1]) + ' min <small>the limits doubled, at ' + rvfKv(C.p2) + '</small></span>' +
    '<span class="read-l gap">Measuring classes: their limits hold from</span><span class="read-t">' + rvfKv(C.m80) + ' to ' + rvfKv(C.m120) + ' <small>80 % to 120 % of the rated voltage (5.6.301)</small></span></div></div>';
  out += '<div class="bench-chart">' + rvfBands(C) + '</div>';
  out += '<div class="tbl kv wrap"><table><caption>Heat: the temperature-rise test, a type test (7.2.2)</caption><tbody>' + kvRows([
    ['First, 1.2 times the rated primary voltage, until the temperature is steady', rvfKv(C.cont)],
    ['Then ' + fT + ' times, for ' + C.t, rvfKv(C.atF)],
    ['The temperature rise then: not more than', '10 K above the value of Table 5 of IEC 61869-1:2007 <small>that value was not read</small>'],
    ['A residual voltage winding, if the transformer has one (5.6.302.4)', '6P or better'],
    ['On the rating plate, the factor and its rated time (6.13.302.1)', 'should be marked']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> the temperature-rise test is a type test. All voltage transformers are tested at 1.2 times the rated primary voltage until the temperature is steady; then, for a factor of 1.5 or 1.9 for 30 s, or of 1.9 for 8 h, at that voltage for that time; the temperature rise is then not more than 10 K above the value of Table 5 of IEC 61869-1:2007 (7.2.2). ' +
    'The limits of the measuring classes 0.1, 0.2, 0.5, 1.0 and 3.0 hold at any voltage between 80 % and 120 % of the rated voltage (5.6.301, Table 301). Those of the protective classes, 3 % and 120 min for 3P and 6 % and 240 min for 6P, hold at 5 % of the rated voltage and at the rated voltage multiplied by the rated voltage factor; at 2 % they are doubled (5.6.302, Table 302). ' +
    'Every voltage transformer shall carry the rated primary and secondary voltage, and the rated output with the accuracy class; the rated voltage factor and the corresponding rated time should be marked (6.13.302.1). <b>Arithmetic:</b> the voltages in volts and kilovolts. <b>Not read, so not here:</b> the limit values of the measuring classes, and the temperature-rise limits of Table 5.</p>';
  return out;
}
function bRvf(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-rvf">' + toolHead(data, b, ctx, 'IEC 61869-3', page) +
    part(1, 'The system decides the factor', 'IEC 61869-3:2011, 5.302 · Table 304',
      '<div><span class="ctl-l">The system, for a transformer between phase and earth</span>' + benchPick(s, 'by', [['eff', 'Effectively earthed neutral'], ['trip', 'Non-effectively earthed neutral, with automatic earth-fault tripping'],
        ['iso', 'Isolated neutral or resonant earthed, without automatic earth-fault tripping']], 'n1 txt') + '</div>', 'rvf-out-a', rvfOutA(s)) +
    part(2, 'Times what: the rated primary voltage', '5.301 · 3.2.303 · arithmetic',
      benchSlider(s, 'bu', 'System voltage / highest voltage for equipment') +
      '<div><span class="ctl-l">Rated secondary voltage, before ' + sy('÷ √3') + '</span>' + benchPick(s, 'bs', [['100', '100 V'], ['110', '110 V'], ['200', '200 V']], 'n3') + '</div>', 'rvf-out-b', rvfOutB(s)) +
    part(3, 'Where the factor sits', 'arithmetic · the standard gives no reason for the numbers',
      benchSlider(s, 'bk', 'Earth fault factor, ' + sy('k')) +
      '<div><span class="ctl-l">Operating voltage during the fault</span>' + benchPick(s, 'bo', [['u', 'The system voltage'], ['m', 'The highest voltage for equipment']], 'n1 txt') + '</div>', 'rvf-out-c', rvfOutC(s)) +
    part(4, 'The two duties at that voltage', '7.2.2 · 5.6.301 · 5.6.302',
      '<div><span class="ctl-l">Protective class</span>' + benchPick(s, 'bp', [['3P', '3P'], ['6P', '6P']], 'n2') + '</div>' + benchReset('rvf'), 'rvf-out-d', rvfOutD(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.rvf = [['rvf-out-a', rvfOutA], ['rvf-out-b', rvfOutB], ['rvf-out-c', rvfOutC], ['rvf-out-d', rvfOutD]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.rvf = {
  eyebrow: 'IEC 61869-3:2011 · Table 304 · arithmetic marked',
  title: '1.9 for 8 hours: 1.9 times what, and for how long?',
  text: 'The rating plate of a voltage transformer between one phase and earth may carry a line such as “1.9 · 8 h”. Pick the system, and Table 304 of IEC 61869-3:2011 gives the rated voltage factor and its rated time. Then see what the factor multiplies, in kilovolts; hold it against a healthy phase during an earth fault; and see where the temperature-rise test and the accuracy classes use it. The standard gives the factors and the times, and no reason for the numbers: where the bench calculates, it says so.',
  notes: [
    'What was read. IEC 61869-3:2011, Instrument transformers – Part 3: Additional requirements for inductive voltage transformers (edition 1.0, 13 July 2011; current, with no amendment; it replaces IEC 60044-2): the definitions, the rated voltages and the accuracy classes in the publisher\'s sample pages, which run to 5.301.3; 5.302 with Table 304 and the marking clause 6.13.302.1 in two copies that agree; the temperature-rise test, 7.2.2, in the full text in one copy.',
    'The rated voltage factor (3.2.303): the multiplying factor applied to the rated primary voltage that gives the maximum voltage at which the transformer must comply with the relevant thermal requirements for a specified time, and with the relevant accuracy requirements. A voltage, a time and two duties.',
    'The rated voltages (5.301). The rated primary voltage of a single-phase transformer between one line and earth is 1/√3 times a system voltage. The performance of the transformer is based on the rated primary voltage; its rated insulation level, on a highest voltage for equipment (NOTE 301). Rated secondary voltages: 100 V and 110 V, and 200 V for extended circuits, each divided by √3 for a transformer between phase and earth.',
    'Table 304 (5.302). The voltage factor is determined by the maximum operating voltage, which depends on the system and on the earthing conditions of the primary winding. Between phases, or between a transformer star-point and earth, in any network: 1.2, continuous. Between phase and earth: 1.2 continuous, and 1.5 for 30 s in an effectively earthed neutral system; 1.9 for 30 s in a non-effectively earthed neutral system with automatic earth-fault tripping; 1.9 for 8 h in an isolated neutral system, or a resonant earthed system, without automatic earth-fault tripping. Note 1: the highest continuous operating voltage is the highest voltage for equipment (divided by √3 between phase and earth) or 1.2 times the rated primary voltage, whichever is the lowest. Note 2: reduced rated times are permissible by agreement between manufacturer and purchaser.',
    'No reason is given. The standard gives no reason for 1.5, for 1.9 or for 8 h, and no relation to √3. Part 3 of the bench is arithmetic on your own figures: with one phase at earth and no path from the neutral to earth, a healthy phase stands at the voltage between phases, 1.73 rated primary voltages at the system voltage and, in the episode\'s example, 1.89 at an assumed highest voltage of 36 kV; 1.9 lies above both. IEC 60071-2:2023 says that without earth-fault clearing a fault can last several hours (5.3.2.2; episode #34).',
    'The kinds of system: a replaced edition, shown as replaced. IEC 61869-3:2011 is read with IEC 61869-1:2007, where the names of Table 304 are defined (3.2.4, 3.2.5, 3.2.7): an effectively earthed neutral system, where the earth fault factor does not exceed 1.4; a non-effectively earthed neutral system, where it may exceed 1.4; an isolated neutral system; a resonant earthed system. That edition was replaced by IEC 61869-1:2023 (edition 2.0, 14 June 2023); part 3 still names the edition of 2007.',
    'The two duties. Heat: the temperature-rise test, a type test (7.2.2), at 1.2 times the rated primary voltage until the temperature is steady, then at the higher factor for its rated time; the temperature rise is then not more than 10 K above the value of Table 5 of IEC 61869-1:2007. Accuracy: the limits of the measuring classes hold between 80 % and 120 % of the rated voltage (5.6.301); those of the protective classes 3P and 6P, at 5 % of the rated voltage and at the rated voltage multiplied by the rated voltage factor, and doubled at 2 % (5.6.302). The two limits of a class are a voltage error and a phase displacement (the titles of Tables 301 and 302).',
    'The residual voltage winding (3.1.308): in a set of three single-phase transformers, a winding for connection in broken delta, to produce a residual voltage under earth-fault conditions and to damp relaxation oscillations (ferro-resonances). Its class is 6P or better (5.6.302.4), and its thermal limiting output should be referred to a duration of 8 h (5.5.304, a note). Computed, not text of the standard: across the broken delta the sum is 0 in a healthy system, and 3 times the voltage of one winding with one phase at earth and no path from the neutral to earth.',
    'On the plate (6.13.302.1). Every voltage transformer shall carry the rated primary and secondary voltage, and the rated output with the accuracy class. The rated voltage factor and the corresponding rated time should be marked: “should”, not “shall”. So a plate may carry the line “1.9 · 8 h”; the standard does not say that every plate does.',
    'Choices of the bench, and what is not here. The start values are the episode\'s example, which is assumed: a 33 kV system with 36 kV as its highest voltage for equipment, 110 V ÷ √3 at the secondary, class 3P and 1.9 for 8 h. The pairs of system voltage and highest voltage for equipment on the slider are values in common use; they were not read in a standard for this bench. The bench follows a transformer between one phase and earth. Not here: the rated voltages of residual windings (Table 303), the temperature-rise limits (Table 5 of IEC 61869-1), the limit values of the measuring classes and how the rated primary voltage of a transformer between phases is chosen, none of which was read; capacitor voltage transformers, ferro-resonance and the IEEE standards. This is not a design or a specification.'
  ]
};

/* ---------- the bench for episode 25: reading a circuit-breaker operating sequence ----------
   Read on 15 December 2026 (the Day 25 fact-check table in the Week 4 document):
   IEC 62271-100:2021+AMD1:2024, 5.104 (the whole text replaced by Amendment 1): rated operating sequence O – t – CO – t' – CO; O an opening
   operation; CO a close-open operating cycle with the shortest possible close-open time, fully closed and latched before opening. Three cases:
   for auto-reclosing t = 3 min, t' = 3 min, other values may be used for t and t' (e.g. 15 s or 1 min); for rapid auto-reclosing t = 0,3 s,
   t' = 3 min, other values may be used for t' (e.g. 15 s or 1 min); not for auto-reclosing t > 3 min and t' > 3 min, specified by the
   manufacturer. t and t' are "time parameters"; 5.104 does not use the words dead time.
   IEC 60050-441: 441-16-01 operation; 441-16-02 operating cycle; 441-17-36 opening time (to arcing-contact separation in all poles);
   441-17-37/-38 arcing time (multipole: first arc initiation to final arc extinction in all poles); 441-17-39 break-time (beginning of the
   opening time to the end of the arcing time); 441-17-44 dead time (final arc extinction in all poles to the first re-establishment of current
   in any pole).
   Part 2's instants are assumed values for an illustration, not values of a standard; that an arc starts when the arcing contacts separate is
   the bench's assumption for the first arc initiation. */

BENCH_PICK.ot = ['0.3', '15', '60', '180', '600']; BENCH_START.ot = '0.3';
BENCH_PICK.ou = ['0.3', '15', '60', '180', '600']; BENCH_START.ou = '180';
BENCH_PICK.of = ['50', '60']; BENCH_START.of = '50';
BENCH_NUM.oa = [5, 80, 0.5, 26]; BENCH_NUM.ob = [5, 80, 0.5, 27.5]; BENCH_NUM.oc = [10, 150, 0.5, 36]; BENCH_NUM.od = [40, 2000, 1, 330];
TOOL_KEYS.seq = ['ot', 'ou', 'of', 'oa', 'ob', 'oc', 'od'];
BENCH_SHOW.oa = function (b) { return tidy(b.oa) + ' ms'; }; BENCH_SHOW.ob = function (b) { return tidy(b.ob) + ' ms'; };
BENCH_SHOW.oc = function (b) { return tidy(b.oc) + ' ms'; }; BENCH_SHOW.od = function (b) { return b.od + ' ms'; };
function seqT(s) { var x = parseFloat(s); return x < 1 ? x + ' s' : x < 60 ? x + ' s' : (x / 60) + ' min'; }

/* part 1: the sequence against the three cases of 5.104 */
function seqRead(b) {
  var t = parseFloat(b.ot), u = parseFloat(b.ou), f = parseFloat(b.of), cs, how;
  if (t === 0.3) { cs = 'rapid'; how = u === 180 ? 'as written: t = 0.3 s, t′ = 3 min' : 'with another value for t′, which 5.104 allows'; }
  else if (t > 180 && u > 180) { cs = 'none-ar'; how = 't and t′ above 3 min, specified by the manufacturer'; }
  else if (t <= 180 && u <= 180 && u !== 0.3) { cs = 'ar'; how = t === 180 && u === 180 ? 'as written: t = t′ = 3 min' : 'with other values for t and t′, which 5.104 allows'; }
  else { cs = 'out'; how = 'not one of the three cases as written'; }
  return {
    t: t, u: u, f: f, cs: cs, how: how, ops: 5, text: 'O – ' + seqT(b.ot) + ' – CO – ' + seqT(b.ou) + ' – CO',
    cyc: t * f, cycU: u * f, ratio: u / t, total: t + u
  };
}
/* part 2: the instants of one opening and the reclose, and the intervals the IEV names by them (illustration) */
function seqTimes(b) {
  var a = b.oa, s = Math.max(b.ob, b.oa), e = Math.max(b.oc, s), r = Math.max(b.od, e);
  return { first: a, all: s, ext: e, cur: r, opening: s, arcing: e - a, brk: e, dead: r - e, fixed: s !== b.ob || e !== b.oc || r !== b.od };
}
function seqCalc(b) { return { read: seqRead(b), times: seqTimes(b) }; }

var SEQ_CASES = { ar: 'For auto-reclosing', rapid: 'For rapid auto-reclosing', 'none-ar': 'Not for auto-reclosing', out: 'None of the three cases' };
function seqStrip(r) {
  var box = function (s, cls) { return '<span class="sq-op' + (cls ? ' ' + cls : '') + '">' + s + '</span>'; };
  var gap = function (s, cls) { return '<span class="sq-gap' + (cls ? ' ' + cls : '') + '">' + s + '</span>'; };
  return '<p class="sq-strip">' + box('O') + gap(seqT(String(r.t)), 'a') + box('CO') + gap(seqT(String(r.u)), 'b') + box('CO') + '</p>';
}
function seqOutA(b) {
  var r = seqRead(b);
  var o = '<div class="bench-read">' + bigRead('Rated operating sequence, 5.104', SEQ_CASES[r.cs], '', r.how) +
    '<div class="read-side"><span class="read-l">Operations</span><span class="read-t">5 <small>(O = 1, each CO = 2)</small></span>' +
    '<span class="read-l gap">Time parameters</span><span class="read-t">2: t and t′</span></div></div>';
  o += seqStrip(r);
  o += '<div class="tbl kv wrap"><table><caption>' + r.text + '</caption><tbody>' + kvRows([
    ['O', 'an opening operation'],
    ['CO', 'a close-open operating cycle, with the shortest possible close-open time: fully closed and latched before it opens'],
    ['t = ' + seqT(b.ot), r.t < 1 ? fBi(r.cyc) + ' cycles at ' + b.of + ' Hz' : fNum(r.t) + ' s, ' + fNum(r.cyc) + ' cycles at ' + b.of + ' Hz'],
    ['t′ = ' + seqT(b.ou), fNum(r.u) + ' s' + (r.u !== r.t ? ', ' + fBi(r.ratio) + ' times t' : ', equal to t')],
    ['The three cases of 5.104', 'auto-reclosing: 3 min and 3 min (other values allowed for both); rapid: 0.3 s and 3 min (other values allowed for t′); not for auto-reclosing: both above 3 min']
  ]) + '</tbody></table></div>';
  return o;
}
function seqChart(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, L = nar ? 12 : 20, R = nar ? 12 : 20, T = 14, pw = W - L - R;
  /* a broken time scale: the first 55 % of the width shows the opening in detail, the rest the dead time */
  var m1 = Math.max(r.ext * 1.25, 20), m2 = Math.max(r.cur * 1.06, m1 * 1.5), split = L + pw * 0.55;
  function X(ms) { return ms <= m1 ? L + ms / m1 * (split - L) : split + (ms - m1) / (m2 - m1) * (L + pw - split); }
  var rows = [['Opening time', 0, r.all, 'sqc-b1'], ['Arcing time', r.first, r.ext, 'sqc-b2'], ['Break-time', 0, r.ext, 'sqc-b3'], ['Dead time', r.ext, r.cur, 'sqc-b4']];
  var y0 = T + 86, gap = 34, H = y0 + gap * 3 + 46;
  var o = '<svg class="bc cp sqc' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Instants of one opening and the reclose on a time line, with the opening time, arcing time, break-time and dead time as bars.">';
  o += '<path class="sqc-brk" d="M' + f1(split) + ' ' + (T + 70) + 'V' + (y0 + gap * 3 + 14) + '"/>';
  var marks = nar ? [[0, 'command', 0, 'start'], [r.first, '1st pole apart', 1, 'start'], [r.all, 'all apart', 2, 'start'], [r.ext, 'arc out', 0, 'start'], [r.cur, 'current', 2, 'end']]
    : [[0, 'command', 0, 'start'], [r.first, 'first pole apart', 1, 'start'], [r.all, 'all poles apart', 2, 'start'], [r.ext, 'arc out, all poles', 0, 'start'], [r.cur, 'current again', 1, 'end']];
  marks.forEach(function (m) {
    var x = X(m[0]);
    o += '<path class="sqc-mark" d="M' + f1(x) + ' ' + (T + 6 + m[2] * 22) + 'V' + (y0 + gap * 3 + 14) + '"/>';
    o += '<text class="bc-ax" x="' + f1(m[3] === 'end' ? x - 4 : x + 4) + '" y="' + (T + 14 + m[2] * 22) + '" text-anchor="' + m[3] + '">' + m[1] + '</text>';
  });
  rows.forEach(function (row, i) {
    var y = y0 + i * gap, x1 = X(row[1]), x2 = X(row[2]), lab = row[0] + ' ' + fBi(row[2] - row[1]) + ' ms', inside = x2 - x1 > (nar ? 160 : 210);
    o += '<rect class="' + row[3] + '" x="' + f1(x1) + '" y="' + (y - 10) + '" width="' + f1(Math.max(2, x2 - x1)) + '" height="20"/>';
    var tx = inside ? x1 + 8 : x2 + 6, anc = 'start';
    if (!inside && tx > L + pw - (nar ? 150 : 190)) { tx = x1 - 6; anc = 'end'; }
    o += '<text class="sqc-lab' + (inside ? ' in' : '') + '" x="' + f1(tx) + '" y="' + (y + 5) + '" text-anchor="' + anc + '">' + lab + '</text>';
  });
  o += '<text class="bc-ax dim" x="' + f1(L) + '" y="' + (H - 8) + '">0</text><text class="bc-ax dim" x="' + f1(split) + '" y="' + (H - 8) + '" text-anchor="middle">' + fBi(m1) + ' ms · scale breaks</text>' +
    '<text class="bc-ax dim" x="' + f1(L + pw) + '" y="' + (H - 8) + '" text-anchor="end">' + fBi(m2) + ' ms</text>';
  return o + '</svg>';
}
function seqOutB(b) {
  var r = seqTimes(b), rd = seqRead(b);
  var o = '<div class="bench-read">' + bigRead('Dead time (441-17-44)', fBi(r.dead), 'ms', 'from final arc extinction in all poles to the first current again in any pole') +
    '<div class="read-side"><span class="read-l">Opening time</span><span class="read-t">' + fBi(r.opening) + ' ms</span>' +
    '<span class="read-l gap">Break-time</span><span class="read-t">' + fBi(r.brk) + ' ms</span></div></div>';
  o += '<div class="bench-chart">' + seqChart(b, r) + '</div><p class="chart-note">Milliseconds after the opening command: an illustration with assumed instants. The time scale breaks where the dashed line is.</p>';
  o += '<div class="tbl kv wrap"><table><caption>The same opening, four times, each named by its instants</caption><tbody>' + kvRows([
    ['Opening time (441-17-36)', fBi(r.opening) + ' ms: from the command to the arcing contacts apart in all poles'],
    ['Arcing time of the three poles (441-17-38)', fBi(r.arcing) + ' ms: from the first arc, when the first pole separates (assumed), to final arc extinction in all poles'],
    ['Break-time (441-17-39)', fBi(r.brk) + ' ms: from the beginning of the opening time (the command) to the end of the arcing time'],
    ['Dead time (441-17-44)', fBi(r.dead) + ' ms' + (rd.t === 0.3 ? ': not the same thing as t = 0.3 s, which 5.104 calls a time parameter' : '')]
  ]) + '</tbody></table></div>';
  if (r.fixed) o += '<p class="chart-note">An instant was set earlier than the one before it. The order of the instants is fixed, so the bench moved it up to the instant before it.</p>';
  return o;
}
function bSeq(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  var times = function (key) { return BENCH_PICK[key].map(function (v) { return [v, seqT(v)]; }); };
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-seq">' + toolHead(data, b, ctx, 'IEC 62271-100', page) +
    part(1, 'Read a rated operating sequence', '5.104',
      '<div><span class="ctl-l">t, between O and the first CO</span>' + benchPick(s, 'ot', times('ot'), 'n3 txt') + '</div>' +
      '<div><span class="ctl-l">t′, between the two CO</span>' + benchPick(s, 'ou', times('ou'), 'n3 txt') + '</div>' +
      '<div><span class="ctl-l">Frequency</span>' + benchPick(s, 'of', [['50', '50 Hz'], ['60', '60 Hz']], 'n2 txt') + '</div>', 'seq-out-a', seqOutA(s)) +
    part(2, 'The instants inside the pause', 'IEC 60050-441, an illustration with assumed instants',
      benchSlider(s, 'oa', 'Arcing contacts apart, first pole') + benchSlider(s, 'ob', 'Arcing contacts apart, all poles') +
      benchSlider(s, 'oc', 'Final arc extinction, all poles') + benchSlider(s, 'od', 'Current again, first pole') + benchReset('seq'), 'seq-out-b', seqOutB(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.seq = [['seq-out-a', seqOutA], ['seq-out-b', seqOutB]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.seq = {
  eyebrow: 'IEC 62271-100:2021+AMD1:2024 · 5.104 · IEC 60050-441',
  title: 'Reading O – 0.3 s – CO – 3 min – CO',
  text: 'Choose t and t′ and see which case of 5.104 the sequence is, with its operations and cycles. Then set the instants of one opening and the reclose, and see the opening time, arcing time, break-time and dead time, each named by its own instants.',
  notes: [
    'IEC 62271-100:2021 with Amendment 1:2024, 5.104 (its whole text replaced by the amendment): the rated operating sequence is O – t – CO – t′ – CO. O is an opening operation; CO is a close-open operating cycle with the shortest possible close-open time, such that the circuit-breaker reaches the fully closed and latched position before it opens.',
    '5.104 lists three cases: for auto-reclosing, t = 3 min and t′ = 3 min, and other values may be used for both, for example 15 s or 1 min; for rapid auto-reclosing, t = 0.3 s and t′ = 3 min, with other values for t′, for example 15 s or 1 min; not for auto-reclosing, t and t′ above 3 min, specified by the manufacturer. It calls t and t′ time parameters and does not use the words dead time.',
    'IEC 60050-441: an operating cycle goes from one position to the other and back, so each CO counts as two operations (441-16-02); opening time ends when the arcing contacts have separated in all poles (441-17-36); the arcing time of a multipole device runs from the first initiation of an arc to final arc extinction in all poles (441-17-38); break-time runs from the beginning of the opening time to the end of the arcing time (441-17-39); dead time runs from final arc extinction in all poles to the first re-establishment of current in any pole (441-17-44).',
    'IEC 60050-448 has its own words for the same pause: the dead time of the line or phase, the autoreclose open time (which includes the arcing and pre-arcing time) and the autoreclose interruption time; on a radially fed line the three are equal.',
    'Part 2 is an illustration, not values of a standard: the instants are assumed (26 ms, 27.5 ms, 36 ms and 330 ms after the opening command), and the bench takes the first arc to start when the first pole\'s arcing contacts separate. Arithmetic: 0.3 s is 15 cycles at 50 Hz and 18 at 60 Hz; 3 min is 600 × 0.3 s.',
    'Not here, because it was not read: how the type tests and the site tests use the rated operating sequence, where it is marked, and why 0.3 s or 3 min were chosen.'
  ]
};

/* The bench for episode 39: tan delta: the watts inside the vars.
   Basis: the fact-check table of the day (project doc day-39-tan-delta.md, 31 December 2026; confirmed-only rule).
   The vocabulary, each entry on its own page on Electropedia: IEV 131-12-49 (loss angle, with note 1), 151-15-45 (quality factor,
   with notes 1 and 2), 151-15-47 (dissipation factor), 151-15-48 (loss angle), 212-11-29 (dielectric dissipation factor),
   212-11-30 (dielectric loss angle; the microradian). IEC 62631-2-1:2018, 3.6, 4.1 and Figure 2 by its title (the sample of
   EN IEC 62631-2-1:2018, read twice; the equations beside the figure could not be read). IEC 60247:2004, 3.2 with its note and
   eq. (1), 4.1, 5.1.5, 5.1.6, clause 11, 12.1 with its note and eq. (2), 12.2 and 12.3, read in IS 16840:2018, its identical Indian
   adoption: ONE full-text copy, read three times. IEC 60287-1-1:2023, 3.2 and 5.2 (as read for episode 18). By their titles only:
   IEC 60137:2017, 9.2; IEC 62067:2022, 12.4.5; and IEC 60076-1:2011, 11.1.2.2, read in one full-text copy.
   No limit and no typical value of tan delta is on this bench: 0.001 is the episode's assumed example. Computed, and marked so:
   every figure; the two equivalent circuits (from the notes of the vocabulary); the weighted average of part 3. Two statements are
   readings of the episode and are marked as readings: the watts tell how large the insulation is while tan delta describes the
   insulation itself; and, as an average, tan delta can hide a weak stretch.
   One criterion of a standard is applied: two fillings of a liquid should not differ by more than 0.0001 plus 25 % of the higher
   value (IEC 60247:2004, 12.2). Only there does the bench turn orange.
   Headings and labels that the page shows in capitals carry no Greek letter (a capital delta is another symbol): they say
   "tan delta" and "loss angle" in words.
   Setting names: every single first letter is in use, so this bench takes three letters, td and one more. */

var TAND_T = [0.0001, 0.0002, 0.0003, 0.0005, 0.0007, 0.001, 0.0015, 0.002, 0.003, 0.005, 0.007, 0.01, 0.015, 0.02, 0.03, 0.05, 0.07, 0.1]; /* round values of the bench, not read in a standard */
var TAND_U = [11, 33, 66, 110, 132, 220, 275, 380, 400, 500]; /* voltage between phases, kV: round values of the bench */
var TAND_K = [2, 3, 5, 10, 20, 50, 100]; /* how many times worse the weak stretch is */
BENCH_NUM.tdt = [0, TAND_T.length - 1, 1, TAND_T.indexOf(0.001)];
BENCH_NUM.tdu = [0, TAND_U.length - 1, 1, TAND_U.indexOf(380)];
BENCH_NUM.tdl = [0.5, 100, 0.5, 20];    /* part 2: the length of the route, in km */
BENCH_NUM.tde = [2, 4, 0.1, 2.5];       /* part 2: the relative permittivity of the insulation */
BENCH_NUM.tdr = [1.2, 4, 0.05, 2];      /* part 2: the diameter over the insulation divided by that of the conductor */
BENCH_PICK.tdf = ['50', '60']; BENCH_START.tdf = '50';
BENCH_NUM.tdb = [0, 100, 0.5, 5];       /* part 3: the share of the route that is worse, in per cent (5 % of 20 km is 1 km) */
BENCH_NUM.tdk = [0, TAND_K.length - 1, 1, TAND_K.indexOf(10)];
BENCH_NUM.tdx = [1, 1000, 1, 19];       /* part 4: the first filling, in units of 0.0001 */
BENCH_NUM.tdy = [1, 1000, 1, 21];       /* part 4: the second filling */
BENCH_NUM.tdg = [40, 62, 1, 60];        /* part 4: the frequency of the measurement, in Hz */
BENCH_NUM.tdh = [40, 62, 1, 50];        /* part 4: the frequency asked for */
TOOL_KEYS.tand = ['tdt', 'tdu', 'tdl', 'tde', 'tdr', 'tdf', 'tdb', 'tdk', 'tdx', 'tdy', 'tdg', 'tdh'];

function tandCalc(b) {
  function within(v, lo, hi, d) { var x = Number(v); return isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; }
  function at(list, i, d) { return list[Math.round(within(i, 0, list.length - 1, d))]; }
  var t = at(TAND_T, b.tdt, TAND_T.indexOf(0.001)), delta = Math.atan(t), pf = t / Math.sqrt(1 + t * t);
  /* part 2: one phase of a cable */
  var U = at(TAND_U, b.tdu, TAND_U.indexOf(380)), L = within(b.tdl, 0.5, 100, 20), er = within(b.tde, 2, 4, 2.5), ratio = within(b.tdr, 1.2, 4, 2), f = String(b.tdf) === '60' ? 60 : 50;
  var U0 = U / Math.sqrt(3), ckm = 2 * Math.PI * 8.8541878128e-12 * er / Math.log(ratio) * 1e9; /* microfarads for each kilometre */
  var C = ckm * L, w = 2 * Math.PI * f, Q = w * C * 1e-6 * U0 * U0, X = 1 / (w * C * 1e-6); /* Q in Mvar with U0 in kV; X in ohms */
  /* part 3: a stretch of the same cable that is k times worse */
  var x = within(b.tdb, 0, 100, 5) / 100, k = at(TAND_K, b.tdk, TAND_K.indexOf(10)), t2 = t * k, read = t * (1 - x) + t2 * x;
  /* part 4: two fillings of a liquid, and another frequency */
  var a1 = Math.round(within(b.tdx, 1, 1000, 19)) / 10000, a2 = Math.round(within(b.tdy, 1, 1000, 21)) / 10000, hi = Math.max(a1, a2), lo = Math.min(a1, a2);
  var allow = 0.0001 + 0.25 * hi, f2 = Math.round(within(b.tdg, 40, 62, 60)), f1 = Math.round(within(b.tdh, 40, 62, 50)), mean = (a1 + a2) / 2;
  return {
    t: t, delta: delta, deg: delta * 180 / Math.PI, urad: delta * 1e6, pf: pf, lower: (1 - pf / t) * 100,
    U: U, U0: U0, L: L, er: er, ratio: ratio, f: f, ckm: ckm, C: C, Q: Q, I: w * C * 1e-6 * U0 * 1000, P: Q * t * 1000, wm: Q * t * 1000 / L, X: X, Rp: X / t, Rs: X * t / (1 + t * t), Cs: C * (1 + t * t), more: 1 + t * t >= 1.0005 ? tandT(1 + t * t) : '',
    x: x, k: k, t2: t2, read: read, rise: (read / t - 1) * 100, kmBad: L * x, Pgood: Q * (1 - x) * t * 1000, Pbad: Q * x * t2 * 1000,
    a1: a1, a2: a2, hi: hi, lo: lo, diff: hi - lo, allow: allow, ok: hi - lo <= allow + 1e-12, mean: mean, f1: f1, f2: f2, at: mean * f2 / f1
  };
}
/* a tan delta with four figures at most; other figures with three; ohms with their prefix */
function tandT(x) { return String(parseFloat((+x).toPrecision(4))); }
function tandN(x) { var a = Math.abs(x); return a >= 9999.5 ? fNum(parseFloat((+x).toPrecision(3))) : String(parseFloat((+x).toPrecision(3))); }
function tandU0(x) { return String(parseFloat((+x).toPrecision(4))); }
/* a small figure in plain decimals, never with an exponent: three figures that count */
function tandPlain(x) {
  var a = Math.abs(x); if (!(a > 0)) return '0';
  var dec = Math.min(14, Math.max(0, 2 - Math.floor(Math.log(a) / Math.LN10)));
  return (+x).toFixed(dec).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}
function tandOhm(x) { return x >= 999500 ? tandN(x / 1e6) + ' MΩ' : x >= 999.5 ? tandN(x / 1000) + ' kΩ' : x >= 0.09995 ? tandN(x) + ' Ω' : tandN(x * 1000) + ' mΩ'; }
function tandKw(x) { return !(x > 0) ? '0 W' : x >= 999.5 ? tandN(x / 1000) + ' MW' : x >= 0.9995 ? tandN(x) + ' kW' : x >= 0.0009995 ? tandN(x * 1000) + ' W' : tandN(x * 1e6) + ' mW'; }
/* vars from a figure in megavars: kilovars and vars below one */
function tandVar(x) { return !(x > 0) ? '0 var' : x >= 0.9995 ? tandN(x) + ' Mvar' : x >= 0.0009995 ? tandN(x * 1000) + ' kvar' : tandN(x * 1e6) + ' var'; }
function tandKm(x) { return x < 0.9995 ? tandN(x * 1000) + ' m' : tandN(x) + ' km'; }
BENCH_SHOW.tdt = function (b) { var C = tandCalc(b); return tandT(C.t) + ' · ' + tandN(C.urad) + ' µrad'; };
BENCH_SHOW.tdu = function (b) { var C = tandCalc(b); return tidy(C.U) + ' kV'; };
BENCH_SHOW.tdl = function (b) { return tidy(tandCalc(b).L) + ' km'; };
BENCH_SHOW.tde = function (b) { return tidy(tandCalc(b).er); };
BENCH_SHOW.tdr = function (b) { var C = tandCalc(b); return tidy(C.ratio) + ' · ' + tandN(C.ckm) + ' µF/km'; };
BENCH_SHOW.tdb = function (b) { var C = tandCalc(b); return tidy(C.x * 100) + ' % · ' + tandKm(C.kmBad); };
BENCH_SHOW.tdk = function (b) { var C = tandCalc(b); return C.k + ' times · ' + tandT(C.t2); };
BENCH_SHOW.tdx = function (b) { return tandT(tandCalc(b).a1); };
BENCH_SHOW.tdy = function (b) { return tandT(tandCalc(b).a2); };
BENCH_SHOW.tdg = function (b) { return tandCalc(b).f2 + ' Hz'; };
BENCH_SHOW.tdh = function (b) { return tandCalc(b).f1 + ' Hz'; };

/* part 1: tan delta on a logarithmic scale from 0.0001 to 0.1, with the 0.005 of IEC 60247:2004, 3.2, note */
function tandScale(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = 150, x0 = nar ? 18 : 28, pw = W - 2 * x0, cw = nar ? 7.7 : 8.6, i, v, x;
  function X(t) { return x0 + (Math.log(t) / Math.LN10 + 4) / 3 * pw; }
  var xp = X(C.t), xm = X(0.005), lab = 'tan δ = ' + tandT(C.t), half = lab.length * cw / 2, lx = Math.max(x0 + half, Math.min(x0 + pw - half, xp));
  var out = '<svg class="bc cp zn' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="A logarithmic scale of tan delta from 0.0001 to 0.1. Your value, ' + tandT(C.t) + ', is marked on it. Up to 0.005 a band is drawn: there tan delta and the power factor are essentially the same.">';
  out += '<rect class="oh-band" x="' + f1(x0) + '" y="58" width="' + f1(xm - x0) + '" height="36"/><path class="oh-edge" d="M' + f1(xm) + ' 52V98"/>';
  for (i = -4; i <= -1; i++) {
    v = Math.pow(10, i); x = X(v);
    out += '<path class="bc-grid" d="M' + f1(x) + ' 54V100"/><text class="bc-ax" x="' + f1(x) + '" y="118" text-anchor="' + (i === -4 ? 'start' : i === -1 ? 'end' : 'middle') + '">' + tandT(v) + '</text>';
  }
  out += '<path class="bc-frame" d="M' + x0 + ' 100H' + (x0 + pw) + '"/>';
  out += '<text class="bc-ax ef-fix" x="' + f1(xm + 5) + '" y="50">0.005</text>';
  out += '<path class="zn-pt" d="M' + f1(xp) + ' 30V100"/><circle class="zn-dot" cx="' + f1(xp) + '" cy="76" r="6.5"/>';
  out += '<text class="oh-t on" x="' + f1(lx) + '" y="20" text-anchor="middle">' + lab + '</text>';
  out += '<text class="bc-ax dim" x="' + f1(W / 2) + '" y="' + (H - 4) + '" text-anchor="middle">tan δ, on a logarithmic scale</text>';
  return out + '</svg>';
}
function tandOutA(b) {
  var C = tandCalc(b), tT = tandT(C.t), same = C.t <= 0.005 + 1e-12;
  var out = '<div class="bench-read">' + bigRead('Loss angle: the angle that is missing from 90°', tandN(C.deg), '°', 'the angle whose tangent is the dissipation factor · arctan ' + tT + ' · IEV 151-15-48 · computed') +
    '<div class="read-side"><span class="read-l">The current leads the voltage by</span><span class="read-t">' + (90 - C.deg).toFixed(4) + '° <small>90° − δ · δ is the angle by which the phase difference between voltage and current differs from π/2 (IEC 62631-2-1:2018, 4.1; IEC 60247:2004, 3.2)</small></span>' +
    '<span class="read-l gap">In the usual unit</span><span class="read-t">' + tandN(C.urad) + ' µrad <small>the usual unit for a loss angle is the microradian (IEV 212-11-30) · ' + tandN(C.deg * 60) + ' minutes of arc</small></span>' +
    '<span class="read-l gap">Watts inside the vars</span><span class="read-t">' + tandN(C.t * 1000) + ' kW for every Mvar <small>tan δ is the active power divided by the absolute value of the reactive power (IEV 151-15-45, 151-15-47) · computed</small></span>' +
    '<span class="read-l gap">As a power factor</span><span class="read-t">' + String(parseFloat(C.pf.toPrecision(5))) + ' <small>tan δ ÷ √(1 + tan² δ) · ' + tandPlain(C.lower) + ' % lower · ' + (same ? 'below 0.005 the two are essentially the same' : 'above 0.005: the two are no longer called the same') + ' (IEC 60247:2004, 3.2, note)</small></span></div></div>';
  out += '<div class="bench-chart">' + tandScale(C) + '</div>' + chartKey([['key-fix', 'Your tan δ'], ['key-band', 'Up to 0.005: tan δ and the power factor are essentially the same (IEC 60247:2004, 3.2, note)']]);
  out += '<div class="tbl kv wrap"><table><caption>One number, four ways to write it (the value assumed, the rest computed)</caption><tbody>' + kvRows([
    ['tan δ, the dissipation factor (assumed)', tT],
    ['Loss angle δ, in degrees', tandN(C.deg) + '°'],
    ['Loss angle δ, in microradians', tandN(C.urad) + ' µrad'],
    ['The current leads the voltage by 90° − δ', (90 - C.deg).toFixed(4) + '°'],
    ['Active power for every Mvar of reactive power', tandN(C.t * 1000) + ' kW'],
    ['Power factor, tan δ ÷ √(1 + tan² δ)', String(parseFloat(C.pf.toPrecision(5)))]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the vocabulary (IEC 60050, on Electropedia; paraphrased):</b> for a linear two-terminal element under sinusoidal conditions the quality factor is the absolute value of the reactive power divided by the active power (151-15-45); the dissipation factor, or loss factor, is its reciprocal (151-15-47); the loss angle is the angle whose tangent is the dissipation factor (151-15-48; 131-12-49, note 1). ' +
    'For a dielectric, the dielectric dissipation factor, tan δ, is the ratio of the imaginary to the real part of the complex relative permittivity (212-11-29); the usual unit for a loss angle is the microradian (212-11-30). ' +
    '<b>From the measurement standards (paraphrased):</b> δ is the angle by which the phase difference between the applied voltage and the resulting current differs from π/2 (IEC 62631-2-1:2018, 4.1, for solid materials, read in the publisher\'s sample; IEC 60247:2004, 3.2, for liquids, read in its identical Indian adoption). ' +
    'Below 0.005 the values of tan δ and of the power factor are essentially the same; the power factor is tan δ ÷ √(1 + tan² δ) (IEC 60247:2004, 3.2, note). ' +
    '<b>Assumed:</b> the value of tan δ; 0.001 is the episode\'s example. <b>Computed:</b> the angle in its units, the watts for every Mvar and the power factor. <b>Not here:</b> any limit or typical value of tan δ. Those stand in the product standards, whose values were not read.</p>';
  return out;
}

/* part 2: one phase of a cable: the vars and, inside them, the watts */
function tandOutB(b) {
  var C = tandCalc(b), tT = tandT(C.t), nar = chartNarrow(), share = C.t * 100;
  var out = '<div class="bench-read">' + bigRead('Dielectric loss of one phase', tandKw(C.P).split(' ')[0], tandKw(C.P).split(' ')[1], 'ω × C × U0² × tan δ · ' + tandVar(C.Q) + ' × ' + tT + ' · IEC 60287-1-1:2023, 5.2 · computed') +
    '<div class="read-side"><span class="read-l">On every metre</span><span class="read-t">' + tandN(C.wm) + ' W/m <small>Wd = ω C U0² tan δ, for each phase (5.2) · whenever the voltage is on: a reading of the formula, which holds no load current</small></span>' +
    '<span class="read-l gap">Vars of one phase</span><span class="read-t">' + tandVar(C.Q) + ' <small>ω × C × U0² · ' + tandN(C.C) + ' µF at ' + tandU0(C.U0) + ' kV to earth · a charging current of ' + pctN(C.I) + ' A · physics, as for episode #18</small></span>' +
    '<span class="read-l gap">The same phase as a circuit</span><span class="read-t">' + tandOhm(C.Rp) + ' in parallel <small>with the capacitance, or ' + tandOhm(C.Rs) + ' in series with ' + (C.more ? 'one ' + C.more + ' times as large' : 'it') + ' · from a reactance of ' + tandOhm(C.X) + ' · computed from the notes of the vocabulary</small></span></div></div>';
  out += '<div class="bench-chart">' + pctBars([
    { head: nar ? 'Vars, one phase' : 'The vars of one phase', full: tandVar(C.Q) + '', frac: 1, label: tandN(C.C) + ' µF · ' + tandU0(C.U0) + ' kV · ' + C.f + ' Hz' },
    { head: nar ? 'Watts, one phase' : 'The watts inside them', full: String(parseFloat(share.toPrecision(3))) + ' % of the vars', frac: C.t, label: tandKw(C.P) + ' · ' + tandN(C.wm) + ' W/m' }
  ], 'Two bars to the same scale. The vars of one phase are ' + tandVar(C.Q) + '. The watts inside them are ' + tandKw(C.P) + ', ' + String(parseFloat(share.toPrecision(3))) + ' per cent of the vars: at this scale a thin line.') + '</div>';
  out += '<div class="tbl kv wrap"><table><caption>One phase of an assumed cable (computed)</caption><tbody>' + kvRows([
    ['Voltage between phases, and to earth (U0)', tidy(C.U) + ' kV · ' + tandU0(C.U0) + ' kV'],
    ['Capacitance: ' + tandN(C.ckm) + ' µF/km × ' + tidy(C.L) + ' km', tandN(C.C) + ' µF'],
    ['Vars of one phase, ω × C × U0², at ' + C.f + ' Hz', tandVar(C.Q) + ''],
    ['Vars of the three phases', tandVar(3 * C.Q) + ''],
    ['Watts of one phase: the vars × tan δ', tandKw(C.P)],
    ['Watts on every metre of one phase', tandN(C.wm) + ' W/m'],
    ['Resistance in parallel with the capacitance, or in series', tandOhm(C.Rp) + ' · ' + tandOhm(C.Rs)]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard (IEC 60287-1-1:2023, 5.2, “Dielectric losses (applicable to AC cables only)”, as read for episode #18):</b> the dielectric loss for each unit of length in each phase is Wd = ω C U0² tan δ, in W/m; tan δ is the loss factor of the insulation (3.2). ' +
    '<b>From IEC 62631-2-1:2018, 4.1 (the publisher\'s sample):</b> a lossy insulation can be drawn as a series circuit (Rs, Cs) or as a parallel circuit (Rp, Cp): Figure 2, by its title. The equations beside the figure could not be read. ' +
    '<b>Computed from the notes of the vocabulary (IEV 151-15-45, note 1; 131-12-49):</b> tan δ = 1 ÷ (ω Cp Rp) for the parallel circuit and ω Cs Rs for the series circuit. The capacitance of the cable is taken as that of the parallel circuit, as in the formula of 5.2; the series circuit that takes the same current has a capacitance (1 + tan² δ) times as large, which is one part in a million more at 0.001 (arithmetic on the two circuits). ' +
    '<b>Physics, as on the bench of episode #18:</b> the capacitance of a coaxial capacitor and the vars ω C U0². <b>Assumed:</b> the cable; it opens on the cable of episode #18 (380 kV, 20 km, a relative permittivity of 2.5, an insulation twice the conductor in diameter). ' +
    'The loss factors of cable insulations in Table 3 of the standard could not be read in the 2023 edition, so no value of tan δ is taken from it.</p>';
  return out;
}

/* part 3: a weak stretch inside the same cable: the reading is an average weighted by capacitance */
function tandOutC(b) {
  var C = tandCalc(b), t1 = tandT(C.t), t2 = tandT(C.t2), rd = tandT(C.read), goodKm = C.L * (1 - C.x), pad = (C.t2 - C.t) * 0.12;
  var out = '<div class="bench-read">' + bigRead('The reading for the whole route', rd, '', tidy((1 - C.x) * 100) + ' % at ' + t1 + ' and ' + tidy(C.x * 100) + ' % at ' + t2 + ' · an average, weighted by capacitance · computed on assumed values') +
    '<div class="read-side"><span class="read-l">Above the sound value by</span><span class="read-t">' + String(parseFloat(C.rise.toPrecision(3))) + ' % <small>while the stretch itself is ' + C.k + ' times worse: ' + t2 + '</small></span>' +
    '<span class="read-l gap">The watts of one phase</span><span class="read-t">' + tandKw(C.Pgood + C.Pbad) + ' <small>' + tandKw(C.Pgood) + ' from ' + tandKm(goodKm) + ' and ' + tandKw(C.Pbad) + ' from ' + tandKm(C.kmBad) + ' · the vars stay ' + tandVar(C.Q) + '</small></span>' +
    '<span class="read-l gap">The same sound cable, twice as long</span><span class="read-t">' + t1 + ' <small>' + tandVar(2 * C.Q) + ' and ' + tandKw(2 * C.P) + ': the vars and the watts double, the ratio stays</small></span></div></div>';
  out += '<div class="bench-chart">' + zoneStrip({ lo: C.t - pad, hi: C.t2 + pad, band: [C.t, C.t2], set: C.t, point: C.read, axis: 'tan δ', tick: function (v) { return tandT(v); },
    labels: { band: ['', t2], set: 'sound: ' + t1, point: 'the reading: ' + rd },
    aria: 'A scale of tan delta from the sound value, ' + t1 + ', to the value of the worse stretch on its own, ' + t2 + '. The reading for the whole route, ' + rd + ', is marked on it.' }) + '</div>' +
    chartKey([['key-sel', 'The sound cable'], ['key-band', 'Up to the worse stretch on its own'], ['key-fix', 'The reading for the whole route']]);
  out += '<div class="tbl kv wrap"><table><caption>One phase, in two stretches (computed on assumed values)</caption><tbody>' + kvRows([
    ['Sound: ' + tandKm(goodKm) + ' at ' + t1, tandVar(C.Q * (1 - C.x)) + ' · ' + tandKw(C.Pgood)],
    ['Worse: ' + tandKm(C.kmBad) + ' at ' + t2, tandVar(C.Q * C.x) + ' · ' + tandKw(C.Pbad)],
    ['Together: the vars add, the watts add', tandVar(C.Q) + ' · ' + tandKw(C.Pgood + C.Pbad)],
    ['The reading: the watts ÷ the vars', rd],
    ['Above the sound value by', String(parseFloat(C.rise.toPrecision(3))) + ' %']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>Computed on assumed values, not text of a standard:</b> one cable of the same make along the whole route, so every kilometre has the same capacitance. The watts add and the vars add (episode #38), so the tan δ of the whole is the sum of the watts divided by the sum of the vars: an average, weighted by capacitance. ' +
    '<b>Two readings of the episode, marked as readings:</b> the watts tell how large the insulation is, while tan δ describes the insulation itself; and, because it is an average, a weak stretch can hide in it. ' +
    '<b>From the vocabulary:</b> in general the quality factor, and with it the dissipation factor, depends on frequency and voltage (IEV 151-15-45, note 2). <b>Not stated here:</b> what a change of tan δ with the voltage means, and how a weak stretch is found.</p>';
  return out;
}

/* part 4: an insulating liquid on the test floor: two fillings, and the reading at another frequency */
function tandOutD(b) {
  var C = tandCalc(b), a1 = tandT(C.a1), a2 = tandT(C.a2), al = tandT(C.allow), mn = tandT(C.mean), lowEdge = Math.max(C.hi - C.allow, 0), pad = Math.max(C.hi - lowEdge, C.hi - C.lo) * 0.35 + 0.00002;
  var out = '<div class="bench-read">' + bigRead('Reported: the mean of the two fillings', mn, '', '(' + a1 + ' + ' + a2 + ') ÷ 2 · given with the stress, the frequency and the temperature · IEC 60247:2004, 12.3') +
    '<div class="read-side"><span class="read-l">The two fillings differ by</span><span class="read-t">' + (C.ok ? tandT(C.diff) : pctWarn(tandT(C.diff))) + ' <small>' + (C.ok ? 'not more than' : 'more than') + ' 0.0001 + 25 % of the higher value = ' + al + (C.ok ? '' : ': the two should not differ by more') + ' · 12.2</small></span>' +
    '<span class="read-l gap">The same liquid at ' + C.f1 + ' Hz</span><span class="read-t">' + tandT(C.at) + ' <small>' + mn + ' × ' + C.f2 + ' ÷ ' + C.f1 + ' · tan δ at one frequency is the value at another times the ratio of the frequencies: the note of 12.1, generally usable from 40 Hz to 62 Hz</small></span>' +
    '<span class="read-l gap">Temperature of the test</span><span class="read-t">90 °C <small>unless the specification of the liquid says otherwise (clause 11) · tan δ rises with temperature, generally exponentially (4.1)</small></span></div></div>';
  out += '<div class="bench-chart">' + zoneStrip({ lo: Math.max(Math.min(lowEdge, C.lo) - pad, 0), hi: C.hi + pad, band: [lowEdge, C.hi], set: C.hi, point: C.lo, bad: !C.ok, axis: 'tan δ of the two fillings', tick: function (v) { return tandT(v); },
    labels: { band: [tandT(lowEdge), ''], set: 'higher: ' + tandT(C.hi), point: 'lower: ' + tandT(C.lo) },
    aria: 'A scale of tan delta with the two fillings. The higher value is ' + tandT(C.hi) + '. The lower value, ' + tandT(C.lo) + ', lies ' + (C.ok ? 'inside' : 'outside') + ' the stretch of ' + al + ' below it within which the two should agree.' }) + '</div>' +
    chartKey([['key-sel', 'The higher of the two values'], ['key-band', 'Within 0.0001 + 25 % of it (12.2)'], [C.ok ? 'key-fix' : 'key-unr', 'The lower value']]);
  out += '<div class="tbl kv wrap"><table><caption>Two fillings of one liquid (your figures; the rest computed)</caption><tbody>' + kvRows([
    ['First filling · second filling', a1 + ' · ' + a2],
    ['They differ by', tandT(C.diff)],
    ['Allowed between them: 0.0001 + 25 % of ' + tandT(C.hi), al],
    ['Reported: the mean', mn],
    ['Measured at ' + C.f2 + ' Hz; the same at ' + C.f1 + ' Hz', tandT(C.at)],
    ['Sinusoidal AC stress and frequency of the test (12.1)', '0.03 to 1 kV/mm · 40 to 62 Hz']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard (IEC 60247:2004, for insulating liquids, read in IS 16840:2018, its identical Indian adoption: one full-text copy, read three times; paraphrased):</b> tan δ depends strongly on temperature and on frequency; it is usually inversely proportional to the measuring frequency, and its increase with temperature is generally exponential; traces of dissolved contaminants or colloidal particles may affect it strongly (4.1). ' +
    'Tests are made at 90 °C unless the specification of the liquid says otherwise (clause 11), with a sinusoidal AC stress of 0.03 kV/mm to 1 kV/mm at 40 Hz to 62 Hz (12.1). Two fillings are measured: their values should not differ by more than 0.0001 plus 25 % of the higher value, and the report gives the mean with the stress, the frequency and the temperature (12.2, 12.3). In a cell with three terminals a guard shields the measuring electrode (5.1.5, 5.1.6). ' +
    '<b>Assumed:</b> the two readings and the two frequencies. <b>Arithmetic:</b> the mean, the difference and the other frequency. <b>Not stated here:</b> what is done when the two fillings differ by more, and any limit for a liquid. ' +
    '<b>Who else asks for tan δ, by titles only:</b> bushings, as a routine test of the dissipation factor and capacitance at ambient temperature (IEC 60137:2017, 9.2); cable systems above 150 kV, among the electrical type tests (IEC 62067:2022, 12.4.5); transformers with Um above 72.5 kV, among the additional routine tests (IEC 60076-1:2011, 11.1.2.2, read in one copy). Their values were not read.</p>';
  return out;
}
function bTand(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-tand">' + toolHead(data, b, ctx, 'IEC 60247', page) +
    part(1, 'The missing angle', 'IEV 151-15-47 · 151-15-48 · IEC 62631-2-1:2018, 4.1 · an assumed value',
      benchSlider(s, 'tdt', 'Dissipation factor, ' + sy('tan δ')), 'tand-out-a', tandOutA(s)) +
    part(2, 'The watts inside the vars', 'IEC 60287-1-1:2023, 5.2 · an assumed cable · computed',
      benchSlider(s, 'tdu', 'Voltage between phases') + benchSlider(s, 'tdl', 'Length of the route') + benchSlider(s, 'tde', 'Relative permittivity of the insulation') +
      benchSlider(s, 'tdr', 'Insulation diameter ÷ conductor diameter') + '<div><span class="ctl-l">Frequency</span>' + benchPick(s, 'tdf', [['50', '50 Hz'], ['60', '60 Hz']], 'n2') + '</div>', 'tand-out-b', tandOutB(s)) +
    part(3, 'Why an angle, and the catch', 'computed on assumed values · not text of a standard',
      benchSlider(s, 'tdb', 'Share of the route that is worse') + benchSlider(s, 'tdk', 'How much worse it is'), 'tand-out-c', tandOutC(s)) +
    part(4, 'On the test floor: two fillings', 'IEC 60247:2004, 11 · 12 · insulating liquids · one copy',
      benchSlider(s, 'tdx', 'First filling, ' + sy('tan δ')) + benchSlider(s, 'tdy', 'Second filling, ' + sy('tan δ')) + benchSlider(s, 'tdg', 'Measured at') + benchSlider(s, 'tdh', 'Wanted at') + benchReset('tand'), 'tand-out-d', tandOutD(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.tand = [['tand-out-a', tandOutA], ['tand-out-b', tandOutB], ['tand-out-c', tandOutC], ['tand-out-d', tandOutD]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.tand = {
  eyebrow: 'IEC 60050 · IEC 62631-2-1:2018 · IEC 60247:2004 · IEC 60287-1-1:2023, 5.2 · assumed values · computed figures marked',
  title: 'Tan delta = 0.001: one thousandth of what?',
  text: 'An ideal capacitor takes vars only. A real insulation hides a few watts inside its vars, and tan δ is the ratio of the two. Set a tan δ and read the angle that is missing from 90°. Put it on a cable and read the watts on every metre. Make one stretch of the cable worse and watch how little the reading moves. Then go to the test floor of an insulating liquid: two fillings, one mean, and what another frequency does to it. No limit value is given here: every figure is assumed or computed, and marked so.',
  notes: [
    'What was read. The International Electrotechnical Vocabulary, each entry on its own page on Electropedia: 131-12-49, 151-15-45, 151-15-47, 151-15-48, 212-11-29 and 212-11-30. IEC 62631-2-1:2018 (solid insulating materials), 3.6, 4.1 and Figure 2 by its title, in the publisher\'s sample of the European edition, read twice. IEC 60247:2004 (insulating liquids), 3.2, 4.1, 5.1, clause 11 and clause 12, in IS 16840:2018, its identical Indian adoption: one full-text copy, read three times. IEC 60287-1-1:2023, 3.2 and 5.2, as read for episode #18. Everything is given in paraphrase.',
    'No limit and no typical value. The bench gives no acceptance value of tan δ for any equipment or material. 0.001 is the episode\'s assumed example. Table 3 of IEC 60287-1-1 (the loss factors of cable insulations) could not be read in the 2023 edition; the values of IEC 60137:2017 (Table 8) and of IEC 62067:2022 (Table 3) were not read either.',
    'Two readings of the episode, marked as readings. They are computed and are not text of a standard: the watts tell how large the insulation is, while tan δ describes the insulation itself; and tan δ is an average, weighted by capacitance, so a weak stretch can hide in it.',
    'Power factor or dissipation factor. IEC 60247:2004, 3.2, note: below 0.005 the two are essentially the same, and the power factor is tan δ ÷ √(1 + tan² δ). Computed: at 0.005 the power factor is 0.00125 % lower, at 0.1 it is 0.5 % lower.',
    'The two circuits. IEC 62631-2-1:2018, 4.1, shows a lossy insulation as a series circuit and as a parallel circuit (Figure 2); the equations beside the figure could not be read. The bench computes them from the notes of the vocabulary: the quality factor is the absolute value of the susceptance divided by the conductance, or of the reactance divided by the resistance (IEV 151-15-45, note 1; 131-12-49). The capacitance of the cable is taken as that of the parallel circuit; the series circuit for the same current has one (1 + tan² δ) times as large, and the bench says so where the difference shows (arithmetic).',
    'What moves the number. For liquids, tan δ depends strongly on temperature and frequency (IEC 60247:2004, 4.1); in general the quality factor depends on frequency and voltage (IEV 151-15-45, note 2). What a change of tan δ with the voltage means is not stated here. The note on frequency of IEC 60247 (12.1) is given for 40 Hz to 62 Hz, the range of its test, and the bench does not use it outside that range.',
    'Who asks for tan δ, by titles only. Bushings: a routine test of the dissipation factor (tan δ) and capacitance at ambient temperature (IEC 60137:2017, 9.2). Cable systems above 150 kV: a tan δ measurement among the electrical type tests on complete cable systems (IEC 62067:2022, 12.4.5). Transformers with Um above 72.5 kV: the dissipation factor of the insulation system capacitances among the additional routine tests (IEC 60076-1:2011, 11.1.2.2, read in one full-text copy). Their conditions and values were not read.',
    'Choices of the bench, and what is not here. The start values are the episode\'s examples, which are assumed: tan δ = 0.001; the cable of episode #18 (380 kV, 20 km, 50 Hz: 60.7 Mvar and 60.7 kW in each phase, 3.03 W/m); one kilometre in twenty that is ten times worse (0.00145); and a liquid read 0.002 at 60 Hz (0.0024 at 50 Hz), here as two fillings of 0.0019 and 0.0021, which are figures of the bench. The lists of tan δ values and of voltages are round values of the bench, not read in a standard. Not here: how a bridge works, the very low frequency tan δ test of cables (IEEE Std 400.2 was not read), any temperature correction of a reading. It is not a design or a specification.'
  ]
};

/* ---------- the bench for episode 33: five kinds of test on a high-voltage cable system, and who proves what ----------
   Read on 24 December 2026 (the fact-check table of the project doc day-33-cable-tests.md):
   IEC 62067:2022 (edition 3.0, 21 April 2022), in the IEC's own sample pages and again in a second preview of the same pages: the foreword,
   the introduction, the scope (clause 1), the definitions 3.2.1 to 3.2.6 and 3.3.1, and the full table of contents (the headings of clauses 9,
   10, 11, 12.4, 12.5, 13.2, 13.3 and 16, the titles of Tables 4 and 12, of 8.5 and of Annex A).
   IEC 60840:2020+AMD1:2023 (edition 5.1): its record at the IEC webstore, for the voltage range only.
   NOT read, and not on the bench: the body of clauses 8 to 16. So the bench gives no test voltage, duration, number of heating cycles, length
   of cable, frequency of sampling, sensitivity or acceptance criterion, no test sequence and no condition for the extension of prequalification.
   Not from a standard, and said so on the page: the three stages of part 2 (the design, the product, the system as installed), which are the
   episode's way of ordering the definitions; "one test does not answer for another", which is a reading of 3.2.1 to 3.2.6; the numbers of
   headings, which were counted from the contents; the round values of the voltage slider.
   Choices of the bench, said on the page: the standard is found from the rated voltage U, as both scopes are written, and the slider leaves out
   the values between a rated voltage and the Um that a scope pairs with it (30 and 36 kV, 150 and 170 kV, 500 and 550 kV). */

/* round values of the rated voltage U in kV for the slider of part 1; not taken from a standard */
var TESTS_U = [10, 20, 30, 45, 66, 110, 132, 150, 220, 275, 330, 380, 400, 500];
/* the kinds of test of 3.2.1 to 3.2.6, in paraphrase, in the order of the episode. stage: 0 the design, 1 the product, 2 the system as installed;
   obj: the object that the definition names; sys: defined for the cable system; by: who makes it, where the definition names someone */
var TESTS_ORDER = ['type', 'pq', 'ext', 'routine', 'sample', 'site'];
var TESTS_K = {
  type: { name: 'Type test', nar: 'Type', wide: 'Type test', def: '3.2.3', big: 'The type', stage: 0, obj: 'type', sys: true, by: '', lead: 'Before supplying', rest: 'on a general commercial basis, a type of cable system',
    when: 'before supplying, on a general commercial basis, a type of cable system', on: 'a type of cable system',
    show: 'to demonstrate satisfactory performance characteristics to meet the intended application',
    sent: 'a test made before supplying, on a general commercial basis, a type of cable system, to demonstrate satisfactory performance characteristics to meet the intended application',
    where: 'Clause 12', heads: 'seven electrical test headings in 12.4, fifteen non-electrical in 12.5' },
  pq: { name: 'Prequalification test', nar: 'Prequalification', wide: 'Prequalification test', def: '3.2.4', big: 'Long term', stage: 0, obj: 'long', sys: true, by: '', lead: 'Before supplying', rest: 'on a general commercial basis, a type of cable system',
    when: 'before supplying, on a general commercial basis, a type of cable system', on: 'the complete cable system',
    show: 'to demonstrate satisfactory long term performance of the complete cable system',
    sent: 'a test made before supplying, on a general commercial basis, a type of cable system, to demonstrate satisfactory long term performance of the complete cable system',
    where: '13.2', heads: 'its headings: 13.2.3 to 13.2.6' },
  ext: { name: 'Extension of prequalification test', nar: 'Extension', wide: 'Extension of prequalification', def: '3.2.5', big: 'Long term', stage: 0, obj: 'long', sys: true, by: '', lead: 'The same aim', rest: 'as the prequalification test, taking into account an already prequalified cable system',
    when: 'with the same aim as the prequalification test, taking into account an already prequalified cable system', on: 'the complete cable system, with an already prequalified one taken into account',
    show: 'to demonstrate satisfactory long term performance of the complete cable system',
    sent: 'a test with the same aim as the prequalification test, made taking into account an already prequalified cable system',
    where: '13.3', heads: 'one heading, after the prequalification test of 13.2' },
  routine: { name: 'Routine test', nar: 'Routine', wide: 'Routine test', def: '3.2.1', big: 'Each one', stage: 1, obj: 'unit', sys: false, by: 'the manufacturer', lead: 'By the manufacturer', rest: 'on each manufactured component',
    when: 'on each manufactured component', on: 'each manufactured component: a length of cable or an accessory',
    show: 'to check that it meets the specified requirements',
    sent: 'a test made by the manufacturer on each manufactured component, a length of cable or an accessory, to check that it meets the specified requirements',
    where: 'Clause 9', heads: 'three test headings: partial discharge test, voltage test, electrical test on oversheath of the cable' },
  sample: { name: 'Sample test', nar: 'Sample', wide: 'Sample test', def: '3.2.2', big: 'Samples', stage: 1, obj: 'lot', sys: false, by: 'the manufacturer', lead: 'By the manufacturer', rest: 'at a specified frequency',
    when: 'at a specified frequency', on: 'samples of completed cable, or components taken from a completed cable or accessory',
    show: 'to verify that the finished product meets the specified requirements',
    sent: 'a test made by the manufacturer on samples of completed cable, or components taken from a completed cable or accessory, at a specified frequency, to verify that the finished product meets the specified requirements',
    where: 'Clause 10', heads: 'eleven test headings in clause 10; clause 11 follows with 11.1 and 11.2' },
  site: { name: 'Electrical test after installation', nar: 'After installation', wide: 'Electrical test after installation', def: '3.2.6', big: 'As installed', stage: 2, obj: 'site', sys: true, by: '', lead: 'After installation', rest: 'as its name says',
    when: 'after installation, as its name says', on: 'the cable system as installed',
    show: 'to demonstrate the integrity of the cable system as installed',
    sent: 'a test made to demonstrate the integrity of the cable system as installed',
    where: 'Clause 16', heads: 'three test headings: 16.2, 16.3.1 and 16.3.2' }
};
/* the five objects, as the definitions name them; kinds: the tests whose definition names the object */
var TESTS_OBJ = ['type', 'long', 'unit', 'lot', 'site'];
var TESTS_O = {
  type: { text: 'the performance of a type of cable system', pick: 'A type of cable system: its performance', kinds: ['type'] },
  long: { text: 'the long term performance of the complete cable system', pick: 'The complete system: its long term performance', kinds: ['pq', 'ext'] },
  unit: { text: 'one manufactured component: this length of cable, this accessory', pick: 'One manufactured component', kinds: ['routine'] },
  lot: { text: 'the finished product, checked on samples', pick: 'The finished product, on samples', kinds: ['sample'] },
  site: { text: 'the cable system as installed', pick: 'The cable system as installed', kinds: ['site'] }
};
/* test headings counted from the contents for the episode: [where, how many, the kind of test, what they are] */
var TESTS_N = [['Clause 9', 3, 'routine', 'Routine tests'], ['Clause 10', 11, 'sample', 'Sample tests'], ['12.4', 7, 'type', 'Type tests, electrical'],
  ['12.5', 15, 'type', 'Type tests, non-electrical'], ['Clause 16', 3, 'site', 'Tests after installation']];
BENCH_NUM.au = [0, TESTS_U.length - 1, 1, TESTS_U.indexOf(380)];
BENCH_PICK.ak = TESTS_ORDER.slice(); BENCH_START.ak = 'type';
BENCH_PICK.ao = TESTS_OBJ.slice(); BENCH_START.ao = 'site';
TOOL_KEYS.tests = ['au', 'ak', 'ao'];
function testsCalc(b) {
  var i = Math.max(0, Math.min(TESTS_U.length - 1, Math.round(Number(b.au) || 0))), U = TESTS_U[i];
  var k = TESTS_K[String(b.ak)] ? String(b.ak) : BENCH_START.ak, o = TESTS_O[String(b.ao)] ? String(b.ao) : BENCH_START.ao;
  var K = TESTS_K[k], O = TESTS_O[o], n = 0, j;
  for (j = 0; j < TESTS_N.length; j++) if (TESTS_N[j][2] === k) n += TESTS_N[j][1];
  return {
    i: i, U: U, std: U > 500 ? 'none' : U > 150 ? '62067' : U > 30 ? '60840' : 'none', low: U <= 30,
    k: k, K: K, o: o, O: O, letter: 'ABCDE'.charAt(TESTS_OBJ.indexOf(o)), named: K.obj === o, owners: O.kinds.slice(), stage: K.stage, sys: K.sys,
    heads: n, counted: n > 0, quarter: 0.25
  };
}
BENCH_SHOW.au = function (b) { return testsCalc(b).U + ' kV'; };

/* part 1: the two ranges on one logarithmic scale of rated voltage, with the cable system of the slider */
function testsScale(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = 150, L = nar ? 14 : 24, R = nar ? 30 : 44, pw = W - L - R, lo = 8, hi = 650, yb = 44, hb = 30, ya = yb + hb + 14;
  function X(v) { return L + Math.log(v / lo) / Math.log(hi / lo) * pw; }
  function band(a, z, name, on) {
    return '<rect class="' + (on ? 'bc-band' : 'pz-full') + '" x="' + f1(X(a)) + '" y="' + yb + '" width="' + f1(X(z) - X(a)) + '" height="' + hb + '"/>' + (on ? '<rect class="ts-ring" style="stroke-width:1.5" x="' + f1(X(a)) + '" y="' + yb + '" width="' + f1(X(z) - X(a)) + '" height="' + hb + '"/>' : '') +
      '<text class="ts-h' + (on ? ' on' : '') + '" x="' + f1((X(a) + X(z)) / 2) + '" y="' + (yb + hb / 2 + 4) + '" text-anchor="middle">' + name + '</text>';
  }
  function tick(v, um) {
    return '<path class="bc-grid strong" d="M' + f1(X(v)) + ' ' + (yb - 6) + 'V' + (ya + 4) + '"/><text class="bc-ax" x="' + f1(X(v)) + '" y="' + (ya + 19) + '" text-anchor="middle">' + v + ' kV</text>' +
      '<text class="bc-ax dim" x="' + f1(X(v)) + '" y="' + (ya + 34) + '" text-anchor="middle">Um ' + um + ' kV</text>';
  }
  var x = X(C.U), tx = Math.max(L + 26, Math.min(W - R - 6, x));
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The rated voltage on a logarithmic scale. IEC 60840 covers the range above 30 kilovolts up to and including 150 kilovolts, IEC 62067 the range above 150 kilovolts up to and including 500 kilovolts. This cable system: ' +
    C.U + ' kilovolts, ' + (C.std === 'none' ? 'in neither range' : 'in the range of IEC ' + C.std) + '.">';
  out += '<path class="bc-other" d="M' + L + ' ' + ya + 'H' + (L + pw) + '"/>' + band(30, 150, 'IEC 60840', C.std === '60840') + band(150, 500, 'IEC 62067', C.std === '62067') + tick(30, 36) + tick(150, 170) + tick(500, 550);
  out += '<path class="zn-proj" d="M' + f1(x) + ' 24V' + ya + '"/><circle class="bc-dot" cx="' + f1(x) + '" cy="' + ya + '" r="6.5"/><text class="oh-t on" x="' + f1(tx) + '" y="16" text-anchor="middle">' + C.U + ' kV</text>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Rated voltage U' + (nar ? '' : ' of the cable system') + ', logarithmic scale</text>';
  return out + '</svg>';
}
function testsOutA(b) {
  var C = testsCalc(b), uT = C.U + ' kV';
  var name = C.std === 'none' ? 'Neither' : 'IEC ' + C.std;
  var why = C.std === '62067' ? uT + ': above 150 kV (Um = 170 kV), up to and including 500 kV (Um = 550 kV)' :
    C.std === '60840' ? uT + ': above 30 kV (Um = 36 kV), up to and including 150 kV (Um = 170 kV)' : uT + ': not above 30 kV (Um = 36 kV), where the range of IEC 60840 begins';
  var out = '<div class="bench-read">' + bigRead('The standard for this rated voltage', name, '', why).replace('class="read-v"', 'class="read-v ts-w"') +
    '<div class="read-side"><span class="read-l">IEC 60840</span><span class="read-t">above 30 kV, up to 150 kV <small>Um = 36 kV to Um = 170 kV · edition 5.1 of 2023</small></span>' +
    '<span class="read-l gap">IEC 62067</span><span class="read-t">above 150 kV, up to 500 kV <small>Um = 170 kV to Um = 550 kV · edition 3.0 of 2022</small></span></div></div>';
  out += '<div class="bench-chart">' + testsScale(C) + '</div>' + chartKey([['key-band', 'The range that holds this rated voltage'], ['key-other', 'The other range'], ['key-ring', 'This cable system']]);
  if (C.std === '60840') out += '<p class="chart-note">Parts 2 to 4 read the definitions and the contents of IEC 62067:2022. Of IEC 60840 only the range is shown here.</p>';
  if (C.std === 'none') out += '<p class="chart-note">IEC 60502-2:2014, read for episode #26, covers extruded cables from 3.6/6 (7.2) kV to 18/30 (36) kV. Parts 2 to 4 read IEC 62067:2022.</p>';
  out += '<div class="tbl kv wrap"><table><caption>The two ranges, as the scopes give them</caption><tbody>' + kvRows([
    ['Rated voltage of this cable system, U', uT],
    ['IEC 60840: above 30 kV (Um = 36 kV), up to and including 150 kV (Um = 170 kV)', C.std === '60840' ? 'this one' : 'no'],
    ['IEC 62067: above 150 kV (Um = 170 kV), up to and including 500 kV (Um = 550 kV)', C.std === '62067' ? 'this one' : 'no']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standards:</b> IEC 62067:2022 gives test methods and requirements for power cable systems, cables with extruded insulation and their accessories, for fixed installations and for rated voltages above 150 kV (Um = 170 kV) up to and including 500 kV (Um = 550 kV). It is written for single-core cables and their accessories under usual conditions of installation and operation; special cables, such as submarine cables, may need modified tests; transition joints to paper-insulated cables are not covered (clause 1). ' +
    'IEC 60840 covers the rated voltages above 30 kV (Um = 36 kV) up to and including 150 kV (Um = 170 kV), for cable systems, cables alone and accessories alone (its record at the IEC webstore). <b>Choices of the bench:</b> it goes by the rated voltage U, as both scopes are written. The slider steps through round values that are not taken from a standard, and it leaves out the values between a rated voltage and the Um paired with it: there the designation of the cable decides.</p>';
  return out;
}

/* part 2: the three stages of the episode, each with its kinds of test; the chosen one is lit. A sketch of the definitions, not a figure of the standard */
function testsLife(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 12 : 20, rh = 62, H = 12 + 3 * rh, cw = nar ? 8.1 : 7.3, i, j, x, y, w, k, K, on, t;
  var stages = [['The design', 'before supplying'], ['The product', 'by the manufacturer'], ['The system as installed', '']], rows = [['type', 'pq', 'ext'], ['routine', 'sample'], ['site']];
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Three stages, from top to bottom. The design: type test, prequalification test and its extension. The product: routine test and sample test. The system as installed: electrical test after installation. Chosen: ' +
    C.K.name.toLowerCase() + ', at the stage of ' + stages[C.stage][0].toLowerCase() + '.">';
  out += '<path class="ts-rail" d="M' + (x0 + 7) + ' ' + (8 + 37) + 'V' + (8 + 2 * rh + 37) + '"/>';
  for (i = 0; i < 3; i++) {
    y = 8 + i * rh;
    out += '<circle class="ts-node' + (C.stage === i ? ' on' : '') + '" cx="' + (x0 + 7) + '" cy="' + (y + 37) + '" r="5.5"/>';
    out += '<text class="ts-h' + (C.stage === i ? ' on' : '') + '" x="' + (x0 + 24) + '" y="' + (y + 13) + '">' + stages[i][0].toUpperCase() + (stages[i][1] ? '<tspan class="ts-hs"> · ' + stages[i][1] + '</tspan>' : '') + '</text>';
    x = x0 + 24;
    for (j = 0; j < rows[i].length; j++) {
      k = rows[i][j]; K = TESTS_K[k]; on = C.k === k; t = nar ? K.nar : K.wide; w = Math.round(t.length * cw + 18);
      out += '<rect class="ts-pill' + (on ? ' on' : '') + '" x="' + x + '" y="' + (y + 23) + '" width="' + w + '" height="28" rx="3"/><text class="ts-pt' + (on ? ' on' : '') + '" x="' + f1(x + w / 2) + '" y="' + (y + 41) + '" text-anchor="middle">' + t + '</text>';
      x += w + (nar ? 8 : 10);
    }
  }
  return out + '</svg>';
}
function testsOutB(b) {
  var C = testsCalc(b), K = C.K, extra = '';
  if (C.k === 'type') extra = '<span class="read-l gap">Note 1 to 3.2.3</span><span class="read-t">Need not be repeated <small>unless changes in materials, design or manufacturing process might change the performance characteristics</small></span>';
  if (C.k === 'pq') extra = '<span class="read-l gap">From the introduction</span><span class="read-t">Accelerated ageing <small>a long term accelerated ageing test on the complete system: cable, joints and terminations</small></span>';
  if (C.k === 'ext') extra = '<span class="read-l gap">From the introduction</span><span class="read-t">About one quarter <small>approximately one quarter of the time of the full prequalification test</small></span>';
  if (C.k === 'routine') extra = '<span class="read-l gap">On every one</span><span class="read-t">Each component <small>a length of cable or an accessory (3.2.1)</small></span>';
  if (C.k === 'sample') extra = '<span class="read-l gap">How often</span><span class="read-t">At a specified frequency <small>the words of 3.2.2; the frequency itself was not read</small></span>';
  if (C.k === 'site') extra = '<span class="read-l gap">On this website, episode #19</span><span class="read-t">One of its tests <small>the partial discharge test after installation, 16.3.2</small></span>';
  var out = '<div class="bench-read">' + bigRead(K.name + ': its object', K.big, '', K.on + ' (' + K.def + ')').replace('class="read-v"', 'class="read-v ts-w"') +
    '<div class="read-side"><span class="read-l">Made</span><span class="read-t">' + K.lead + ' <small>' + K.rest + (K.by ? '' : '; the definition names no one who makes it') + '</small></span>' + extra + '</div></div>';
  out += '<div class="bench-chart">' + testsLife(C) + '</div>' + chartKey([['key-band', K.name], ['key-other', 'The other kinds of test']]);
  out += '<p class="chart-note">The three stages are the episode\'s way of ordering the definitions. The standard lists the tests in 3.2.1 to 3.2.6 and does not draw this picture.</p>';
  out += '<div class="tbl kv wrap"><table><caption>' + K.name + ', by its definition</caption><tbody>' + kvRows([
    ['Made ' + K.when + (K.by ? ', by ' + K.by : '; the definition names no one who makes it'), K.by ? 'manufacturer' : 'not named'],
    ['On what: ' + K.on, K.big.toLowerCase()],
    ['What for: ' + K.show, K.def],
    ['Defined for the cable system, the cable with its installed accessories (3.3.1)? Three of the five kinds of test are.', K.sys ? 'yes' : 'no']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> ' + K.name.toLowerCase() + ': ' + K.sent + ' (IEC 62067:2022, ' + K.def + '). A cable system is the cable with its installed accessories, including components for thermo-mechanical restraint, limited to those used for terminations and joints (3.3.1). ' +
    '<b>Not read:</b> the body of clauses 8 to 16. The bench names each test by its definition and its headings; it gives no test voltage, duration, number of cycles or acceptance criterion.</p>';
  return out;
}

/* part 3: the six tests against the five objects. A dot where the definition of the test names the object; the chosen test and object are banded */
function testsGrid(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 10 : 20, lw = nar ? 152 : 262, cwid = (W - 2 * x0 - lw) / 5, rh = 26, top = 30, H = top + 6 * rh + 8, i, j, k, K, y, x, on;
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="A grid of the six tests against five objects, A to E. A dot marks the object that the definition of a test names: type test, A; prequalification test and its extension, B; routine test, C; sample test, D; electrical test after installation, E. Chosen: ' +
    C.K.name.toLowerCase() + ' against object ' + C.letter + ': ' + (C.named ? 'its definition names it' : 'its definition names another object') + '.">';
  i = TESTS_ORDER.indexOf(C.k); j = TESTS_OBJ.indexOf(C.o);
  out += '<rect class="ts-rowb" x="' + x0 + '" y="' + (top + i * rh) + '" width="' + (W - 2 * x0) + '" height="' + rh + '"/><rect class="ts-rowb" x="' + f1(x0 + lw + j * cwid) + '" y="4" width="' + f1(cwid) + '" height="' + (H - 8) + '"/>';
  for (j = 0; j < 5; j++) {
    x = x0 + lw + (j + 0.5) * cwid;
    out += '<text class="ts-h' + (TESTS_OBJ[j] === C.o ? ' on' : '') + '" x="' + f1(x) + '" y="21" text-anchor="middle">' + 'ABCDE'.charAt(j) + '</text>';
  }
  for (i = 0; i < 6; i++) {
    k = TESTS_ORDER[i]; K = TESTS_K[k]; y = top + i * rh; on = k === C.k;
    out += '<path class="bc-grid" d="M' + x0 + ' ' + y + 'H' + (W - x0) + '"/><text class="ts-pt' + (on ? ' hot' : '') + '" x="' + (x0 + 6) + '" y="' + (y + 17) + '">' + (nar ? K.nar : K.wide) + '</text>';
    for (j = 0; j < 5; j++) if (K.obj === TESTS_OBJ[j]) out += '<circle class="ts-dot' + (on && TESTS_OBJ[j] === C.o ? ' on' : '') + '" cx="' + f1(x0 + lw + (j + 0.5) * cwid) + '" cy="' + (y + rh / 2) + '" r="5"/>';
  }
  out += '<path class="bc-grid" d="M' + x0 + ' ' + (top + 6 * rh) + 'H' + (W - x0) + '"/>';
  out += '<circle class="ts-ring" cx="' + f1(x0 + lw + (TESTS_OBJ.indexOf(C.o) + 0.5) * cwid) + '" cy="' + (top + TESTS_ORDER.indexOf(C.k) * rh + rh / 2) + '" r="10.5"/>';
  return out + '</svg>';
}
function testsOutC(b) {
  var C = testsCalc(b), K = C.K, O = C.O, own = C.owners.map(function (k) { return TESTS_K[k].name; }), defs = C.owners.map(function (k) { return TESTS_K[k].def; });
  var ownT = own.length > 1 ? 'Prequalification test <small>3.2.4, and its extension, 3.2.5</small>' : own[0] + ' <small>' + defs[0] + '</small>';
  var out = '<div class="bench-read">' + bigRead('Does the ' + K.name.toLowerCase() + ' speak about it?', C.named ? 'Yes' : 'No', '', C.named ? 'its definition names this object (' + K.def + ')' : 'its definition names another object: ' + K.on + ' (' + K.def + ')') +
    '<div class="read-side"><span class="read-l">You ask about · ' + C.letter + '</span><span class="read-t"><small>' + O.text + '</small></span>' +
    '<span class="read-l gap">The test whose definition names it</span><span class="read-t">' + ownT + '</span></div></div>';
  out += '<div class="bench-chart">' + testsGrid(C) + '</div>' + chartKey([['key-band', 'The test of part 2, and the object you ask about'], ['key-ring', 'Where the two meet']]);
  out += '<p class="chart-note">A dot: the definition of that test names that object. A, ' + TESTS_O.type.text + ' · B, ' + TESTS_O.long.text + ' · C, one manufactured component · D, ' + TESTS_O.lot.text + ' · E, ' + TESTS_O.site.text + '.</p>';
  out += '<div class="tbl kv wrap"><table><caption>One test, one object</caption><tbody>' + kvRows([
    ['The test of part 2: ' + K.name.toLowerCase() + '. Its object: ' + K.on, K.def],
    ['What you ask about: ' + O.text, C.letter],
    ['The test whose definition names that object: ' + own.join(', and the ').toLowerCase(), defs.join(', ')]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>A reading of the definitions 3.2.1 to 3.2.6, not a sentence of the standard:</b> the five kinds of test have five objects, so one test does not answer for another. A type test speaks about the type, a routine test about one manufactured component, and the system as installed is the object of the test after installation alone. ' +
    '<b>What the bench does not say:</b> which tests a project needs, or which reports a contract may accept. It holds one definition against another, and nothing else.</p>';
  return out;
}

/* part 4: the numbers of test headings counted from the contents, with the rows of the chosen test lit; then one proportion from the introduction */
function testsCount(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 12 : 20, pw = W - 2 * x0, rh = 44, top = 15, H = 8 + TESTS_N.length * rh + 22, i, r, y, on, k;
  function X(v) { return x0 + v / top * pw; }
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Numbers of test headings counted from the contents: routine tests, clause 9, three; sample tests, clause 10, eleven; type tests, electrical, 12.4, seven; type tests, non-electrical, 12.5, fifteen; tests after installation, clause 16, three.">';
  for (k = 0; k <= top; k += 5) out += '<path class="bc-grid minor" d="M' + f1(X(k)) + ' 4V' + (H - 22) + '"/><text class="bc-ax" x="' + f1(X(k)) + '" y="' + (H - 6) + '" text-anchor="' + (k === 0 ? 'start' : k === top ? 'end' : 'middle') + '">' + k + '</text>';
  for (i = 0; i < TESTS_N.length; i++) {
    r = TESTS_N[i]; y = 6 + i * rh; on = r[2] === C.k;
    out += '<text class="oh-t ' + (on ? 'on' : 'dim') + '" x="' + x0 + '" y="' + (y + 12) + '">' + r[3] + ' · ' + r[0].toLowerCase() + '</text><text class="oh-t ' + (on ? 'on' : 'dim') + '" x="' + (x0 + pw) + '" y="' + (y + 12) + '" text-anchor="end">' + r[1] + '</text>';
    out += '<rect class="' + (on ? 'pz-part' : 'ts-bar') + '" x="' + x0 + '" y="' + (y + 19) + '" width="' + f1(X(r[1]) - x0) + '" height="15" rx="2"/>';
  }
  return out + '</svg>';
}
function testsQuarter(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, x0 = nar ? 12 : 20, pw = W - 2 * x0, rh = 44, H = 8 + 2 * rh, on = C.k === 'pq' || C.k === 'ext';
  var out = '<svg class="bc cp pz' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Two bars: the time of the full prequalification test, and approximately one quarter of it for the extension of prequalification. The bars show a proportion and no duration.">';
  out += '<text class="oh-t ' + (C.k === 'pq' ? 'on' : 'dim') + '" x="' + x0 + '" y="18">Prequalification test</text><text class="oh-t ' + (C.k === 'pq' ? 'on' : 'dim') + '" x="' + (x0 + pw) + '" y="18" text-anchor="end">the full time</text>';
  out += '<rect class="' + (C.k === 'pq' ? 'pz-part' : 'ts-bar') + '" x="' + x0 + '" y="25" width="' + pw + '" height="15" rx="2"/>';
  out += '<text class="oh-t ' + (C.k === 'ext' ? 'on' : 'dim') + '" x="' + x0 + '" y="' + (18 + rh) + '">Its extension</text><text class="oh-t ' + (C.k === 'ext' ? 'on' : 'dim') + '" x="' + (x0 + pw) + '" y="' + (18 + rh) + '" text-anchor="end">about one quarter</text>';
  out += '<rect class="pz-full" x="' + x0 + '" y="' + (25 + rh) + '" width="' + pw + '" height="15" rx="2"/><rect class="' + (C.k === 'ext' ? 'pz-part' : 'ts-bar') + '" x="' + x0 + '" y="' + (25 + rh) + '" width="' + f1(pw * C.quarter) + '" height="15" rx="2"/>';
  return out + '</svg>';
}
function testsOutD(b) {
  var C = testsCalc(b), K = C.K;
  var out = '<div class="bench-read">' + bigRead('Where the ' + K.name.toLowerCase() + ' stands', K.where, '', K.heads).replace('class="read-v"', 'class="read-v ts-w"') +
    '<div class="read-side"><span class="read-l">The test voltages</span><span class="read-t">Table 4 · Table 12 <small>“Test voltages” · “Test voltages for AC voltage test after installation”</small></span>' +
    '<span class="read-l gap">Test values on this bench</span><span class="read-t">None <small>the body of clauses 8 to 16 was not read</small></span></div></div>';
  out += '<div class="bench-chart">' + testsCount(C) + '</div>' + chartKey(C.counted ? [['key-band', 'Test headings of the ' + K.name.toLowerCase()], ['key-other', 'The other test headings that were counted']] : [['key-other', 'The test headings that were counted: none of them for this kind of test']]);
  out += '<div class="bench-chart">' + testsQuarter(C) + '</div><p class="chart-note">The two bars show a proportion from the introduction. They show no duration: the time of the prequalification test was not read.</p>';
  out += '<div class="tbl kv wrap"><table><caption>Test headings, counted from the contents</caption><tbody>' + kvRows([
    ['Routine tests, clause 9: 9.2 partial discharge test, 9.3 voltage test, 9.4 electrical test on oversheath of the cable', '3'],
    ['Sample tests, clause 10: 10.4 to 10.14; two of them name particular designs (10.11, 10.14)', '11'],
    ['Type tests, electrical, 12.4: 12.4.3 to 12.4.9', '7'],
    ['Type tests, non-electrical, 12.5: 12.5.2 to 12.5.16', '15'],
    ['Tests after installation, clause 16: 16.2, 16.3.1 and 16.3.2', '3'],
    ['Not counted for the episode: clause 11 (11.1, 11.2), 13.2 (13.2.3 to 13.2.6) and 13.3', '–']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the contents of the standard:</b> the headings above; Table 4, “Test voltages”; Table 12, “Test voltages for AC voltage test after installation”; and 8.5 with Annex A, “Determination of the cable conductor temperature”. <b>From its introduction:</b> the extension of prequalification requires approximately one quarter of the time of the full test. ' +
    '<b>Counted, not quoted:</b> the numbers of headings were counted from the contents for the episode. A heading is not a requirement: what each test asks is in the standard itself.</p>';
  return out;
}
function bTests(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  var kinds = TESTS_ORDER.map(function (k) { return [k, TESTS_K[k].name]; });
  var objs = TESTS_OBJ.map(function (o, i) { return [o, '<b>' + 'ABCDE'.charAt(i) + '</b> ' + TESTS_O[o].pick]; });
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-tests">' + toolHead(data, b, ctx, 'IEC 62067', page) +
    part(1, 'Which standard is it?', 'IEC 62067:2022, clause 1 · IEC 60840',
      benchSlider(s, 'au', 'Rated voltage of the cable system, U'), 'tests-out-a', testsOutA(s)) +
    part(2, 'Five kinds of test: choose one', 'IEC 62067:2022, 3.2.1 to 3.2.6',
      '<div><span class="ctl-l">The kind of test</span>' + benchPick(s, 'ak', kinds, 'n1 txt') + '</div>', 'tests-out-b', testsOutB(s)) +
    part(3, 'Does one test answer for another?', 'a reading of the definitions',
      '<div><span class="ctl-l">What you ask about</span>' + benchPick(s, 'ao', objs, 'n1 txt') + '</div><p class="fine">The test is the one chosen in part 2.</p>', 'tests-out-c', testsOutC(s)) +
    part(4, 'Where it stands in the standard', 'the contents · the introduction',
      '<p class="fine">This part follows the kind of test chosen in part 2.</p>' + benchReset('tests'), 'tests-out-d', testsOutD(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.tests = [['tests-out-a', testsOutA], ['tests-out-b', testsOutB], ['tests-out-c', testsOutC], ['tests-out-d', testsOutD]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.tests = {
  eyebrow: 'IEC 62067:2022, official sample · definitions and headings · no test value',
  title: 'Five kinds of test: who proves what?',
  text: 'Before a high-voltage cable system carries load it has been tested several times, and each kind of test has its own object. Find the standard for a rated voltage; choose one of the five kinds of test and read who makes it, on what, and what for; then hold one test against the object of another. Of IEC 62067 only the official sample pages could be read: the bench gives the definitions and the headings, and no test value.',
  notes: [
    'What was read of IEC 62067:2022 (edition 3.0, 21 April 2022; the current edition, with no amendment): the IEC\'s own sample pages, that is the foreword, the introduction, the scope, the definitions to 3.3.4 and the full table of contents; the same pages were read again in a second preview. Not read: the body of clauses 8 to 16. So the bench gives no test voltage, duration, number of heating cycles, length of cable, frequency of sampling, sensitivity or acceptance criterion.',
    'The scopes. IEC 62067:2022: test methods and requirements for power cable systems, cables with extruded insulation and their accessories, for fixed installations, for rated voltages above 150 kV (Um = 170 kV) up to and including 500 kV (Um = 550 kV); single-core cables and their accessories, usual conditions of installation and operation; special cables such as submarine cables may need modified tests; transition joints to paper-insulated cables are not covered. IEC 60840 (edition 5.1 of 2 June 2023): above 30 kV (Um = 36 kV) up to and including 150 kV (Um = 170 kV), for cable systems, cables alone and accessories alone; for this episode only its record at the IEC webstore was read.',
    'The definitions (3.2.1 to 3.2.3). Routine test: made by the manufacturer on each manufactured component, a length of cable or an accessory, to check that it meets the specified requirements. Sample test: made by the manufacturer on samples of completed cable or components taken from a completed cable or accessory, at a specified frequency, to verify that the finished product meets the specified requirements. Type test: made before supplying, on a general commercial basis, a type of cable system, to demonstrate satisfactory performance characteristics to meet the intended application; note 1: it need not be repeated unless changes in materials, design or manufacturing process might change the performance characteristics.',
    'The definitions (3.2.4 to 3.2.6, 3.3.1). Prequalification test: made before supplying, on a general commercial basis, a type of cable system, to demonstrate satisfactory long term performance of the complete cable system. Extension of prequalification test: the same aim, taking into account an already prequalified cable system. Electrical test after installation: made to demonstrate the integrity of the cable system as installed. Cable system: the cable with its installed accessories, including components for thermo-mechanical restraint, limited to those used for terminations and joints.',
    'From the introduction: the prequalification test is a long term accelerated ageing test on the complete system (cable, joints and terminations), and its extension requires approximately one quarter of the time of the full test. Four reasons for a standard of its own above 150 kV: these cable systems are part of the backbone of the transmission system, and reliability is the highest priority; higher electrical stresses, with a smaller safety margin; thicker insulation, with greater thermo-mechanical effects; and design and coordination that become more difficult with increasing system voltage.',
    'From the contents: routine tests in clause 9 (9.2 partial discharge test, 9.3 voltage test, 9.4 electrical test on oversheath of the cable); sample tests in clause 10 (10.4 to 10.14) and clause 11 (11.1, 11.2); type tests in clause 12, electrical in 12.4 (12.4.3 to 12.4.9) and non-electrical in 12.5 (12.5.2 to 12.5.16); the prequalification test in 13.2 (13.2.3 to 13.2.6) and its extension in 13.3; the tests after installation in clause 16 (16.2, 16.3.1, 16.3.2). Table 4 is “Test voltages”, Table 12 “Test voltages for AC voltage test after installation”; 8.5 and Annex A are “Determination of the cable conductor temperature”.',
    'A reading, and a picture: “one test does not answer for another” is a reading of the definitions 3.2.1 to 3.2.6, not a sentence of the standard. The three stages of part 2 (the design, the product, the system as installed) are the episode\'s way of ordering the definitions. Three of the five kinds of test are defined for the cable system: the type test, the prequalification test and the electrical test after installation.',
    'Counted, and chosen: the numbers of test headings (3, 11, 7, 15 and 3) were counted from the contents for the episode. The start values are the episode\'s: a 380 kV cable system, the type test first, and the system as installed as the object asked about. The slider for the rated voltage steps through round values that are not taken from a standard, and it leaves out the values between a rated voltage and the Um paired with it.',
    'Not here: the requirements of any test; the test sequence of 12.4.2; the conditions for the extension of prequalification (13.1, 13.3); IEC 60840 beyond its range; IEEE and CIGRE documents. Figures for these tests circulate in papers and on vendor pages: none is quoted, because none was read in the text of the standard. This is not a test plan or a specification: those are made from the full text of the standard.'
  ]
};

/* ---------- the bench for episode 24: Ur and Uc of a surge arrester, IEC 60099-4:2014 ----------
   Read on 13 December 2026 (the Day 24 fact-check table in the Week 4 document; full-text copy of the 2014 edition, with IEC TR 60099-10:2024):
   3.10 Uc: the r.m.s. power-frequency voltage that may be applied between the terminals continuously.
   3.54 Ur: the highest r.m.s. power-frequency overvoltage permitted for 10 s, as verified in the TOV test and the operating duty test;
   note 1: the reference parameter. 3.73 Wth in kJ per kV of Ur. 4.1 nameplate. 4.2 Table 1: SH 20 kA, 10 kJ/kV; SM 10 kA, 7 kJ/kV;
   SL 10 kA, 4 kJ/kV; DH 10 kA, 1.1 C; DM 5 kA, 0.7 C; DL 2.5 kA, 0.45 C (minimum values). 5.1 Table 2: preferred rated voltages
   3 to 30 kV in 1, 30 to 54 in 3, 54 to 96 in 6, 96 to 288 in 12, 288 to 396 in 18, 396 to 900 in 24; other values may be accepted.
   8.7 operating duty test: preheat to at least 60 °C (Us up to 800 kV); Wth within 3 min (station) or Qth within 1 min (distribution);
   within 100 ms Ur for 10 s; then Uc for at least 30 min; 8.7.2.4 passed if thermal recovery, no physical damage, residual voltage at In
   changed by no more than ±5 %. 6.12 and 8.8: the manufacturer's TOV characteristic; the TOV test covers 0.1 s to 3 600 s; with prior
   duty the 10 s value is at least Ur.
   Not used, because it was not read or is not in this standard: any ratio between Uc and Ur, any relation to Us, Um or the earth-fault
   factor (IEC 60099-5), and any shape of the TOV curve. */

var TOV_CLASS = { SH: ['Station', 'high', 20, 10, 'Wth'], SM: ['Station', 'medium', 10, 7, 'Wth'], SL: ['Station', 'low', 10, 4, 'Wth'],
  DH: ['Distribution', 'high', 10, 1.1, 'Qth'], DM: ['Distribution', 'medium', 5, 0.7, 'Qth'], DL: ['Distribution', 'low', 2.5, 0.45, 'Qth'] };
function tovPreferred() {
  var v = [], runs = [[3, 30, 1], [30, 54, 3], [54, 96, 6], [96, 288, 12], [288, 396, 18], [396, 900, 24]];
  runs.forEach(function (r) { for (var x = r[0]; x <= r[1] + 1e-9; x += r[2]) if (v.indexOf(x) < 0) v.push(x); });
  return v;
}
var TOV_PREF = tovPreferred();
BENCH_NUM.ur = [3, 900, 1, 360]; BENCH_NUM.uc = [1, 900, 1, 288]; BENCH_PICK.ul = ['SH', 'SM', 'SL', 'DH', 'DM', 'DL']; BENCH_START.ul = 'SM';
BENCH_NUM.ud = [-10, 10, 0.5, 3]; BENCH_PICK.ut = ['falls', 'rises']; BENCH_START.ut = 'falls'; BENCH_PICK.ug = ['none', 'damage']; BENCH_START.ug = 'none';
BENCH_NUM.uv = [1, 1200, 1, 360]; BENCH_PICK.uw = ['0.1', '1', '10', '100', '1000', '3600']; BENCH_START.uw = '10';
TOOL_KEYS.tov = ['ur', 'uc', 'ul', 'ud', 'ut', 'ug', 'uv', 'uw'];
function fKV(x) { return fBi(x) + ' kV'; }
BENCH_SHOW.ur = function (b) { return b.ur + ' kV'; }; BENCH_SHOW.uc = function (b) { return b.uc + ' kV'; };
BENCH_SHOW.ud = function (b) { return (b.ud > 0 ? '+' : b.ud < 0 ? '−' : '') + tidy(Math.abs(b.ud)) + ' %'; }; BENCH_SHOW.uv = function (b) { return b.uv + ' kV'; };

/* part 1: the nameplate */
function tovPlate(b) {
  var c = TOV_CLASS[b.ul], pref = TOV_PREF.indexOf(b.ur) >= 0, near = null;
  if (!pref) { var lo = null, hi = null; TOV_PREF.forEach(function (x) { if (x < b.ur) lo = x; if (x > b.ur && hi === null) hi = x; }); near = [lo, hi]; }
  return {
    cls: c, pref: pref, near: near, count: TOV_PREF.length, peakR: Math.SQRT2 * b.ur, peakC: Math.SQRT2 * b.uc,
    station: c[4] === 'Wth', energy: c[4] === 'Wth' ? c[3] * b.ur : null, charge: c[4] === 'Qth' ? c[3] : null, In: c[2]
  };
}
/* part 2: the operating duty test and its three criteria (8.7, 8.7.2.4) */
function tovDuty(b) {
  var station = TOV_CLASS[b.ul][4] === 'Wth', okRes = Math.abs(b.ud) <= 5, okTh = b.ut === 'falls', okDm = b.ug === 'none';
  return { station: station, window: station ? '3 min' : '1 min', okRes: okRes, okTh: okTh, okDm: okDm, pass: okRes && okTh && okDm };
}
/* part 3: an overvoltage against Uc and the one point the standard fixes on the TOV curve */
function tovOver(b) {
  var t = parseFloat(b.uw), cont = b.uv <= b.uc, tenOk = t === 10 && b.uv <= b.ur;
  return { t: t, cont: cont, tenOk: tenOk, inTest: t >= 0.1 && t <= 3600, above: b.uv - b.uc, pc: b.uv / b.ur * 100 };
}
function tovCalc(b) { return { plate: tovPlate(b), duty: tovDuty(b), over: tovOver(b) }; }

function tovOutA(b) {
  var r = tovPlate(b), c = r.cls;
  var o = '<div class="bench-read">' + bigRead('Rated voltage U<sub>r</sub>, permitted for 10 s', String(b.ur), 'kV', 'peak √2 × ' + b.ur + ' = ' + fKV(r.peakR) + ' · ' +
    (r.pref ? 'a preferred value of Table 2' : 'not in Table 2: other values may be accepted (5.1)')) +
    '<div class="read-side"><span class="read-l">Continuous operating voltage U<sub>c</sub></span><span class="read-t">' + b.uc + ' kV <small>(peak ' + fKV(r.peakC) + ')</small></span>' +
    '<span class="read-l gap">' + (r.station ? 'Thermal energy rating, at least' : 'Thermal charge rating, at least') + '</span><span class="read-t">' +
    (r.station ? fNum(r.energy) + ' kJ <small>(' + c[3] + ' kJ/kV × ' + b.ur + ' kV)</small>' : c[3] + ' C') + '</span></div></div>';
  o += '<div class="tbl kv wrap"><table><caption>The nameplate (4.1) and the class (4.2, Table 1)</caption><tbody>' + kvRows([
    ['Designation', b.ul + ': ' + c[0].toLowerCase() + ' class, ' + c[1] + ' duty'],
    ['Nominal discharge current I<sub>n</sub>', c[2] + ' kA <small>(8/20 µs)</small>'],
    [r.station ? 'W<sub>th</sub>, minimum (Table 1)' : 'Q<sub>th</sub>, minimum (Table 1)', r.station ? c[3] + ' kJ per kV of U<sub>r</sub>' : c[3] + ' C'],
    ['U<sub>r</sub> in Table 2', r.pref ? 'yes: one of the ' + r.count + ' preferred values' : 'no; the nearest preferred values are ' + (r.near[0] !== null ? r.near[0] + ' kV' : '–') + ' and ' + (r.near[1] !== null ? r.near[1] + ' kV' : '–')],
    ['Also on the plate (4.1)', 'rated short-circuit current, manufacturer and type, year, serial number']
  ]) + '</tbody></table></div>';
  return o;
}
function tovSeq(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 250 : 230, L = nar ? 10 : 16, R = nar ? 10 : 16, T = 36, B = 52, pw = W - L - R, ph = H - T - B;
  var dl = nar ? '≤ ' + r.window : (r.station ? 'W' : 'Q') + '<tspan baseline-shift="sub" font-size="70%">th</tspan> ≤ ' + r.window;
  var seg = r.station ? [['Preheat', nar ? '60 °C' : '≥ 60 °C', 0, 1], ['Duty', dl, 0, 1], ['U<tspan baseline-shift="sub" font-size="70%">r</tspan>', '10 s', b.ur, 1], ['U<tspan baseline-shift="sub" font-size="70%">c</tspan>', '≥ 30 min', b.uc, 2]]
    : [['Preheat', nar ? '60 °C' : '≥ 60 °C', 0, 1], ['Duty', dl, 0, 1], ['U<tspan baseline-shift="sub" font-size="70%">r</tspan>', '10 s', b.ur, 1], ['U<tspan baseline-shift="sub" font-size="70%">c</tspan>', '≥ 30 min', b.uc, 2]];
  var tot = 5, top = Math.max(b.ur, b.uc) * 1.15, x = L, o = '<svg class="bc cp tv' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The steps of the operating duty test: preheat, the duty, Ur for 10 seconds within 100 milliseconds, then Uc for at least 30 minutes. Not to scale in time.">';
  function Y(v) { return T + ph - v / top * ph; }
  o += '<path class="bc-grid" d="M' + L + ' ' + (T + ph) + 'H' + (L + pw) + '"/>';
  var pts = [];
  seg.forEach(function (s, i) {
    var w = pw * s[3] / tot, cls = i === 2 ? 'tv-ur' : i === 3 ? 'tv-uc' : 'tv-pre';
    if (s[2] > 0) o += '<rect class="' + cls + '" x="' + f1(x) + '" y="' + f1(Y(s[2])) + '" width="' + f1(w) + '" height="' + f1(T + ph - Y(s[2])) + '"/>';
    else o += '<rect class="' + cls + '" x="' + f1(x) + '" y="' + f1(T + ph - 12) + '" width="' + f1(w) + '" height="12"/>';
    o += '<text class="bc-ax" x="' + f1(x + w / 2) + '" y="' + (T + ph + 18) + '" text-anchor="middle">' + s[0] + '</text><text class="bc-ax dim" x="' + f1(x + w / 2) + '" y="' + (T + ph + 36) + '" text-anchor="middle">' + s[1] + '</text>';
    if (s[2] > 0) o += '<text class="cp-v tv-lv" x="' + f1(x + w / 2) + '" y="' + f1(Y(s[2]) - 8) + '" text-anchor="middle">' + s[2] + ' kV</text>';
    if (i === 1) o += '<text class="bc-ax dim" x="' + f1(x + w) + '" y="' + (T - 18) + '" text-anchor="middle">≤ 100 ms</text><path class="tv-gap" d="M' + f1(x + w) + ' ' + (T - 12) + 'V' + (T + ph) + '"/>';
    x += w;
  });
  return o + '</svg>';
}
function tovOutB(b) {
  var r = tovDuty(b);
  var o = '<div class="bench-read">' + bigRead('The operating duty test', r.pass ? 'Passed' : 'Failed', '', r.pass ? 'all three criteria of 8.7.2.4 met' : 'one or more criteria of 8.7.2.4 not met') +
    '<div class="read-side"><span class="read-l">Applied in the test</span><span class="read-t">U<sub>r</sub> ' + b.ur + ' kV for 10 s, then U<sub>c</sub> ' + b.uc + ' kV for at least 30 min</span></div></div>';
  o += '<div class="bench-chart">' + tovSeq(b, r) + '</div><p class="chart-note">The steps of 8.7, not to scale in time.</p>';
  o += '<div class="tbl kv wrap"><table><caption>Passed if (8.7.2.4)</caption><tbody>' + kvRows([
    ['Thermal recovery: the temperature falls at U<sub>c</sub>', r.okTh ? 'yes' : '<span class="warn">no: it keeps rising, thermal runaway, a failure</span>'],
    ['No evidence of physical damage', r.okDm ? 'none found' : '<span class="warn">damage found</span>'],
    ['Residual voltage at I<sub>n</sub>, change before to after', BENCH_SHOW.ud(b) + (r.okRes ? ': within ±5 %' : ' <span class="warn">more than ±5 %</span>')]
  ]) + '</tbody></table></div>';
  return o;
}
function tovChart(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 290 : 320, L = nar ? 46 : 58, T = 16, B = 44, R = nar ? 12 : 22, pw = W - L - R, ph = H - T - B;
  var la = -1.3, lb = 3.7, top = Math.ceil(Math.max(b.uv, b.ur, b.uc) * 1.25 / 100) * 100;
  function X(t) { return L + (Math.log10(t) - la) / (lb - la) * pw; }
  function Y(v) { return T + ph - v / top * ph; }
  var o = '<svg class="bc cp tg' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Overvoltage against duration on a log time axis: Uc as the continuous level, Ur at 10 seconds, and your overvoltage.">';
  o += '<rect class="tg-test" x="' + f1(X(0.1)) + '" y="' + T + '" width="' + f1(X(3600) - X(0.1)) + '" height="' + ph + '"/>';
  var step = top / 5;
  for (var v = 0; v <= top + 1e-9; v += step) o += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(v)) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(v) + 4) + '" text-anchor="end">' + fBi(v) + '</text>';
  [0.1, 1, 10, 100, 1000, 3600].forEach(function (t) { o += '<path class="bc-grid" d="M' + f1(X(t)) + ' ' + T + 'V' + (T + ph) + '"/>'; if (!nar || t !== 1000) o += '<text class="bc-ax" x="' + f1(X(t)) + '" y="' + (T + ph + 17) + '" text-anchor="middle">' + (t < 1 ? '0.1' : fNum(t)) + '</text>'; });
  o += '<path class="tg-uc" d="M' + L + ' ' + f1(Y(b.uc)) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L + pw - 6) + '" y="' + f1(Y(b.uc) - 7) + '" text-anchor="end">U<tspan baseline-shift="sub" font-size="70%">c</tspan>: continuous</text>';
  o += '<circle class="tg-ur" cx="' + f1(X(10)) + '" cy="' + f1(Y(b.ur)) + '" r="11"/><text class="bc-ax" x="' + f1(X(10) + 12) + '" y="' + f1(Y(b.ur) - 8) + '">U<tspan baseline-shift="sub" font-size="70%">r</tspan> at 10 s (8.8)</text>';
  o += '<circle class="tg-you" cx="' + f1(X(r.t)) + '" cy="' + f1(Y(b.uv)) + '" r="6"/>';
  o += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  o += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Duration, s (log scale)</text><text class="bc-ax dim" x="' + (L + 8) + '" y="' + (T + 16) + '">kV</text>';
  return o + '</svg>';
}
function tovOutC(b) {
  var r = tovOver(b), head, sub;
  if (r.cont) { head = 'At or below U<sub>c</sub>'; sub = 'it may stay on the arrester continuously (3.10)'; }
  else if (r.tenOk) { head = 'Within U<sub>r</sub> for 10 s'; sub = 'with prior duty, the 10 s value of the TOV curve is at least U<sub>r</sub> (8.8)'; }
  else { head = 'Read the manufacturer\'s TOV curve'; sub = 'the standard fixes only its 10 s point (6.12, 8.8)'; }
  var word = r.cont ? 'Continuous' : r.tenOk ? 'Within U<sub>r</sub>' : 'TOV curve';
  var o = '<div class="bench-read">' + bigRead('An overvoltage of ' + b.uv + ' kV for ' + (r.t < 1 ? '0.1' : fNum(r.t)) + ' s', word, '', head + ': ' + sub) +
    '<div class="read-side"><span class="read-l">Above U<sub>c</sub> by</span><span class="read-t">' + (r.above > 0 ? b.uv - b.uc + ' kV' : 'nothing') + '</span>' +
    '<span class="read-l gap">Against U<sub>r</sub></span><span class="read-t">' + fBi(r.pc) + ' %</span></div></div>';
  o += '<div class="bench-chart">' + tovChart(b, r) + '</div>' + chartKey([['key-other', 'U<sub>c</sub>, continuous'], ['key-ring', 'U<sub>r</sub> at 10 s'], ['key-you', 'Your overvoltage'], ['key-test', 'The TOV test, 0.1 s to 3 600 s']]);
  o += '<p class="chart-note">No curve is drawn: the shape of the TOV characteristic is the manufacturer\'s (6.12), given without prior duty and, for I<sub>n</sub> of 10 kA or more, with prior duty. The standard fixes only that, with prior duty, its 10 s value is at least U<sub>r</sub>.</p>';
  return o;
}
function bTov(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-tov">' + toolHead(data, b, ctx, 'IEC 60099-4', page) +
    part(1, 'The nameplate', '3.10, 3.54, 4.1, 4.2, 5.1',
      benchSlider(s, 'ur', 'Rated voltage U<sub>r</sub>') + benchSlider(s, 'uc', 'Continuous operating voltage U<sub>c</sub>') +
      '<div><span class="ctl-l">Class (Table 1)</span>' + benchPick(s, 'ul', BENCH_PICK.ul.map(function (k) { return [k, k]; }), 'n3 txt') + '</div>', 'tov-out-a', tovOutA(s)) +
    part(2, 'The operating duty test', '8.7',
      '<div><span class="ctl-l">Temperature at U<sub>c</sub></span>' + benchPick(s, 'ut', [['falls', 'Falls'], ['rises', 'Keeps rising']], 'n2 txt') + '</div>' +
      '<div><span class="ctl-l">After the test</span>' + benchPick(s, 'ug', [['none', 'No damage'], ['damage', 'Damage']], 'n2 txt') + '</div>' +
      benchSlider(s, 'ud', 'Change of the residual voltage at I<sub>n</sub>'), 'tov-out-b', tovOutB(s)) +
    part(3, 'An overvoltage on site', '3.10, 6.12, 8.8',
      benchSlider(s, 'uv', 'Power-frequency overvoltage') +
      '<div><span class="ctl-l">Its duration</span>' + benchPick(s, 'uw', BENCH_PICK.uw.map(function (t) { return [t, (t === '0.1' ? '0.1' : fNum(+t)) + ' s']; }), 'n3 txt') + '</div>' +
      benchReset('tov'), 'tov-out-c', tovOutC(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.tov = [['tov-out-a', tovOutA], ['tov-out-b', tovOutB], ['tov-out-c', tovOutC]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.tov = {
  eyebrow: 'IEC 60099-4:2014 · 3.10 · 3.54 · 4.1 · 8.7 · 8.8',
  title: 'Ur and Uc of a surge arrester',
  text: 'Set the two voltages of the nameplate and the class, and see Ur against the preferred values and the energy the class must take. Then run the operating duty test and its three pass criteria, and see where an overvoltage on site stands against Uc and the one point of the TOV curve the standard fixes.',
  notes: [
    'IEC 60099-4:2014, 3.10: the continuous operating voltage Uc is the r.m.s. power-frequency voltage that may be applied between the terminals continuously. 3.54: the rated voltage Ur is the highest r.m.s. power-frequency overvoltage permitted for 10 s, as verified in the TOV test and the operating duty test; it is also the reference for other ratings, such as Wth in kJ per kV of Ur (3.73).',
    '4.2, Table 1 (minimum values): SH 20 kA and 10 kJ/kV; SM 10 kA and 7 kJ/kV; SL 10 kA and 4 kJ/kV; DH 10 kA and 1.1 C; DM 5 kA and 0.7 C; DL 2.5 kA and 0.45 C. 5.1, Table 2: the preferred rated voltages, 3 to 900 kV (86 values); other values may be accepted.',
    '8.7: the sample is preheated to the start temperature, at least 60 °C for Us up to 800 kV; Wth is injected within 3 min (station class) or Qth within 1 min (distribution class); within 100 ms Ur is applied for 10 s, then Uc for at least 30 min. 8.7.2.4: it passes with thermal recovery, no evidence of physical damage, and a residual voltage at In changed by no more than ±5 %.',
    '6.12 and 8.8: the manufacturer supplies the power-frequency voltage versus time (TOV) characteristic, without prior duty and, for In of 10 kA or more, with prior duty; the TOV test covers 0.1 s to 3 600 s; with prior duty the 10 s value is at least Ur. The bench draws no curve, because its shape is the manufacturer\'s.',
    'The start values are the episode\'s example: Ur 360 kV (a preferred value of Table 2), Uc 288 kV (assumed), class SM; 7 kJ/kV × 360 kV = 2 520 kJ; peaks 509.1 kV and 407.3 kV (arithmetic). This bench does not relate Uc or Ur to each other or to a system voltage: choosing them for a system is the subject of IEC 60099-5.',
    'IEC TR 60099-10:2024 gives the rationale for the tests: the start temperature represents the rise above a 40 °C ambient in service, and Ur within 100 ms of the duty is the worst case, since energy can be injected at any point of a TOV event.'
  ]
};

/* ---------- the bench for episode 23: the trip coil at 70 %, IEC 62271-1:2017+AMD1:2021 ----------
   Read on 12 December 2026 (the Day 23 fact-check table in the Week 4 document):
   5.9 and Table 6: rated supply voltage Ua, DC values 24, 48, 60, 110, 125, 220, 250 V.
   6.4.1 as replaced by AMD1:2021: auxiliary and control circuits operate normally between 85 % and 110 % of Ua, measured during operation at their
   supply terminals; DC ripple not more than 5 % of Ua; specific conditions for releases in 6.9.
   6.9.2: shunt closing release 85 % to 110 % at its input terminals. 6.9.3: shunt opening release 70 % (DC) or 85 % (AC) to 110 % at its input
   terminals, under all operating conditions up to the rated short-circuit breaking current, if any; no lower limit of non-operation is given.
   6.9.5: under-voltage release: opens and prevents closing below 35 %; may operate between 70 % and 35 %; does not open above 70 %; closing
   possible at 85 % or more.
   Parts 2 and 3 are the episode's illustrations with assumed values (a resistive coil, wiring resistance, a current rise with one time constant
   and a threshold), not text of the standard. DC only: the AC values of Table 7 were not used. */

BENCH_PICK.rv = ['24', '48', '60', '110', '125', '220', '250']; BENCH_START.rv = '110';
BENCH_NUM.rp = [20, 130, 1, 70]; BENCH_NUM.rs = [20, 130, 1, 70]; BENCH_NUM.ri = [0.2, 10, 0.1, 2]; BENCH_NUM.rw = [0, 40, 0.5, 8];
BENCH_NUM.rt = [1, 100, 1, 20]; BENCH_NUM.rh = [0.1, 5, 0.1, 1];
TOOL_KEYS.trip = ['rv', 'rp', 'rs', 'ri', 'rw', 'rt', 'rh'];
function tripUa(b) { return parseFloat(b.rv); }
function fV(x) { return fBi(x) + ' V'; }
BENCH_SHOW.rp = function (b) { return b.rp + ' % · ' + fV(tripUa(b) * b.rp / 100); }; BENCH_SHOW.rs = function (b) { return b.rs + ' % · ' + fV(tripUa(b) * b.rs / 100); };
BENCH_SHOW.ri = function (b) { return tidy(b.ri) + ' A'; }; BENCH_SHOW.rw = function (b) { return tidy(b.rw) + ' Ω'; };
BENCH_SHOW.rt = function (b) { return b.rt + ' ms'; }; BENCH_SHOW.rh = function (b) { return tidy(b.rh) + ' A'; };
BENCH_REDRAW.rv = 1;

/* part 1: where a voltage at the terminals stands against 6.4.1 and 6.9 */
function tripLimits(b) {
  var Ua = tripUa(b), p = b.rp;
  function band(lo) { return p >= lo && p <= 110 ? 'in' : p > 110 ? 'above' : 'below'; }
  var uv = p < 35 ? 'open' : p <= 70 ? 'may' : 'hold';
  return {
    Ua: Ua, V: Ua * p / 100, general: band(85), closing: band(85), opening: band(70), uv: uv, uvClose: p >= 85,
    v35: Ua * 0.35, v70: Ua * 0.7, v85: Ua * 0.85, v110: Ua * 1.1, ripple: Ua * 0.05
  };
}
/* part 2: the wiring between supply and coil (illustration): a resistive coil that draws the rated current at Ua */
function tripWiring(b) {
  var Ua = tripUa(b), R = Ua / b.ri, Vs = Ua * b.rs / 100, I = Vs / (R + b.rw), Vc = I * R;
  return { R: R, Vs: Vs, I: I, Vc: Vc, pc: Vc / Ua * 100, drop: I * b.rw, need70: 0.7 * Ua * (R + b.rw) / R, needPc: 70 * (R + b.rw) / R };
}
/* part 3: the current rise in the coil (illustration): i(t) = V/R × (1 − e^(−t/τ)); the voltage is the one at the terminals in part 1 */
function tripRise(b) {
  var Ua = tripUa(b), R = Ua / b.ri, tau = b.rt / 1000;
  function at(V) { var fin = V / R; return { fin: fin, t: fin > b.rh ? -tau * Math.log(1 - b.rh / fin) : Infinity }; }
  var full = at(Ua), part = at(Ua * b.rp / 100);
  return { R: R, tau: tau, full: full, part: part, pull: Math.pow(b.rp / 100, 2) };
}
function tripCalc(b) { return { limits: tripLimits(b), wiring: tripWiring(b), rise: tripRise(b) }; }

function tripVerdict(state, must) {
  if (state === 'in') return must;
  if (state === 'below') return '<span class="warn">below its range: no requirement here</span>';
  return '<span class="warn">above its range of 110 %</span>';
}
function tripOutA(b) {
  var r = tripLimits(b), Ua = r.Ua;
  var o = '<div class="bench-read">' + bigRead('At the terminals of the trip coil', fBi(r.V), 'V', b.rp + ' % of U<sub>a</sub> = ' + tidy(Ua) + ' V DC · ' +
    (r.opening === 'in' ? 'it must open the breaker (6.9.3)' : r.opening === 'below' ? 'below 70 %: 6.9.3 sets no requirement' : 'above 110 %')) +
    '<div class="read-side"><span class="read-l">Trip coil range, DC</span><span class="read-t">' + fV(r.v70) + ' to ' + fV(r.v110) + '</span>' +
    '<span class="read-l gap">Closing coil range</span><span class="read-t">' + fV(r.v85) + ' to ' + fV(r.v110) + '</span></div></div>';
  o += '<div class="bench-chart">' + tripScale(b, r) + '</div>';
  o += '<div class="tbl kv wrap"><table><caption>At ' + fV(r.V) + ' (' + b.rp + ' %), measured at the terminals during operation</caption><tbody>' + kvRows([
    ['Auxiliary and control circuits, 85 % to 110 % (6.4.1)', tripVerdict(r.general, 'operate normally')],
    ['Shunt closing release, 85 % to 110 % (6.9.2)', tripVerdict(r.closing, 'must operate correctly')],
    ['Shunt opening release (trip coil), 70 % to 110 % DC (6.9.3)', tripVerdict(r.opening, 'must operate correctly, in every operating condition up to the rated short-circuit breaking current')],
    ['Under-voltage release (6.9.5)', r.uv === 'open' ? 'below 35 %: it opens the breaker and prevents closing' : r.uv === 'may' ? 'between 35 % and 70 %: it may operate' : 'above 70 %: it must not open the breaker'],
    ['Closing with an under-voltage release', r.uvClose ? 'possible: 85 % or more (6.9.5)' : 'possible from 85 % (6.9.5); ' + b.rp + ' % is below that'],
    ['DC ripple allowed (6.4.1)', 'not more than 5 % of U<sub>a</sub> = ' + fV(r.ripple)]
  ]) + '</tbody></table></div>';
  return o;
}
function tripScale(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, lab = nar ? 92 : 150, L = 10 + lab, R = nar ? 12 : 20, pw = W - L - R, gap = nar ? 30 : 30, y0 = 46;
  var H = y0 + gap * 4 + 22;
  function X(p) { return L + p / 130 * pw; }
  var rows = [[nar ? 'Trip coil' : 'Trip coil (opening)', 70, 110, 'tr-open'], [nar ? 'Closing coil' : 'Closing coil', 85, 110, 'tr-close'], [nar ? 'Auxiliary' : 'Auxiliary circuits', 85, 110, 'tr-gen']];
  var o = '<svg class="bc cp tr' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Scale of the voltage in per cent of Ua with the ranges of 6.4.1 and 6.9 and the voltage you set, ' + b.rp + ' %.">';
  for (var p = 0; p <= 130; p += 10) o += '<path class="bc-grid' + (p % 50 ? ' minor' : '') + '" d="M' + f1(X(p)) + ' 26V' + (y0 + gap * 3 + 10) + '"/>';
  (nar ? [0, 35, 70, 110] : [0, 35, 50, 70, 85, 100, 110]).forEach(function (q) { o += '<text class="bc-ax" x="' + f1(X(q)) + '" y="18" text-anchor="middle">' + q + '</text>'; });
  rows.forEach(function (row, i) {
    var y = y0 + i * gap;
    o += '<text class="bc-ax" x="10" y="' + (y + 5) + '">' + row[0] + '</text><rect class="' + row[3] + '" x="' + f1(X(row[1])) + '" y="' + (y - 8) + '" width="' + f1(X(row[2]) - X(row[1])) + '" height="16"/>';
  });
  var yu = y0 + 3 * gap;
  o += '<text class="bc-ax" x="10" y="' + (yu + 5) + '">' + (nar ? 'Under-volt.' : 'Under-voltage') + '</text>' +
    '<rect class="tr-uvo" x="' + f1(X(0)) + '" y="' + (yu - 8) + '" width="' + f1(X(35) - X(0)) + '" height="16"/><rect class="tr-uvm" x="' + f1(X(35)) + '" y="' + (yu - 8) + '" width="' + f1(X(70) - X(35)) + '" height="16"/>';
  if (!nar) o += '<text class="tr-in" x="' + f1(X(17.5)) + '" y="' + (yu + 4) + '" text-anchor="middle">opens</text><text class="tr-in" x="' + f1(X(52.5)) + '" y="' + (yu + 4) + '" text-anchor="middle">may open</text><text class="tr-in dim" x="' + f1(X(90)) + '" y="' + (yu + 4) + '" text-anchor="middle">must not open</text>';
  var px = X(Math.min(130, b.rp));
  o += '<path class="tr-now" d="M' + f1(px) + ' 26V' + (yu + 12) + '"/><text class="cp-v tr-lv" x="' + f1(Math.min(Math.max(px, L + 24), L + pw - 24)) + '" y="' + (H - 4) + '" text-anchor="middle">' + fV(r.V) + '</text>';
  if (!nar) o += '<text class="bc-ax dim" x="10" y="18">% of U<tspan baseline-shift="sub" font-size="70%">a</tspan></text>';
  return o + '</svg>';
}
function tripOutB(b) {
  var r = tripWiring(b), Ua = tripUa(b);
  var o = '<div class="bench-read">' + bigRead('At the coil, while it draws current', fBi(r.Vc), 'V', fBi(r.pc) + ' % of U<sub>a</sub>, from ' + fV(r.Vs) + ' at the supply') +
    '<div class="read-side"><span class="read-l">Lost in the wiring</span><span class="read-t">' + fV(r.drop) + '</span>' +
    '<span class="read-l gap">Supply needed for 70 % at the coil</span><span class="read-t">' + fV(r.need70) + ' <small>(' + fBi(r.needPc) + ' %)</small></span></div></div>';
  o += '<p class="eq"><span>R<sub>coil</sub> = ' + tidy(Ua) + ' V ÷ ' + tidy(b.ri) + ' A = ' + fBi(r.R) + ' Ω</span><span>I = ' + fBi(r.Vs) + ' ÷ (' + fBi(r.R) + ' + ' + tidy(b.rw) + ') = ' + fBi(r.I) + ' A</span><span>V<sub>coil</sub> = I × R<sub>coil</sub></span></p>';
  o += '<div class="tbl kv"><table><caption>An illustration with assumed values, not text of the standard</caption><tbody>' + kvRows([
    ['Supply, at the battery or distribution board', fV(r.Vs) + ' (' + b.rs + ' %)'],
    ['Current while the coil is energised', fBi(r.I) + ' A'],
    ['At the coil terminals', fV(r.Vc) + ' (' + fBi(r.pc) + ' %)' + (r.pc < 70 ? ' <span class="warn">below the 70 % that 6.9.3 measures at the terminals</span>' : '')],
    ['The same wiring with the supply at 100 %', fV(Ua * r.R / (r.R + b.rw)) + ' at the coil (' + fBi(100 * r.R / (r.R + b.rw)) + ' %)']
  ]) + '</tbody></table></div>';
  return o;
}
function tripChart(b, r) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 290 : 320, L = nar ? 42 : 52, T = 14, B = 42, R = nar ? 12 : 22, pw = W - L - R, ph = H - T - B;
  var tmax = 5 * r.tau * 1000, imax = Math.max(r.full.fin, b.rh) * 1.2;
  function X(t) { return L + t / tmax * pw; }
  function Y(i) { return T + ph - i / imax * ph; }
  var o = '<svg class="bc cp tc' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Current in the coil against time after the trip command, at 100 % and at ' + b.rp + ' % of Ua, with the threshold.">';
  var step = tmax <= 50 ? 10 : tmax <= 100 ? 20 : tmax <= 250 ? 50 : 100;
  for (var t = 0; t <= tmax + 1e-9; t += step) o += '<path class="bc-grid" d="M' + f1(X(t)) + ' ' + T + 'V' + (T + ph) + '"/><text class="bc-ax" x="' + f1(X(t)) + '" y="' + (T + ph + 17) + '" text-anchor="middle">' + t + '</text>';
  var istep = imax <= 1.2 ? 0.2 : imax <= 3 ? 0.5 : imax <= 6 ? 1 : 2;
  for (var i = 0; i <= imax + 1e-9; i += istep) o += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(i)) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(i) + 4) + '" text-anchor="end">' + tidy(+i.toFixed(1)) + '</text>';
  function curve(fin, cls) { var p = []; for (var k = 0; k <= 80; k++) { var tt = tmax * k / 80; p.push(f1(X(tt)) + ',' + f1(Y(fin * (1 - Math.exp(-tt / 1000 / r.tau))))); } return '<polyline class="' + cls + '" points="' + p.join(' ') + '"/>'; }
  o += '<path class="tc-thr" d="M' + L + ' ' + f1(Y(b.rh)) + 'H' + (L + pw) + '"/>' + curve(r.full.fin, 'tc-full') + curve(r.part.fin, 'tc-part');
  [[r.full, 'tc-dot'], [r.part, 'tc-dot part']].forEach(function (q) { if (isFinite(q[0].t) && q[0].t * 1000 <= tmax) o += '<circle class="' + q[1] + '" cx="' + f1(X(q[0].t * 1000)) + '" cy="' + f1(Y(b.rh)) + '" r="5"/>'; });
  o += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  o += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Time after the trip command, ms</text><text class="bc-ax dim" x="' + (L + 8) + '" y="' + (T + 16) + '">A</text>';
  return o + '</svg>';
}
function tripOutC(b) {
  var r = tripRise(b), Ua = tripUa(b);
  function tt(x) { return isFinite(x.t) ? fBi(x.t * 1000) + ' ms' : 'never: ' + fBi(x.fin) + ' A is not above the threshold'; }
  var o = '<div class="bench-read">' + bigRead('Threshold reached at ' + b.rp + ' %', isFinite(r.part.t) ? fBi(r.part.t * 1000) : '–', isFinite(r.part.t) ? 'ms' : '', isFinite(r.part.t) ? 'at 100 %: ' + tt(r.full) : 'the current stops at ' + fBi(r.part.fin) + ' A') +
    '<div class="read-side"><span class="read-l">Final current at ' + b.rp + ' %</span><span class="read-t">' + fBi(r.part.fin) + ' A</span>' +
    '<span class="read-l gap">Pull, against 100 %</span><span class="read-t">' + fBi(r.pull * 100) + ' % <small>(' + (b.rp / 100).toFixed(2) + '²)</small></span></div></div>';
  o += '<p class="eq"><span>i(t) = V ÷ R × (1 − e<sup>−t/τ</sup>)</span><span>τ = L ÷ R = ' + b.rt + ' ms</span></p>';
  o += '<div class="bench-chart">' + tripChart(b, r) + '</div>' + chartKey([['key-sel', 'At 100 % of U<sub>a</sub> (' + fV(Ua) + ')'], ['key-other', 'At ' + b.rp + ' % (' + fV(Ua * b.rp / 100) + ')'], ['key-fix', 'Threshold that frees the latch (assumed)']]);
  return o;
}
function bTrip(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-trip">' + toolHead(data, b, ctx, 'IEC 62271-1', page) +
    part(1, 'The limits of each release', '5.9, 6.4.1, 6.9',
      '<div><span class="ctl-l">Rated supply voltage U<sub>a</sub>, DC (Table 6)</span>' + benchPick(s, 'rv', BENCH_PICK.rv.map(function (v) { return [v, v + ' V']; }), 'n4 txt') + '</div>' +
      benchSlider(s, 'rp', 'Voltage at the coil terminals'), 'trip-out-a', tripOutA(s)) +
    part(2, 'Why at the input terminals: the wiring', 'an illustration, not text of the standard',
      benchSlider(s, 'rs', 'Voltage at the supply') + benchSlider(s, 'ri', 'Coil current at U<sub>a</sub>') + benchSlider(s, 'rw', 'Wiring resistance, out and back'), 'trip-out-b', tripOutB(s)) +
    part(3, 'The current rise', 'an illustration, not text of the standard',
      benchSlider(s, 'rt', 'Time constant of the coil') + benchSlider(s, 'rh', 'Current that frees the latch') + benchReset('trip'), 'trip-out-c', tripOutC(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.trip = [['trip-out-a', tripOutA], ['trip-out-b', tripOutB], ['trip-out-c', tripOutC]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.trip = {
  eyebrow: 'IEC 62271-1:2017+AMD1:2021 · 5.9 · 6.4.1 · 6.9',
  title: 'The trip coil at 70 %',
  text: 'Choose the rated supply voltage and a voltage at the coil terminals, and see what IEC 62271-1 asks of each release there. Then see why the standard measures at the terminals: the wiring between supply and coil, and how the coil current rises at a lower voltage.',
  notes: [
    'IEC 62271-1:2017, 5.9 and Table 6: the rated supply voltage Ua of auxiliary and control circuits; DC values 24, 48, 60, 110, 125, 220 and 250 V. This bench uses the DC values; the AC values of Table 7 are not used.',
    '6.4.1, as replaced by Amendment 1:2021: auxiliary and control circuits operate normally between 85 % and 110 % of Ua, measured during operation at their supply terminals; DC ripple not more than 5 % of Ua; the specific conditions for releases are in 6.9.',
    '6.9.2: a shunt closing release operates correctly between 85 % and 110 % of its rated supply voltage, measured at its input terminals. 6.9.3: a shunt opening release (the trip coil) operates correctly between 70 % (DC) or 85 % (AC) and 110 %, measured at its input terminals, under all operating conditions of the switching device up to its rated short-circuit breaking current, if any. 6.9.3 gives no voltage below which the release must not operate.',
    '6.9.5: an under-voltage release opens the switching device and prevents closing below 35 %; it may operate between 70 % and 35 %; it does not open above 70 %; closing is possible at 85 % or more.',
    'Parts 2 and 3 are the episode\'s illustrations with assumed values, not text of the standard: a coil that is a plain resistance drawing its rated current at Ua (2 A at 110 V: 55 Ω), 8 Ω of wiring out and back, a time constant of 20 ms and a latch freed at 1 A. They give the episode\'s numbers: 96 V at the coil from a 110 V supply, 67.2 V from 77 V, 88.2 V needed for 77 V at the coil; 13.9 ms to the threshold at 110 V and 25.1 ms at 77 V.',
    'How the standard tests it: the type test of 7.10.2 functions the auxiliary and control circuits at the upper and lower limits of 6.4.1; routine functional tests are made where the product standard calls for them (8.3.2). For AC circuit-breakers that is IEC 62271-100. No value here is a setting or a test procedure for any breaker.'
  ]
};

/* ---------- the bench for episode 26: the VLF test of an MV cable ----------
   Read on 16 December 2026 (the Day 26 fact-check table in the Week 4 document):
   IEC 60502-2:2014 (edition 3.0), 4.1: U0/U (Um) = 3,6/6 (7,2), 6/10 (12), 8,7/15 (17,5), 12/20 (24) and 18/30 (36) kV. 3.2.4 and 20.1:
   tests after installation, made to demonstrate the integrity of the cable and its accessories as installed; a test on the insulation
   if required. 20.3.1 (the 2014 text): by agreement between the purchaser and the contractor, an a.c. voltage test in accordance with
   IEC 60060-3 and with item a), b) or c): a) 15 min with the phase-to-phase voltage U, at 20 Hz to 300 Hz, between the conductor and the
   metal screen/sheath; b) 24 h with the normal rated voltage U0 of the system; c) 15 min with the RMS rated voltage value of 3 U0 at
   0,1 Hz, between the conductor and the metal screen/sheath. NOTE 1: tan δ and/or partial discharge may be monitored. NOTE 2: for
   installations which have been in use, lower voltages and/or shorter durations, negotiated.
   20.3.2 (the 2014 text): as an alternative, a d.c. test voltage of 4 U0 for 15 min; a d.c. test may endanger the insulation system
   under test; where possible an a.c. test should be used. Edition 3.1 (Amendment 1:2024): the contents retitle 20.3 "AC voltage test of
   the insulation" and no longer list 20.3.1 and 20.3.2. The amended wording was not read, so the options here are the 2014 text.
   IEC 60060-3:2006: clause 1, note 1 (the different voltage waveforms do not necessarily provide equal stress on the test object);
   9.2.1 VLF voltage: a wave shape between rectangular and sinusoidal; 9.2.2 the value of the test voltage is the peak value, unless the
   technical committee requires the r.m.s. value; 9.2.4 r.m.s. = peak/√2 for a pure sinusoid, = peak for a pure rectangular wave;
   9.3.1 0,01 Hz to 1 Hz; sinusoidal: peak/r.m.s. = √2 within ±15 % (if not within √2 ± 5 %, the positive and negative peaks differ by
   no more than 2 %); rectangular: 1,0 ± 5 %; 9.3.2 the measured value within ±5 % of the specified value; 9.4.2; 9.4.5; 9.6.
   Not from a standard, and said so on the page: the wave of part 2 (a flat top joined by sine-shaped polarity changes), the capacitance
   of part 3 with I = 2π f C U, and all arithmetic (cycles, peaks, currents). Nothing here says that two of the tests are equivalent. */

var VLF_CABLES = { '3.6': [3.6, 6, 7.2], '6': [6, 10, 12], '8.7': [8.7, 15, 17.5], '12': [12, 20, 24], '18': [18, 30, 36] };
BENCH_PICK.vc = ['3.6', '6', '8.7', '12', '18']; BENCH_START.vc = '12';
BENCH_PICK.vn = ['50', '60']; BENCH_START.vn = '50';
BENCH_PICK.vw = ['0.01', '0.05', '0.1', '0.5', '1']; BENCH_START.vw = '0.1';
BENCH_NUM.vf = [20, 300, 1, 50]; BENCH_NUM.vs = [0, 100, 1, 100]; BENCH_NUM.vm = [90, 110, 0.5, 100];
BENCH_NUM.vk = [0.05, 0.8, 0.01, 0.25]; BENCH_NUM.vl = [0.1, 30, 0.1, 5];
TOOL_KEYS.vlf = ['vc', 'vf', 'vn', 'vw', 'vs', 'vm', 'vk', 'vl'];
BENCH_SHOW.vf = function (b) { return b.vf + ' Hz'; };
BENCH_SHOW.vs = function (b) { return b.vs >= 100 ? 'pure sine' : b.vs <= 0 ? 'pure rectangle' : b.vs + ' %'; };
BENCH_SHOW.vm = function (b) { return tidy(b.vm) + ' %'; };
BENCH_SHOW.vk = function (b) { return num(b.vk, 2) + ' µF/km'; };
BENCH_SHOW.vl = function (b) { return tidy(b.vl) + ' km'; };
var VLF_U0 = 'U<tspan baseline-shift="sub" font-size="70%">0</tspan>';
/* a current and a power with the unit that suits their size */
function vlfCur(a) { var x = Math.abs(a); return x >= 1000 ? [fBi(x / 1000), 'kA'] : x >= 1 ? [fBi(x), 'A'] : x >= 0.001 ? [fBi(x * 1000), 'mA'] : [fBi(x * 1e6), 'µA']; }
function vlfAmp(a) { var p = vlfCur(a); return p[0] + ' ' + p[1]; }
function vlfPow(va) { var x = Math.abs(va); return x >= 1e6 ? fBi(x / 1e6) + ' MVA' : x >= 1000 ? fBi(x / 1000) + ' kVA' : fBi(x) + ' VA'; }
function vlfTimes(x) { return x >= 1000 ? fNum(x) : fBi(x); }

/* part 1: the three a.c. options of 20.3.1 and the d.c. alternative of 20.3.2 (the 2014 text) for one cable of 4.1. The cycles are arithmetic. */
function vlfOptions(b) {
  var c = VLF_CABLES[b.vc] || VLF_CABLES['12'], fa = +b.vf, fn = parseFloat(b.vn);
  return {
    u0: c[0], u: c[1], um: c[2], name: tidy(c[0]) + '/' + tidy(c[1]) + ' (' + tidy(c[2]) + ')',
    a: { kv: c[1], f: fa, cycles: fa * 900 }, b: { kv: c[0], f: fn, cycles: fn * 86400 },
    c: { kv: 3 * c[0], f: 0.1, cycles: 90 }, dc: { kv: 4 * c[0] }
  };
}
/* part 2: the wave, an illustration. A flat top joined by sine-shaped polarity changes that take the share x of the cycle: x = 1 is a
   pure sine, x = 0 a pure rectangle. Its r.m.s. value is peak × √(1 − x/2), so peak ÷ r.m.s. runs from 1 to √2. */
function vlfRatio(x) { return 1 / Math.sqrt(1 - x / 2); }
function vlfAt(x, th) {
  var k = Math.floor(th / Math.PI + 1e-12), s = k % 2 === 0 ? 1 : -1, p = th - k * Math.PI, a = x * Math.PI / 2;
  if (a <= 0) return s;
  if (p < a) return s * Math.sin(p / x);
  if (p > Math.PI - a) return s * Math.sin((Math.PI - p) / x);
  return s;
}
function vlfWave(b) {
  var o = vlfOptions(b), x = b.vs / 100, ratio = vlfRatio(x), rms = o.c.kv, f = parseFloat(b.vw), R2 = Math.SQRT2, e = 1e-9;
  return {
    x: x, ratio: ratio, rms: rms, peak: rms * ratio, peakSine: rms * R2, peakRect: rms, f: f, T: 1 / f, cycles: f * 900, named: f === 0.1,
    sinLo: R2 * 0.85, sinHi: R2 * 1.15, s5Lo: R2 * 0.95, s5Hi: R2 * 1.05,
    inSin: ratio >= R2 * 0.85 - e && ratio <= R2 * 1.15 + e, in5: ratio >= R2 * 0.95 - e && ratio <= R2 * 1.05 + e, inRect: ratio >= 0.95 - e && ratio <= 1.05 + e,
    lo: rms * 0.95, hi: rms * 1.05, meas: rms * b.vm / 100, okMeas: Math.abs(b.vm - 100) <= 5 + e
  };
}
/* part 3: the cable as a capacitor, physics with an assumed capacitance: I = 2π f C U for a sinusoidal voltage, S = U × I */
function vlfCap(b) {
  var o = vlfOptions(b), f = parseFloat(b.vw), uF = b.vk * b.vl, C = uF * 1e-6;
  function I(fr, kv) { return 2 * Math.PI * fr * C * kv * 1000; }
  var ia = I(o.a.f, o.a.kv), ib = I(o.b.f, o.b.kv), ic = I(f, o.c.kv), ix = I(o.a.f, o.c.kv);
  return { uF: uF, C: C, I: I, ia: ia, sa: ia * o.a.kv * 1000, ib: ib, ic: ic, sc: ic * o.c.kv * 1000, ix: ix, sx: ix * o.c.kv * 1000, fr: o.a.f / f, ir: ia / ic };
}
function vlfCalc(b) { return { opt: vlfOptions(b), wave: vlfWave(b), cap: vlfCap(b) }; }

function vlfBars(b, o) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 262 : 270, L = nar ? 6 : 16, R = nar ? 6 : 16, T = 32, B = 76, pw = W - L - R, ph = H - T - B;
  var cols = [
    ['a) U', o.a.kv, '15 min', tidy(o.a.f) + ' Hz', 'vb-ac'],
    ['b) ' + VLF_U0, o.b.kv, '24 h', nar ? 'system' : 'from the system', 'vb-ac'],
    ['c) 3 ' + VLF_U0, o.c.kv, '15 min', '0.1 Hz', 'vb-vlf'],
    ['d.c. 4 ' + VLF_U0, o.dc.kv, '15 min', nar ? '2014 text' : '2014 text only', 'vb-dc']
  ];
  var top = o.dc.kv * 1.08, cw = pw / 4, bw = Math.min(cw * 0.56, 92), base = T + ph;
  var out = '<svg class="bc cp vb' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The test voltages of the three a.c. options and of the d.c. alternative of the 2014 text, as bars in kilovolts: a) ' +
    fBi(o.a.kv) + ' kV for 15 minutes, b) ' + fBi(o.b.kv) + ' kV for 24 hours, c) ' + fBi(o.c.kv) + ' kV r.m.s. at 0.1 Hz for 15 minutes, d.c. ' + fBi(o.dc.kv) + ' kV for 15 minutes.">';
  out += '<path class="bc-grid" d="M' + L + ' ' + base + 'H' + (L + pw) + '"/>';
  cols.forEach(function (c, i) {
    var cx = L + cw * (i + 0.5), h = c[1] / top * ph, y = base - h;
    out += '<rect class="' + c[4] + '" x="' + f1(cx - bw / 2) + '" y="' + f1(y) + '" width="' + f1(bw) + '" height="' + f1(h) + '"/>';
    out += '<text class="vb-v" x="' + f1(cx) + '" y="' + f1(y - 9) + '" text-anchor="middle">' + fBi(c[1]) + ' kV</text>';
    out += '<text class="bc-ax vb-n" x="' + f1(cx) + '" y="' + (base + 20) + '" text-anchor="middle">' + c[0] + '</text>' +
      '<text class="bc-ax dim" x="' + f1(cx) + '" y="' + (base + 40) + '" text-anchor="middle">' + c[2] + '</text>' +
      '<text class="bc-ax dim" x="' + f1(cx) + '" y="' + (base + 58) + '" text-anchor="middle">' + c[3] + '</text>';
  });
  return out + '</svg>';
}
function vlfOutA(b) {
  var o = vlfOptions(b), kV = ' ' + sy('kV');
  var out = '<div class="bench-read">' + bigRead('Option c): 15 min at 3 U<sub>0</sub>, 0.1 ' + sy('Hz'), fBi(o.c.kv), 'kV r.m.s.', '3 × ' + tidy(o.u0) + ' kV, on a ' + o.name + ' kV cable · 90 cycles of 10 s') +
    '<div class="read-side"><span class="read-l">Option a): 15 min at U</span><span class="read-t">' + fBi(o.a.kv) + ' kV <small>(at 20 Hz to 300 Hz)</small></span>' +
    '<span class="read-l gap">Option b): 24 h at U<sub>0</sub></span><span class="read-t">' + fBi(o.b.kv) + ' kV <small>(from the system)</small></span></div></div>';
  out += '<div class="bench-chart">' + vlfBars(b, o) + '</div>' + chartKey([['key-sel', 'Option c), very low frequency'], ['key-other', 'Options a) and b)'], ['key-dc', 'Direct voltage: the 2014 text only']]);
  out += '<p class="chart-note">One scale of kilovolts, but not one stress: the different voltage waveforms do not necessarily stress the test object equally (IEC 60060-3, clause 1, note 1).</p>';
  out += '<div class="tbl kv wrap"><table><caption>IEC 60502-2:2014, 20.3, the 2014 text, for a ' + o.name + kV + ' cable</caption><tbody>' + kvRows([
    ['The cable (4.1): U<sub>0</sub>/U (U<sub>m</sub>)', o.name + ' kV'],
    ['a) 15 min at U, 20 Hz to 300 Hz', fBi(o.a.kv) + ' kV · ' + fNum(o.a.cycles) + ' cycles at ' + tidy(o.a.f) + ' Hz'],
    ['b) 24 h at U<sub>0</sub>, from the system', fBi(o.b.kv) + ' kV · ' + fNum(o.b.cycles) + ' cycles at ' + b.vn + ' Hz'],
    ['c) 15 min at 3 U<sub>0</sub> r.m.s., 0.1 Hz', fBi(o.c.kv) + ' kV r.m.s. · 90 cycles'],
    ['Direct voltage: 15 min at 4 U<sub>0</sub> (20.3.2)', fBi(o.dc.kv) + ' kV · the 2014 text only']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>The voltages (4.1):</b> U<sub>0</sub> is the voltage between conductor and earth or metal screen, U the voltage between conductors, U<sub>m</sub> the maximum value of the highest system voltage for which the equipment may be used. Tests a) and c) are applied between the conductor and the metal screen or sheath; b) is the normal rated voltage of the system. The cycles are arithmetic.</p>';
  out += '<p class="fine"><b>Direct voltage:</b> the 2014 text allows it as an alternative, and warns that a d.c. test may endanger the insulation and that an a.c. test should be used where possible. <b>Edition 3.1 (Amendment 1:2024):</b> its contents retitle 20.3 “AC voltage test of the insulation” and list no d.c. subclause. The amended wording was not read, so the options here are the 2014 text.</p>';
  return out;
}
function vlfStep(top) {
  var steps = [1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250], s = steps[0];
  steps.forEach(function (v) { if (top / v >= 2) s = v; });
  return s;
}
function vlfWaveChart(b, w) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 262 : 280, L = nar ? 46 : 58, T = nar ? 30 : 24, B = 44, R = nar ? 10 : 18, pw = W - L - R, ph = H - T - B;
  var top = w.peakSine * 1.3, mid = T + ph / 2, span = 2 * w.T, step = vlfStep(top), v, k, j, pts = [], a = w.x * Math.PI / 2;
  function X(t) { return L + t / span * pw; }
  function Y(kv) { return mid - kv / top * ph / 2; }
  var out = '<svg class="bc cp vw' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Two cycles of the test voltage at ' + b.vw + ' Hz: ' + fBi(w.rms) +
    ' kV r.m.s., peak ' + fBi(w.peak) + ' kV. An illustration of the wave shape.">';
  for (v = step; v < top; v += step) {
    out += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(v)) + 'H' + (L + pw) + 'M' + L + ' ' + f1(Y(-v)) + 'H' + (L + pw) + '"/>' +
      '<text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(v) + 4) + '" text-anchor="end">' + tidy(v) + '</text><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(-v) + 4) + '" text-anchor="end">−' + tidy(v) + '</text>';
  }
  out += '<path class="vw-zero" d="M' + L + ' ' + f1(mid) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(mid + 4) + '" text-anchor="end">0</text>';
  for (k = 0; k <= 4; k++) {
    out += '<path class="bc-grid" d="M' + f1(X(k * w.T / 2)) + ' ' + T + 'V' + (T + ph) + '"/><text class="bc-ax" x="' + f1(X(k * w.T / 2)) + '" y="' + (T + ph + 17) + '" text-anchor="' + (k === 4 ? 'end' : k === 0 ? 'start' : 'middle') + '">' + tidy(k * w.T / 2) + '</text>';
  }
  /* the wave over two cycles: four half-cycles, each a rise, a flat top and a fall */
  for (k = 0; k < 4; k++) {
    var th0 = k * Math.PI, sg = k % 2 === 0 ? 1 : -1;
    if (a <= 0) { pts.push([th0, k === 0 ? 0 : -sg], [th0, sg], [th0 + Math.PI, sg]); continue; }
    for (j = 0; j <= 18; j++) pts.push([th0 + a * j / 18, sg * Math.sin(Math.PI / 2 * j / 18)]);
    for (j = 0; j <= 18; j++) pts.push([th0 + Math.PI - a + a * j / 18, sg * Math.cos(Math.PI / 2 * j / 18)]);
  }
  if (a <= 0) pts.push([4 * Math.PI, 0]);
  out += '<path class="vw-pk" d="M' + L + ' ' + f1(Y(w.peak)) + 'H' + (L + pw) + '"/><path class="vw-rms" d="M' + L + ' ' + f1(Y(w.rms)) + 'H' + (L + pw) + '"/>';
  out += '<polyline class="bc-sel vw-line" points="' + pts.map(function (p) { return f1(X(p[0] / (2 * Math.PI) * w.T)) + ',' + f1(Y(p[1] * w.peak)); }).join(' ') + '"/>';
  /* on a narrow canvas the two values stand above the frame: beside their lines the wave would cross them */
  out += nar ? '<text class="bc-ax vw-tr" x="' + L + '" y="' + (T - 8) + '">r.m.s. ' + fBi(w.rms) + ' kV</text><text class="bc-ax vw-tp" x="' + (L + pw) + '" y="' + (T - 8) + '" text-anchor="end">peak ' + fBi(w.peak) + ' kV</text>'
    : '<text class="bc-ax vw-tp" x="' + (L + pw - 6) + '" y="' + f1(Y(w.peak) - 7) + '" text-anchor="end">peak ' + fBi(w.peak) + ' kV</text>' +
      '<text class="bc-ax vw-tr" x="' + (L + pw - 6) + '" y="' + f1(Y(w.rms) + 17) + '" text-anchor="end">r.m.s. ' + fBi(w.rms) + ' kV</text>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Time, s</text>' + (nar ? '' : '<text class="bc-ax dim" x="' + (L + 8) + '" y="' + (T + 16) + '">kV</text>');
  return out + '</svg>';
}
function vlfOutB(b) {
  var w = vlfWave(b), r3 = w.ratio.toFixed(3), kind = w.x >= 1 ? 'a pure sine: √2' : w.x <= 0 ? 'a pure rectangle' : w.inSin ? 'inside the sinusoidal band of 9.3.1' : w.inRect ? 'inside the rectangular band of 9.3.1' : 'between the two bands of 9.3.1';
  var band = fBi(w.lo) + ' kV to ' + fBi(w.hi) + ' kV';
  var out = '<div class="bench-read">' + bigRead('Peak of ' + fBi(w.rms) + ' ' + sy('kV') + ' r.m.s. on this wave', fBi(w.peak), 'kV', 'peak ÷ r.m.s. = ' + r3 + ' · ' + kind) +
    '<div class="read-side"><span class="read-l">One cycle at ' + b.vw + ' ' + sy('Hz') + '</span><span class="read-t">' + tidy(w.T) + ' s</span>' +
    '<span class="read-l gap">In 15 min</span><span class="read-t">' + fNum(w.cycles) + (w.cycles === 1 ? ' cycle' : ' cycles') + '</span></div></div>';
  out += '<div class="bench-chart">' + vlfWaveChart(b, w) + '</div>' + chartKey([['key-sel', 'Test voltage, two cycles'], ['key-dc', 'Peak value'], ['key-fix', 'R.m.s. value, 3 U<sub>0</sub>']]);
  out += '<p class="chart-note">The wave is an illustration, not a figure of the standard: a flat top joined by smooth polarity changes. At 100 % it is a pure sine, at 0 % a pure rectangle.</p>';
  out += '<div class="tbl kv wrap"><table><caption>IEC 60060-3:2006, clause 9, for 3 U<sub>0</sub> = ' + fBi(w.rms) + ' ' + sy('kV') + ' r.m.s.</caption><tbody>' + kvRows([
    ['On a pure sine (9.2.4)', fBi(w.rms) + ' × √2 = ' + fBi(w.peakSine) + ' kV peak'],
    ['On a pure rectangle (9.2.4)', fBi(w.peakRect) + ' kV peak'],
    ['This wave: peak ÷ r.m.s.', r3],
    ['Sinusoidal (9.3.1): √2 within ±15 %', '1.202 to 1.626 · ' + (w.inSin ? 'inside' : 'outside')],
    ['Rectangular (9.3.1): 1.0 ± 5 %', '0.95 to 1.05 · ' + (w.inRect ? 'inside' : 'outside')],
    ['Frequency (9.3.1): 0.01 Hz to 1 Hz', b.vw + ' Hz · ' + (w.named ? 'as 20.3.1 c)' : '20.3.1 c) names 0.1 Hz')],
    ['Measured value (9.3.2): within ±5 %', fBi(w.meas) + ' kV · ' + (w.okMeas ? 'inside ' + band : '<span class="warn">outside ' + band + '</span>')]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>Peak, or r.m.s.?</b> IEC 60060-3 takes the value of a VLF test voltage as its peak, unless the technical committee requires the r.m.s. value (9.2.2). IEC 60502-2 asks for r.m.s., so the peak depends on the wave shape.' +
    (w.inSin && !w.in5 ? ' <b>Outside √2 ± 5 %</b> (1.344 to 1.485): the positive and negative peaks may then differ by no more than 2 % (9.3.1).' : '') + '</p>';
  return out;
}
function vlfTick(e) { return e >= 3 ? tidy(Math.pow(10, e - 3)) + ' kA' : e >= 0 ? tidy(Math.pow(10, e)) + ' A' : e >= -3 ? tidy(Math.pow(10, e + 3)) + ' mA' : tidy(Math.pow(10, e + 6)) + ' µA'; }
function vlfChart(b, o, c) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 310 : 340, L = nar ? 58 : 70, T = 16, B = 44, R = nar ? 12 : 22, pw = W - L - R, ph = H - T - B;
  var la = -2, lb = 3, f = parseFloat(b.vw), e, lg = function (x) { return Math.log(x) / Math.LN10; };
  var ya = Math.floor(lg(c.I(0.01, Math.min(o.a.kv, o.c.kv))) + 1e-9), yb = Math.ceil(lg(c.I(1000, Math.max(o.a.kv, o.c.kv))) - 1e-9);
  function X(fr) { return L + (lg(fr) - la) / (lb - la) * pw; }
  function Y(i) { return T + (yb - lg(i)) / (yb - ya) * ph; }
  function line(kv, cls) { return '<path class="' + cls + '" d="M' + f1(X(0.01)) + ' ' + f1(Y(c.I(0.01, kv))) + 'L' + f1(X(1000)) + ' ' + f1(Y(c.I(1000, kv))) + '"/>'; }
  var out = '<svg class="bc cp vl' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Charging current against frequency on logarithmic axes, for the voltage of option a) and for 3 U0. Option c) at ' + b.vw +
    ' Hz draws ' + vlfAmp(c.ic) + '; option a) at ' + tidy(o.a.f) + ' Hz draws ' + vlfAmp(c.ia) + '.">';
  out += '<rect class="vl-vlf" x="' + f1(X(0.01)) + '" y="' + T + '" width="' + f1(X(1) - X(0.01)) + '" height="' + ph + '"/><rect class="vl-ac" x="' + f1(X(20)) + '" y="' + T + '" width="' + f1(X(300) - X(20)) + '" height="' + ph + '"/>';
  for (e = ya; e <= yb; e++) out += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(Math.pow(10, e))) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 8) + '" y="' + f1(Y(Math.pow(10, e)) + 4) + '" text-anchor="end">' + vlfTick(e) + '</text>';
  for (e = la; e <= lb; e++) out += '<path class="bc-grid" d="M' + f1(X(Math.pow(10, e))) + ' ' + T + 'V' + (T + ph) + '"/><text class="bc-ax" x="' + f1(X(Math.pow(10, e))) + '" y="' + (T + ph + 17) + '" text-anchor="' + (e === lb ? 'end' : e === la ? 'start' : 'middle') + '">' + (e < 0 ? Math.pow(10, e).toFixed(-e) : String(Math.pow(10, e))) + '</text>';
  out += line(o.a.kv, 'bc-other') + line(o.c.kv, 'bc-sel');
  var xa = X(o.a.f), ya2 = Y(c.ia), xc = X(f), yc = Y(c.ic);
  out += '<circle class="vl-pa" cx="' + f1(xa) + '" cy="' + f1(ya2) + '" r="6"/><circle class="bc-dot" cx="' + f1(xc) + '" cy="' + f1(yc) + '" r="6"/>';
  out += '<text class="vl-t" x="' + f1(xa - 12) + '" y="' + f1(ya2 - 20) + '" text-anchor="end">a) ' + vlfAmp(c.ia) + '</text><text class="vl-t on" x="' + f1(xc + 13) + '" y="' + f1(yc + 21) + '">c) ' + vlfAmp(c.ic) + '</text>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Frequency, Hz (log scale)</text>';
  return out + '</svg>';
}
function vlfOutC(b) {
  var o = vlfOptions(b), c = vlfCap(b), ic = vlfCur(c.ic), kV = ' ' + sy('kV'), Hz = ' ' + sy('Hz');
  var out = '<div class="bench-read">' + bigRead('Option c): charging current at ' + fBi(o.c.kv) + kV + ', ' + b.vw + Hz, ic[0], ic[1], 'on ' + fBi(c.uF) + ' µF · ' + vlfPow(c.sc) + ' from the test source') +
    '<div class="read-side"><span class="read-l">Option a): ' + fBi(o.a.kv) + kV + ', ' + tidy(o.a.f) + Hz + '</span><span class="read-t">' + vlfAmp(c.ia) + ' <small>(' + vlfPow(c.sa) + ')</small></span>' +
    '<span class="read-l gap">Option a) against option c)</span><span class="read-t">' + vlfTimes(c.ir) + ' times the current</span></div></div>';
  out += '<div class="bench-chart">' + vlfChart(b, o, c) + '</div>' + chartKey([['key-sel', 'At 3 U<sub>0</sub>, the voltage of option c)'], ['key-other', 'At U, the voltage of option a)'], ['key-band', '0.01 Hz to 1 Hz (IEC 60060-3, 9.3.1)'], ['key-test', '20 Hz to 300 Hz (option a)']]);
  out += '<div class="tbl kv wrap"><table><caption>The cable as a capacitor: physics with an assumed capacitance, not text of a standard</caption><tbody>' + kvRows([
    ['Capacitance of one core against its screen <small>(assumed)</small>', num(b.vk, 2) + ' µF/km × ' + tidy(b.vl) + ' km = ' + fBi(c.uF) + ' µF'],
    ['a) ' + fBi(o.a.kv) + ' kV at ' + tidy(o.a.f) + ' Hz', vlfAmp(c.ia) + ' · ' + vlfPow(c.sa)],
    ['b) ' + fBi(o.b.kv) + ' kV at ' + b.vn + ' Hz, from the system', vlfAmp(c.ib)],
    ['c) ' + fBi(o.c.kv) + ' kV at ' + b.vw + ' Hz', vlfAmp(c.ic) + ' · ' + vlfPow(c.sc)],
    ['The same ' + fBi(o.c.kv) + ' kV at ' + tidy(o.a.f) + ' Hz <small>(not an option of the standard)</small>', vlfAmp(c.ix) + ' · ' + vlfPow(c.sx)],
    [tidy(o.a.f) + ' Hz against ' + b.vw + ' Hz, at equal voltage', vlfTimes(c.fr) + ' times the current']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>Slow does not mean equal:</b> the different voltage waveforms do not necessarily stress the test object equally (IEC 60060-3, clause 1, note 1). Each current is I = 2π f C U for a sinusoidal voltage, and the power is U × I from the source: the current follows the frequency. The wave shape of part 2 is not used here.</p>';
  return out;
}
function bVlf(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults();
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-vlf">' + toolHead(data, b, ctx, 'IEC 60502-2', page) +
    part(1, 'The three a.c. tests after installation', 'IEC 60502-2:2014, 20.3.1, the 2014 text',
      '<div><span class="ctl-l">Cable, U<sub>0</sub>/U in ' + sy('kV') + ' (4.1)</span>' + benchPick(s, 'vc', [['3.6', '3.6/6'], ['6', '6/10'], ['8.7', '8.7/15'], ['12', '12/20'], ['18', '18/30']], 'n5 txt') + '</div>' +
      benchSlider(s, 'vf', 'Frequency of the test voltage, option a)') +
      '<div><span class="ctl-l">System frequency, option b)</span>' + benchPick(s, 'vn', [['50', '50 Hz'], ['60', '60 Hz']], 'n2 txt') + '</div>', 'vlf-out-a', vlfOutA(s)) +
    part(2, 'Peak, or r.m.s.?', 'IEC 60060-3:2006, clause 9; the wave is an illustration',
      '<div><span class="ctl-l">Frequency of the VLF voltage, ' + sy('Hz') + '</span>' + benchPick(s, 'vw', BENCH_PICK.vw.map(function (v) { return [v, v]; }), 'n5 txt') + '</div>' +
      benchSlider(s, 'vs', 'Polarity changes, share of the cycle') + benchSlider(s, 'vm', 'Measured value, of the specified value'), 'vlf-out-b', vlfOutB(s)) +
    part(3, 'Why so slow: the cable is a capacitor', 'physics with an assumed capacitance',
      benchSlider(s, 'vk', 'Capacitance of one core, each kilometre') + benchSlider(s, 'vl', 'Length of the cable') + benchReset('vlf'), 'vlf-out-c', vlfOutC(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.vlf = [['vlf-out-a', vlfOutA], ['vlf-out-b', vlfOutB], ['vlf-out-c', vlfOutC]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.vlf = {
  eyebrow: 'IEC 60502-2:2014 · 20.3, the 2014 text · IEC 60060-3:2006 · clause 9',
  title: 'The VLF cable test: 3 U0 at 0.1 Hz',
  text: 'Pick the cable and see the three a.c. tests after installation side by side. Then shape the very low frequency wave and read its peak for the same r.m.s. value, and see what the cable draws from the test source at 0.1 Hz and at power frequency.',
  notes: [
    'IEC 60502-2:2014, 3.2.4 and 20.1: the electrical tests after installation are made to demonstrate the integrity of the cable and its accessories as installed. A d.c. test of the oversheath (20.2) is recommended and, if required, a test on the insulation (20.3).',
    '20.3.1, the 2014 text (edition 3.0): by agreement between the purchaser and the contractor, an a.c. voltage test in accordance with IEC 60060-3 and with one of three items: a) 15 min with the phase-to-phase voltage U, at 20 Hz to 300 Hz, between the conductor and the metal screen or sheath; b) 24 h with the normal rated voltage U0 of the system; c) 15 min with the r.m.s. rated voltage value of 3 U0 at 0.1 Hz, between the conductor and the metal screen or sheath. Note 1: tan δ and/or partial discharge may be monitored during the test. Note 2: for installations which have been in use, lower voltages and/or shorter durations may be used, with values negotiated in view of the age, the environment, the history of breakdowns and the purpose of the test.',
    '20.3.2, the 2014 text: as an alternative to the a.c. test, a d.c. test voltage equal to 4 U0 may be applied for 15 min; a d.c. test may endanger the insulation system under test, and where possible an a.c. test should be used. In edition 3.1 (Amendment 1:2024) the contents retitle 20.3 “AC voltage test of the insulation” and no longer list a d.c. subclause. The amended wording of 20.3 was not read, so this bench quotes the 2014 text and does not say whether any value changed.',
    'IEC 60060-3:2006, clause 9: a VLF voltage is an alternating voltage of very low frequency with a wave shape between rectangular and sinusoidal (9.2.1), at 0.01 Hz to 1 Hz (9.3.1). The value of the test voltage is its peak value, unless the relevant technical committee requires the r.m.s. value (9.2.2); IEC 60502-2 asks for r.m.s. Sinusoidal: peak ÷ r.m.s. = √2 within ±15 %, and if it is not within √2 ± 5 % the positive and negative peaks may differ by no more than 2 %. Rectangular: peak ÷ r.m.s. = 1.0 ± 5 %, with the polarity changes controlled so that no transient overvoltages occur.',
    'Also in clause 9: the measured test voltage stays within ±5 % of the specified value unless the technical committee specifies otherwise (9.3.2); the peak value is measured with an overall uncertainty of 5 % (9.4.2), with the converting device connected directly to the terminals of the test object (9.4.5); the test procedure is specified by the relevant technical committee (9.6).',
    'Illustrations and arithmetic, not text of a standard: the wave of part 2 (a flat top joined by smooth, sine-shaped polarity changes); the capacitance of part 3 (the episode assumes 0.25 µF/km × 5 km = 1.25 µF) and the charging current of a sinusoidal voltage, I = 2π f C U. The start values are the episode\'s example, a 12/20 (24) kV cable: 3 × 12 = 36 kV r.m.s., a 50.9 kV peak on a pure sine; 15 min at 0.1 Hz is 90 cycles of 10 s; 7.85 A and 157 kVA for 20 kV at 50 Hz, 28.3 mA and 1.02 kVA for 36 kV at 0.1 Hz (28 mA and 1.0 kVA in the episode).',
    'Not here, because it was not read or is not in these texts: the wording of 20.3 as amended in 2024; the test levels and times of IEEE Std 400.2-2024; why 3 U0 and why 15 min; any equivalence between 0.1 Hz and power frequency; criteria for tan δ or partial discharge at very low frequency. The bench compares numbers, not stress.'
  ]
};

/* ---------- the bench for episode 30: the edge of Zone 1 of a distance relay ----------
   Read on 21 December 2026 (the fact-check table of the project doc day-30-zone1-edge.md):
   IEC 60050-448 (IEV, on Electropedia): 448-14-01 distance protection; 448-14-02 zones of non-unit protection, with its note (the shortest
   zone usually corresponds to an impedance slightly smaller than that of the protected section and is normally instantaneous; zones with
   a longer reach are normally time-delayed to obtain selectivity); 448-14-05 underreach, 448-14-07 overreach (the shortest zone setting
   shorter, or longer, than the protected section); 448-14-06 erroneous underreaching, 448-14-08 erroneous overreaching (the reach, due
   to measurement errors, shorter or longer than the zone setting); 448-14-14 source impedance ratio.
   IEC 60255-121:2014: the official sample only: scope, definitions 3.1 to 3.8 (3.8: SIR), 4.1, and the titles of every clause, figure and
   table. Its test clauses 5, 6 and 7 and its annexes were NOT read. So this bench shows no test point, ramp, step, tolerance or SIR value
   of the standard, and its accuracy is a number the visitor assumes.
   Not from a standard, and said so on the page: every start value, the secondary ohms (primary ohms × CT ratio ÷ VT ratio), R and X of
   the reach point, the band for the assumed accuracy, U = I × Z for a three-phase fault, and E ÷ (1 + SIR) for a fault without
   resistance at the end of the zone with both impedances at the same angle. */

/* round values for three sliders; none of these lists is taken from a standard */
var ZONE_CT = [50, 100, 150, 200, 250, 300, 400, 500, 600, 750, 800, 1000, 1200, 1250, 1500, 1600, 2000, 2500, 3000, 4000];
var ZONE_VT = [11, 13.8, 22, 33, 66, 110, 115, 132, 220, 230, 275, 380, 400, 500];
var ZONE_SIR = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30, 50, 100];
BENCH_NUM.zl = [1, 200, 0.1, 20]; BENCH_NUM.za = [30, 89, 1, 80];
BENCH_NUM.zc = [0, ZONE_CT.length - 1, 1, ZONE_CT.indexOf(600)]; BENCH_PICK.zs = ['1', '5']; BENCH_START.zs = '1';
BENCH_NUM.zv = [0, ZONE_VT.length - 1, 1, ZONE_VT.indexOf(132)]; BENCH_PICK.zw = ['100', '110']; BENCH_START.zw = '110';
BENCH_NUM.zr = [50, 130, 1, 80]; BENCH_NUM.ze = [0.5, 15, 0.5, 5]; BENCH_NUM.zf = [40, 140, 1, 79];
BENCH_PICK.zm = ['i', 'u']; BENCH_START.zm = 'i'; BENCH_NUM.zi = [0.2, 10, 0.1, 2]; BENCH_NUM.zu = [1, 60, 0.5, 16]; BENCH_NUM.zx = [85, 115, 0.1, 101.5];
BENCH_NUM.zk = [0, ZONE_SIR.length - 1, 1, ZONE_SIR.indexOf(5)];
TOOL_KEYS.zone = ['zl', 'za', 'zc', 'zs', 'zv', 'zw', 'zr', 'ze', 'zf', 'zm', 'zi', 'zu', 'zx', 'zk'];
BENCH_REDRAW.zm = 1;
function zoneAt(list, i) { return list[Math.max(0, Math.min(list.length - 1, Math.round(i)))]; }
/* secondary ohms with two decimals (8.00), and with more where the line itself is below 1 Ω at the relay, so that three figures always show;
   primary ohms always with two; a percentage with at most one decimal (76, 101.5); volts with two (15.20); amperes with three (2.105) */
var ZONE_DEC = 2;
function zoneO(z) { var k = Math.pow(10, ZONE_DEC); return (Math.round(z * k + 1e-7) / k).toFixed(ZONE_DEC); }
function zoneO2(z) { return (Math.round(z * 100 + 1e-7) / 100).toFixed(2); }
function zoneP(p) { return String(parseFloat((Math.round(p * 10 + (p < 0 ? -1e-7 : 1e-7)) / 10).toFixed(1))); }
function zoneP1(p) { return (Math.round(Math.abs(p) * 10 + 1e-7) / 10).toFixed(1); }
function zoneV(v) { return (Math.round(v * 100 + 1e-7) / 100).toFixed(2); }
function zoneI(a) { return (Math.round(a * 1000 + 1e-7) / 1000).toFixed(3); }
function zoneSigned(p) { return (p < -1e-9 ? '−' : p > 1e-9 ? '+' : '') + zoneP1(p); }
function zoneCalc(b) {
  var r6 = function (x) { return Math.round(x * 1e6) / 1e6; };
  var zp = +b.zl, ang = +b.za, rad = ang * Math.PI / 180, ctp = zoneAt(ZONE_CT, b.zc), cts = +b.zs, vtp = zoneAt(ZONE_VT, b.zv), vts = +b.zw;
  var ctr = ctp / cts, vtr = vtp * 1000 / vts, zs = r6(zp * ctr / vtr), reach = +b.zr, zset = r6(zs * reach / 100);
  ZONE_DEC = zs >= 1 ? 2 : zs >= 0.1 ? 3 : zs >= 0.01 ? 4 : 5;
  var acc = +b.ze, zlo = r6(zset * (1 - acc / 100)), zhi = r6(zset * (1 + acc / 100)), plo = r6(reach * (1 - acc / 100)), phi = r6(reach * (1 + acc / 100));
  var f = +b.zf, E = vts / Math.sqrt(3), cur = +b.zi, volt = +b.zu, byU = b.zm === 'u', xf = +b.zx, err = r6(xf - 100), sir = zoneAt(ZONE_SIR, b.zk);
  return {
    zp: zp, ang: ang, ctp: ctp, cts: cts, vtp: vtp, vts: vts, ctr: ctr, vtr: vtr, zs: zs, reach: reach, zset: zset, zsetP: r6(zp * reach / 100),
    R: zset * Math.cos(rad), X: zset * Math.sin(rad), kind: reach < 100 ? 'under' : reach > 100 ? 'over' : 'equal',
    acc: acc, zlo: zlo, zhi: zhi, plo: plo, phi: phi, f: f, zf: r6(zs * f / 100), where: f < plo - 1e-9 ? 'in' : f > phi + 1e-9 ? 'out' : 'band', paper: f < reach ? 'in' : f > reach ? 'out' : 'edge',
    E: E, byU: byU, cur: cur, volt: volt, uLo: cur * zlo, uSet: cur * zset, uHi: cur * zhi, iLo: volt / zlo, iSet: volt / zset, iHi: volt / zhi,
    over: byU ? volt > E + 1e-9 : cur * zhi > E + 1e-9, xf: xf, zfound: r6(zset * xf / 100), err: err, inAcc: Math.abs(err) <= acc + 1e-9, dir: err > 1e-9 ? 'long' : err < -1e-9 ? 'short' : 'on',
    sir: sir, uRel: E / (1 + sir), pRel: 100 / (1 + sir), zSrc: r6(sir * zset)
  };
}
BENCH_SHOW.zl = function (b) { return num(b.zl, 1) + ' Ω'; }; BENCH_SHOW.za = function (b) { return tidy(b.za) + '°'; };
BENCH_SHOW.zc = function (b) { return zoneAt(ZONE_CT, b.zc) + ' A'; }; BENCH_SHOW.zv = function (b) { return zoneAt(ZONE_VT, b.zv) + ' kV'; };
BENCH_SHOW.zr = function (b) { return tidy(b.zr) + ' %'; }; BENCH_SHOW.ze = function (b) { return '±' + tidy(b.ze) + ' %'; }; BENCH_SHOW.zf = function (b) { return tidy(b.zf) + ' %'; };
BENCH_SHOW.zi = function (b) { return num(b.zi, 1) + ' A'; }; BENCH_SHOW.zu = function (b) { return num(b.zu, 1) + ' V'; };
BENCH_SHOW.zx = function (b) { return zoneP(+b.zx) + ' % · ' + zoneO(zoneCalc(b).zfound) + ' Ω'; };
BENCH_SHOW.zk = function (b) { return String(zoneAt(ZONE_SIR, b.zk)); };
function zoneWarn(t) { return '<span class="warn">' + t + '</span>'; }
/* the smallest step of the series 1, 2, 5 that gives no more than `most` steps over the range, and the lettering of a tick for that step */
function zoneStep(range, most) { var e = Math.pow(10, Math.floor(Math.log(range / most) / Math.LN10 + 1e-9)), m = range / most / e; return (m <= 1 + 1e-9 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; }
function zoneTick(t, step) { var d = step >= 1 ? 0 : Math.ceil(-Math.log(step) / Math.LN10 - 1e-9); return String(parseFloat(t.toFixed(d))); }

/* part 1: the impedance plane with the line and the reach of Zone 1 on it. The shape of the zone is the relay's own and is not drawn. */
function zonePlane(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 300 : 320, L = nar ? 42 : 52, R = 14, T = 16, Bm = 40, pw = W - L - R, ph = H - T - Bm;
  var rad = C.ang * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad), zmax = Math.max(C.zs, C.zset), cw = nar ? 7.6 : 8.5;
  var la = 'line end · ' + zoneO(C.zs) + ' Ω', lb = 'Zone 1 · ' + zoneO(C.zset) + ' Ω', lw = Math.max(la.length, lb.length) * cw + 14;
  var s = Math.min((pw - lw) / (zmax * cos), ph / (zmax * sin * 1.1)), ox = L, oy = T + ph;
  function X(r) { return ox + r * s; }
  function Y(x) { return oy - x * s; }
  var out = '<svg class="bc cp zn' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The impedance plane, resistance across and reactance up, in secondary ohms. The line runs from the origin at ' + tidy(C.ang) +
    ' degrees to ' + zoneO(C.zs) + ' ohms. The reach of Zone 1 is the point at ' + zoneO(C.zset) + ' ohms on it.">';
  var step = zoneStep(ph / s, nar ? 5 : 6), t, n, longest = 1;
  /* long tick figures (0.0015, 15000) need a wider margin on the left: the plane is then laid out once more */
  for (n = 0; n * step * s <= ph + 0.5; n++) longest = Math.max(longest, zoneTick(n * step, step).length);
  if (longest * (nar ? 7.3 : 8.5) + 11 > L) {
    L = Math.ceil(longest * (nar ? 7.3 : 8.5) + 11); pw = W - L - R; ox = L;
    s = Math.min((pw - lw) / (zmax * cos), ph / (zmax * sin * 1.1)); step = zoneStep(ph / s, nar ? 5 : 6);
  }
  for (n = 0; n * step * s <= ph + 0.5; n++) {
    t = n * step;
    out += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(t)) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 7) + '" y="' + f1(Y(t) + 4) + '" text-anchor="end">' + zoneTick(t, step) + '</text>';
  }
  for (n = 1; n * step * s <= pw + 0.5; n++) out += '<path class="bc-grid minor" d="M' + f1(X(n * step)) + ' ' + T + 'V' + oy + '"/><text class="bc-ax" x="' + f1(X(n * step)) + '" y="' + (oy + 17) + '" text-anchor="middle">' + zoneTick(n * step, step) + '</text>';
  out += '<path class="bc-frame" d="M' + L + ' ' + T + 'V' + oy + 'H' + (L + pw) + '"/>';
  var ex = X(C.zs * cos), ey = Y(C.zs * sin), zx = X(C.zset * cos), zy = Y(C.zset * sin), arc = 30;
  out += '<path class="zn-arc" d="M' + (ox + arc) + ' ' + oy + 'A' + arc + ' ' + arc + ' 0 0 0 ' + f1(ox + arc * cos) + ' ' + f1(oy - arc * sin) + '"/><text class="bc-ax dim" x="' + f1(ox + (arc + 8) * Math.cos(rad / 2)) + '" y="' + f1(oy - (arc + 8) * Math.sin(rad / 2) + 4) + '">' + tidy(C.ang) + '°</text>';
  out += '<path class="zn-line" d="M' + ox + ' ' + oy + 'L' + f1(ex) + ' ' + f1(ey) + '"/>';
  if (C.zset > C.zs) out += '<path class="zn-ext" d="M' + f1(ex) + ' ' + f1(ey) + 'L' + f1(zx) + ' ' + f1(zy) + '"/>';
  out += '<circle class="zn-end" cx="' + f1(ex) + '" cy="' + f1(ey) + '" r="4.5"/><circle class="bc-dot" cx="' + f1(zx) + '" cy="' + f1(zy) + '" r="6.5"/>';
  /* the two labels stand to the right of their points; where the points are close, the labels are moved apart */
  var ya = ey + 4, yb = zy + 4, gap = 17 - Math.abs(ya - yb);
  if (gap > 0) { if (ya <= yb) { ya -= gap / 2; yb += gap / 2; } else { ya += gap / 2; yb -= gap / 2; } }
  out += '<text class="zn-t dim" x="' + f1(ex + 11) + '" y="' + f1(ya) + '">' + la + '</text><text class="zn-t on" x="' + f1(zx + 11) + '" y="' + f1(yb) + '">' + lb + '</text>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">R across, X up, in Ω secondary</text>';
  return out + '</svg>';
}
function zoneOutA(b) {
  var C = zoneCalc(b), words = C.kind === 'under' ? ['underreach', 'shorter than the protected section (448-14-05)'] : C.kind === 'over' ? ['overreach', 'longer than the protected section (448-14-07)'] : ['the whole section', 'neither shorter nor longer than the protected section'];
  var out = '<div class="bench-read">' + bigRead('Zone 1 in secondary ohms', zoneO(C.zset), 'Ω', tidy(C.reach) + ' % of a line of ' + zoneO(C.zs) + ' Ω secondary · ' + zoneO2(C.zsetP) + ' Ω primary') +
    '<div class="read-side"><span class="read-l">The line at the relay</span><span class="read-t">' + zoneO(C.zs) + ' Ω <small>' + num(C.zp, 1) + ' Ω × ' + tidy(C.ctr) + ' ÷ ' + tidy(C.vtr) + '</small></span>' +
    '<span class="read-l gap">The setting, in the words of the ' + sy('IEV') + '</span><span class="read-t">' + words[0] + ' <small>' + words[1] + '</small></span></div></div>';
  out += '<div class="bench-chart">' + zonePlane(C) + '</div>' + chartKey([['key-other', 'The line'], ['key-ring', 'The reach of Zone 1']]);
  out += '<p class="chart-note">A sketch of the impedance plane with the line and one point on it. The shape of the zone is the relay\'s own and is not drawn.</p>';
  out += '<div class="tbl kv wrap"><table><caption>Arithmetic on the values set here</caption><tbody>' + kvRows([
    ['CT ratio: ' + C.ctp + ' A ÷ ' + C.cts + ' A', tidy(C.ctr)],
    ['VT ratio: ' + C.vtp + ' kV ÷ ' + C.vts + ' V', tidy(C.vtr)],
    ['Line: ' + num(C.zp, 1) + ' Ω × ' + tidy(C.ctr) + ' ÷ ' + tidy(C.vtr), zoneO(C.zs) + ' Ω'],
    ['Zone 1: ' + tidy(C.reach) + ' % of it', zoneO(C.zset) + ' Ω'],
    ['Its point on the plane at ' + tidy(C.ang) + '°: R, then X', C.R.toFixed(ZONE_DEC + 1) + ' Ω<br>' + C.X.toFixed(ZONE_DEC + 1) + ' Ω']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the vocabulary:</b> zones are the reaches of the measuring elements. The shortest usually corresponds to an impedance slightly smaller than that of the protected section and is normally instantaneous (IEV 448-14-02, note). ' +
    'A setting shorter than the protected section is an underreach setting, a longer one an overreach setting (448-14-05, -07). <b>Arithmetic:</b> the ratios, the secondary ohms and the point on the plane. The reach is yours to set: the 80 % of the start is assumed, not a value of a standard.</p>';
  return out;
}

/* a strip on a linear axis: a band, the setting inside it and one point; used along the line (part 2) and around the setting (part 3) */
function zoneStrip(o) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = 156, x0 = nar ? 14 : 24, pw = W - 2 * x0, cw = nar ? 7.7 : 8.6;
  function X(v) { return x0 + (v - o.lo) / (o.hi - o.lo) * pw; }
  var xa = X(o.band[0]), xb = X(o.band[1]), xs = X(o.set), xp = X(o.point), step = zoneStep(o.hi - o.lo, nar ? 5 : 7), t, n;
  var out = '<svg class="bc cp zn' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + o.aria + '">';
  for (n = Math.ceil(o.lo / step - 1e-9); n * step <= o.hi + 1e-9; n++) {
    t = n * step;
    out += '<path class="bc-grid" d="M' + f1(X(t)) + ' 66V112"/><text class="bc-ax" x="' + f1(X(t)) + '" y="130" text-anchor="' + (X(t) < x0 + 16 ? 'start' : X(t) > x0 + pw - 16 ? 'end' : 'middle') + '">' + (o.tick ? o.tick(t) : tidy(t) + ' %') + '</text>';
  }
  out += '<path class="bc-frame" d="M' + x0 + ' 112H' + (x0 + pw) + '"/>';
  if (o.line != null) {
    out += '<path class="zn-line" d="M' + x0 + ' 112H' + f1(X(Math.min(o.line, o.hi))) + '"/>';
    if (o.line < o.hi) out += '<path class="zn-ext" d="M' + f1(X(o.line)) + ' 112H' + (x0 + pw) + '"/><path class="zn-tick" d="M' + f1(X(o.line)) + ' 104V120"/>';
  }
  out += '<rect class="oh-band" x="' + f1(xa) + '" y="70" width="' + f1(Math.max(xb - xa, 2)) + '" height="36"/><path class="oh-edge" d="M' + f1(xa) + ' 64V110M' + f1(xb) + ' 64V110"/>';
  var outA = xa - 6 - o.labels.band[0].length * cw >= x0, outB = xb + 6 + o.labels.band[1].length * cw <= x0 + pw;
  out += '<text class="oh-t" x="' + f1(outA ? xa - 6 : xa + 6) + '" y="58" text-anchor="' + (outA ? 'end' : 'start') + '">' + o.labels.band[0] + '</text>' +
    '<text class="oh-t" x="' + f1(outB ? xb + 6 : xb - 6) + '" y="58" text-anchor="' + (outB ? 'start' : 'end') + '">' + o.labels.band[1] + '</text>';
  function anchor(x, len) { var half = len * cw / 2; return x - half < x0 ? ['start', x0] : x + half > x0 + pw ? ['end', x0 + pw] : ['middle', x]; }
  var as = anchor(xs, o.labels.set.length), ap = anchor(xp, o.labels.point.length);
  out += '<path class="zn-set" d="M' + f1(xs) + ' 42V110"/><text class="oh-t on" x="' + f1(as[1]) + '" y="36" text-anchor="' + as[0] + '">' + o.labels.set + '</text>';
  out += '<path class="' + (o.bad ? 'oh-mark out' : 'zn-pt') + '" d="M' + f1(xp) + ' 66V112"/><circle class="' + (o.bad ? 'oh-dot-out' : 'zn-dot') + '" cx="' + f1(xp) + '" cy="88" r="6.5"/>';
  out += '<text class="oh-t' + (o.bad ? ' bad' : '') + '" x="' + f1(ap[1]) + '" y="16" text-anchor="' + ap[0] + '">' + o.labels.point + '</text>';
  out += '<text class="bc-ax dim" x="' + f1(W / 2) + '" y="' + (H - 4) + '" text-anchor="middle">' + o.axis + '</text>';
  return out + '</svg>';
}
function zoneOutB(b) {
  var C = zoneCalc(b), f = tidy(C.f) + ' %', acc = '±' + tidy(C.acc) + ' %';
  var verdict = C.where === 'band' ? 'inside the band: it may fall in Zone 1, or not' : C.where === 'in' ? 'inside Zone 1 even at the shortest reach' : 'outside Zone 1 even at the longest reach';
  var paper = C.paper === 'in' ? 'inside Zone 1' : C.paper === 'out' ? 'outside Zone 1' : 'on the edge itself';
  var range = zoneO(C.zlo) + ' to ' + zoneO(C.zhi);
  /* a range is a long figure: it is set smaller on the narrowest phones, and from 13 characters on everywhere, so that it stays on one line */
  var out = '<div class="bench-read">' + bigRead('The edge, with ' + acc + ' assumed', range, 'Ω', zoneP(C.plo) + ' % to ' + zoneP(C.phi) + ' % of the line · ' + zoneO(C.zhi - C.zlo) + ' Ω wide').replace('class="read-v"', 'class="read-v zn-range' + (range.length > 12 ? ' zn-long' : '') + '"') +
    '<div class="read-side"><span class="read-l">A fault at ' + f + ' of the line</span><span class="read-t">' + zoneO(C.zf) + ' Ω <small>' + verdict + '</small></span>' +
    '<span class="read-l gap">On paper, with the edge as a line</span><span class="read-t">' + paper + ' <small>the setting is ' + tidy(C.reach) + ' %</small></span></div></div>';
  var lo = Math.min(C.reach - 20, C.plo - 4, C.f - 4), hi = Math.max(C.reach + 20, C.phi + 4, C.f + 4);
  out += '<div class="bench-chart">' + zoneStrip({ lo: lo, hi: hi, band: [C.plo, C.phi], set: C.reach, point: C.f, line: 100, axis: 'Position along the line (100 % is its far end)',
    labels: { band: [zoneP(C.plo) + ' %', zoneP(C.phi) + ' %'], set: 'set: ' + tidy(C.reach) + ' %', point: 'fault: ' + f },
    aria: 'Along the line: Zone 1 is set to ' + tidy(C.reach) + ' per cent; with the assumed accuracy its edge lies between ' + zoneP(C.plo) + ' and ' + zoneP(C.phi) + ' per cent. The fault is at ' + tidy(C.f) + ' per cent.' }) + '</div>' +
    chartKey([['key-band', 'The edge, for the assumed accuracy'], ['key-sel', 'The setting'], ['key-other', 'The line'], ['key-fix', 'The fault']]);
  out += '<div class="tbl kv wrap"><table><caption>The band: arithmetic on an assumed accuracy</caption><tbody>' + kvRows([
    ['The setting: ' + tidy(C.reach) + ' % of the line', zoneO(C.zset) + ' Ω'],
    ['Shortest reach, − ' + tidy(C.acc) + ' %: ' + zoneP(C.plo) + ' % of the line', zoneO(C.zlo) + ' Ω'],
    ['Longest reach, + ' + tidy(C.acc) + ' %: ' + zoneP(C.phi) + ' % of the line', zoneO(C.zhi) + ' Ω'],
    ['Fault at ' + f + ': ' + (C.where === 'band' ? 'inside the band' : C.where === 'in' ? 'short of the band' : 'beyond the band'), zoneO(C.zf) + ' Ω']
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the vocabulary:</b> with measurement errors the reach can be shorter than the zone setting (erroneous underreaching, IEV 448-14-06) or longer (erroneous overreaching, 448-14-08). So the reach that is set is a number, and the reach obtained has to be measured. ' +
    '<b>Assumed:</b> the ' + acc + '. It is not a value of IEC 60255-121, whose accuracy clauses were not read: put in the figure that belongs to your relay. ' +
    '<b>An illustration:</b> the fault is a point on the line itself, without fault resistance, and the band is the setting plus and minus the assumed accuracy.</p>';
  return out;
}
function zoneOutC(b) {
  var C = zoneCalc(b), acc = '±' + tidy(C.acc) + ' %', eV = zoneV(C.E) + ' V', err = zoneSigned(C.err) + ' %';
  var found = C.inAcc ? 'inside the assumed ' + acc : zoneWarn('outside the assumed ' + acc);
  var dir = C.dir === 'long' ? ['Longer than the setting: erroneous overreaching', '<span class="zn-nb">IEV 448-14-08</span>'] : C.dir === 'short' ? ['Shorter than the setting: erroneous underreaching', '<span class="zn-nb">IEV 448-14-06</span>'] : ['On the setting itself: neither of the two terms', '–'];
  var head = C.byU ? bigRead('Current at the setting', zoneI(C.iSet), 'A', num(C.volt, 1) + ' V ÷ ' + zoneO(C.zset) + ' Ω in each phase · an illustration')
    : bigRead('Voltage in each phase at the setting', zoneV(C.uSet), 'V', num(C.cur, 1) + ' A × ' + zoneO(C.zset) + ' Ω · an illustration');
  var across = C.byU ? zoneI(C.iLo) + ' A to ' + zoneI(C.iHi) + ' A' : zoneV(C.uLo) + ' V to ' + zoneV(C.uHi) + ' V';
  var out = '<div class="bench-read">' + head + '<div class="read-side"><span class="read-l">Across the band</span><span class="read-t">' + (C.over ? zoneWarn(across) : across) + (C.over ? ' <small>' + zoneWarn((C.byU ? num(C.volt, 1) + ' V is ' : '') + 'above the ' + eV + ' of the VT secondary') + '</small>' : '') + '</span>' +
    '<span class="read-l gap">Edge found by the test</span><span class="read-t">' + zoneO(C.zfound) + ' Ω <small>' + err + ' of the setting · ' + found + '</small></span></div></div>';
  var w = Math.max(C.acc * 1.6, Math.abs(C.err) * 1.25, 2);
  out += '<div class="bench-chart">' + zoneStrip({ lo: 100 - w, hi: 100 + w, band: [100 - C.acc, 100 + C.acc], set: 100, point: C.xf, bad: !C.inAcc, axis: 'Impedance, as a share of the setting',
    labels: { band: [zoneO(C.zlo) + ' Ω', zoneO(C.zhi) + ' Ω'], set: 'set: ' + zoneO(C.zset) + ' Ω', point: 'found: ' + zoneO(C.zfound) + ' Ω' },
    aria: 'Around the setting of ' + zoneO(C.zset) + ' ohms: the assumed band from ' + zoneO(C.zlo) + ' to ' + zoneO(C.zhi) + ' ohms, and the edge found at ' + zoneO(C.zfound) + ' ohms, ' + (C.inAcc ? 'inside' : 'outside') + ' the band.' }) + '</div>' +
    chartKey([['key-band', 'The assumed ' + acc], ['key-sel', 'The setting'], [C.inAcc ? 'key-fix' : 'key-you', 'The edge found']]);
  function row(label, z) { return [label + ', ' + zoneO(z) + ' Ω', C.byU ? zoneI(C.volt / z) + ' A' : zoneV(C.cur * z) + ' V']; }
  out += '<div class="tbl kv wrap"><table><caption>' + (C.byU ? 'A three-phase fault at a constant ' + num(C.volt, 1) + ' ' + sy('V') + ': I = U ÷ Z' : 'A three-phase fault at a constant ' + num(C.cur, 1) + ' ' + sy('A') + ': U = I × Z') + '</caption><tbody>' + kvRows([
    row('At the shortest reach', C.zlo), row('At the setting', C.zset), row('At the longest reach', C.zhi),
    ['Phase voltage of the VT secondary: ' + C.vts + ' V ÷ √3', C.over ? zoneWarn(eV) : eV],
    ['Edge found: ' + zoneP(C.xf) + ' % of ' + zoneO(C.zset) + ' Ω', zoneO(C.zfound) + ' Ω'],
    ['Its distance from the setting', err],
    [dir[0], dir[1]]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>An illustration, not text of the standard:</b> a test set injects voltages and currents, not an impedance. For a three-phase fault each phase sees U = I × Z, so the edge can be approached at a constant current or at a constant voltage. Phase-to-earth loops need the residual compensation factor and are left out. ' +
    '<b>From the titles of IEC 60255-121:</b> Annex I (normative) is on ramping methods for testing the basic characteristic accuracy and names the pseudo-continuous ramp and the ramp of shots. Their rules were not read. ' +
    '<b>The edge found</b> is held against the accuracy you assumed in part 2, not against a limit of the standard.</p>';
  return out;
}

/* part 4: the relay voltage for a fault at the end of the zone against the source impedance ratio, on a logarithmic axis from 0.1 to 100 */
function zoneSir(C) {
  var nar = chartNarrow(), W = nar ? 360 : 600, H = nar ? 240 : 260, L = nar ? 46 : 56, R = nar ? 14 : 20, T = 16, Bm = 44, pw = W - L - R, ph = H - T - Bm;
  function X(k) { return L + (Math.log(k) / Math.LN10 + 1) / 3 * pw; }
  function Y(p) { return T + (100 - p) / 100 * ph; }
  var out = '<svg class="bc cp zn' + (nar ? ' nar' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="The relay voltage for a fault at the end of the zone, as a share of the phase voltage, against the source impedance ratio from 0.1 to 100. At a ratio of ' +
    C.sir + ' it is ' + zoneP1(C.pRel) + ' per cent.">';
  var p, e, i, pts = [];
  for (p = 0; p <= 100; p += 25) out += '<path class="bc-grid" d="M' + L + ' ' + f1(Y(p)) + 'H' + (L + pw) + '"/><text class="bc-ax" x="' + (L - 7) + '" y="' + f1(Y(p) + 4) + '" text-anchor="end">' + p + ' %</text>';
  for (e = -1; e <= 2; e++) out += '<path class="bc-grid minor" d="M' + f1(X(Math.pow(10, e))) + ' ' + T + 'V' + (T + ph) + '"/><text class="bc-ax" x="' + f1(X(Math.pow(10, e))) + '" y="' + (T + ph + 17) + '" text-anchor="' + (e === 2 ? 'end' : 'middle') + '">' + ['0.1', '1', '10', '100'][e + 1] + '</text>';
  for (i = 0; i <= 60; i++) { e = 0.1 * Math.pow(1000, i / 60); pts.push(f1(X(e)) + ',' + f1(Y(100 / (1 + e)))); }
  out += '<polyline class="bc-sel" points="' + pts.join(' ') + '"/>';
  var x = X(C.sir), y = Y(C.pRel);
  out += '<path class="zn-proj" d="M' + L + ' ' + f1(y) + 'H' + f1(x) + 'V' + (T + ph) + '"/><circle class="bc-dot" cx="' + f1(x) + '" cy="' + f1(y) + '" r="6.5"/>';
  /* the curve falls from the top left to the bottom right, so the top right corner is always free for the figure */
  out += '<text class="zn-t on" x="' + (L + pw - 10) + '" y="' + (T + 22) + '" text-anchor="end">SIR ' + C.sir + ': ' + zoneP1(C.pRel) + ' % · ' + zoneV(C.uRel) + ' V</text>';
  out += '<rect class="bc-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/>';
  out += '<text class="bc-ax dim" x="' + f1(L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Source impedance ratio (logarithmic scale)</text>';
  return out + '</svg>';
}
function zoneOutD(b) {
  var C = zoneCalc(b), eV = zoneV(C.E) + ' V';
  function at(k) { return zoneV(C.E / (1 + k)) + ' V<br>' + zoneP1(100 / (1 + k)) + ' %'; }
  var out = '<div class="bench-read">' + bigRead('Relay voltage, fault at the end of the zone', zoneV(C.uRel), 'V', zoneP1(C.pRel) + ' % of ' + eV + ' · E ÷ (1 + ' + sy('SIR') + '), arithmetic') +
    '<div class="read-side"><span class="read-l">Source impedance ratio</span><span class="read-t">' + C.sir + ' <small>source impedance ÷ impedance of the protected zone (3.8)</small></span>' +
    '<span class="read-l gap">In ohms here</span><span class="read-t">' + zoneO(C.zSrc) + ' Ω <small>of source behind a zone of ' + zoneO(C.zset) + ' Ω</small></span></div></div>';
  out += '<div class="bench-chart">' + zoneSir(C) + '</div>' + chartKey([['key-sel', 'E ÷ (1 + SIR), as a share of E'], ['key-ring', 'The ratio chosen here']]);
  out += '<div class="tbl kv wrap"><table><caption>A voltage divider: E ÷ (1 + ' + sy('SIR') + ')</caption><tbody>' + kvRows([
    ['E, the phase voltage of the VT secondary: ' + C.vts + ' V ÷ √3', eV],
    ['The episode\'s three: ' + sy('SIR') + ' 1', at(1)], [sy('SIR') + ' 5', at(5)], [sy('SIR') + ' 50', at(50)],
    ['Here: ' + sy('SIR') + ' ' + C.sir, at(C.sir)]
  ]) + '</tbody></table></div>';
  out += '<p class="fine"><b>From the standard:</b> the source impedance ratio is, at a given measurement location, commonly one end of a line, the ratio of the power system source impedance to the impedance of the protected zone (3.8, IEV 448-14-14). ' +
    '<b>Arithmetic:</b> a voltage divider, for a fault without resistance at the end of the zone, with both impedances at the same angle. <b>From the titles of IEC 60255-121:</b> under dynamic performance, 5.4.3 is on operate time and transient overreach, with SIR diagrams. No SIR value of the standard is shown here: those clauses were not read.</p>';
  return out;
}
function bZone(data, b, ctx, page) {
  var s = ctx.bench || benchDefaults(), byU = s.zm === 'u';
  function part(n, title, small, controls, id, out) {
    return '<div class="tool-part"><h3><b>' + n + '</b>' + title + (small ? ' <small>' + small + '</small>' : '') + '</h3><div class="tool-grid"><form class="controls" autocomplete="off">' + controls +
      '</form><div class="tool-out" id="' + id + '" aria-live="polite">' + out + '</div></div></div>';
  }
  function group(legend, inner) { return '<fieldset class="grp"><legend>' + legend + '</legend>' + inner + '</fieldset>'; }
  function pick(label, key, items) { return '<div><span class="ctl-l">' + label + '</span>' + benchPick(s, key, items, 'n2 txt') + '</div>'; }
  return '<section class="sec tight"><div class="wrap">' + toolCrumbs(data, b, page) + '<div class="tool" id="tool-zone">' + toolHead(data, b, ctx, 'IEC 60255-121', page) +
    part(1, 'The line, as the relay sees it', 'arithmetic · IEV 448-14-02, -05, -07',
      group('The line', benchSlider(s, 'zl', 'Impedance, primary') + benchSlider(s, 'za', 'Line angle')) +
      group('Current transformer', benchSlider(s, 'zc', 'Primary current') + pick('Secondary current', 'zs', [['1', '1 A'], ['5', '5 A']])) +
      group('Voltage transformer', benchSlider(s, 'zv', 'Primary voltage') + pick('Secondary voltage', 'zw', [['100', '100 V'], ['110', '110 V']])) +
      group('Zone 1', benchSlider(s, 'zr', 'Reach, as a share of the line')), 'zone-out-a', zoneOutA(s)) +
    part(2, 'Why the edge is a band', 'IEV 448-14-06, -08 · an assumed accuracy',
      benchSlider(s, 'ze', 'Accuracy of the reach, assumed') + benchSlider(s, 'zf', 'A fault, as a share of the line'), 'zone-out-b', zoneOutB(s)) +
    part(3, 'What a test set injects, and finds', 'an illustration · three-phase fault',
      pick('The fault is simulated at', 'zm', [['i', 'Constant current'], ['u', 'Constant voltage']]) +
      (byU ? benchSlider(s, 'zu', 'Voltage in each phase') : benchSlider(s, 'zi', 'Current in each phase')) +
      benchSlider(s, 'zx', 'Edge found, % of the setting'), 'zone-out-c', zoneOutC(s)) +
    part(4, 'The source impedance ratio', '3.8 of IEC 60255-121 · arithmetic',
      benchSlider(s, 'zk', 'Source impedance ratio, ' + sy('SIR')) + benchReset('zone'), 'zone-out-d', zoneOutD(s)) +
    listEd(ctx, 'ul', 'tool-notes', 'block:' + b.id + ':notes', b.notes, 'A note') + '</div></div></section>';
}
BENCH_OUTS.zone = [['zone-out-a', zoneOutA], ['zone-out-b', zoneOutB], ['zone-out-c', zoneOutC], ['zone-out-d', zoneOutD]];

/* The starting text of the tool. It is content, so the owner can change it. */
BENCH_TEXT.zone = {
  eyebrow: 'IEC 60050-448 (IEV) · IEC 60255-121:2014, official sample · assumed values',
  title: 'The edge of Zone 1: a band, not a line',
  text: 'A distance zone is set in ohms, and its edge is found by test. Set a line, its instrument transformers and the reach of Zone 1; then an accuracy of your own, to see the band; then what a test set would inject for a three-phase fault. Every value is assumed, and the bench shows no test value of IEC 60255-121.',
  notes: [
    'What was read of IEC 60255-121:2014 (edition 1.0, the current edition): its official sample only. That is the scope, the definitions 3.1 to 3.8, 4.1, and the title of every clause, figure and table. Its test clauses 5, 6 and 7 and its annexes were not read. So this bench shows no test point, ramp, step, tolerance or SIR value of the standard, and the accuracy here is a number you assume.',
    'From its scope (clause 1): the standard gives minimum requirements for the functional and performance evaluation of the distance protection function, and defines how performance tests are documented and published. It covers distance protection whose operating characteristic can be defined on an impedance plane. Series-compensated lines are outside its scope.',
    'IEC 60050-448 (IEV): distance protection is a non-unit protection whose operation and selectivity depend on a local measurement, from which the equivalent distance to the fault is evaluated by comparison with zone settings (448-14-01). Zones are the reaches of the measuring elements. The shortest usually corresponds to an impedance slightly smaller than that of the protected section and is normally instantaneous; zones with a longer reach are normally time-delayed to obtain selectivity (448-14-02, note).',
    'Underreach: the shortest zone setting corresponds to a reach shorter than the protected section. Overreach: longer than the protected section (448-14-05, 448-14-07). Erroneous underreaching and erroneous overreaching: the reach, due to measurement errors, is shorter or longer than the zone setting (448-14-06, 448-14-08).',
    'Source impedance ratio (3.8 of the standard, IEV 448-14-14): at a given measurement location, commonly one end of a line, the ratio of the power system source impedance to the impedance of the protected zone.',
    'Arithmetic and illustrations, not text of a standard: secondary ohms = primary ohms × CT ratio ÷ VT ratio; R and X of the reach point; the band for the accuracy you assume; U = I × Z in each phase for a three-phase fault; and the relay voltage E ÷ (1 + SIR) for a fault without resistance at the end of the zone, with both impedances at the same angle. The sliders for the CT, the VT and the SIR step through round values that are not taken from a standard.',
    'The start values are the episode\'s example, every one assumed: a line of 20 Ω primary at 80°, CT 600/1 A and VT 132 kV/110 V, so 10.00 Ω secondary; Zone 1 at 80 %, 8.00 Ω; an accuracy of ±5 %, so 7.60 Ω to 8.40 Ω, 76 % to 84 % of the line, with faults at 79 % and at 81 % both inside the band; at 2 A, 15.20 V, 16.00 V and 16.80 V; an edge found at 8.12 Ω, +1.5 %; and 50.0 %, 16.7 % and 2.0 % of the phase voltage at SIR 1, 5 and 50. The 80 % and the ±5 % are not values of the standard. “Zone 1” is the working name for the shortest zone.',
    'Not here: phase-to-earth loops and the residual compensation factor, the shape of the characteristic and its resistive reach, the directional lines, time delays, dynamic performance, IEEE C37.113 and recommended zone settings, instrument transformer requirements, power swing, switch onto fault and series compensation. This is not a test procedure: a test is carried out from the full text of the standards and from the manufacturer\'s instructions.'
  ]
};

/* ---------- Studio: the owner's editing area ----------
   Every field writes into the draft copy of the content. "Publish changes" rebuilds the page
   from the draft and saves it as the new version of the site.
   Fields are bound by address: site:…, label:…, video:<id>:…, block:<id>:…, page:<id>:…, area:<n>:… */
function fid(bind) { return 'f-' + bind.replace(/[^a-zA-Z0-9]+/g, '-'); }
function fAttrs(bind, o) {
  return ' id="' + fid(bind) + (o.sfx || '') + '" data-bind="' + bind + '"' + (o.kind ? ' data-kind="' + o.kind + '"' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '');
}
function fWrap(label, bind, o, control) {
  return '<label class="f' + (o.wide ? ' wide' : '') + '" for="' + fid(bind) + (o.sfx || '') + '"><span class="f-l">' + label + '</span>' + control +
    (o.hint ? '<span class="f-h">' + o.hint + '</span>' : '') + '</label>';
}
function fText(label, bind, val, o) {
  o = o || {};
  return fWrap(label, bind, o, '<input type="' + (o.type || 'text') + '"' + fAttrs(bind, o) + ' value="' + esc(val == null ? '' : val) + '"' + (o.type === 'number' ? ' min="0" step="1" inputmode="numeric"' : '') + '>');
}
function fArea(label, bind, val, o) {
  o = o || {};
  if (o.wide == null) o.wide = true;
  return fWrap(label, bind, o, '<textarea rows="' + (o.rows || 3) + '"' + fAttrs(bind, o) + '>' + esc(val == null ? '' : val) + '</textarea>');
}
function fSelect(label, bind, val, options, o) {
  o = o || {};
  return fWrap(label, bind, o, '<select' + fAttrs(bind, o) + '>' + options.map(function (x) {
    return '<option value="' + esc(x[0]) + '"' + (str(val) === str(x[0]) ? ' selected' : '') + '>' + esc(x[1]) + '</option>';
  }).join('') + '</select>');
}
function fCheck(label, bind, on, hint) {
  return '<label class="f check wide" for="' + fid(bind) + '"><input type="checkbox" id="' + fid(bind) + '" data-bind="' + bind + '" data-kind="bool"' + (on ? ' checked' : '') + '><span class="f-l">' + label + '</span>' +
    (hint ? '<span class="f-h">' + hint + '</span>' : '') + '</label>';
}
function dataAttrs(d) {
  var attrs = '';
  Object.keys(d || {}).forEach(function (k) { attrs += ' data-' + k + '="' + esc(d[k]) + '"'; });
  return attrs;
}
function fUpload(id, label, kind, data, accept) {
  return '<label class="btn sm up" for="' + id + '">' + ICON.upload + '<span>' + label + '</span><input class="vh" type="file" id="' + id + '" data-upload="' + kind + '"' + dataAttrs(data) + ' accept="' + accept + '"></label>';
}
function twoStep(label, act, data) {
  return '<button type="button" class="btn sm danger" data-act="' + act + '" data-confirm="1"' + dataAttrs(data) + '>' + ICON.trash + '<span>' + label + '</span></button>';
}
function rowTools(path, i, n) {
  return '<span class="row-tools"><button type="button" class="btn sm" data-act="arr-move" data-path="' + path + '" data-i="' + i + '" data-dir="-1" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + ICON.up + '</button>' +
    '<button type="button" class="btn sm" data-act="arr-move" data-path="' + path + '" data-i="' + i + '" data-dir="1" aria-label="Move down"' + (i === n - 1 ? ' disabled' : '') + '>' + ICON.down + '</button>' +
    '<button type="button" class="btn sm" data-act="arr-del" data-path="' + path + '" data-i="' + i + '" aria-label="Remove">' + ICON.close + '</button></span>';
}
var ACCEPT_VIDEO = 'video/mp4,video/webm,.mp4,.webm';
var ACCEPT_IMAGE = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';
var ACCEPT_DOC = 'application/pdf,.pdf,image/png,image/jpeg,.png,.jpg,.jpeg';

function stTabs(data, tab) {
  var items = [['pages', 'Pages', realPages(data).length], ['videos', 'Videos', data.videos.length], ['site', 'Site', null], ['files', 'Files', null], ['backup', 'Backup', null], ['help', 'Help', null]];
  var cur = tab === 'video' ? 'videos' : tab;
  return '<nav class="tabs" aria-label="Studio sections">' + items.map(function (it) {
    return '<a href="#studio-' + it[0] + '"' + (cur === it[0] ? ' class="on" aria-current="page"' : '') + '>' + it[1] + (it[2] != null ? '<small>' + it[2] + '</small>' : '') + '</a>';
  }).join('') + '</nav>';
}
function viewStudio(data, route, st) {
  if (!st.ready) {
    return '<section class="page-head"><div class="wrap"><p class="eyebrow">Studio</p><h1>Checking your access</h1><p class="lead">One moment.</p></div></section>';
  }
  if (!st.canEdit) {
    return '<section class="page-head"><div class="wrap"><p class="eyebrow">Studio</p><h1>The Studio is for the site owner</h1>' +
      '<p class="lead">The site is edited here by people who can edit this page. Open it signed in to the Claude account that owns the site.</p>' +
      '<div class="btns"><a class="btn pri" href="' + pageHref(data, startPage(data)) + '">Back to the site</a></div></div></section>';
  }
  var tab = route.tab || 'pages', body = '';
  if (tab === 'pages') body = stPages(data);
  else if (tab === 'videos') body = stVideos(data);
  else if (tab === 'video') body = stVideo(data, videoById(data, route.id), st);
  else if (tab === 'site') body = stSite(data);
  else if (tab === 'files') body = stFiles(data, st);
  else if (tab === 'backup') body = stBackup(data, st);
  else body = stHelp();
  return '<section class="studio"><div class="wrap"><header class="st-head"><p class="eyebrow">Studio · visitors do not see this page</p><h1>Manage the academy</h1></header>' +
    stTabs(data, tab) + (st.problems && st.problems.length ? '<div class="st-problems" role="alert"><p><b>Fix these before publishing:</b></p><ul>' + st.problems.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>' : '') +
    '<div class="st-body">' + body + '</div></div></section>';
}

/* ---------- pages and menu ---------- */
function stPages(data) {
  var start = startPage(data), nReal = realPages(data).length, n = data.pages.length;
  var o = '<p class="st-lead">Every page is a stack of sections. Open a page with "Edit on the page", then click any text to change it, and use the bar on each section to move, hide, duplicate or delete it.</p>' +
    '<div class="st-bar"><button type="button" class="btn pri" data-act="page-new">' + ICON.plus + 'New page</button>' +
    '<button type="button" class="btn" data-act="page-newlink">' + ICON.plus + 'New menu link to another website</button></div>';
  o += '<ul class="st-list">' + data.pages.map(function (p, i) {
    var d = ' data-id="' + esc(p.id) + '"', isLink = p.kind === 'link';
    var bits = isLink ? [esc(p.href || 'No address yet'), 'Opens another website'] : ['Address ends in #' + esc(p.slug), plural(p.blocks.length, 'section')];
    bits.push(p.nav ? 'In the menu' : 'Not in the menu');
    return '<li><span class="st-no">' + (i + 1) + '</span><span class="st-t">' + (isLink ? '<b class="st-name">' + esc(p.label || 'Untitled link') + '</b>' : '<a href="' + pageHref(data, p) + '" data-act="page-edit"' + d + '>' + esc(p.label || 'Untitled page') + '</a>') +
      '<small>' + bits.join(' · ') + '</small></span>' +
      '<span class="st-flags">' + (p === start ? '<span class="chip">Start page</span>' : '') + '</span>' +
      '<span class="st-move"><button type="button" class="btn sm" data-act="page-move"' + d + ' data-dir="-1" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + ICON.up + '</button>' +
      '<button type="button" class="btn sm" data-act="page-move"' + d + ' data-dir="1" aria-label="Move down"' + (i === n - 1 ? ' disabled' : '') + '>' + ICON.down + '</button></span>' +
      (isLink ? '' : '<button type="button" class="btn sm pri" data-act="page-edit"' + d + '>' + ICON.edit + 'Edit on the page</button>') +
      '<button type="button" class="btn sm" data-act="page-opt"' + d + '>' + (isLink ? 'Change' : 'Name and menu') + '</button>' +
      (isLink || nReal > 1 ? twoStep('Delete', 'page-del', { id: p.id }) : '') + '</li>';
  }).join('') + '</ul>' +
    '<p class="st-hint">The order here is the order of the menu. The first page in the list is the start page. A page that is not in the menu can still be reached from a button or a link.</p>';
  return o;
}

/* ---------- videos ---------- */
function mediaState(v) {
  var bits = [];
  if (blobUrl(v.media.file)) bits.push('Video file on the site');
  if (safeUrl(v.links.youtube)) bits.push('YouTube link');
  if (!bits.length) bits.push('No video yet');
  return bits.join(' + ');
}
function stVideos(data) {
  var list = sortVideos(data.videos, 'new');
  var o = '<div class="st-bar"><button type="button" class="btn pri" data-act="st-new-video">' + ICON.plus + 'New video</button>' +
    '<span class="st-hint">' + plural(list.length, 'video') + ' · ' + list.filter(function (v) { return !hasMedia(v); }).length + ' without a video file or link</span></div>';
  if (!list.length) return o + '<div class="empty"><p class="empty-h">No videos yet.</p><p>Add the first one with "New video".</p></div>';
  o += '<ul class="st-list">' + list.map(function (v) {
    return '<li><span class="st-no">' + (epNo(v) || '·') + '</span><span class="st-t"><a href="#studio-v-' + esc(v.id) + '">' + esc(v.title || 'Untitled video') + '</a>' +
      '<small>' + esc(areaName(data, v.area)) + (v.date ? ' · ' + fmtDate(v.date) : '') + ' · ' + mediaState(v) + '</small></span>' +
      '<span class="st-flags">' + (v.status === 'draft' ? '<span class="chip warn">Draft</span>' : '') + (!v.listed ? '<span class="chip">Not in the library</span>' : '') + (!hasMedia(v) ? '<span class="chip warn">No video</span>' : '') + '</span>' +
      '<a class="btn sm" href="#studio-v-' + esc(v.id) + '">' + ICON.edit + 'Edit</a>' + twoStep('Delete', 'st-del-video', { id: v.id }) + '</li>';
  }).join('') + '</ul>';
  return o;
}
function stFileRows(files, base) {
  if (!files.length) return '<p class="st-hint">Nothing attached.</p>';
  return '<ul class="st-rows">' + files.map(function (f, i) {
    var bind = base + 'files.' + i + '.title';
    return '<li>' + ICON.file + '<label class="vh" for="' + fid(bind) + '">File title</label><input type="text" id="' + fid(bind) + '" data-bind="' + bind + '" value="' + esc(f.title) + '" placeholder="Title shown to visitors">' +
      '<a class="btn sm" href="' + blobUrl(f.file) + '" target="_blank" rel="noopener">Open</a>' +
      '<button type="button" class="btn sm" data-act="arr-del" data-path="' + base + 'files" data-i="' + i + '" aria-label="Remove this file from the list">' + ICON.close + '</button></li>';
  }).join('') + '</ul>';
}
function stVideo(data, v, st) {
  if (!v) return '<div class="empty"><p class="empty-h">That video is not in the draft.</p><a class="btn" href="#studio-videos">All videos</a></div>';
  var b = 'video:' + v.id + ':', src = blobUrl(v.media.file), img = blobUrl(v.media.poster), up = (st.uploading || {});
  var areas = data.areas.map(function (a) { return [a.id, a.name]; }).concat([['', 'Not assigned']]);
  var o = '<div class="st-bar"><a class="btn sm" href="#studio-videos">' + ICON.back + 'All videos</a><a class="btn sm" href="#v-' + esc(v.slug) + '" id="st-view">' + ICON.eye + 'See it on the site</a></div>' +
    '<h2 class="st-h" id="st-h">' + esc(v.title || 'New video') + '</h2>';
  o += '<fieldset class="st-set"><legend>Basics</legend><div class="f-grid">' +
    fText('Title', b + 'title', v.title, { wide: true }) +
    fText('Episode number', b + 'no', v.no, { type: 'number', kind: 'num', hint: 'Leave empty for a video outside the numbered series.' }) +
    fSelect('Area', b + 'area', v.area, areas) +
    fText('Date', b + 'date', v.date, { type: 'date', kind: 'date' }) +
    fSelect('Status', b + 'status', v.status, [['published', 'Published'], ['draft', 'Draft: hidden from visitors']]) +
    fText('Link name', b + 'slug', v.slug, { kind: 'slug', wide: true, hint: 'The page address ends in <code id="st-slug">#v-' + esc(v.slug) + '</code>. Letters, digits and hyphens.' }) +
    fCheck('Show in the video library', b + 'listed', v.listed, 'Untick to keep it out of the library. It can still be placed in a "Video list" section or opened by its address.') +
    '</div></fieldset>';
  o += '<fieldset class="st-set"><legend>Video</legend><div class="st-media">';
  o += '<div class="st-media-box">' + (src
    ? '<video id="st-preview" controls playsinline preload="metadata" src="' + src + '"></video>'
    : '<div class="st-nomedia">' + ICON.play + '<span>No video file on the site for this episode.</span></div>') + '</div>';
  o += '<div class="st-media-side"><p class="f-l">Video file</p>' +
    (src ? '<p class="st-hint">On the site' + (v.media.size ? ' · ' + fmtBytes(v.media.size) : '') + '</p>' : '<p class="st-hint">MP4 or WebM, up to 20 MB. The duration and shape are read from the file.</p>') +
    '<div class="btns">' + fUpload('up-video', src ? 'Replace the file' : 'Choose a video file', 'video', { id: v.id }, ACCEPT_VIDEO) +
    (src ? '<button type="button" class="btn sm" data-act="st-clear-media" data-id="' + esc(v.id) + '" data-field="file">Remove from this episode</button>' : '') + '</div>' +
    '<p class="st-status" id="st-up-video" role="status">' + esc(up.video || '') + '</p>' +
    '<p class="f-l">Thumbnail</p>' + (img ? '<img class="st-thumb" src="' + img + '" alt="Current thumbnail">' : '<p class="st-hint">Without a thumbnail the site draws a cover from the "Cover drawing" below.</p>') +
    '<div class="btns">' + fUpload('up-poster', img ? 'Replace the image' : 'Upload an image', 'poster', { id: v.id }, ACCEPT_IMAGE) +
    (src ? '<button type="button" class="btn sm" data-act="st-frame" data-id="' + esc(v.id) + '">Use the frame shown in the player</button>' : '') +
    (img ? '<button type="button" class="btn sm" data-act="st-clear-media" data-id="' + esc(v.id) + '" data-field="poster">Remove</button>' : '') + '</div>' +
    '<p class="st-status" id="st-up-poster" role="status">' + esc(up.poster || '') + '</p></div></div>';
  o += '<div class="f-grid">' +
    fSelect('Shape of the video', b + 'media.aspect', v.media.aspect, [['1:1', 'Square (1:1)'], ['16:9', 'Wide (16:9)'], ['9:16', 'Vertical (9:16)'], ['4:5', 'Portrait (4:5)'], ['4:3', 'Classic (4:3)']]) +
    fText('Duration', b + 'duration', v.duration, { ph: 'm:ss', kind: 'time', hint: 'Minutes and seconds, for example 6:06.' }) +
    fSelect('Cover drawing', b + 'media.motif', v.media.motif, MOTIFS.map(function (m) { return [m, MOTIF_NAMES[m]]; }), { hint: 'Shown when there is no thumbnail.' }) +
    '</div></fieldset>';
  o += '<fieldset class="st-set"><legend>Links to the same video elsewhere</legend><div class="f-grid">' +
    fText('YouTube', b + 'links.youtube', v.links.youtube, { type: 'url', ph: 'https://…', hint: 'With no file on the site, the watch page sends visitors here.' }) +
    fText('LinkedIn post', b + 'links.linkedin', v.links.linkedin, { type: 'url', ph: 'https://…' }) +
    fText('TikTok', b + 'links.tiktok', v.links.tiktok, { type: 'url', ph: 'https://…' }) +
    fText('Facebook', b + 'links.facebook', v.links.facebook, { type: 'url', ph: 'https://…' }) +
    '</div></fieldset>';
  o += '<fieldset class="st-set"><legend>Text on the watch page</legend><div class="f-grid">' +
    fArea('Summary', b + 'summary', v.summary, { rows: 3, hint: 'One or two sentences under the title.' }) +
    fArea('In this episode', b + 'points', v.points.join('\n'), { rows: 6, kind: 'lines', hint: 'One point per line.' }) +
    fArea('Chapters', b + 'chapters', chaptersText(v.chapters), { rows: 8, kind: 'chapters', hint: 'One per line, time first, for example <code>0:21 What can go wrong on the way</code>. The same list works in a YouTube description.' }) +
    fArea('References', b + 'refs', v.refs.join('\n'), { rows: 4, kind: 'lines', hint: 'One per line. Start with the standard and its edition, for example <code>IEC 60076-1:2011, Power transformers – Part 1: General</code>. They feed the standards index.' }) +
    fArea('Note under the references', b + 'note', v.note, { rows: 2 }) +
    fText('Topics', b + 'tags', v.tags.join(', '), { kind: 'tags', wide: true, hint: 'Separated by commas. They help the search.' }) +
    '</div></fieldset>';
  o += '<fieldset class="st-set"><legend>Downloads for this episode</legend>' + stFileRows(v.files, b) +
    '<div class="btns">' + fUpload('up-vfile', 'Add a PDF or image', 'vfile', { id: v.id }, ACCEPT_DOC) + '</div><p class="st-status" id="st-up-vfile" role="status">' + esc(up.vfile || '') + '</p></fieldset>';
  o += '<fieldset class="st-set"><legend>Remove</legend><p class="st-hint">Removes the episode from the site. Its files stay under Files until you delete them there.</p>' + twoStep('Delete this video', 'st-del-video', { id: v.id }) + '</fieldset>';
  return o;
}

/* ---------- site ---------- */
var ACCENTS = [['', 'Brand yellow', '#FFC400'], ['#FFA826', 'Orange', '#FFA826'], ['#4DB3FF', 'Blue', '#4DB3FF'], ['#3DDC97', 'Green', '#3DDC97'], ['#FF6A6F', 'Red', '#FF6A6F'], ['#F3F5F7', 'White', '#F3F5F7']];
function stSite(data) {
  var s = data.site, p = s.presenter, img = blobUrl(p.portrait);
  var colors = [['blue', 'Blue'], ['orange', 'Orange'], ['green', 'Green'], ['yellow', 'Accent colour'], ['red', 'Red']];
  var o = '<p class="st-lead">Things that appear on every page. The text of each page is changed on the page itself: Pages, then "Edit on the page".</p>';
  o += '<fieldset class="st-set"><legend>Name in the header</legend><div class="f-grid">' +
    fText('First word', 'site:brand.pre', s.brand.pre) + fText('Word in the accent colour', 'site:brand.mark', s.brand.mark) +
    fText('Last word', 'site:brand.post', s.brand.post) + fText('Label in the box', 'site:brand.tag', s.brand.tag, { hint: 'Leave empty to remove the box.' }) +
    fText('Name of the video series', 'site:series', s.series, { hint: 'Shown before the episode number, for example HV Field Notes #17.' }) + '</div></fieldset>';
  o += '<fieldset class="st-set"><legend>Accent colour</legend><p class="st-hint">Used for the busbar, buttons, highlights and the coloured band. The site has a dark background, so a light, bright colour reads best.</p><div class="chips">' +
    ACCENTS.map(function (a) {
      return '<button type="button" class="chip-b' + (s.accent === a[0] ? ' on' : '') + '" data-act="accent" data-v="' + a[0] + '" aria-pressed="' + (s.accent === a[0]) + '"><span class="sq" style="--c:' + a[2] + '"></span>' + a[1] + '</button>';
    }).join('') + '</div>' +
    '<label class="f st-add" for="f-site-accent"><span class="f-l">Or pick any colour</span><input type="color" id="f-site-accent" data-bind="site:accent" data-kind="color" value="' + esc(s.accent || '#FFC400') + '"></label></fieldset>';
  o += '<fieldset class="st-set"><legend>Announcement bar</legend><div class="f-grid">' +
    fText('Text', 'site:announcement.text', s.announcement.text, { wide: true, hint: 'Leave empty to hide the bar. Use it for a new series or a live session.' }) +
    fText('Link', 'site:announcement.href', s.announcement.href, { type: 'url', wide: true, ph: 'https://…' }) + '</div></fieldset>';
  o += '<fieldset class="st-set"><legend>Instructor</legend><div class="st-media"><div class="st-media-box portrait-box">' +
    (img ? '<img src="' + img + '" alt="Current portrait">' : '<div class="st-nomedia">' + bayGlyph('') + '<span>No portrait yet.</span></div>') + '</div>' +
    '<div class="st-media-side"><p class="f-l">Portrait</p><p class="st-hint">A square or upright photo works best. PNG, JPEG or WebP.</p><div class="btns">' +
    fUpload('up-portrait', img ? 'Replace the photo' : 'Upload a photo', 'portrait', {}, ACCEPT_IMAGE) +
    (img ? '<button type="button" class="btn sm" data-act="st-clear-portrait">Remove</button>' : '') + '</div><p class="st-status" id="st-up-portrait" role="status"></p></div></div>' +
    '<div class="f-grid">' + fText('Name', 'site:presenter.name', p.name) + fText('Credit line', 'site:presenter.credit', p.credit) +
    fArea('Short lines under the name', 'site:presenter.lines', p.lines.join('\n'), { rows: 3, kind: 'lines', hint: 'One per line.' }) + '</div></fieldset>';
  o += '<fieldset class="st-set"><legend>Links and contact</legend><div class="f-grid">' +
    fText('YouTube channel', 'site:links.youtube', s.links.youtube, { type: 'url', ph: 'https://www.youtube.com/@…' }) +
    fText('LinkedIn profile', 'site:links.linkedin', s.links.linkedin, { type: 'url', ph: 'https://www.linkedin.com/in/…' }) +
    fText('Facebook page', 'site:links.facebook', s.links.facebook, { type: 'url', ph: 'https://www.facebook.com/…' }) +
    fText('Instagram', 'site:links.instagram', s.links.instagram, { type: 'url', ph: 'https://www.instagram.com/…' }) +
    fText('TikTok', 'site:links.tiktok', s.links.tiktok, { type: 'url', ph: 'https://www.tiktok.com/@…' }) +
    fText('Contact email', 'site:links.email', s.links.email, { type: 'email', hint: 'Shown as text in the footer and in "Follow and contact" sections.' }) +
    '</div><p class="st-hint">A link that is left empty is not shown on the site.</p></fieldset>';
  o += '<fieldset class="st-set"><legend>Footer</legend><div class="f-grid">' +
    fText('Line under the name', 'site:tagline', s.tagline, { wide: true }) + fArea('Note', 'site:footerNote', s.footerNote, { rows: 2 }) +
    fText('Copyright line', 'site:legal', s.legal, { wide: true, hint: '<code>{year}</code> is replaced with the current year.' }) + '</div></fieldset>';
  o += '<fieldset class="st-set"><legend>Subject areas</legend><p class="st-hint">Areas group the videos, colour the cards and form the bays of the single-line drawing. Up to four fit there.</p>';
  data.areas.forEach(function (a, i) {
    var n = data.videos.filter(function (v) { return v.area === a.id; }).length;
    o += '<div class="st-area"><span class="sq" style="--c:' + AREA_COLORS[a.color] + '"></span><div class="f-grid">' +
      fText('Name', 'area:' + i + ':name', a.name) + fSelect('Colour', 'area:' + i + ':color', a.color, colors) +
      fArea('One-line description', 'area:' + i + ':blurb', a.blurb, { rows: 2 }) + '</div>' +
      '<div class="btns"><span class="st-hint">' + plural(n, 'video') + '</span>' + (n === 0 ? twoStep('Remove area', 'st-del-area', { i: i }) : '') + '</div></div>';
  });
  o += '<div class="btns"><button type="button" class="btn sm" data-act="st-add-area">' + ICON.plus + 'Add an area</button></div></fieldset>';
  o += '<fieldset class="st-set"><legend>Wording of the interface</legend><p class="st-hint">The small labels the site writes by itself. Leave a box empty to keep the wording shown in grey.</p><div class="f-grid">' +
    Object.keys(LABELS).map(function (k) { return fText(esc(LABELS[k].length > 46 ? LABELS[k].slice(0, 44) + '…' : LABELS[k]), 'label:' + k, s.labels[k] || '', { ph: LABELS[k] }); }).join('') + '</div></fieldset>';
  return o;
}

/* ---------- files ---------- */
function assetUses(data, id) {
  var uses = [];
  if (data.site.presenter.portrait === id) uses.push('Instructor portrait');
  data.videos.forEach(function (v) {
    var n = (epNo(v) ? epNo(v) + ' ' : '') + (v.title || 'Untitled video');
    if (v.media.file === id) uses.push('Video of ' + n);
    if (v.media.poster === id) uses.push('Thumbnail of ' + n);
    v.files.forEach(function (f) { if (f.file === id) uses.push('Download in ' + n); });
  });
  data.pages.forEach(function (p) { p.blocks.forEach(function (b) { if (b.type === 'image' && b.file === id) uses.push('Image on the page ' + (p.label || 'Untitled')); }); });
  return uses;
}
function stFiles(data, st) {
  var a = st.assets || {}, o = '<p class="st-lead">Everything uploaded to the site: video files, thumbnails, images, the portrait and downloads.</p>';
  if (!st.canUpload) return o + '<div class="empty"><p class="empty-h">File storage is not available in this view.</p><p>Open the site from your Claude account to manage files.</p></div>';
  if (a.loading) return o + '<p class="st-hint" role="status">Loading the file list…</p>';
  if (a.error) return o + '<div class="empty"><p class="empty-h">The file list could not be loaded.</p><p>' + esc(a.error) + '</p><button type="button" class="btn" data-act="st-files-reload">Try again</button></div>';
  if (!a.list) return o + '<button type="button" class="btn" data-act="st-files-reload">Load the file list</button>';
  var u = a.usage || {};
  if (u.maxBytes) {
    var pct = Math.min(100, Math.round((u.bytes || 0) / u.maxBytes * 100));
    o += '<div class="meter"><div class="meter-bar"><i style="width:' + pct + '%"></i></div><p class="st-hint">' + fmtBytes(u.bytes || 0) + ' of ' + fmtBytes(u.maxBytes) + ' used · ' + (u.files || 0) + (u.maxFiles ? ' of ' + u.maxFiles : '') + ' files</p></div>';
  }
  if (!a.list.length) return o + '<div class="empty"><p class="empty-h">No files yet.</p><p>Upload a video from its page under Videos.</p></div>';
  o += '<ul class="st-list files">' + a.list.slice().reverse().map(function (f) {
    var uses = assetUses(data, f.id), pubUses = st.published ? assetUses(st.published, f.id) : [];
    var all = uses.concat(pubUses.filter(function (x) { return uses.indexOf(x) < 0; }));
    var kind = /^video\//.test(f.contentType) ? 'Video' : /^image\//.test(f.contentType) ? 'Image' : f.contentType === 'application/pdf' ? 'PDF' : 'File';
    return '<li><span class="st-no">' + kind + '</span><span class="st-t">' + (all.length ? esc(all.join('; ')) : 'Not used anywhere') +
      '<small>' + fmtBytes(f.sizeBytes) + (f.createdAt ? ' · uploaded ' + fmtDate(str(f.createdAt).slice(0, 10)) : '') + '</small></span>' +
      '<a class="btn sm" href="' + blobUrl(f.id) + '" target="_blank" rel="noopener">Open</a>' +
      (all.length ? '<span class="chip">In use</span>' : twoStep('Delete', 'st-del-asset', { id: f.id })) + '</li>';
  }).join('') + '</ul><p class="st-hint">A file can be deleted once nothing on the site uses it. Deleting is permanent.</p>';
  return o;
}

/* ---------- backup and help ---------- */
function stBackup(data, st) {
  var o = '<p class="st-lead">The whole site content (pages, texts, lists and links, not the uploaded files) is one small data file.</p>';
  o += '<fieldset class="st-set"><legend>Keep a copy</legend><p class="st-hint">Version ' + data.rev + (data.updated ? ' · last published ' + fmtDate(data.updated) : '') + '. The copy includes your unpublished changes.</p><div class="btns">' +
    (st.canDownload ? '<button type="button" class="btn" data-act="st-backup-save">Download a backup</button>' : '') +
    '<button type="button" class="btn" data-act="st-backup-copy">Copy the content</button></div>' +
    '<p class="st-hint">If publishing ever fails here, copy the content and paste it to Claude in the chat: it can publish it for you.</p></fieldset>';
  o += '<fieldset class="st-set"><legend>Restore</legend><p class="st-hint">Loading a backup replaces the draft. Nothing changes for visitors until you publish.</p><div class="btns">' +
    fUpload('up-backup', 'Load a backup file', 'backup', {}, 'application/json,.json') +
    (st.hasPrev ? '<button type="button" class="btn sm" data-act="st-backup-prev">Load the content from before your last publish</button>' : '') + '</div>' +
    '<label class="f wide" for="st-paste"><span class="f-l">Or paste content here</span><textarea id="st-paste" rows="4" placeholder="Paste a copied backup, then press Load"></textarea></label>' +
    '<div class="btns"><button type="button" class="btn sm" data-act="st-backup-paste">Load the pasted content</button></div></fieldset>';
  return o;
}
function stHelp() {
  return '<div class="prose st-help"><h2>Change anything on a page</h2>' +
    '<ol><li>Press <b>Edit</b> at the top of the site (or Pages, then "Edit on the page").</li>' +
    '<li><b>Click any text and type.</b> Headings, paragraphs, lists, the footer: all of it.</li>' +
    '<li>Each section has a bar: move it up or down, open its <b>Options</b> (buttons, figures, which videos it lists), duplicate, hide or delete it.</li>' +
    '<li><b>Add a section here</b> appears between sections. Choose text, cards, an image, a video list, a message with buttons and more.</li>' +
    '<li><b>Undo</b> in the bar at the bottom takes back the last change. <b>Publish changes</b> makes the draft the live site. Until then, only you see your changes.</li></ol>' +
    '<h2>Pages and the menu</h2><p>Under Pages: add a page, rename it, reorder the menu, hide a page from the menu, add a menu link to another website, or delete a page. The first page in the list is the start page.</p>' +
    '<h2>Videos</h2><ol><li>Videos, then "New video" (or "Add a video" on the library page in edit mode).</li><li>Type the title, pick the area and the date.</li>' +
    '<li>Choose the video file. Its duration and shape are filled in for you. Or paste the YouTube link instead.</li>' +
    '<li>Paste the chapters and references in the same form you use for YouTube.</li></ol>' +
    '<h2>Everything else</h2><p>Site holds what appears on every page: the name in the header, the accent colour, the announcement bar, your instructor details, links, footer, subject areas and the small interface labels.</p>' +
    '<h2>Limits to know</h2><ul><li>A video file can be up to 20 MB. For a longer episode, paste its YouTube link, or send the file to Claude in the chat and ask for a smaller copy to be added.</li>' +
    '<li>Videos from YouTube cannot play inside this page. The watch page shows a button that opens YouTube.</li>' +
    '<li>Once you share the site, everyone who can open it sees everything published here. The site cannot take payments or keep content behind a login.</li>' +
    '<li>The interactive tools calculate by fixed rules. Their wording can be changed; a new tool is a job for Claude.</li></ul></div>';
}

/* ---------- the options panel (drawer) ---------- */
var FIELD_NAMES = {
  eyebrow: 'Small line above', title: 'Heading', text: 'Text', by: 'Line under the text', more: 'Words of the link to all videos',
  note: 'Note under the list', alt: 'What the image shows (read out by screen readers)', caption: 'Caption', notes: 'Notes under the tool'
};
function targetOptions(data) {
  var opts = [['', 'Nowhere yet'], ['latest', 'The latest episode']];
  realPages(data).forEach(function (p) { opts.push(['page:' + p.id, 'Page: ' + (p.label || 'Untitled')]); });
  opts.push(['url', 'A web address…']);
  return opts;
}
function buttonsEditor(data, base, buttons) {
  var path = base + 'buttons', o = '<div class="grp"><p class="f-l">Buttons</p>';
  buttons.forEach(function (b, i) {
    var isUrl = /^https?:/i.test(b.to) || b.to === 'https://', sel = isUrl ? 'url' : b.to;
    o += '<div class="row-ed">' + fText('Words on the button', path + '.' + i + '.label', b.label) +
      fSelect('Goes to', path + '.' + i + '.to', sel, targetOptions(data), { kind: 'target', sfx: '-sel' }) +
      (isUrl ? fText('Web address', path + '.' + i + '.to', b.to, { type: 'url', ph: 'https://…' }) : '') +
      fCheck('Filled with the accent colour', path + '.' + i + '.pri', b.pri) + rowTools(path, i, buttons.length) + '</div>';
  });
  return o + '<button type="button" class="btn sm" data-act="arr-add" data-path="' + path + '" data-kind="button">' + ICON.plus + 'Add a button</button></div>';
}
function statsEditor(base, stats) {
  var path = base + 'stats', o = '<div class="grp"><p class="f-l">Figures under the buttons</p>';
  stats.forEach(function (s, i) {
    o += '<div class="row-ed">' + fSelect('Figure', path + '.' + i + '.kind', s.kind, [['episodes', 'Number of videos (counted for you)'], ['refs', 'Number of standards cited (counted for you)'], ['custom', 'Your own figure']], { kind: 'redraw' }) +
      (s.kind === 'custom' ? fText('The figure', path + '.' + i + '.value', s.value, { ph: '14+' }) : '') +
      fText('Label under it', path + '.' + i + '.label', s.label) + rowTools(path, i, stats.length) + '</div>';
  });
  return o + '<button type="button" class="btn sm" data-act="arr-add" data-path="' + path + '" data-kind="stat">' + ICON.plus + 'Add a figure</button></div>';
}
function itemsEditor(base, items) {
  var path = base + 'items', o = '<div class="grp"><p class="f-l">Cards</p>';
  items.forEach(function (it, i) {
    o += '<div class="row-ed">' + fText('Title', path + '.' + i + '.title', it.title) + fArea('Text', path + '.' + i + '.text', it.text, { rows: 3 }) + rowTools(path, i, items.length) + '</div>';
  });
  return o + '<button type="button" class="btn sm" data-act="arr-add" data-path="' + path + '" data-kind="item">' + ICON.plus + 'Add a card</button></div>';
}
function idsEditor(data, base, ids) {
  var path = base + 'ids', used = {}, o = '<div class="grp"><p class="f-l">The videos, in order</p>';
  ids.forEach(function (x) { used[x] = 1; });
  if (!ids.length) o += '<p class="st-hint">None chosen yet.</p>';
  o += '<ol class="st-rows">' + ids.map(function (vid, i) {
    var v = videoById(data, vid);
    return '<li><span class="st-t">' + (v ? esc((epNo(v) ? epNo(v) + ' ' : '') + (v.title || 'Untitled video')) : 'A video that was deleted') + '</span>' + rowTools(path, i, ids.length) + '</li>';
  }).join('') + '</ol>';
  o += '<label class="f" for="pick-' + fid(path) + '"><span class="f-l">Add a video</span><select id="pick-' + fid(path) + '" data-pick="' + path + '"><option value="">Choose…</option>' +
    sortVideos(data.videos.filter(function (v) { return !used[v.id]; }), 'new').map(function (v) { return '<option value="' + esc(v.id) + '">' + esc((epNo(v) ? epNo(v) + ' ' : '') + (v.title || 'Untitled video')) + '</option>'; }).join('') + '</select></label></div>';
  return o;
}
function blockForm(data, b) {
  var P = 'block:' + b.id + ':', spec = BLOCKS[b.type].f, o = '';
  Object.keys(spec).forEach(function (k) {
    var kind = spec[k];
    if (b.type === 'image' && k === 'file') {
      o += '<div class="grp"><p class="f-l">Image file</p>' + (blobUrl(b.file) ? '<img class="st-thumb" src="' + blobUrl(b.file) + '" alt="">' : '<p class="st-hint">No image yet.</p>') +
        '<div class="btns">' + fUpload('up-dimg-' + b.id, blobUrl(b.file) ? 'Replace the image' : 'Upload an image', 'blockimg', { id: b.id }, ACCEPT_IMAGE) + '</div></div>';
    } else if (b.type === 'image' && k === 'to') {
      o += fText('Web address opened when the image is clicked', P + k, b[k], { type: 'url', ph: 'https://… (optional)', wide: true });
    } else if (b.type === 'videos' && (k === 'area' || k === 'count' || k === 'ids')) {
      if (k === 'area' && b.mode === 'area') o += fSelect('Which area', P + 'area', b.area, data.areas.map(function (a) { return [a.id, a.name]; }), { kind: 'redraw', wide: true });
      if (k === 'count' && b.mode !== 'pick') o += fText('How many videos', P + 'count', b.count, { type: 'number', kind: 'num', hint: '0 shows them all.', wide: true });
      if (k === 'ids' && b.mode === 'pick') o += idsEditor(data, P, b.ids);
    } else if (kind === 's') {
      var name = FIELD_NAMES[k] || k;
      if (b.type === 'band' && k === 'title') name = 'Line above the statements';
      o += (k === 'text' || k === 'note') ? fArea(name, P + k, b[k], { rows: b.type === 'text' ? 9 : 4, hint: b.type === 'text' ? 'Leave an empty line between paragraphs.' : '' }) : fText(name, P + k, b[k], { wide: true });
    } else if (kind === 'n') o += fText('How many videos in the list beside it', P + k, b[k], { type: 'number', kind: 'num', wide: true });
    else if (kind === 'bt') o += fCheck(k === 'art' ? 'Show the single-line drawing' : 'Show the buttons to your channels', P + k, b[k]);
    else if (kind === 'lines') o += fArea(k === 'items' ? 'Statements' : FIELD_NAMES[k] || k, P + k, b[k].join('\n'), { rows: 6, kind: 'lines', hint: 'One per line.' });
    else if (kind === 'buttons') o += buttonsEditor(data, P, b.buttons);
    else if (kind === 'stats') o += statsEditor(P, b.stats);
    else if (kind === 'items') o += itemsEditor(P, b.items);
    else if (kind === 'motif') o += fSelect('Drawing', P + k, b[k], MOTIFS.map(function (m) { return [m, MOTIF_NAMES[m]]; }), { kind: 'redraw', wide: true });
    else if (kind === 'mode') o += fSelect('Which videos', P + k, b[k], [['latest', 'The newest ones'], ['area', 'The newest of one area'], ['pick', 'The ones I choose, in my order']], { kind: 'redraw', wide: true });
    else if (kind === 'size') o += fSelect('Width', P + k, b[k], [['wide', 'Full width'], ['narrow', 'Narrow, centred']], { kind: 'redraw', wide: true });
  });
  if (['head', 'latest', 'areas', 'videos', 'text', 'cards', 'links'].indexOf(b.type) > -1) o += '<p class="st-hint">In headings and small lines, <code>{episodes}</code>, <code>{runtime}</code>, <code>{documents}</code> and <code>{areas}</code> are replaced with the live figures.</p>';
  if (b.type === 'presenter') o += '<p class="st-hint">The name, credit, lines and photo are shared by every Instructor section. Change them on the page or under Site.</p>';
  if (b.type === 'library' || b.type === 'standards' || b.type === 'areas' || b.type === 'links') o += '<p class="st-hint">This section fills itself from your videos' + (b.type === 'areas' || b.type === 'links' ? ' and from Site' : '') + '.</p>';
  return o || '<p class="st-hint">This section has no options.</p>';
}
function pageForm(data, p) {
  var P = 'page:' + p.id + ':', o = fText(p.kind === 'link' ? 'Name in the menu' : 'Page name (shown in the menu)', P + 'label', p.label, { wide: true });
  if (p.kind === 'link') return o + fText('Web address', P + 'href', p.href, { type: 'url', ph: 'https://…', wide: true }) + fCheck('Show in the menu', P + 'nav', p.nav);
  o += fText('Link name', P + 'slug', p.slug, { kind: 'slug', wide: true, hint: 'The page address ends in <code id="pg-slug">#' + esc(p.slug) + '</code>. Letters, digits and hyphens.' }) +
    fCheck('Show in the menu', P + 'nav', p.nav, 'A page that is not in the menu can still be reached from a button.');
  if (p !== startPage(data)) o += '<div class="btns"><button type="button" class="btn sm" data-act="page-start" data-id="' + esc(p.id) + '">Make this the start page</button></div>';
  if (realPages(data).length > 1) o += '<div class="grp"><p class="st-hint">Deleting a page removes its sections. Videos are not affected.</p>' + twoStep('Delete this page', 'page-del', { id: p.id }) + '</div>';
  return o;
}
function drawerHtml(data, dr) {
  if (!dr) return '';
  var title = '', body = '', hit;
  if (dr.kind === 'block') {
    hit = findBlock(data, dr.id);
    if (!hit) return '';
    title = BLOCKS[hit.block.type].name;
    body = blockForm(data, hit.block);
  } else if (dr.kind === 'page') {
    hit = pageById(data, dr.id);
    if (!hit) return '';
    title = hit.kind === 'link' ? 'Menu link' : 'Page name and menu';
    body = pageForm(data, hit);
  } else if (dr.kind === 'chapters') {
    hit = videoById(data, dr.id);
    if (!hit) return '';
    title = 'Chapters';
    body = fArea('One chapter per line, time first', 'video:' + hit.id + ':chapters', chaptersText(hit.chapters), { rows: 16, kind: 'chapters', hint: 'For example <code>0:21 What can go wrong on the way</code>. The same list works in a YouTube description.' });
  }
  return '<aside class="drawer" role="dialog" tabindex="-1" aria-label="' + esc(title) + '"><header class="drawer-h"><div><p class="eyebrow">Options</p><h2>' + esc(title) + '</h2></div>' +
    '<button type="button" class="btn sm" data-act="drawer-close" aria-label="Close the options">' + ICON.close + '</button></header><div class="drawer-b studio">' + body + '</div></aside>';
}
function paletteHtml(data, pal) {
  if (!pal) return '';
  var page = pageById(data, pal.page);
  if (!page) return '';
  return '<div class="modal" data-act="pal-close"><div class="modal-in" role="dialog" aria-label="Add a section"><header class="drawer-h"><div><p class="eyebrow">' + esc(page.label || 'Page') + '</p><h2>Add a section</h2></div>' +
    '<button type="button" class="btn sm" data-act="pal-close" aria-label="Close">' + ICON.close + '</button></header><div class="pal">' +
    BLOCK_ORDER.map(function (t) {
      var taken = BLOCKS[t].once && page.blocks.some(function (b) { return b.type === t; });
      return '<button type="button" class="pal-b" data-act="blk-new" data-type="' + t + '"' + (taken ? ' disabled' : '') + '><b>' + esc(BLOCKS[t].name) + '</b><span>' + esc(taken ? 'Already on this page.' : BLOCKS[t].about) + '</span></button>';
    }).join('') + '</div></div></div>';
}

/* ---------- routes and the whole document ---------- */
var STUDIO_TABS = ['pages', 'videos', 'site', 'files', 'backup', 'help'];
function parseRoute(hash, data) {
  var h = str(hash).replace(/^#/, ''), p, i, a;
  if (h === 'studio') return { name: 'studio', tab: 'pages' };
  if (h.indexOf('studio-v-') === 0) return { name: 'studio', tab: 'video', id: h.slice(9) };
  if (h.indexOf('studio-') === 0) return { name: 'studio', tab: STUDIO_TABS.indexOf(h.slice(7)) > -1 ? h.slice(7) : 'pages' };
  if (h.indexOf('v-') === 0) return { name: 'watch', slug: h.slice(2) };
  if (!h || h === 'main') return { name: 'page', page: startPage(data).id, area: '' };
  p = pageBySlug(data, h);
  if (p) return { name: 'page', page: p.id, area: '' };
  i = h.lastIndexOf('-');
  if (i > 0) {
    p = pageBySlug(data, h.slice(0, i));
    a = h.slice(i + 1);
    if (p && hasBlock(p, 'library') && areaOf(data, a)) return { name: 'page', page: p.id, area: a };
  }
  if (h === 'home') return { name: 'page', page: startPage(data).id, area: '' };
  return { name: 'missing' };
}
/* The same, for the own domain: /, /<page>/, /<page>/?area=<area>, /watch/<video>/ */
function parsePath(pathname, search, data) {
  var p = str(pathname), a = '', m, pg;
  p = p.indexOf(MODE.base) === 0 ? p.slice(MODE.base.length) : p.replace(/^\/+/, '');
  p = p.replace(/(^|\/)index\.html$/, '').replace(/\/+$/, '');
  var seg = p ? p.split('/') : [];
  m = /[?&]area=([A-Za-z0-9_-]+)/.exec(str(search));
  if (m) a = m[1];
  if (seg.length === 2 && seg[0] === 'watch') return { name: 'watch', slug: seg[1] };
  pg = !seg.length ? startPage(data) : (seg.length === 1 ? pageBySlug(data, seg[0]) : null);
  if (!pg || (seg.length && pg === startPage(data))) return { name: 'missing' };
  return { name: 'page', page: pg.id, area: a && hasBlock(pg, 'library') && areaOf(data, a) ? a : '' };
}
function currentRoute(data) {
  return MODE.path ? parsePath(window.location.pathname, window.location.search, data) : parseRoute(window.location.hash, data);
}
function routeKey(r) { return [r.name, r.slug || '', r.page || '', r.tab || '', r.id || '', r.area || ''].join('|'); }

function renderRoute(data, route, ctx) {
  var v, p;
  switch (route.name) {
    case 'page':
      p = pageById(data, route.page);
      if (!p || p.kind !== 'page') return viewMissing(data);
      if (ctx.lib) ctx.lib.area = route.area || '';
      return viewPage(data, p, ctx);
    case 'watch':
      v = videoBySlug(data, route.slug);
      return v && (isLive(v) || ctx.owner) ? viewWatch(data, v, ctx) : viewMissing(data);
    case 'studio': return viewStudio(data, route, ctx.st || {});
    default: return viewMissing(data);
  }
}
function renderShell(data, route, ctx) {
  ctx = ctx || {};
  return '<a class="skip" href="#main">Skip to the content</a>' + renderTop(data, route) +
    '<main id="main" tabindex="-1">' + renderRoute(data, route, ctx) + '</main>' + renderFoot(data, ctx);
}

/* The accent colour of the site, and a text colour that stays readable on it. */
function accentVars(hex) {
  hex = str(hex);
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return null;
  function lin(i) { var c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  var lum = 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5);
  return { accent: hex.toUpperCase(), ink: lum > 0.3 ? '#131A22' : '#F3F5F7' };
}

var FONT_LINK = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600&amp;family=Barlow+Condensed:wght@500;600;700;800&amp;family=JetBrains+Mono:wght@400;500&amp;display=swap">\n';
var LINE_SEPS = new RegExp('[' + String.fromCharCode(0x2028) + String.fromCharCode(0x2029) + ']', 'g');

/* The complete page for a given content. The build uses it, and so does "Publish changes":
   the same function, so a page saved from the Studio is the page as it was authored. */
function buildDocument(content, css, js) {
  var data = normalize(clone(content));
  var json = JSON.stringify(data).replace(/</g, '\\u003c').replace(LINE_SEPS, function (ch) { return ch.charCodeAt(0) === 0x2028 ? '\\u2028' : '\\u2029'; });
  var start = startPage(data), first = start.blocks.filter(function (b) { return !b.hidden && b.text; })[0];
  var desc = (first && fill(first.text, data)) || data.site.tagline || TITLE, av = accentVars(data.site.accent);
  return '<!DOCTYPE html>\n<html lang="en"' + (av ? ' style="--yellow:' + av.accent + ';--ink:' + av.ink + '"' : '') + '>\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + TITLE + '</title>\n<meta name="description" content="' + esc(desc.slice(0, 300)) + '">\n' + FONT_LINK +
    '<style id="site-css" data-h="' + fnv(css) + '">' + css + '</style>\n</head>\n<body>\n' +
    '<div id="app">' + renderShell(data, { name: 'page', page: start.id, area: '' }, {}) + '</div>\n' +
    '<div id="pubbar"></div>\n<div id="drawer"></div>\n<div id="modal"></div>\n<div id="toasts"></div>\n' +
    '<script type="application/json" id="site-data">' + json + '<\/script>\n' +
    '<script id="site-app" data-h="' + fnv(js) + '">' + js + '<\/script>\n</body>\n</html>\n';
}

/* ---------- the running page: state, events, player, editing ---------- */
var S = {
  data: null, dataJson: '', draft: null, dirty: false, edit: false,
  route: { name: 'page', page: '', area: '' }, lastKey: '',
  lib: { q: '', area: '', sort: 'new', unseen: false, seen: {} },
  bench: benchDefaults(),
  caps: { ready: false, canEdit: false, user: null, artifact: null, assets: null, downloads: null },
  st: { problems: [], publishing: false, assets: {}, uploading: {}, stale: null },
  P: { seen: {}, pos: {}, last: '' },
  auto: {}, timers: {}, undo: [], drawer: null, drawerKey: '', palette: null, plainOk: true, rendering: false,
  app: { open: false, prompt: null, done: false }, share: null
};

function content() { return S.caps.canEdit && S.draft ? S.draft : S.data; }
function editing() { return S.edit && S.caps.canEdit && S.route.name !== 'studio'; }
function viewCtx() {
  return {
    lib: S.lib, bench: S.bench, owner: S.caps.canEdit, edit: editing(),
    st: {
      ready: S.caps.ready, canEdit: S.caps.canEdit, problems: S.st.problems, assets: S.st.assets, uploading: S.st.uploading,
      canUpload: !!S.caps.assets, canDownload: !!S.caps.downloads, hasPrev: !!lsGet(LS.prev), published: S.data
    }
  };
}
function $(id) { return document.getElementById(id); }
function setText(id, text) { var el = $(id); if (el) el.textContent = text; }

function toast(msg, kind) {
  var box = $('toasts');
  if (!box) return;
  var t = document.createElement('div');
  t.className = 'toast' + (kind ? ' ' + kind : '');
  t.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(function () {
    t.classList.add('out');
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 400);
  }, kind === 'bad' ? 10000 : 4500);
}

/* ---------- rendering ---------- */
function applyAccent(data) {
  var av = accentVars(data.site.accent), st = document.documentElement.style;
  if (av) { st.setProperty('--yellow', av.accent); st.setProperty('--ink', av.ink); }
  else { st.removeProperty('--yellow'); st.removeProperty('--ink'); }
}
function renderAll(keepScroll) {
  var app = $('app');
  if (!app) return;
  var y = window.pageYOffset || 0;
  if ((S.route.name === 'studio' || S.edit) && S.caps.canEdit && !S.draft) S.draft = clone(S.data);
  if (S.st.problems.length && S.draft) S.st.problems = validate(normalize(clone(S.draft)));
  var data = content();
  if (S.route.name === 'page' && !pageById(data, S.route.page)) { S.route = parseRoute('', data); S.lastKey = routeKey(S.route); }
  S.lib.seen = S.P.seen;
  S.rendering = true;
  app.innerHTML = renderShell(data, S.route, viewCtx());
  S.rendering = false;
  document.documentElement.classList.toggle('editing', editing());
  applyAccent(data);
  afterRender();
  if (keepScroll) window.scrollTo(0, y);
}
function renderDrawer() {
  var el = $('drawer');
  if (!el) return;
  var key = S.drawer ? S.drawer.kind + ':' + S.drawer.id : '', same = !!key && key === S.drawerKey;
  var body = el.querySelector('.drawer-b'), top = same && body ? body.scrollTop : 0;
  var act = document.activeElement, keep = same && act && act.id && el.contains(act) ? act.id : '';
  el.innerHTML = S.caps.canEdit && S.draft && S.drawer ? drawerHtml(S.draft, S.drawer) : '';
  if (!el.innerHTML) S.drawer = null;
  S.drawerKey = S.drawer ? key : '';
  document.body.classList.toggle('has-drawer', !!S.drawer);
  body = el.querySelector('.drawer-b');
  if (body && top) body.scrollTop = top;
  var target = keep ? $(keep) : (S.drawer && !same ? el.querySelector('.drawer') : null);
  if (target && el.contains(target)) { try { target.focus({ preventScroll: true }); } catch (e) { /* focus stays where it was */ } }
}
function renderModal() {
  var el = $('modal');
  if (el) el.innerHTML = S.caps.canEdit && S.draft && S.palette ? paletteHtml(S.draft, S.palette) : '';
}
function afterRender() {
  updateChrome();
  decorate();
  initCounters();
  var n = S.route.name;
  if (n === 'watch') setupPlayer();
  if (n === 'studio' && S.route.tab === 'files' && S.caps.assets && !S.st.assets.list && !S.st.assets.loading && !S.st.assets.error) loadAssets();
  if (!S.plainOk && editing()) {
    var eds = document.querySelectorAll('[data-ed]');
    for (var i = 0; i < eds.length; i++) eds[i].setAttribute('contenteditable', 'true');
  }
  if (!S.timers.sld) S.timers.sld = setTimeout(function () { document.documentElement.classList.add('sld-done'); }, 2800);
}
function updateChrome() {
  var act = $('top-act');
  if (act) {
    act.innerHTML = !S.caps.canEdit ? (appOn() ? appButton(content()) : '') :
      (S.route.name !== 'studio' ? '<button type="button" class="btn sm edit-btn' + (S.edit ? ' on' : '') + '" data-act="edit-toggle" aria-pressed="' + (S.edit ? 'true' : 'false') + '">' + (S.edit ? ICON.check + 'Done editing' : ICON.edit + 'Edit') + '</button>' : '') +
      '<a class="btn sm studio-btn' + (S.route.name === 'studio' ? ' on' : '') + '" href="#studio">Studio</a>';
  }
  renderPubbar();
}
function renderPubbar() {
  var bar = $('pubbar');
  if (!bar) return;
  var stale = S.st.stale, show = S.caps.canEdit && ((S.draft && S.dirty) || stale);
  document.body.classList.toggle('has-pubbar', !!show);
  if (!show) { bar.className = ''; bar.innerHTML = ''; return; }
  bar.className = 'on';
  if (stale && !(S.draft && S.dirty)) {
    bar.innerHTML = '<div class="wrap pubbar-in"><p><b>An older draft was found.</b> It was saved before the site was last updated.</p><div class="btns">' +
      '<button type="button" class="btn sm" data-act="stale-drop" data-confirm="1">Delete it</button>' +
      '<button type="button" class="btn sm pri" data-act="stale-load">Load it</button></div></div>';
    return;
  }
  bar.innerHTML = '<div class="wrap pubbar-in"><p><b>Unpublished changes.</b> Visitors still see the published site.</p><div class="btns">' +
    '<button type="button" class="btn sm" data-act="undo"' + (S.undo.length ? '' : ' disabled') + '>Undo</button>' +
    '<button type="button" class="btn sm" data-act="discard" data-confirm="1">Discard all</button>' +
    '<button type="button" class="btn sm pri" data-act="publish"' + (S.st.publishing ? ' disabled' : '') + '>' + (S.st.publishing ? 'Publishing…' : 'Publish changes') + '</button></div></div>';
}

/* ---------- each visitor's own progress, kept in the browser ---------- */
function saveP() { lsSet(LS.progress, S.P); }
function setSeen(id, on) {
  if (on) S.P.seen[id] = Date.now(); else delete S.P.seen[id];
  saveP();
  decorate();
}
function decorate() {
  var seen = S.P.seen, i, els, el, data = content();
  els = document.querySelectorAll('[data-vid]');
  for (i = 0; i < els.length; i++) els[i].classList.toggle('seen', !!seen[els[i].getAttribute('data-vid')]);
  els = document.querySelectorAll('.seen-btn');
  for (i = 0; i < els.length; i++) {
    var on = !!seen[els[i].getAttribute('data-id')], sp = els[i].querySelector('span');
    els[i].classList.toggle('on', on);
    els[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    if (sp) sp.textContent = on ? L(data, 'seen') : L(data, 'markSeen');
  }
  el = $('resume');
  if (el) {
    var v = S.P.last ? videoById(data, S.P.last) : null, pos = v ? +S.P.pos[v.id] || 0 : 0;
    el.innerHTML = v && isLive(v) && pos > 5 && !seen[v.id]
      ? '<div class="wrap"><a class="resume" href="' + epHref(v) + '">' + ICON.play + '<span><small>' + esc(L(data, 'resume')) + ' · ' + fmtTime(pos) + '</small>' + esc(v.title) + '</span>' + ICON.arrow + '</a></div>' : '';
  }
}

/* ---------- player ---------- */
function hideCover() {
  var c = document.querySelector('.stage-cover');
  if (c) c.hidden = true;
}
function markChapter(t) {
  var list = $('chapters');
  if (!list) return;
  var items = list.querySelectorAll('button[data-t]'), cur = -1, i;
  for (i = 0; i < items.length; i++) if (+items[i].getAttribute('data-t') <= t + 0.25) cur = i;
  for (i = 0; i < items.length; i++) items[i].parentNode.classList.toggle('cur', i === cur);
}
function setupPlayer() {
  var art = document.querySelector('[data-watch]'), p = $('player');
  if (!art || !p) return;
  var id = art.getAttribute('data-watch'), saved = +S.P.pos[id] || 0, lastSave = 0;
  p.addEventListener('loadedmetadata', function () {
    if (saved > 5 && isFinite(p.duration) && saved < p.duration - 8) { try { p.currentTime = saved; } catch (e) { /* stays at the start */ } }
  });
  p.addEventListener('play', function () { hideCover(); S.P.last = id; });
  p.addEventListener('timeupdate', function () {
    markChapter(p.currentTime);
    if (Math.abs(p.currentTime - lastSave) >= 5) {
      lastSave = p.currentTime;
      S.P.pos[id] = Math.floor(p.currentTime);
      S.P.last = id;
      saveP();
    }
  });
  p.addEventListener('ended', function () {
    delete S.P.pos[id];
    setSeen(id, true);
    var n = $('nextup');
    if (n) n.hidden = false;
  });
}
function playerFail() {
  var msg = $('stage-msg'), art = document.querySelector('[data-watch]');
  if (!msg || !art) return;
  var data = content(), v = videoById(data, art.getAttribute('data-watch')), yt = v ? safeUrl(v.links.youtube) : '';
  msg.hidden = false;
  msg.textContent = L(data, 'loadFail') + ' ';
  if (yt) {
    var a = document.createElement('a');
    a.href = yt; a.target = '_blank'; a.rel = 'noopener'; a.textContent = L(data, 'onYouTube');
    msg.appendChild(a);
  }
}
/* On the public website a chapter of a YouTube video reloads the player at that moment. The visitor presses play:
   a play that starts by itself would not be counted as a view by YouTube. */
function playYouTube(t) {
  var box = $('yt-box'), id = box ? box.getAttribute('data-yt') : '';
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return false;
  t = Math.max(0, Math.floor(+t || 0));
  box.innerHTML = ytFrame(id, box.getAttribute('data-title'), t);
  var msg = $('stage-msg');
  if (msg) { msg.hidden = false; msg.textContent = L(content(), 'ytStart').replace('{time}', fmtTime(t)); }
  var r = box.getBoundingClientRect(), vh = window.innerHeight || document.documentElement.clientHeight;
  if ((r.top < 0 || r.bottom > vh) && box.scrollIntoView) box.scrollIntoView({ block: r.height > vh ? 'start' : 'center', behavior: 'smooth' });
  markChapter(t);
  return true;
}
function playNow(t) {
  var p = $('player');
  if (!p) { playYouTube(t); return; }
  hideCover();
  try {
    if (t != null) p.currentTime = t;
    var r = p.play();
    if (r && r.catch) r.catch(function () { /* the visitor can press play */ });
  } catch (e) { /* the visitor can press play */ }
}

/* ---------- library and bench ---------- */
function updateLib() {
  var data = content(), all = libraryVideos(data);
  S.lib.seen = S.P.seen;
  var list = filterVideos(data, all, S.lib), g = $('lib-grid');
  if (g) g.innerHTML = libGrid(data, list, S.lib);
  setText('lib-count', libCount(data, list, all));
  decorate();
}
function updateCurve() {
  var b = S.bench, out = $('curve-out');
  setText('bench-m-v', num(b.m, 1) + ' × GS');
  setText('bench-tms-v', num(b.tms, 2));
  setText('bench-err-v', tidy(b.err) + ' %');
  setText('curve-name', CURVES[b.curve].name);
  var segs = document.querySelectorAll('[data-act="bench-curve"]');
  for (var i = 0; i < segs.length; i++) {
    var on = segs[i].getAttribute('data-id') === b.curve;
    segs[i].classList.toggle('on', on);
    segs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  if (out) out.innerHTML = curveOut(b);
}
/* The tools added later share one way of refreshing: the figures beside the sliders, the pressed buttons, the results. */
function updateBench(kind) {
  var b = S.bench, i, o;
  (TOOL_KEYS[kind] || []).forEach(function (k) { if (BENCH_SHOW[k]) setText('bench-' + k + '-v', BENCH_SHOW[k](b)); });
  var picks = document.querySelectorAll('[data-act="bench-pick"]');
  for (i = 0; i < picks.length; i++) {
    var on = String(b[picks[i].getAttribute('data-key')]) === picks[i].getAttribute('data-id');
    picks[i].classList.toggle('on', on);
    picks[i].setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  (BENCH_OUTS[kind] || []).forEach(function (p) { o = $(p[0]); if (o) o.innerHTML = p[1](b); });
  if (BENCH_AFTER[kind]) BENCH_AFTER[kind](b);
}
/* A chart drawn for a wide screen is drawn again on a narrow one, and the other way round. */
function redrawCharts() {
  /* nothing has changed for the reader: a screen reader is not made to read the results out again */
  var outs = document.querySelectorAll('.tool-out'), i;
  for (i = 0; i < outs.length; i++) outs[i].setAttribute('aria-live', 'off');
  if ($('curve-out')) updateCurve();
  Object.keys(BENCH_OUTS).forEach(function (k) { if ($(BENCH_OUTS[k][0][0])) updateBench(k); });
  setTimeout(function () { for (var j = 0; j < outs.length; j++) outs[j].setAttribute('aria-live', 'polite'); }, 400);
}
function updateClock() {
  var out = $('clock-out'), chips = document.querySelectorAll('[data-act="bench-sym"]');
  for (var i = 0; i < chips.length; i++) {
    var on = chips[i].getAttribute('data-id') === S.bench.sym;
    chips[i].classList.toggle('on', on);
    chips[i].setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  if (out) out.innerHTML = clockOut(S.bench);
}

/* ---------- the draft: saving, undo ---------- */
function persistDraft() {
  /* while a publish is on its way, the stored draft carries its marker and is left alone */
  if (S.st.publishing) return;
  S.dirty = !!S.draft && JSON.stringify(S.draft) !== S.dataJson;
  if (S.draft && S.dirty) lsSet(LS.draft, { base: S.data.rev, data: S.draft, at: Date.now() });
  else lsSet(LS.draft, null);
}
function touch() {
  clearTimeout(S.timers.touch);
  S.timers.touch = setTimeout(function () {
    persistDraft();
    if (S.st.problems.length && S.draft) {
      S.st.problems = validate(normalize(clone(S.draft)));
      var box = document.querySelector('.st-problems');
      if (box && !S.st.problems.length && box.parentNode) box.parentNode.removeChild(box);
    }
    renderPubbar();
  }, 250);
}
function touchNow() { clearTimeout(S.timers.touch); persistDraft(); }
/* Remember the draft as it is now, so the next change can be undone. */
function snap() {
  if (!S.draft) return;
  var j = JSON.stringify(S.draft);
  if (S.undo[S.undo.length - 1] === j) return;
  S.undo.push(j);
  if (S.undo.length > 40) S.undo.shift();
}
function undo() {
  if (!S.undo.length) return;
  var now = JSON.stringify(S.draft), j = S.undo.pop();
  while (j === now && S.undo.length) j = S.undo.pop();
  S.draft = JSON.parse(j);
  touchNow();
  refresh();
}
/* Redraw everything after a change of structure. */
function refresh() {
  touchNow();
  renderAll(true);
  renderDrawer();
  renderModal();
}
function restoreDraft() {
  var d = lsGet(LS.draft);
  if (!d || !d.data) return;
  if (d.publishing && d.publishing === S.data.rev) {
    lsSet(LS.draft, null);
    toast('Published. The site is updated.', 'good');
    return;
  }
  if (d.base !== S.data.rev) { S.st.stale = d; return; }
  S.draft = normalize(d.data);
  S.dirty = JSON.stringify(S.draft) !== S.dataJson;
  if (!S.dirty) { S.draft = null; lsSet(LS.draft, null); }
}

/* ---------- addresses into the content ---------- */
function locate(bind) {
  var p = str(bind).split(':'), d = S.draft, hit;
  if (!d) return null;
  if (p[0] === 'site') return { o: d.site, path: p[1], kind: 'site' };
  if (p[0] === 'label') return { o: d.site.labels, path: p[1], kind: 'label' };
  if (p[0] === 'video') { hit = videoById(d, p[1]); return hit ? { o: hit, path: p[2], kind: 'video' } : null; }
  if (p[0] === 'block') { hit = findBlock(d, p[1]); return hit ? { o: hit.block, path: p[2], kind: 'block' } : null; }
  if (p[0] === 'page') { hit = pageById(d, p[1]); return hit ? { o: hit, path: p[2], kind: 'page' } : null; }
  if (p[0] === 'area') { hit = d.areas[+p[1]]; return hit ? { o: hit, path: p[2], kind: 'area' } : null; }
  return null;
}
function getAt(o, path) {
  var ks = str(path).split('.');
  for (var i = 0; i < ks.length; i++) { if (o == null) return undefined; o = o[ks[i]]; }
  return o;
}
function setAt(o, path, val) {
  var ks = str(path).split('.');
  for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
  o[ks[ks.length - 1]] = val;
}
function arrayAt(bind) {
  var loc = locate(bind), a = loc ? getAt(loc.o, loc.path) : null;
  return Array.isArray(a) ? a : null;
}
function uniqueSlug(base, list, selfId) {
  var slug = base, n = 2;
  function taken(s) { return list.some(function (x) { return x.id !== selfId && x.slug === s; }); }
  while (taken(slug)) slug = base + '-' + (n++);
  return slug;
}
function readField(el) {
  var kind = el.getAttribute('data-kind') || 'text', raw = str(el.value);
  if (kind === 'bool') return !!el.checked;
  if (kind === 'lines') return raw.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  if (kind === 'tags') return raw.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  if (kind === 'chapters') return parseChapters(raw);
  if (kind === 'num') return raw.trim() === '' || isNaN(+raw) ? null : Math.max(0, Math.round(+raw));
  return raw;
}
function syncSlugUi(prefix, slug) {
  var code = $('st-slug'), view = $('st-view');
  if (code) code.textContent = prefix + slug;
  if (view) view.setAttribute('href', prefix + slug);
}
function inDrawer(el) { return !!(el.closest && el.closest('#drawer')); }
function previewSoon() {
  clearTimeout(S.timers.preview);
  S.timers.preview = setTimeout(function () { renderAll(true); }, 180);
}
/* A form field changed: write it into the draft. */
function applyBind(el, final) {
  var d = S.draft, bind = el.getAttribute('data-bind'), loc = locate(bind);
  if (!d || !loc) return;
  var kind = el.getAttribute('data-kind') || 'text', val = readField(el), t, f;
  if (kind === 'slug') {
    if (!final) return;
    val = loc.kind === 'page' ? safeSlug(val) : slugify(val);
  }
  if (kind === 'time') {
    if (!final) return;
    t = parseTime(val);
    val = t == null ? '' : fmtTime(t);
    el.value = val;
  }
  if (kind === 'date' && val && !/^\d{4}-\d{2}-\d{2}$/.test(val)) return;
  if (kind === 'color') {
    if (!/^#[0-9a-fA-F]{6}$/.test(val)) return;
    val = val.toUpperCase() === '#FFC400' ? '' : val.toUpperCase();
  }
  if (kind === 'target' && val === 'url') val = 'https://';
  if (kind === 'num' && val == null && loc.kind === 'block') val = 0;
  if (loc.path === 'slug' && loc.kind === 'video') {
    val = uniqueSlug(val || loc.o.id, d.videos, loc.o.id);
    el.value = val; loc.o.slug = val; delete S.auto[loc.o.id]; syncSlugUi('#v-', val);
  } else if (loc.path === 'slug' && loc.kind === 'page') {
    val = uniqueSlug(val || loc.o.id, realPages(d), loc.o.id);
    el.value = val; loc.o.slug = val; delete S.auto[loc.o.id]; setText('pg-slug', '#' + val);
    fixAddress();
  } else {
    var was = getAt(loc.o, loc.path);
    setAt(loc.o, loc.path, val);
    /* a new page's title follows its name until the title is written by hand */
    if (loc.kind === 'page' && loc.path === 'label' && S.auto[loc.o.id] && loc.o.blocks[0] && loc.o.blocks[0].type === 'head' && loc.o.blocks[0].title === was) loc.o.blocks[0].title = val;
    if (loc.kind === 'video' && loc.path === 'title') {
      setText('st-h', val || 'New video');
      if (S.auto[loc.o.id]) {
        loc.o.slug = uniqueSlug(slugify(val) || loc.o.id, d.videos, loc.o.id);
        f = $(fid('video:' + loc.o.id + ':slug'));
        if (f) f.value = loc.o.slug;
        syncSlugUi('#v-', loc.o.slug);
      }
    }
    if (loc.kind === 'page' && loc.path === 'label' && S.auto[loc.o.id] && loc.o.kind === 'page') {
      loc.o.slug = uniqueSlug(safeSlug(val) || loc.o.id, realPages(d), loc.o.id);
      f = $(fid('page:' + loc.o.id + ':slug'));
      if (f) f.value = loc.o.slug;
      setText('pg-slug', '#' + loc.o.slug);
      fixAddress();
    }
  }
  touch();
  if (inDrawer(el)) {
    if (final && (kind === 'target' || kind === 'redraw' || kind === 'bool' || kind === 'color' || el.tagName === 'SELECT')) { touchNow(); renderAll(true); renderDrawer(); }
    else previewSoon();
  } else if (kind === 'color') { applyAccent(d); }
  else if (bind.indexOf('site:brand.') === 0) {
    var br = document.querySelector('.top .brand');
    if (br) br.innerHTML = brandHtml(d);
  }
}
/* The address bar follows a page whose link name was changed while it is open. */
function fixAddress() {
  if (S.route.name !== 'page' || !S.draft) return;
  var p = pageById(S.draft, S.route.page);
  if (!p) return;
  var want = '#' + p.slug + (S.route.area ? '-' + S.route.area : '');
  if (window.location.hash !== want) { try { window.history.replaceState(null, '', want); } catch (e) { /* the address stays as it was */ } }
}

/* ---------- typing on the page ---------- */
var NBSP = String.fromCharCode(160);
function edValue(el) {
  var multi = el.getAttribute('data-multi'), t = multi ? str(el.innerText) : str(el.textContent);
  t = t.replace(/\r/g, '').split(NBSP).join(' ');
  return multi ? t.replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '') : t.replace(/\s*\n\s*/g, ' ');
}
function onEdInput(el) {
  var loc = locate(el.getAttribute('data-ed')), v = edValue(el);
  if (!loc) return;
  /* a browser can leave a line break behind in an emptied text: clear it so the grey hint shows again */
  if (v === '' && el.childNodes.length) el.textContent = '';
  setAt(loc.o, loc.path, v);
  touch();
  if (S.drawer) { clearTimeout(S.timers.drawer); S.timers.drawer = setTimeout(renderDrawer, 400); }
}
function focusEd(bind, atEnd) {
  var el = document.querySelector('[data-ed="' + bind + '"]');
  if (!el) return;
  el.focus();
  try {
    var r = document.createRange(), sel = window.getSelection();
    r.selectNodeContents(el);
    r.collapse(!atEnd);
    sel.removeAllRanges();
    sel.addRange(r);
  } catch (e) { /* the caret stays where the browser put it */ }
}
function onEdKey(e, el) {
  var listBind = el.getAttribute('data-li'), bind = el.getAttribute('data-ed'), list, i;
  if (e.key === 'Escape') { el.blur(); return; }
  if (e.key === 'Enter' && !el.getAttribute('data-multi')) {
    e.preventDefault();
    if (!listBind) { el.blur(); return; }
    list = arrayAt(listBind); i = +bind.slice(bind.lastIndexOf('.') + 1);
    if (!list) return;
    snap();
    list[i] = edValue(el);
    list.splice(i + 1, 0, '');
    refresh();
    focusEd(listBind + '.' + (i + 1), false);
    return;
  }
  if (e.key === 'Backspace' && listBind && edValue(el) === '') {
    e.preventDefault();
    list = arrayAt(listBind); i = +bind.slice(bind.lastIndexOf('.') + 1);
    if (!list) return;
    snap();
    list.splice(i, 1);
    refresh();
    if (list.length) focusEd(listBind + '.' + Math.max(0, i - 1), true);
  }
}
function onPaste(e) {
  var el = e.target && e.target.closest ? e.target.closest('[data-ed]') : null;
  if (!el || S.plainOk) return;
  e.preventDefault();
  var text = (e.clipboardData || window.clipboardData).getData('text');
  try { document.execCommand('insertText', false, text); } catch (err) { /* nothing pasted */ }
}

/* ---------- uploads ---------- */
var MIME = { mp4: 'video/mp4', webm: 'video/webm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf' };
var IMG_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
var UP_OK = { video: ['video/mp4', 'video/webm'], poster: IMG_TYPES, portrait: IMG_TYPES, blockimg: IMG_TYPES, vfile: ['application/pdf', 'image/png', 'image/jpeg'] };
var MAX_UPLOAD = 20 * 1048576;
function upStatus(kind, msg, bad) {
  S.st.uploading[kind] = msg;
  var el = $('st-up-' + kind);
  if (el) { el.textContent = msg; el.classList.toggle('bad', !!bad); }
  else toast(msg, bad ? 'bad' : '');
}
function uploadError(e) {
  var code = e && e.code;
  if (code === 'too_large') return 'That file is over the 20 MB limit.';
  if (code === 'unsupported_type') return 'That file type cannot be stored. Use MP4 or WebM for video, PNG or JPEG for images, PDF for documents.';
  if (code === 'quota_or_state') return 'The site storage is full, or the site is not ready for uploads. Delete unused files under Files, then try again.';
  if (code === 'rate_limited') return 'Too many uploads in a short time. Wait a minute and try again.';
  if (code === 'not_granted' || code === 'capability_disabled' || code === 'capability_removed' || code === 'upstream_auth') return 'Uploading is not available in this view. Reload the page and try again.';
  return 'The upload did not finish. Check your connection and try again.';
}
function probeVideo(file) {
  return new Promise(function (resolve) {
    var url, done = false, v = document.createElement('video');
    function fin(meta) {
      if (done) return;
      done = true;
      try { URL.revokeObjectURL(url); } catch (e) { /* nothing to release */ }
      resolve(meta);
    }
    try { url = URL.createObjectURL(file); } catch (e) { resolve(null); return; }
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = function () { fin({ duration: v.duration, w: v.videoWidth, h: v.videoHeight }); };
    v.onerror = function () { fin(null); };
    setTimeout(function () { fin(null); }, 8000);
    v.src = url;
  });
}
function nearestAspect(w, h) {
  if (!w || !h) return '';
  var r = w / h, best = '', gap = 9, opts = { '1:1': 1, '16:9': 16 / 9, '9:16': 9 / 16, '4:5': 0.8, '4:3': 4 / 3 };
  Object.keys(opts).forEach(function (k) { var g = Math.abs(opts[k] - r); if (g < gap) { gap = g; best = k; } });
  return best;
}
function doUpload(kind, blob, type, id, name) {
  var probe = kind === 'video' ? probeVideo(blob) : Promise.resolve(null);
  upStatus(kind, 'Uploading' + (name ? ' ' + name : '') + ' (' + fmtBytes(blob.size) + '). Keep this page open.');
  return probe.then(function (meta) {
    return S.caps.assets.upload(blob, { type: type }).then(function (res) { return { res: res, meta: meta }; });
  }).then(function (r) {
    /* the draft may have been undone or discarded while the file was on its way */
    if (!S.draft) S.draft = clone(S.data);
    var d = S.draft, res = r.res, meta = r.meta, v = id ? videoById(d, id) : null, hit = id ? findBlock(d, id) : null;
    var title = str(name).replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
    snap();
    if (kind === 'video' && v) {
      v.media.file = res.id; v.media.size = res.sizeBytes || blob.size;
      if (meta && isFinite(meta.duration) && meta.duration > 0) v.duration = fmtTime(meta.duration);
      if (meta && nearestAspect(meta.w, meta.h)) v.media.aspect = nearestAspect(meta.w, meta.h);
    } else if (kind === 'poster' && v) v.media.poster = res.id;
    else if (kind === 'portrait') d.site.presenter.portrait = res.id;
    else if (kind === 'blockimg' && hit) hit.block.file = res.id;
    else if (kind === 'vfile' && v) v.files.push({ title: title || 'Download', file: res.id });
    S.st.uploading[kind] = 'Uploaded. It goes live when you publish.';
    S.st.assets = {};
    if (!$('st-up-' + kind)) toast('Uploaded. It goes live when you publish.', 'good');
    refresh();
  }).catch(function (e) {
    upStatus(kind, uploadError(e), true);
  });
}
function onUpload(input) {
  var kind = input.getAttribute('data-upload'), file = input.files && input.files[0], id = input.getAttribute('data-id') || '';
  input.value = '';
  if (!file) return;
  if (kind === 'backup') { loadBackupFile(file); return; }
  if (!S.caps.assets) { upStatus(kind, 'Uploading is not available in this view.', true); return; }
  var ext = (file.name.match(/\.([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase(), type = MIME[ext] || '';
  if (!type || (UP_OK[kind] || []).indexOf(type) < 0) {
    upStatus(kind, kind === 'video' ? 'Choose an MP4 or WebM file.' : kind === 'vfile' ? 'Choose a PDF, PNG or JPEG file.' : 'Choose a PNG, JPEG or WebP image.', true);
    return;
  }
  if (file.size > MAX_UPLOAD) {
    upStatus(kind, 'This file is ' + fmtBytes(file.size) + '. The site takes files up to 20 MB. ' +
      (kind === 'video' ? 'Paste the YouTube link instead, or send the file to Claude in the chat and ask for a smaller copy.' : 'Choose a smaller file.'), true);
    return;
  }
  doUpload(kind, file, type, id, file.name);
}
function captureFrame(id) {
  var vid = $('st-preview');
  if (!S.caps.assets) { upStatus('poster', 'Uploading is not available in this view.', true); return; }
  if (!vid || !vid.videoWidth) { upStatus('poster', 'Start the player and stop on the frame you want, then press the button again.', true); return; }
  var w = Math.min(1280, vid.videoWidth), h = Math.round(w * vid.videoHeight / vid.videoWidth), c = document.createElement('canvas');
  c.width = w; c.height = h;
  try {
    c.getContext('2d').drawImage(vid, 0, 0, w, h);
    c.toBlob(function (blob) {
      if (!blob) { upStatus('poster', 'The frame could not be read. Upload an image instead.', true); return; }
      doUpload('poster', blob, 'image/jpeg', id, 'frame.jpg');
    }, 'image/jpeg', 0.86);
  } catch (e) {
    upStatus('poster', 'The frame could not be read. Upload an image instead.', true);
  }
}
function loadAssets() {
  if (!S.caps.assets) return;
  S.st.assets = { loading: true };
  S.caps.assets.list().then(function (r) {
    S.st.assets = { list: (r && r.assets) || [], usage: (r && r.usage) || {} };
  }).catch(function (e) {
    S.st.assets = { error: uploadError(e) };
  }).then(function () {
    if (S.route.name === 'studio' && S.route.tab === 'files') renderAll(true);
  });
}

/* ---------- backup and publish ---------- */
function adoptDraft(parsed, msg) {
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.videos) || !parsed.site) {
    toast('That does not look like a backup of this site.', 'bad');
    return;
  }
  snap();
  var next = normalize(parsed);
  next.rev = S.data.rev;
  S.draft = next;
  S.auto = {};
  refresh();
  toast(msg || 'Backup loaded as a draft. Review it, then publish.', 'good');
}
function loadBackupFile(file) {
  var fr = new FileReader();
  fr.onload = function () {
    try { adoptDraft(JSON.parse(str(fr.result))); } catch (e) { toast('That file could not be read as a backup.', 'bad'); }
  };
  fr.onerror = function () { toast('That file could not be read.', 'bad'); };
  fr.readAsText(file);
}
function ownSource(id) {
  var el = $(id);
  if (!el) return null;
  var t = el.textContent || '';
  return fnv(t) === el.getAttribute('data-h') ? t : null;
}
function publishError(code) {
  if (code === 'conflict') return 'The site was updated while you were editing. The page is reloading to the newer version. Your draft is kept: press Publish again after it reloads.';
  if (code === 'rate_limited') return 'Too many publishes in a short time. Wait a minute, then publish once.';
  if (code === 'too_large') return 'The page has grown too large to save. Tell Claude in the chat.';
  if (code === 'not_writer' || code === 'not_granted' || code === 'not_declared' || code === 'consent_required' || code === 'capability_disabled' || code === 'capability_removed') {
    return 'You cannot publish from this view. Open Studio, Backup, press "Copy the content" and send it to Claude in the chat to publish it.';
  }
  if (code === 'invalid_content' || code === 'transform_error') return 'The page could not be saved. Open Studio, Backup, press "Copy the content" and send it to Claude in the chat.';
  return 'Publishing did not go through. Check your connection and try again.';
}
function publish() {
  if (S.st.publishing || !S.draft) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  touchNow();
  if (!S.caps.artifact) { toast(publishError('not_granted'), 'bad'); return; }
  var data = normalize(clone(S.draft)), problems = validate(data);
  S.st.problems = problems;
  if (problems.length) {
    toast('Some details need fixing before publishing.', 'bad');
    if (S.route.name === 'studio') { renderAll(false); window.scrollTo(0, 0); } else window.location.hash = '#studio';
    return;
  }
  var css = ownSource('site-css'), js = ownSource('site-app');
  if (css == null || js == null) { toast(publishError('invalid_content'), 'bad'); return; }
  data.rev = (S.data.rev || 0) + 1;
  data.updated = todayIso();
  var html = buildDocument(data, css, js);
  lsSet(LS.prev, S.data);
  lsSet(LS.draft, { base: S.data.rev, publishing: data.rev, data: S.draft, at: Date.now() });
  S.st.publishing = true;
  renderPubbar();
  function attempt(n) {
    S.caps.artifact.publish(html).then(function () {
      lsSet(LS.draft, null);
      try { window.sessionStorage.setItem('ehv.flash', 'Published. The site is updated.'); } catch (e) { /* no flash message */ }
      /* The viewer normally reloads the page now. If it does not, carry on with the new content. */
      setTimeout(function () {
        try { window.sessionStorage.removeItem('ehv.flash'); } catch (e) { /* nothing stored */ }
        S.data = data; S.dataJson = JSON.stringify(data); S.draft = null; S.dirty = false; S.st.publishing = false; S.auto = {}; S.undo = [];
        S.drawer = null; S.palette = null;
        renderAll(true); renderDrawer(); renderModal();
        toast('Published. The site is updated.', 'good');
      }, 3000);
    }).catch(function (e) {
      var code = e && e.code;
      if ((!code || code === 'upstream_error') && n === 0) { setTimeout(function () { attempt(1); }, 1200 + Math.random() * 1500); return; }
      S.st.publishing = false;
      touchNow();
      renderPubbar();
      toast(publishError(code), 'bad');
    });
  }
  attempt(0);
}
function discardDraft() {
  S.draft = null;
  S.dirty = false; S.auto = {}; S.undo = []; S.st.problems = []; S.drawer = null; S.palette = null;
  lsSet(LS.draft, null);
  renderAll(true); renderDrawer(); renderModal();
  toast('Draft discarded. The site is as published.');
}

/* ---------- actions on sections, pages and lists ---------- */
function move(list, i, dir) {
  var j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  var x = list[i]; list[i] = list[j]; list[j] = x;
}
function goTo(hash) {
  if (MODE.path) { window.location.assign(hash); return; }
  if (window.location.hash === hash) { S.lastKey = ''; onRoute(); } else window.location.hash = hash;
}
function flashBlock(id) {
  var el = document.querySelector('[data-blk="' + id + '"]');
  if (!el) return;
  try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); }
  el.classList.add('flash');
  setTimeout(function () { el.classList.remove('flash'); }, 1600);
}
function editAct(act, el, e) {
  var d = S.draft, id = el.getAttribute('data-id') || '', dir = +el.getAttribute('data-dir'), hit, pg, i, list, nb, path = el.getAttribute('data-path');
  if (!S.caps.canEdit) return false;
  if (act === 'edit-toggle') {
    S.edit = !S.edit;
    if (!S.edit) { S.drawer = null; S.palette = null; }
    renderAll(true); renderDrawer(); renderModal();
    return true;
  }
  if (!d) return false;
  switch (act) {
    case 'undo': undo(); return true;
    case 'drawer-close': S.drawer = null; renderDrawer(); return true;
    case 'pal-close':
      if (el.classList.contains('modal') && e.target.closest('.modal-in')) return true;
      S.palette = null; renderModal(); return true;
    case 'blk-opt': S.drawer = { kind: 'block', id: id }; renderDrawer(); return true;
    case 'page-opt': S.drawer = { kind: 'page', id: id }; renderDrawer(); return true;
    case 'vid-chapters': S.drawer = { kind: 'chapters', id: id }; renderDrawer(); return true;
    case 'blk-add': S.palette = { page: el.getAttribute('data-page'), after: el.getAttribute('data-after') || '' }; renderModal(); return true;
    case 'blk-new':
      pg = S.palette ? pageById(d, S.palette.page) : null;
      if (!pg) return true;
      snap();
      nb = newBlock(el.getAttribute('data-type'));
      if (nb.type === 'cta' && nb.buttons[0] && libraryPage(d)) nb.buttons[0].to = 'page:' + libraryPage(d).id;
      i = -1;
      pg.blocks.forEach(function (b, k) { if (b.id === S.palette.after) i = k; });
      pg.blocks.splice(i + 1, 0, nb);
      S.palette = null;
      refresh();
      flashBlock(nb.id);
      return true;
    case 'blk-move': hit = findBlock(d, id); if (hit) { snap(); move(hit.page.blocks, hit.index, dir); refresh(); flashBlock(id); } return true;
    case 'blk-hide': hit = findBlock(d, id); if (hit) { snap(); hit.block.hidden = !hit.block.hidden; refresh(); } return true;
    case 'blk-dup':
      hit = findBlock(d, id);
      if (!hit) return true;
      if (BLOCKS[hit.block.type].once) { toast('A page can hold this kind of section once.', 'bad'); return true; }
      snap();
      nb = clone(hit.block); nb.id = uid('b');
      hit.page.blocks.splice(hit.index + 1, 0, nb);
      refresh(); flashBlock(nb.id);
      return true;
    case 'blk-del':
      hit = findBlock(d, id);
      if (hit) { snap(); hit.page.blocks.splice(hit.index, 1); if (S.drawer && S.drawer.id === id) S.drawer = null; refresh(); toast('Section deleted. Undo brings it back.'); }
      return true;
    case 'page-edit':
      pg = pageById(d, id);
      if (e && e.preventDefault) e.preventDefault();
      if (pg) { S.edit = true; goTo(pageHref(d, pg)); }
      return true;
    case 'page-new':
      snap();
      pg = normPage({ id: uid('p'), label: 'New page', nav: true, blocks: [{ type: 'head', title: 'New page', text: 'A short introduction to this page.' }, { type: 'text', title: '', text: 'Write your text here. Leave an empty line between paragraphs.' }] });
      pg.slug = uniqueSlug('new-page', realPages(d), pg.id);
      S.auto[pg.id] = true;
      d.pages.push(pg);
      touchNow();
      S.edit = true;
      S.drawer = { kind: 'page', id: pg.id };
      goTo(pageHref(d, pg));
      renderDrawer();
      return true;
    case 'page-newlink':
      snap();
      pg = normPage({ id: uid('p'), kind: 'link', label: 'New link', href: 'https://', nav: true });
      d.pages.push(pg);
      S.drawer = { kind: 'page', id: pg.id };
      refresh();
      return true;
    case 'page-move':
      for (i = 0; i < d.pages.length; i++) if (d.pages[i].id === id) { snap(); move(d.pages, i, dir); break; }
      refresh();
      return true;
    case 'page-start':
      for (i = 0; i < d.pages.length; i++) if (d.pages[i].id === id) { snap(); pg = d.pages.splice(i, 1)[0]; d.pages.unshift(pg); break; }
      refresh();
      toast('This is now the start page.');
      return true;
    case 'page-del':
      pg = pageById(d, id);
      if (!pg) return true;
      if (pg.kind === 'page' && realPages(d).length < 2) { toast('The site needs at least one page.', 'bad'); return true; }
      snap();
      d.pages = d.pages.filter(function (x) { return x.id !== id; });
      if (S.drawer && S.drawer.id === id) S.drawer = null;
      touchNow();
      if (S.route.name === 'page' && S.route.page === id) goTo('#studio-pages'); else refresh();
      renderDrawer();
      toast('Deleted. Undo brings it back.');
      return true;
    case 'arr-add':
      list = arrayAt(path);
      if (!list) return true;
      snap();
      list.push({ button: { label: 'New button', to: '', pri: false }, stat: { kind: 'custom', value: '', label: '' }, item: { title: 'New card', text: '' } }[el.getAttribute('data-kind')] || '');
      refresh();
      return true;
    case 'arr-del': list = arrayAt(path); if (list) { snap(); list.splice(+el.getAttribute('data-i'), 1); refresh(); } return true;
    case 'arr-move': list = arrayAt(path); if (list) { snap(); move(list, +el.getAttribute('data-i'), dir); refresh(); } return true;
    case 'li-add':
      list = arrayAt(path);
      if (!list) return true;
      snap();
      list.push('');
      refresh();
      focusEd(path + '.' + (list.length - 1), false);
      return true;
    case 'accent':
      snap();
      d.site.accent = el.getAttribute('data-v') || '';
      refresh();
      return true;
    default: return false;
  }
}
function studioAct(act, el) {
  var d = S.draft, id = el.getAttribute('data-id') || '', v, i;
  if (!S.caps.canEdit) return false;
  if (!d && act === 'st-new-video') { S.draft = clone(S.data); d = S.draft; }
  if (!d) return false;
  switch (act) {
    case 'st-new-video':
      snap();
      var maxNo = 0;
      d.videos.forEach(function (x) { if (x.no != null && x.no > maxNo) maxNo = x.no; });
      v = normVideo({ id: uid('v'), title: '', no: maxNo + 1, area: d.areas.length ? d.areas[0].id : '', date: todayIso() });
      v.slug = v.id;
      S.auto[v.id] = true;
      d.videos.push(v);
      touchNow();
      goTo('#studio-v-' + v.id);
      return true;
    case 'st-del-video':
      snap();
      d.videos = d.videos.filter(function (x) { return x.id !== id; });
      d.pages.forEach(function (p) { p.blocks.forEach(function (b) { if (b.ids) b.ids = b.ids.filter(function (x) { return x !== id; }); }); });
      touchNow();
      if (S.route.name === 'watch') goTo(libraryPage(d) ? pageHref(d, libraryPage(d)) : pageHref(d, startPage(d)));
      else if (S.route.tab === 'video') goTo('#studio-videos');
      else refresh();
      toast('Video deleted. Undo brings it back.');
      return true;
    case 'st-clear-media':
      v = videoById(d, id);
      snap();
      if (v) { v.media[el.getAttribute('data-field') === 'poster' ? 'poster' : 'file'] = ''; if (el.getAttribute('data-field') !== 'poster') v.media.size = 0; }
      S.st.uploading = {};
      break;
    case 'st-frame': captureFrame(id); return true;
    case 'st-add-area':
      snap();
      d.areas.push({ id: uid('a'), name: 'New area', blurb: '', color: 'yellow' });
      break;
    case 'st-del-area':
      i = +el.getAttribute('data-i');
      if (d.areas[i] && !d.videos.some(function (x) { return x.area === d.areas[i].id; })) { snap(); d.areas.splice(i, 1); }
      break;
    case 'st-clear-portrait': snap(); d.site.presenter.portrait = ''; break;
    case 'st-files-reload': loadAssets(); renderAll(true); return true;
    case 'st-del-asset':
      if (!S.caps.assets) return true;
      if (assetUses(d, id).length || assetUses(S.data, id).length) { toast('That file is still used on the site.', 'bad'); return true; }
      S.caps.assets.delete(id).then(function () { toast('File deleted.'); loadAssets(); }).catch(function (err) {
        toast(err && err.code === 'not_uploader' ? 'Only the person who uploaded that file can delete it.' : 'The file could not be deleted. Try again.', 'bad');
      });
      return true;
    case 'st-backup-save':
      if (!S.caps.downloads) return true;
      S.caps.downloads.save({ filename: 'ehv-academy-content-' + todayIso() + '.json', data: JSON.stringify(d, null, 2) }).then(function () {
        toast('Backup saved.', 'good');
      }).catch(function (err) {
        if (!err || err.code !== 'declined') toast('The backup could not be saved here. Use "Copy the content" instead.', 'bad');
      });
      return true;
    case 'st-backup-copy':
      var json = JSON.stringify(d), box = $('st-paste');
      var fallback = function () {
        if (box) { box.value = json; box.focus(); box.select(); }
        toast('Copying is blocked here. The content is in the box below: select it all and copy.', 'bad');
      };
      try {
        navigator.clipboard.writeText(json).then(function () { toast('Content copied.', 'good'); }, fallback);
      } catch (err) { fallback(); }
      return true;
    case 'st-backup-prev':
      adoptDraft(lsGet(LS.prev), 'The earlier content is loaded as a draft. Publish to make it live.');
      return true;
    case 'st-backup-paste':
      var raw = $('st-paste') ? $('st-paste').value.trim() : '';
      if (!raw) { toast('Paste the copied content into the box first.', 'bad'); return true; }
      try { adoptDraft(JSON.parse(raw)); } catch (err) { toast('That text could not be read as a backup.', 'bad'); }
      return true;
    default: return false;
  }
  refresh();
  return true;
}

/* ---------- events ---------- */
function arm(el) {
  var label = el.querySelector('span') || el, old = label.textContent;
  el.classList.add('armed');
  label.textContent = 'Press again to confirm';
  setTimeout(function () {
    if (!el.classList.contains('armed')) return;
    el.classList.remove('armed');
    label.textContent = old;
  }, 4000);
}
function onClick(e) {
  var t = e.target;
  if (!t || !t.closest) return;
  if (t.closest('a.skip')) {
    e.preventDefault();
    var m = $('main');
    if (m) m.focus();
    return;
  }
  /* While typing into a text that sits inside a link, the link must not open. */
  if (editing() && t.closest('[data-ed]') && t.closest('a')) e.preventDefault();
  var el = t.closest('[data-act]');
  if (!el || el.disabled) return;
  var act = el.getAttribute('data-act'), id = el.getAttribute('data-id') || '';
  if (el.getAttribute('data-confirm') && !el.classList.contains('armed')) { arm(el); return; }
  switch (act) {
    case 'app-open': S.app.open = true; renderApp(); break;
    case 'app-close': if (!(el.classList.contains('modal') && t.closest('.modal-in'))) appClose(); break;
    case 'app-install': appInstall(); break;
    case 'play': playNow(null); break;
    case 'seek': playNow(+el.getAttribute('data-t') || 0); break;
    case 'toggle-seen': setSeen(id, !S.P.seen[id]); break;
    case 'lib-clear':
      S.lib.q = ''; S.lib.unseen = false;
      if (S.route.area) goTo(pageHref(content(), pageById(content(), S.route.page))); else renderAll(true);
      break;
    case 'bench-curve': if (CURVES[id]) { S.bench.curve = id; updateCurve(); } break;
    case 'bench-sym': if (parseSymbol(id)) { S.bench.sym = id; updateClock(); } break;
    case 'bench-pick':
      var bnKey = el.getAttribute('data-key'), bnVal = benchValue(bnKey, id);
      if (bnVal === null) break;
      S.bench[bnKey] = bnVal;
      benchFix(S.bench);
      /* some choices change the sliders themselves (the time slider ends at one period): the tool is then drawn again */
      if (BENCH_REDRAW[bnKey]) renderAll(true);
      else updateBench(toolOfKey(bnKey));
      break;
    case 'bench-reset':
      var bnKind = TOOL_KEYS[id] ? id : 'curve', bnStart = benchDefaults();
      TOOL_KEYS[bnKind].forEach(function (k) { S.bench[k] = bnStart[k]; });
      renderAll(true);
      break;
    case 'share': shareOpen(el); break;
    case 'share-close': if (!(el.classList.contains('modal') && t.closest('.modal-in'))) shareClose(); break;
    case 'share-copy': shareCopy(); break;
    case 'share-more': if (S.share) shareNative(S.share); break;
    case 'publish': publish(); break;
    case 'discard': discardDraft(); break;
    case 'stale-load':
      S.draft = normalize(S.st.stale.data);
      S.draft.rev = S.data.rev;
      S.st.stale = null;
      refresh();
      toast('Older draft loaded. Check it before you publish: it replaces what is on the site now.');
      break;
    case 'stale-drop':
      S.st.stale = null;
      lsSet(LS.draft, null);
      renderPubbar();
      break;
    default:
      if (!editAct(act, el, e)) studioAct(act, el);
  }
}
function onInput(e) {
  var t = e.target;
  if (!t || !t.getAttribute) return;
  if (t.getAttribute('data-ed')) { onEdInput(t); return; }
  if (t.id === 'lib-q') { S.lib.q = t.value; updateLib(); return; }
  var bk = t.getAttribute('data-bench');
  if (bk) {
    var bKey = bk.replace(/^bench-/, ''), bVal = benchValue(bKey, t.value);
    if (bVal !== null) {
      S.bench[bKey] = bVal;
      benchFix(S.bench);
      if (toolOfKey(bKey) === 'curve') updateCurve(); else updateBench(toolOfKey(bKey));
    }
    return;
  }
  if (t.getAttribute('data-bind')) applyBind(t, false);
}
function onChange(e) {
  var t = e.target;
  if (!t || !t.getAttribute) return;
  if (t.id === 'lib-sort') { S.lib.sort = t.value === 'old' ? 'old' : 'new'; updateLib(); return; }
  if (t.id === 'lib-unseen') { S.lib.unseen = !!t.checked; updateLib(); return; }
  if (t.getAttribute('data-upload')) { onUpload(t); return; }
  var pick = t.getAttribute('data-pick');
  if (pick) {
    var list = arrayAt(pick);
    if (list && t.value) { snap(); list.push(t.value); refresh(); }
    return;
  }
  if (t.getAttribute('data-bind')) {
    applyBind(t, true);
    var kind = t.getAttribute('data-kind'), bind = t.getAttribute('data-bind');
    /* fields that change how the Studio page itself looks */
    if (!inDrawer(t) && (/^area:\d+:color$/.test(bind) || /:status$/.test(bind) || kind === 'bool')) { touchNow(); renderAll(true); }
  }
}
function onFocusIn(e) {
  var t = e.target;
  if (!t || !t.getAttribute || S.rendering) return;
  if (t.getAttribute('data-ed') || t.getAttribute('data-bind')) snap();
}
function onFocusOut(e) {
  var t = e.target;
  if (!t || !t.getAttribute || S.rendering || !t.getAttribute('data-ed')) return;
  var loc = locate(t.getAttribute('data-ed'));
  if (!loc) return;
  var v = getAt(loc.o, loc.path);
  if (typeof v === 'string' && v !== v.trim()) { setAt(loc.o, loc.path, v.trim()); touch(); }
}
function onKeyDown(e) {
  var t = e.target;
  if (S.app.open || S.share) {
    if (e.key === 'Escape') { if (S.share) shareClose(); else appClose(); return; }
    if (e.key === 'Tab') { appTrap(e); return; }
  }
  if (t && t.getAttribute && t.getAttribute('data-ed')) { onEdKey(e, t); return; }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'z' || e.key === 'Z')) {
    var tag = t && t.tagName;
    if (S.caps.canEdit && S.draft && S.undo.length && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !(t && t.isContentEditable)) { e.preventDefault(); undo(); }
    return;
  }
  if (e.key === 'Escape') {
    if (S.palette) { S.palette = null; renderModal(); }
    else if (S.drawer) { S.drawer = null; renderDrawer(); }
  }
}
function onMediaError(e) {
  var t = e.target;
  if (!t || !t.tagName) return;
  if (t.tagName === 'IMG' && t.classList.contains('poster-img') && t.parentNode) t.parentNode.removeChild(t);
  else if (t.tagName === 'IMG' && t.parentNode && t.parentNode.classList.contains('portrait')) t.parentNode.innerHTML = bayGlyph('portrait-mark');
  else if (t.id === 'player') playerFail();
}
function onRoute() {
  var r = currentRoute(content()), key = routeKey(r), prev = S.route;
  if (key === S.lastKey) return;
  var keep = prev.name === 'page' && r.name === 'page' && prev.page === r.page;
  S.route = r;
  S.lastKey = key;
  if (r.name !== 'studio') S.st.problems = [];
  S.st.uploading = {};
  if (S.drawer && !(S.drawer.kind === 'page' && r.name === 'page' && S.drawer.id === r.page)) S.drawer = null;
  S.palette = null;
  renderAll(keep);
  renderDrawer();
  renderModal();
  if (!keep) {
    window.scrollTo(0, 0);
    var m = $('main');
    if (m) { try { m.focus({ preventScroll: true }); } catch (e) { /* older browsers scroll, which is fine here */ } }
  }
}

/* ---------- start ---------- */
function initCaps() {
  var c = window.claude;
  function done(can) {
    S.caps.canEdit = !!can;
    S.caps.ready = true;
    if (S.caps.canEdit) restoreDraft();
    /* a page that exists only in the draft is known from here on */
    var r = currentRoute(content()), moved = routeKey(r) !== S.lastKey;
    S.route = r;
    S.lastKey = routeKey(r);
    if (moved || r.name === 'studio' || (S.caps.canEdit && S.dirty)) renderAll(true);
    else updateChrome();
  }
  if (!c || typeof c.use !== 'function') { done(false); return; }
  function get(name) {
    try { return Promise.resolve(c.use(name)).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); }
  }
  Promise.all([get('user'), get('artifact'), get('assets'), get('downloads')]).then(function (r) {
    S.caps.user = r[0]; S.caps.artifact = r[1]; S.caps.assets = r[2]; S.caps.downloads = r[3];
    if (!r[0] || typeof r[0].canEdit !== 'function') return !!r[2];
    return Promise.resolve(r[0].canEdit()).catch(function () { return false; });
  }).then(done, function () { done(false); });
}
/* ---------- counters (public website only) ----------
   The site has no server of its own, so the numbers are kept by a free counting service (Abacus).
   - 'visitors': a browser is counted once, on its first page.
   - 'video-<id>': counted when the episode's own page is opened, at most once in 12 hours per browser.
   Every other place only reads the number. Requests go out one at a time, so the service's limit is never reached,
   and search-engine robots are not counted. Nothing is shown when the service does not answer. */
var COUNT = { base: 'https://abacus.jasoncameron.dev', gap: 400, ttlView: 12 * 3600 * 1000, ttlCache: 5 * 60 * 1000, cacheKey: 'ehv.count.cache.v1', queue: [], busy: false, dead: false, io: null };
function countBot() { return /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|monitor|facebookexternalhit|whatsapp/i.test(str(window.navigator && window.navigator.userAgent)); }
function countText(kind, n) {
  var d = content(), num = n.toLocaleString('en-GB');
  if (kind === 'visitors') return n === 1 ? L(d, 'visitorsOne') : L(d, 'visitors').replace('{n}', num);
  return n === 1 ? L(d, 'viewsOne') : L(d, 'views').replace('{n}', num);
}
function countShow(key, n) {
  var els = document.querySelectorAll('[data-count="' + key + '"]');
  for (var i = 0; i < els.length; i++) {
    els[i].innerHTML = '<i>·</i><span>' + esc(countText(els[i].getAttribute('data-kind'), n)) + '</span>';
    els[i].hidden = false;
  }
}
function countCache() { try { return obj(JSON.parse(window.sessionStorage.getItem(COUNT.cacheKey))); } catch (e) { return {}; } }
function countRemember(key, n) {
  try { var c = countCache(); c[key] = [n, Date.now()]; window.sessionStorage.setItem(COUNT.cacheKey, JSON.stringify(c)); } catch (e) { /* no storage: nothing is remembered */ }
}
/* May this browser be counted for this key now? */
function countDue(key) {
  var t = +obj(lsGet(LS.count))[key] || 0;
  return key === 'visitors' ? !t : Date.now() - t > COUNT.ttlView;
}
function countMark(key) {
  var m = obj(lsGet(LS.count)), now = Date.now(), k;
  for (k in m) if (k !== 'visitors' && now - (+m[k] || 0) > COUNT.ttlView) delete m[k];
  m[key] = now;
  lsSet(LS.count, m);
}
function countCall(op, key, done) {
  if (COUNT.dead) return done(null);
  window.fetch(COUNT.base + '/' + op + '/' + MODE.counter + '/' + key, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }).then(function (r) {
    if (r.status === 429) COUNT.dead = true;
    return r.ok ? r.json() : null;
  }).then(function (j) {
    done(j && typeof j.value === 'number' && isFinite(j.value) && j.value >= 0 ? Math.floor(j.value) : null);
  }, function () { done(null); });
}
function countNext() {
  if (COUNT.busy) return;
  var job = COUNT.queue.shift();
  if (!job) return;
  COUNT.busy = true;
  countCall(job.op, job.key, function (n) {
    if (n != null) {
      countRemember(job.key, n);
      countShow(job.key, n);
      if (job.op === 'hit') countMark(job.key);
    }
    setTimeout(function () { COUNT.busy = false; countNext(); }, COUNT.gap);
  });
}
function countAsk(op, key, first) {
  for (var i = 0; i < COUNT.queue.length; i++) if (COUNT.queue[i].key === key) { if (op === 'hit') COUNT.queue[i].op = 'hit'; return; }
  if (first) COUNT.queue.unshift({ op: op, key: key }); else COUNT.queue.push({ op: op, key: key });
  countNext();
}
function initCounters() {
  if (!MODE.path || !MODE.counter || !IS_BROWSER || typeof window.fetch !== 'function' || countBot()) return;
  var slots = document.querySelectorAll('[data-count]'), cache = countCache(), now = Date.now(), seen = {}, later = [], i, el, key, own, c;
  if (COUNT.io) { COUNT.io.disconnect(); COUNT.io = null; }
  for (i = 0; i < slots.length; i++) {
    el = slots[i]; key = el.getAttribute('data-count'); own = el.hasAttribute('data-hit');
    if (!/^[A-Za-z0-9_.-]{3,64}$/.test(key)) continue;
    c = cache[key];
    if (c && typeof c[0] === 'number' && now - c[1] < COUNT.ttlCache) countShow(key, c[0]);
    if (own && !seen[key + '!']) {
      seen[key + '!'] = seen[key] = 1;
      if (countDue(key)) countAsk('hit', key, key !== 'visitors');
      else if (!el.firstChild) countAsk('get', key, key !== 'visitors');
    } else if (!seen[key] && !el.firstChild) { seen[key] = 1; later.push(el); }
  }
  if (!later.length) return;
  /* numbers on cards are fetched when the card comes into view */
  if (typeof window.IntersectionObserver !== 'function') { later.forEach(function (x) { countAsk('get', x.getAttribute('data-count')); }); return; }
  /* a hidden place has no box to watch, so the card around it is watched instead */
  COUNT.io = new window.IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      COUNT.io.unobserve(en.target);
      var slot = en.target.querySelector('[data-count]');
      if (slot && !slot.firstChild) countAsk('get', slot.getAttribute('data-count'));
    });
  }, { rootMargin: '120px' });
  later.forEach(function (x) {
    var box = x.closest ? x.closest('a') : null;
    if (box) COUNT.io.observe(box); else countAsk('get', x.getAttribute('data-count'));
  });
}
/* ---------- sharing a video or a bench (public website only) ---------- */
function shareUrl(tool) {
  var c = document.querySelector('link[rel="canonical"]'), u = c && c.href ? c.href : window.location.origin + window.location.pathname;
  var q = TOOL_KEYS[tool] ? benchQuery(tool, S.bench) : '';
  return u + (q ? '?' + q : '');
}
function shareOpen(el) {
  var st = { title: el.getAttribute('data-title') || document.title, url: shareUrl(el.getAttribute('data-kind') === 'tool' ? el.getAttribute('data-id') : ''),
    copied: false, more: typeof window.navigator.share === 'function', from: el };
  /* a phone has its own list of apps to share with: use it. A computer gets the dialog, with that list one button away. */
  if (st.more && appOs() !== 'desktop') shareNative(st);
  else { S.share = st; renderShare(); }
}
function shareNative(st) {
  var fail = function (e) { if (e && e.name === 'AbortError') return; st.more = false; S.share = st; renderShare(); };
  try {
    var p = window.navigator.share({ title: st.title, text: st.title, url: st.url });
    if (p && typeof p.then === 'function') p.then(function () { if (S.share) shareClose(); }, fail);
  } catch (e) { fail(e); }
}
function renderShare(focusCopy) {
  var el = $('sharebox');
  document.body.classList.toggle('has-app', !!S.share);
  if (!S.share) { if (el) el.innerHTML = ''; return; }
  if (!el) { el = document.createElement('div'); el.id = 'sharebox'; document.body.appendChild(el); }
  el.innerHTML = shareModal(content(), S.share);
  var to = focusCopy ? el.querySelector('[data-act="share-copy"]') : el.querySelector('.app-box');
  if (to) { try { to.focus({ preventScroll: true }); } catch (e) { /* focus stays where it was */ } }
}
function shareClose() {
  var st = S.share;
  if (!st) return;
  S.share = null;
  renderShare();
  if (st.from && document.body.contains(st.from)) { try { st.from.focus({ preventScroll: true }); } catch (e) { /* focus stays where it was */ } }
}
function shareCopy() {
  var st = S.share;
  if (!st) return;
  var done = function () { st.copied = true; renderShare(true); };
  var byHand = function () {
    var i = $('share-url');
    if (!i) return;
    i.focus(); i.select();
    try { if (document.execCommand('copy')) done(); } catch (e) { /* the link stays selected for the visitor to copy */ }
  };
  if (window.navigator.clipboard && window.navigator.clipboard.writeText) window.navigator.clipboard.writeText(st.url).then(done, byHand); else byHand();
}

/* ---------- the site as an app on the home screen (public website only) ---------- */
function appStandalone() {
  try { if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true; } catch (e) { /* an older browser */ }
  return window.navigator.standalone === true;
}
function appOs() {
  var ua = str(window.navigator.userAgent);
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && window.navigator.maxTouchPoints > 1)) return 'ios';
  return /Android/.test(ua) ? 'android' : 'desktop';
}
/* the button shows on the public website, to visitors who are not already inside the installed app */
function appOn() { return MODE.path && MODE.app && !S.caps.canEdit && !S.app.done && !appStandalone(); }
function renderApp() {
  var el = $('appbox');
  document.body.classList.toggle('has-app', S.app.open);
  if (!S.app.open) { if (el) el.innerHTML = ''; return; }
  if (!el) { el = document.createElement('div'); el.id = 'appbox'; document.body.appendChild(el); }
  el.innerHTML = appModal(content(), { os: appOs(), can: !!S.app.prompt, done: S.app.done });
  var box = el.querySelector('.app-box');
  if (box) { try { box.focus({ preventScroll: true }); } catch (e) { /* focus stays where it was */ } }
}
function appClose() {
  if (!S.app.open) return;
  S.app.open = false;
  renderApp(); updateChrome();
  var b = document.querySelector('.app-btn');
  if (b) { try { b.focus({ preventScroll: true }); } catch (e) { /* focus stays where it was */ } }
}
function appInstall() {
  var p = S.app.prompt;
  if (!p || typeof p.prompt !== 'function') return;
  S.app.prompt = null; /* the browser lets an offer be used once */
  var after = function (choice) { if (choice && choice.outcome === 'accepted') S.app.done = true; if (S.app.open) renderApp(); };
  try {
    var r = p.prompt();
    if (S.app.open) renderApp();
    if (p.userChoice && typeof p.userChoice.then === 'function') p.userChoice.then(after, function () { after(null); });
    else if (r && typeof r.then === 'function') r.then(after, function () { after(null); });
    else after(null);
  } catch (e) { after(null); }
}
/* Tab stays inside the open dialog */
function appTrap(e) {
  var box = document.querySelector('.app-box');
  if (!box) return;
  var f = box.querySelectorAll('button, summary, a[href], input'), a = document.activeElement;
  if (!f.length) { e.preventDefault(); return; }
  if (e.shiftKey && (a === f[0] || a === box)) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  else if (!box.contains(a)) { e.preventDefault(); f[0].focus(); }
}

function start(hot) {
  var el = $('site-data'), mode = $('site-mode'), parsed = {};
  if (mode) { try { setMode(JSON.parse(mode.textContent)); } catch (e) { /* stays the one-document page */ } }
  try { parsed = window.__EHV_DATA__ || JSON.parse(el.textContent); } catch (e) { parsed = {}; }
  S.data = normalize(parsed);
  S.dataJson = JSON.stringify(S.data);
  var p = lsGet(LS.progress);
  if (p && typeof p === 'object') S.P = { seen: obj(p.seen), pos: obj(p.pos), last: str(p.last) };
  hot = obj(hot);
  if (hot.lib) { S.lib.q = str(hot.lib.q); S.lib.sort = hot.lib.sort === 'old' ? 'old' : 'new'; S.lib.unseen = !!hot.lib.unseen; }
  if (hot.bench) benchMerge(S.bench, hot.bench);
  /* a shared link to a bench carries the sender's settings */
  var benchLinked = false;
  if (MODE.path) { var benchWas = JSON.stringify(S.bench); benchFromQuery(window.location.search, S.bench); benchLinked = JSON.stringify(S.bench) !== benchWas; }
  try {
    var probe = document.createElement('div');
    probe.contentEditable = 'plaintext-only';
    S.plainOk = probe.contentEditable === 'plaintext-only';
  } catch (e) { S.plainOk = false; }
  S.route = currentRoute(S.data);
  S.lastKey = routeKey(S.route);
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('focusout', onFocusOut);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('paste', onPaste);
  document.addEventListener('error', onMediaError, true);
  if (MODE.path && MODE.app) {
    /* Chrome, Edge and Samsung Internet announce that they can install the site: keep the offer for the button in the dialog */
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); S.app.prompt = e; if (S.app.open) renderApp(); });
    window.addEventListener('appinstalled', function () { S.app.done = true; S.app.prompt = null; if (S.app.open) renderApp(); else updateChrome(); });
  }
  if (!MODE.path) window.addEventListener('hashchange', onRoute);
  /* the last keystrokes are saved before the page goes away */
  window.addEventListener('pagehide', function () { if (S.caps.canEdit && S.draft) touchNow(); });
  /* The start page arrives complete in the document, so it is kept as delivered.
     On the own domain every page arrives complete; only a filtered library, or a bench opened with settings in its link, is drawn again. */
  if (MODE.path ? !(S.route.area || benchLinked) : (S.route.name === 'page' && S.route.page === startPage(S.data).id && !S.route.area)) afterRender(); else renderAll(false);
  /* the charts of a page that arrived complete were drawn for a wide screen */
  var chartWas = chartNarrow();
  if (chartWas) redrawCharts();
  window.addEventListener('resize', function () { var n = chartNarrow(); if (n !== chartWas) { chartWas = n; redrawCharts(); } });
  initCaps();
  try {
    var flash = window.sessionStorage.getItem('ehv.flash');
    if (flash) { window.sessionStorage.removeItem('ehv.flash'); toast(flash, 'good'); }
  } catch (e) { /* no flash message */ }
}
if (IS_BROWSER) {
  var HOT = window.claude && window.claude.hot;
  if (HOT && typeof HOT.snapshot === 'function') {
    try {
      HOT.snapshot(function () { return { lib: { q: S.lib.q, sort: S.lib.sort, unseen: S.lib.unseen }, bench: S.bench }; });
    } catch (e) { /* the page still works without it */ }
  }
  if (HOT && typeof HOT.ready === 'function') HOT.ready(start); else start((HOT && HOT.data) || {});
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    buildDocument: buildDocument, normalize: normalize, validate: validate, fnv: fnv, parseRoute: parseRoute, renderShell: renderShell,
    parseRef: parseRef, refIndex: refIndex, parseChapters: parseChapters, chaptersText: chaptersText, opTime: opTime, tolMult: tolMult,
    chargeCalc: chargeCalc, pdCalc: pdCalc, sheathCalc: sheathCalc, plateCalc: plateCalc, polarCalc: polarCalc, peakCalc: peakCalc, kneeCalc: kneeCalc, biasCalc: biasCalc, fraCalc: fraCalc, tripCalc: tripCalc, tovCalc: tovCalc, seqCalc: seqCalc, vlfCalc: vlfCalc, vlfAt: vlfAt, earthCalc: earthCalc, gradeCalc: gradeCalc, gradeAt: gradeAt, ohmCalc: ohmCalc, zoneCalc: zoneCalc, pctCalc: pctCalc, coolCalc: coolCalc, testsCalc: testsCalc, efkCalc: efkCalc, efkAt: efkAt, rvfCalc: rvfCalc, ratioCalc: ratioCalc, resetCalc: resetCalc, pqsCalc: pqsCalc, tandCalc: tandCalc, TOV_PREF: TOV_PREF, fraDbAt: fraDbAt, benchDefaults: benchDefaults, benchValue: benchValue, benchQuery: benchQuery, benchFromQuery: benchFromQuery,
    toolPages: toolPages, toolEpisode: toolEpisode, toolOfVideo: toolOfVideo, toolHref: toolHref, TOOL_KINDS: TOOL_KINDS, TOOL_EP: TOOL_EP, SHARE_TO: SHARE_TO,
    parseSymbol: parseSymbol, parseTime: parseTime, fmtTime: fmtTime, slugify: slugify, siteStats: siteStats, filterVideos: filterVideos,
    libraryVideos: libraryVideos, newBlock: newBlock, BLOCKS: BLOCKS, fill: fill, hrefOf: hrefOf, accentVars: accentVars,
    /* for the build of the own-domain site */
    setMode: setMode, MODE: MODE, parsePath: parsePath, pageHref: pageHref, epHref: epHref, realPages: realPages, startPage: startPage,
    pageById: pageById, libraryPage: libraryPage, isLive: isLive, secondsOf: secondsOf, firstRef: firstRef, areaOf: areaOf, areaColor: areaColor,
    motifArt: motifArt, heroSld: heroSld, brandName: brandName, epNo: epNo, esc: esc, blobUrl: blobUrl, safeUrl: safeUrl, ytId: ytId, L: L,
    hasBlock: hasBlock, FONT_LINK: FONT_LINK, poster: poster, brandHtml: brandHtml, taglineHtml: taglineHtml, areaName: areaName
  };
}

})();
