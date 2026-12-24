# Shibez VOD Archive

A VOD archive and mini-game hub for the Twitch channel **shlbez**, hosted as a single HTML file on GitHub Pages.

Website: **https://shibeztv.github.io**

---

## What it does

### VOD Archive (main page)
- Pulls all videos from the **ShibezVods** YouTube channel via the YouTube Data API v3
- Groups uploads into streams by parsing dates from video titles; multi-part streams are merged under one entry
- VODs are matched to Twitch VODs so chapters/game categories can be fetched
- Stream thumbnails, duration, view count, and a color-coded game timeline bar are shown for each stream
- Clicking a stream opens a YouTube embed with:
  - **Part switcher** for multi-part streams — switching parts updates the game bar to show only that part's categories
  - **Game/category timeline** — a colored bar under the player showing what was played, in order, with clickable segments that jump to that point in the video
  - **Live chat replay** — synced Twitch chat fetched from Rustlog, rendered with 7TV and BTTV emotes
  - Date filter on the grid

### YouTube Shorts viewer
- Starts playing a random youtube short uploaded by shibez to his channel
- Similar to TikTok you can scrll up and down to change video
- Shows video title, clicking it opens original short

### Random Clip
- Picks a random clip from the shlbez Twitch channel and plays it in an iframe
- Title is clickable and links to the clip on Twitch
- Starts unmuted; "Play Another" button to cycle

### Profile (Twitch login)
- Log in with Twitch OAuth to track your site activity
- Saves: visit count, time spent, last watched streams, game scores, follow/sub status
- Unlockable achievements based on site usage and game scores

---

## Mini-games

All games use a shared leaderboard system stored in `localStorage`.

### Shib.le
Wordle-style game where you guess the date of a stream from its thumbnail. 5 guesses, daily challenge (same VOD for all users each day) or random mode. Date picker with hold-to-repeat buttons.

### Higher or Lower
Pick which of two 7TV emotes has been used more across Twitch channels. Uses real usage data from StreamElements' global stats API. Data source note shown in-game.

### Emote Guesser
An emote is shown heavily pixelated — guess its name. Gets clearer with each wrong guess (6 levels). Uses the same 7TV emote set as the rest of the site.

### AI or Not
Real photo or AI-generated image? Guess correctly to build a streak. "About this image" links to Google Lens for each image after your guess.

### Flappy Shibez
Flappy Bird with shlbez-themed emotes as obstacles and a Forsen death sound pool. Separate music and SFX volume sliders. Leaderboard.

### SpaceBez
A Vampire Survivors-style bullet-hell game using 7TV emotes as enemies, with a full upgrade shop, multiple weapons with tier-2 upgrades, powerup drops, and a Twitch chat enemy spawner (viewers who type in chat spawn as enemies). Leaderboard.

---

## Technical notes

- **Single file** — the entire site is `index.html`. No dependencies, no bundler, no server
- **APIs used:**
  - YouTube Data API v3 — fetch video list
  - Twitch Helix API — VOD matching, chapters, clip list, user lookup, OAuth
  - Twitch GQL — game chapter timestamps per VOD
  - 7TV API — emote sets (channel + global)
  - BTTV API — global emote fallback
  - StreamElements API — emote usage stats (Higher or Lower)
  - Rustlog — historical Twitch chat logs for replay
- **Data storage:** `localStorage` only — streams are cached for 30 minutes, leaderboards and user profile are persisted locally
- **Chat emotes:** channel 7TV set loads first, then global 7TV, then BTTV globals as fallback

- clearChapterCache('2026-09-16')
- addManualChapters('2026-11-05', [[0, 'League of Legends']]);
- **Game categories:** fetched from Twitch GQL chapters using a persisted query; falls back to description timestamp parsing if no Twitch VOD is matched. Multi-part streams fetch chapters per-part and merge them with correct cumulative offsets

---

## Stream loading screen

The page is `loading.html`. Paste one of these links into an OBS **Browser** source, 1920 x 1080.

Link builder, makes a link for you: https://shibeztv.github.io/loading.html?setup

### Start screens ("Starting soon")

| Game | Link |
|---|---|
| All games, one after another | https://shibeztv.github.io/loading.html?scene=all |
| Elden Ring (road) | https://shibeztv.github.io/loading.html?scene=road |
| Outer Wilds (space) | https://shibeztv.github.io/loading.html?scene=space |
| GTA 6 (driving) | https://shibeztv.github.io/loading.html?scene=drive |
| Project Zomboid | https://shibeztv.github.io/loading.html?scene=zombies |
| Dark Souls (arena) | https://shibeztv.github.io/loading.html?scene=arena |
| Counter-Strike 2 | https://shibeztv.github.io/loading.html?scene=cs |
| Minecraft (village) | https://shibeztv.github.io/loading.html?scene=village |
| Subnautica 2 (ocean) | https://shibeztv.github.io/loading.html?scene=sea |
| PUBG | https://shibeztv.github.io/loading.html?scene=pubg |

### End screens ("Thanks for watching")

| Game | Link |
|---|---|
| All games, one after another | https://shibeztv.github.io/loading.html?scene=all&show=end |
| Elden Ring (road) | https://shibeztv.github.io/loading.html?scene=road&show=end |
| Outer Wilds (space) | https://shibeztv.github.io/loading.html?scene=space&show=end |
| GTA 6 (driving) | https://shibeztv.github.io/loading.html?scene=drive&show=end |
| Project Zomboid | https://shibeztv.github.io/loading.html?scene=zombies&show=end |
| Dark Souls (arena) | https://shibeztv.github.io/loading.html?scene=arena&show=end |
| Counter-Strike 2 | https://shibeztv.github.io/loading.html?scene=cs&show=end |
| Minecraft (village) | https://shibeztv.github.io/loading.html?scene=village&show=end |
| Subnautica 2 (ocean) | https://shibeztv.github.io/loading.html?scene=sea&show=end |
| PUBG | https://shibeztv.github.io/loading.html?scene=pubg&show=end |

### Settings

Add these to the end of any link above. Each one starts with `&`.

| Add this | What it does | If you leave it out |
|---|---|---|
| `&time=120s` | How long each game stays (`120s` or `2m`, at least 10 seconds) | 2 minutes |
| `&amount=2` | How many characters appear: `2` = double, `0.5` = half (from `0.25` to `3`) | `1`, normal |
| `&max=10` | Fixed limit of characters at once (1 to 30). `amount` can't change the limit then | Each game has its own limit |
| `&text=off` | Hides the title. `&text=Be right back` shows your own text | "Starting soon" |
| `&show=end` | Title says "Thanks for watching" | "Starting soon" |
| `&min=5` | Countdown in minutes next to the title | No countdown |
| `&wander=off` | Only real chatters, no filler characters | Fillers appear when chat is quiet |
| `&click=off` | Clicking the screen doesn't skip to the next game | Click skips |
| `&channel=name` | Reads another Twitch channel's chat | `shlbez` |

Only some games: put commas between them, like `?scene=road,sea,cs`

Example, all games, 90 seconds each, double characters, no title:

`https://shibeztv.github.io/loading.html?scene=all&time=90s&amount=2&text=off`

**After uploading a new `loading.html`:** in OBS open the source's Properties and click **Refresh cache of current page**.
