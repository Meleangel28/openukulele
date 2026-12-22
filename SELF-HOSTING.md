**English** · [Español](SELF-HOSTING.es.md)

# Host OpenUkulele yourself

You don't need our link to use the app. It's plain HTML, CSS and JavaScript: no build step, no
database of your own, no paid services. Pick the level you want:

| | What you get | Time |
| --- | --- | --- |
| [1. Your copy on GitHub Pages](#1-your-copy-on-github-pages) | the whole app at `https://<you>.github.io/openukulele/` | 5 min |
| [2. Your own bridge on Cloudflare](#2-your-own-bridge-on-cloudflare-free) | + video and chord sheet search, + sync between devices | 15 min |
| [3. Only on your computer](#3-only-on-your-computer) | everything, with no internet hosting at all | 2 min |

## 1. Your copy on GitHub Pages

1. Click **Fork** at the top of [the repository](https://github.com/Meleangel28/openukulele).
2. In your fork: **Settings → Pages → Build and deployment**: *Deploy from a branch*, branch `main`, folder `/ (root)`. Save.
3. After a minute or two it's live at `https://<your-user>.github.io/openukulele/`.

Our bridge only answers our own address, so on your copy **video search, chord sheet search and sync
won't work** until you publish your own bridge (step 2). Everything else does: tuner, chord books, games,
songs (paste the YouTube link and the chord sheet yourself), synced lyrics from LRCLIB and the tempo.
Until then you can set `BRIDGE = ''` in [`js/config.js`](js/config.js) so the app doesn't try ours
(searches then tell you there's no server, and you paste things yourself).

**Keeping it up to date:** on your fork's page, **Sync fork → Update branch** brings in the new versions.
Phones pick up the new version on their own (the version number in `sw.js` changes with each release).

Any static host works the same way (Cloudflare Pages, Netlify, your own server): upload the folder as is.

## 2. Your own bridge on Cloudflare (free)

The bridge ([`bridge/`](bridge)) looks up videos and chord sheets for the app and stores the sync copies.
It runs on Cloudflare's free plan: 100,000 requests and 100,000 database writes a day, way more than a
person or a family needs. You need [Node.js](https://nodejs.org) and a free
[Cloudflare account](https://dash.cloudflare.com/sign-up).

```bash
cd bridge
npx wrangler login                    # opens the browser to sign in to Cloudflare
npx wrangler d1 create ukulele-sync   # the sync database; copy the database_id it prints
```

Then edit two files in `bridge/`:

- **`wrangler.toml`**: change `name` (the address will be `https://<name>.<your-subdomain>.workers.dev`)
  and paste your `database_id`.
- **`worker.js`**: in `ALLOWED`, replace `meleangel28\.github\.io` with your own address,
  for example `/^https:\/\/your-user\.github\.io$/`.

```bash
npx wrangler deploy                   # prints your bridge's address
```

The tables (saved copies, accounts, song cards and opinions) are created by themselves the first time they're used. Finally, put your bridge's address in
[`js/config.js`](js/config.js) (`BRIDGE`), commit and push.

**What protects it:** it only answers the addresses in `ALLOWED`, limits requests per person per minute
(`[[ratelimits]]` in `wrangler.toml`), caps each copy at 300 KB, and takes no new codes when the database gets close to the free 500 MB. On the
free plan Cloudflare never bills you: if a limit is reached, the bridge pauses until 00:00 UTC and the app
keeps working with what's on each device.

### Optional: "Continue with Google"

Without this the button doesn't show up and everything else works.

1. In the [Google Auth Platform](https://console.cloud.google.com/auth/clients), create a project and fill in
   **Branding**: name, support email, your app's address and your `privacy.html`.
2. In **Clients → Create client → Web application**, add this *Authorized redirect URI*:
   `https://<your bridge>/auth/callback`. Copy the client ID and the client secret.
3. Put the client ID in `GOOGLE_CLIENT_ID` (`bridge/wrangler.toml`), and in `bridge/` run:

   ```bash
   npx wrangler secret put GOOGLE_CLIENT_SECRET   # paste the client secret
   npx wrangler secret put SECRET                 # paste a long random text; don't change it later
   npx wrangler deploy
   ```

4. In **Audience**, tap *Publish app*. The app only asks for the account identifier and email, which don't need
   Google's scope verification.

If you change `SECRET` later, Google accounts already connected stop working and people need their code.

## 3. Only on your computer

```bash
git clone https://github.com/Meleangel28/openukulele.git
cd openukulele
python serve.py                       # open http://localhost:8790
```

`serve.py` (Python 3, nothing to install) serves the app and is a bridge too, so search works.
`serve.py` doesn't store copies: they go to the bridge in `js/config.js`. Without one, use
*Settings → My saved progress → Download backup*.
The microphone works on `localhost`; on another device on your network it needs `https`.

## About the third-party sites

The bridge reads YouTube search results and ukulele-tabs.com pages. This project isn't affiliated with
them, and reading them automatically may go against their terms. If you publish a bridge, **you decide
whether to use it, at your own responsibility.** See the warning in the [README](README.md#️-the-bridges-and-third-party-sites).
