// Finishes Twitch VODs after they were sent to YouTube with Twitch's Export button:
// title + date, description, playlist, block check, then public.
// It only touches a video when its length matches one of your Twitch VODs and it has not been finished before.
// Runs on GitHub, see .github/workflows/finish-vods.yml

const TWITCH_LOGIN = 'shlbez';
const CHANNEL_ID = 'UCsJoyr8GhW77MFEtMSPwFQg';                 // Shibez Vods
const PLAYLIST_ID = 'PLnAUaB-CLS0kD1t2Rd0M_ZfqJqo-M6omS';      // Unedited Twitch VODs
const OK_BLOCKED = ['RU', 'BY'];                               // blocks in these countries are ignored
const WAIT_HOURS = 2;                                          // time for YouTube's music check before going public
const STUCK_HOURS = 24;                                        // still not processed after this long = tell me
const WATCH_DAYS = 14;                                         // how long a video is looked after
const GQL_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';        // Twitch's public web id, no secret
const CHAPTERS_HASH = '71835d5ef425e154bf282453a926d99b328cdc5e32f36d3a209d0f4778b41203';
const FOOTER = `If you liked the video, support me on other platforms:
Twitch: https://www.twitch.tv/shlbez
Twitter: https://twitter.com/Shibez2
Discord Server: https://discord.com/invite/QK7kbPJDut
TikTok: https://www.tiktok.com/@shibez__
Reels: https://www.instagram.com/shibez.twitch

#gaming #game #twitch #twitchstreamer #streamer #drama #epic #shorts #shortreels #viral #funny #memes #forsen #xqc #shibez #nymn #mizkif #shroud #pokelawls #moonmoon at https://www.twitch.tv/shlbez`;
// Small notes to itself, kept in the video's tags
const T = { check: 'vod-check', live: 'vod-live', blocked: 'vod-blocked', double: 'vod-double', stuck: 'vod-stuck' };

const LOOK_AGAIN_MIN = 10;                                     // while a video is not finished, look again this often ...
const KEEP_LOOKING_MIN = 320;                                  // ... for at most this long in one run (GitHub stops a job after 6 hours)

const DAY = 864e5;
const HAS_DATE = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,.]+\d{1,2}[\s,.]+\d{4}\s*$/i;
const clean = s => String(s || '').replace(/[<>]/g, '').trim();

export function streamDate(iso) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Budapest', month: 'short', day: '2-digit', year: 'numeric' }).formatToParts(new Date(iso)).map(x => [x.type, x.value]));
  return `${p.month.slice(0, 3).toUpperCase()} ${p.day} ${p.year}`;
}
export function makeTitle(title, startedAt) {
  const base = clean(title).replace(/\s*\|\s*(https?:\/\/)?shibeztv\.github\.io\S*\s*$/i, '').trim() || 'Shibez stream';
  const end = ' | ' + streamDate(startedAt);
  let out = '';
  for (const c of base) { if ((out + c + end).length > 100) break; out += c; } // YouTube allows 100
  if (out.length < base.length && !/\s/.test(base[out.length]) && out.lastIndexOf(' ') > 40) out = out.slice(0, out.lastIndexOf(' ')); // no half words
  return out.replace(/[\s|,+-]+$/, '') + end;
}
// Twitch adds a line like "Broadcasted live on Twitch -- Watch live at https://www.twitch.tv/..." to every export
export const noTwitchLine = s => String(s || '')
  .replace(/[ \t|\u2013\u2014-]*\b(?:broadcast(?:ed|ing)?|stream(?:ed|ing)?)\s+live\s+on\s+twitch\b(?:\.tv)?(?:[ \t|:.,\u2013\u2014-]*watch\s+live\s+at\s+\S+)?/gi, '')
  .replace(/^[ \t|\u2013\u2014-]*watch\s+live\s+at\s+\S*twitch\.tv\S*[ \t]*$/gim, '')
  .replace(/\n{3,}/g, '\n\n').trim();
