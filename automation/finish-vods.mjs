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
const stamp = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
export function makeDescription(old, games, vodTitle) {
  old = clean(old);
  if (old.includes('support me on other platforms')) return old; // already written by hand
  const names = [...new Set(games.map(g => g.label))];
  const first = old && old !== clean(vodTitle) ? old : names.length ? 'Playing ' + names.join(', ') : '';
  const times = games.map((g, i) => `${stamp(i ? g.t : 0)} ${g.label}`).join('\n');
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
export function findVod(video, vods) {
  const s = seconds(video.contentDetails?.duration), up = Date.parse(video.snippet.publishedAt);
  if (!s) return null;
  const hit = vods.filter(v => Math.abs(v.lengthSeconds - s) <= 3 && Date.parse(v.recordedAt) < up);
  if (hit.length < 2) return hit[0] || null;
  const same = hit.filter(v => v.title.slice(0, 40) === video.snippet.title.slice(0, 40));
  return same.length === 1 ? same[0] : null; // not sure which one = do not touch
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
  const dry = env.DRY === 'true', alerts = [], say = m => console.log(m);
  if (!env.YT_CLIENT_ID || !env.YT_CLIENT_SECRET || !env.YT_REFRESH_TOKEN) { say('Not set up yet: the YouTube secrets are missing. Nothing to do.'); return { alerts }; }
  if (dry) say('TEST: only showing what would happen, nothing is changed.');
  await login(env);
  const videos = (await latestVideos()).filter(v => v.snippet.channelId === CHANNEL_ID && now - Date.parse(v.snippet.publishedAt) < WATCH_DAYS * DAY);
  const vods = await twitchVods();
  let failed = 0;
  // Which stream is already on YouTube? Every other video of the same stream is an accidental double.
  const taken = new Map(), sameLength = (v, vod) => Math.abs(vod.lengthSeconds - seconds(v.contentDetails?.duration)) <= 3 && Date.parse(vod.recordedAt) < Date.parse(v.snippet.publishedAt);
  const broken = v => ['rejected', 'failed', 'deleted'].includes(v.status.uploadStatus);
  for (const v of videos) {
    const tags = v.snippet.tags || [];
    if (broken(v) || !([T.check, T.live, T.blocked].some(t => tags.includes(t)) || HAS_DATE.test(v.snippet.title))) continue;
    for (const vod of vods) if (sameLength(v, vod)) taken.set(vod.id, v.id);
  }
  for (const v of videos) try {
    const tags = v.snippet.tags || [], name = `"${v.snippet.title}" (${v.id})`, link = `https://studio.youtube.com/video/${v.id}/copyright`;
    const mine = Object.values(T).find(t => tags.includes(t));
    if (!mine || mine === T.double || mine === T.stuck) {
      if (HAS_DATE.test(v.snippet.title)) { say(`- ${name}: you finished this one yourself, left alone`); continue; }
      if (v.status.uploadStatus === 'uploaded' || broken(v)) {
        const old = now - Date.parse(v.snippet.publishedAt) > STUCK_HOURS * 36e5;
        if (!broken(v) && !old) { say(`- ${name}: YouTube is still processing it`); continue; }
        if (mine === T.stuck) { say(`- ${name}: failed or stuck, you were told already`); continue; }
        if (!dry) await save(v, { tags: swapTag(v, T.stuck) }); // first the note, so you get only one mail
        alerts.push(`${name} ${broken(v) ? 'failed on YouTube' : `is still not processed after ${STUCK_HOURS} hours`}. Delete it in YouTube Studio and export the VOD again: https://studio.youtube.com/video/${v.id}/edit`);
        continue;
      }
      const vod = findVod(v, vods);
      if (!vod) { say(`- ${name}: no Twitch VOD with the same length, left alone`); continue; }
      const first = taken.get(vod.id);
      if (first && first !== v.id) {
        if (mine === T.double) { say(`- ${name}: double of ${first}, left alone`); continue; }
        if (!dry) await save(v, { tags: swapTag(v, T.double) });
        alerts.push(`${name} is the same stream as https://youtu.be/${first} , so it was left as it is (${v.status.privacyStatus}). If you do not need it, delete it in YouTube Studio: https://studio.youtube.com/video/${v.id}/edit`);
        continue;
      }
      taken.set(vod.id, v.id);
      const games = await twitchGames(vod), title = makeTitle(v.snippet.title, vod.recordedAt);
      say(`- ${name}\n  new title: ${title}\n  games: ${games.map(g => g.label).join(', ') || 'none'}\n  playlist: Unedited Twitch VODs`);
      if (!dry) {
        await toPlaylist(v.id);
        await save(v, { title, description: makeDescription(v.snippet.description, games, vod.title), tags: ['games', 'twitch', T.check], categoryId: '20' });
      }
      continue; // the block check happens on a later run
    }
    const rejected = v.status.uploadStatus === 'rejected' || v.status.uploadStatus === 'failed', where = rejected ? `YouTube refused it (${v.status.rejectionReason || v.status.failureReason || 'no reason given'})` : blockedWhere(v);
    if (where) {
      if (mine === T.blocked) { say(`- ${name}: still blocked, waiting for you: ${link}`); continue; }
      alerts.push(`${name} is blocked: ${where}. Open ${link} , choose "Mute all sound in the claimed segments" and save.${mine === T.live ? '' : ' It goes public by itself after that.'}`);
      if (!dry) await save(v, { tags: swapTag(v, T.blocked) });
    } else if (mine !== T.live) {
      if (v.status.uploadStatus !== 'processed') { say(`- ${name}: YouTube is still processing it`); continue; }
      if (now - Date.parse(v.snippet.publishedAt) < WAIT_HOURS * 36e5) { say(`- ${name}: waiting for YouTube's music check`); continue; }
      say(`- ${name}: no blocks that matter, going public`);
      if (!dry) await save(v, { tags: swapTag(v, T.live) }, { privacyStatus: 'public' });
    } else say(`- ${name}: done`);
  } catch (e) { failed++; console.log(`::warning::${v.id}: ${e.message}`); }
  if (!videos.length) say('No new videos on the channel.');
  for (const a of alerts) {
    console.log('::error::' + a);
    if (env.DISCORD_WEBHOOK && !dry) await fetch(env.DISCORD_WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: a.slice(0, 1900), allowed_mentions: { parse: [] } }) }).catch(() => {});
  }
  return { alerts, failed };
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/finish-vods.mjs')) run().then(r => {
  // a red run makes GitHub send you an email, once per blocked video
  if (r.alerts.length) process.exitCode = 1;
}).catch(e => {
  console.log('::error::' + e.message);
  // a broken login would fail every run: only mail about it around 0:00 and 12:00
  if (!e.login || new Date().getUTCHours() % 12 === 0 || process.env.DRY === 'true') process.exitCode = e.login ? 1 : 0;
});
