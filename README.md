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

`loading.html`, made for the Twitch channel **shlbez** and locked to it.

| Screen | Link |
|---|---|
| **OBS**: one source for every scene, the words follow the scene name | https://shibeztv.github.io/loading.html?scene=all |
| Starting soon, all games | https://shibeztv.github.io/loading.html?scene=all&show=start |
| No words, all games | https://shibeztv.github.io/loading.html?scene=all&text=off |
| Thanks for watching, all games | https://shibeztv.github.io/loading.html?scene=all&show=end |

All links with the same `scene` and `time` show the same scene and change together on one PC. In OBS keep "Shutdown source when not visible" and "Refresh browser when scene becomes active" off, then the next scene is ready at once.

Pick your own games: https://shibeztv.github.io/loading.html?setup

### Every scene and its names

Any name works, in chat and in the link.

| Scene | Game | Other names |
|---|---|---|
| `road` | Elden Ring | `er`, `eldenring`, `elden` |
| `space` | Outer Wilds | `outerwilds`, `outer`, `ow` |
| `drive` | GTA 6 | `gta`, `gta6`, `gta5`, `car` |
| `zombies` | Project Zomboid | `zomboid`, `projectzomboid`, `pz`, `zombie` |
| `arena` | Dark Souls | `ds`, `darksouls`, `souls`, `kalameet` |
| `cs` | CS2 | `cs2`, `csgo`, `counterstrike` |
| `village` | Minecraft | `minecraft`, `mc` |
| `sea` | Subnautica 2 | `subnautica`, `subnautica2`, `ocean` |
| `pubg` | PUBG | `battlegrounds` |
| `motel` | Welcome to the Game 3 | `wttg3`, `wttg`, `hacked`, `hacker`, `welcome` |
| `dream` | Bloodborne | `bb`, `bloodborne`, `huntersdream`, `dreams` |
| `hunt` | The Witcher | `witcher`, `witcher3`, `witcher4`, `hunter`, `monster` |
| `room` | New Year at home | `home`, `newyear`, `nye`, `party`, `alone` |
| `locker` | Locker room | `lockerroom`, `lockers`, `gachi`, `gym`, `wrestle` |

**In chat** (only the streamer and mods):

| Type | What happens |
|---|---|
| `?s witcher` | goes to that scene. Names of two words work too: `?s dark souls`, `?s elden ring` |
| `?s skip` | next scene |
| `?s all` | back to all scenes |

**In the link**: put the name after `scene=`, with commas for more than one:

- One scene: https://shibeztv.github.io/loading.html?scene=er
- A few scenes: https://shibeztv.github.io/loading.html?scene=er,cs2,witcher

The next scene loads quietly while the current one is running, so it is ready when it is its turn.