// The same game twice in a row is one entry, and entries shorter than 10 seconds are dropped (YouTube does not accept those)
export function tidyGames(games) {
  const out = [];
  for (const g of [...games].sort((a, b) => a.t - b.t).map((g, i) => ({ label: clean(g.label), t: i ? g.t : 0 }))) {
    if (out.length && g.t - out[out.length - 1].t < 10) out.pop();
    if (!out.length || out[out.length - 1].label !== g.label) out.push(out.length ? g : { ...g, t: 0 });
  }
  return out;
}
const stamp = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
export function makeDescription(old, games, vodTitle) {
  old = noTwitchLine(clean(old)); games = tidyGames(games);
  if (old.includes('support me on other platforms')) return old; // already written by hand
  const names = [...new Set(games.map(g => g.label))];
  const first = old && old !== clean(vodTitle) ? old : names.length ? 'Playing ' + names.join(', ') : '';
  // YouTube splits the video bar only when there are 3 or more times, so 2 games get a short "Stream start" in front
  const list = games.length === 2 && games[1].t >= 20 ? [{ label: 'Stream start', t: 0 }, { ...games[0], t: 10 }, games[1]] : games;
  const times = list.map(g => `${stamp(g.t)} ${g.label}`).join('\n');
  return clean([first, times, FOOTER].filter(Boolean).join('\n\n')).slice(0, 4900);
}
export function seconds(iso) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso || '');
  return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
}
// null = visible everywhere that matters, otherwise a short text saying where it is blocked
export function blockedWhere(video) {
  const r = video.contentDetails?.regionRestriction;
  if (!r) return null;
  if (r.allowed) return r.allowed.length > 200 ? null : (r.allowed.length ? `everywhere except ${r.allowed.length} countries` : 'everywhere');
  const b = (r.blocked || []).filter(c => !OK_BLOCKED.includes(c));
  if (!r.blocked?.length && r.blocked) return null;
  return b.length ? (b.length > 12 ? `${b.length} countries` : b.join(', ')) : null;
}
// Videos uploaded during the stream by the helper on the PC carry the start time of the recording
const REC = /^vod-rec-(\d{9,11})$/;
export const recTag = video => (video.snippet.tags || []).find(t => REC.test(t));
export function findVod(video, vods) {
  const rec = recTag(video);
  if (rec) {
    const at = REC.exec(rec)[1] * 1000, away = v => Math.abs(Date.parse(v.recordedAt) - at);
    const near = vods.filter(v => away(v) < 5 * 6e4).sort((a, b) => away(a) - away(b));
    return near[0] || null;
  }
  const s = seconds(video.contentDetails?.duration), up = Date.parse(video.snippet.publishedAt);
  if (!s) return null;
  const hit = vods.filter(v => Math.abs(v.lengthSeconds - s) <= 3 && Date.parse(v.recordedAt) < up);
  if (hit.length < 2) return hit[0] || null;
  const same = hit.filter(v => v.title.slice(0, 40) === video.snippet.title.slice(0, 40));
  return same.length === 1 ? same[0] : null; // not sure which one = do not touch
}

// Which stream is this a copy of? By length, or by title while YouTube does not know the length yet
export function copyOf(video, vods) {
  if (recTag(video) || seconds(video.contentDetails?.duration)) return findVod(video, vods);
  const t = clean(video.snippet.title), hit = vods.filter(v => t.length > 20 && clean(v.title).startsWith(t) && Date.parse(v.recordedAt) < Date.parse(video.snippet.publishedAt));
  return hit.length === 1 ? hit[0] : null;
}

// ── Twitch ───────────────────────────────────────────────────────────────
async function gql(body) {
  const r = await fetch('https://gql.twitch.tv/gql', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Client-Id': GQL_CLIENT_ID }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('Twitch answered ' + r.status);
  return r.json();
}
export async function twitchVods() {
  const d = await gql({ query: `{user(login:"${TWITCH_LOGIN}"){videos(first:40,type:ARCHIVE,sort:TIME){edges{node{id title recordedAt lengthSeconds status game{displayName}}}}}}` });
  if (!d.data?.user?.videos) throw new Error('Twitch did not give the VOD list');
  return d.data.user.videos.edges.map(e => e.node).filter(v => v.status === 'RECORDED');
}
export async function twitchGames(vod) {
  let list = [];
  try {
    const d = await gql([{ operationName: 'VideoPlayer_ChapterSelectButtonVideo', variables: { includePrivate: false, videoID: vod.id }, extensions: { persistedQuery: { version: 1, sha256Hash: CHAPTERS_HASH } } }]);
    list = (d[0]?.data?.video?.moments?.edges || []).map(e => ({ label: e.node?.details?.game?.displayName || e.node?.description, t: Math.floor((e.node?.positionMilliseconds || 0) / 1000) })).filter(g => g.label);
  } catch (e) { console.log('  (no chapters: ' + e.message + ')'); }
  if (!list.length && vod.game?.displayName) list = [{ label: vod.game.displayName, t: 0 }];
  return list;
}

// ── YouTube ──────────────────────────────────────────────────────────────
let token = '';
async function login(env) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: env.YT_CLIENT_ID, client_secret: env.YT_CLIENT_SECRET, refresh_token: env.YT_REFRESH_TOKEN, grant_type: 'refresh_token' }) });
  const d = await r.json();
  if (!d.access_token) { const e = new Error('YouTube login no longer works (' + (d.error || r.status) + '). Run the login helper again and replace the three secrets.'); e.login = d.error === 'invalid_grant' || d.error === 'invalid_client'; throw e; }
  token = d.access_token;
}
async function yt(method, path, query, body) {
  const r = await fetch('https://www.googleapis.com/youtube/v3/' + path + '?' + new URLSearchParams(query), { method, headers: { Authorization: 'Bearer ' + token, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`YouTube ${method} ${path}: ${d.error?.message || r.status}`);
  return d;
}
async function latestVideos() {
  const list = await yt('GET', 'playlistItems', { part: 'contentDetails', playlistId: 'UU' + CHANNEL_ID.slice(2), maxResults: 25 });
  const ids = list.items.map(i => i.contentDetails.videoId);
  return ids.length ? (await yt('GET', 'videos', { part: 'snippet,status,contentDetails', id: ids.join(',') })).items : [];
}
const PRIVACY_KEYS = ['privacyStatus', 'embeddable', 'license', 'publicStatsViewable', 'selfDeclaredMadeForKids', 'containsSyntheticMedia'];
async function save(video, snippet, status) {
  const s = { title: video.snippet.title, description: video.snippet.description, tags: video.snippet.tags, categoryId: video.snippet.categoryId };
  for (const k of ['defaultLanguage', 'defaultAudioLanguage']) if (video.snippet[k]) s[k] = video.snippet[k];
  const body = { id: video.id, snippet: { ...s, ...snippet } };
  if (status) body.status = { ...Object.fromEntries(PRIVACY_KEYS.filter(k => video.status[k] !== undefined).map(k => [k, video.status[k]])), ...status };
  await yt('PUT', 'videos', { part: status ? 'snippet,status' : 'snippet' }, body);
}
async function toPlaylist(id) {
  const have = await yt('GET', 'playlistItems', { part: 'id', playlistId: PLAYLIST_ID, videoId: id });
  if (!have.items?.length) await yt('POST', 'playlistItems', { part: 'snippet' }, { snippet: { playlistId: PLAYLIST_ID, resourceId: { kind: 'youtube#video', videoId: id } } });
}
const swapTag = (video, to) => [...(video.snippet.tags || []).filter(t => !Object.values(T).includes(t)), to];

// ── Main ─────────────────────────────────────────────────────────────────
export async function run(env = process.env, now = Date.now()) {
  const dry = env.DRY === 'true', alerts = [], notes = [], say = m => console.log(m);
  if (!env.YT_CLIENT_ID || !env.YT_CLIENT_SECRET || !env.YT_REFRESH_TOKEN) { say('Not set up yet: the YouTube secrets are missing. Nothing to do.'); return { alerts, pending: 0 }; }
  if (dry) say('TEST: only showing what would happen, nothing is changed.');
  await login(env);
  const videos = (await latestVideos()).filter(v => v.snippet.channelId === CHANNEL_ID && now - Date.parse(v.snippet.publishedAt) < WATCH_DAYS * DAY);
  const vods = await twitchVods();
  let failed = 0;
  // One video per stream stays: a finished one first, then a public one, then one that is ready, then the oldest.
  const broken = v => ['rejected', 'failed', 'deleted'].includes(v.status.uploadStatus);
  const done = v => [T.check, T.live, T.blocked].some(t => v.snippet.tags?.includes(t)) || HAS_DATE.test(v.snippet.title);
  const points = v => (done(v) ? 4 : 0) + (v.status.privacyStatus === 'public' ? 2 : 0) + (v.status.uploadStatus === 'processed' ? 1 : 0);
  const keeper = new Map(), copies = new Map();
  for (const v of videos) {
    const vod = broken(v) ? null : copyOf(v, vods), k = vod && keeper.get(vod.id);
    if (!vod) continue;
    copies.set(v.id, vod.id);
    if (!k || points(v) > points(k) || (points(v) === points(k) && Date.parse(v.snippet.publishedAt) < Date.parse(k.snippet.publishedAt))) keeper.set(vod.id, v);
  }
  let pending = 0;
  for (const v of videos) try {
    const tags = v.snippet.tags || [], name = `"${v.snippet.title}" (${v.id})`, link = `https://studio.youtube.com/video/${v.id}/copyright`;
    const mine = Object.values(T).find(t => tags.includes(t)), keep = keeper.get(copies.get(v.id));
    // The same stream twice: only the double becomes private. Videos you titled yourself and videos that are already finished are never touched here.
    if (keep && keep.id !== v.id && mine !== T.live && (mine || !HAS_DATE.test(v.snippet.title)) && points(keep) > 0) {
      if (mine === T.double) { say(`- ${name}: double of ${keep.id}, left alone`); continue; }
      say(`- ${name}: same stream as ${keep.id}, set to private`);
      if (!dry) await save(v, { tags: swapTag(v, T.double) }, { privacyStatus: 'private' });
      notes.push(`${name} is the same stream as https://youtu.be/${keep.id} , so it is private now. You can delete it: https://studio.youtube.com/video/${v.id}/edit`);
      continue;
    }
    if (!mine || mine === T.double || mine === T.stuck) {
      if (HAS_DATE.test(v.snippet.title)) { say(`- ${name}: you finished this one yourself, left alone`); continue; }
      if (v.status.uploadStatus === 'uploaded' || broken(v)) {
        const old = now - Date.parse(v.snippet.publishedAt) > STUCK_HOURS * 36e5;
        if (!broken(v) && !old) { pending++; say(`- ${name}: YouTube is still processing it`); continue; }
        if (mine === T.stuck) { say(`- ${name}: failed or stuck, you were told already`); continue; }
        if (!dry) await save(v, { tags: swapTag(v, T.stuck) }); // first the note, so you get only one mail
        alerts.push(`${name} ${broken(v) ? 'failed on YouTube' : `is still not processed after ${STUCK_HOURS} hours`}. Delete it in YouTube Studio and export the VOD again: https://studio.youtube.com/video/${v.id}/edit`);
        continue;
      }
      const vod = findVod(v, vods);
      if (!vod && recTag(v) && now - Date.parse(v.snippet.publishedAt) < DAY) { pending++; say(`- ${name}: waiting until Twitch has the VOD`); continue; }
      if (!vod) { say(`- ${name}: no Twitch VOD with the same length, left alone`); continue; }
      const games = tidyGames(await twitchGames(vod)), title = makeTitle(v.snippet.title, vod.recordedAt);
      say(`- ${name}\n  new title: ${title}\n  games: ${games.map(g => g.label).join(', ') || 'none'}\n  playlist: Unedited Twitch VODs`);
      if (!dry) {
        await toPlaylist(v.id);
        await save(v, { title, description: makeDescription(v.snippet.description, games, vod.title), tags: [...new Set(['games', 'twitch', ...games.map(g => g.label.replace(/[,"]/g, '').slice(0, 60))])].slice(0, 12).concat(recTag(v) || [], T.check), categoryId: '20' });
      }
      pending++; continue; // the block check happens on a later run
    }
    const rejected = v.status.uploadStatus === 'rejected' || v.status.uploadStatus === 'failed', where = rejected ? `YouTube refused it (${v.status.rejectionReason || v.status.failureReason || 'no reason given'})` : blockedWhere(v);
    if (where) {
      if (mine === T.blocked) { say(`- ${name}: still blocked, waiting for you: ${link}`); continue; }
      alerts.push(`${name} is blocked: ${where}. Open ${link} , choose "Mute all sound in the claimed segments" and save.${mine === T.live ? '' : ' It goes public by itself after that.'}`);
      if (!dry) await save(v, { tags: swapTag(v, T.blocked) });
    } else if (mine !== T.live) {
      if (v.status.uploadStatus !== 'processed') { pending++; say(`- ${name}: YouTube is still processing it`); continue; }
      if (now - Date.parse(v.snippet.publishedAt) < WAIT_HOURS * 36e5) { pending++; say(`- ${name}: waiting for YouTube's music check`); continue; }
      say(`- ${name}: no blocks that matter, going public`);
      if (!dry) await save(v, { tags: swapTag(v, T.live) }, { privacyStatus: 'public' });
    } else say(`- ${name}: done`);
  } catch (e) { failed++; console.log(`::warning::${v.id}: ${e.message}`); }
  if (!videos.length) say('No new videos on the channel.');
  for (const a of [...alerts, ...notes]) {
    console.log((alerts.includes(a) ? '::error::' : '::notice::') + a);
    if (env.DISCORD_WEBHOOK && !dry) await fetch(env.DISCORD_WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: a.slice(0, 1900), allowed_mentions: { parse: [] } }) }).catch(() => {});
  }
  return { alerts, notes, failed, pending };
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/finish-vods.mjs')) (async () => {
  // GitHub starts this only every few hours, so a run stays until every video is finished
  const end = Date.now() + KEEP_LOOKING_MIN * 6e4;
  for (let first = true; ; first = false) {
    let r;
    try { r = await run(); } catch (e) { if (first || e.login) throw e; console.log('::warning::' + e.message); r = { alerts: [], pending: 1 }; }
    if (r.alerts.length || process.env.DRY === 'true' || !(r.pending || r.failed) || Date.now() > end) return r;
    console.log(`Not finished yet, looking again in ${LOOK_AGAIN_MIN} minutes.\n`);
    await new Promise(f => setTimeout(f, LOOK_AGAIN_MIN * 6e4));
  }
})().then(r => {
  // a red run makes GitHub send you an email, once per blocked video
  if (r.alerts.length) process.exitCode = 1;
}).catch(e => {
  console.log('::error::' + e.message);
  // a broken login would fail every run: only mail about it around 0:00 and 12:00
  if (!e.login || new Date().getUTCHours() % 12 === 0 || process.env.DRY === 'true') process.exitCode = e.login ? 1 : 0;
});
