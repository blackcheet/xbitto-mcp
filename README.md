# Xbitto MCP

An [MCP](https://modelcontextprotocol.io) server that lets an AI agent (Claude, Cursor, or any MCP client)
work in your [Xbitto](https://xbitto.com) creator account: create short links and paywall links, sell
access credentials (accounts such as `user:password`), license keys and other codes by the hundred, and upload galleries, videos and whole dramas
(short series in episodes) from your computer.

It runs on your own computer. Files go **straight from your computer to your own Bunny account**, using
upload addresses the Xbitto API signs. They never pass through Xbitto.

Full docs: [xbitto.com/docs](https://xbitto.com/docs).

## What You Need

- Node.js 20 or newer
- An Xbitto account with a verified email and at least one payout wallet
- An API key: in the Xbitto dashboard, open **AI Agents** and select **Create Key**. Copy it right away; it is shown once.
- For Content: Bunny Stream (videos, dramas) and/or Bunny Storage (galleries) connected in **Settings**

## Install

There is no npm package yet; the server installs straight from this repository.

The dashboard's **AI Agents** page shows these steps with your new key already filled in.

**Claude Desktop**: Settings → Developer → Edit Config. **Cursor**: `~/.cursor/mcp.json`. If the file
already has `"mcpServers"`, put the `xbitto` entry inside it, then restart the app.

```json
{
  "mcpServers": {
    "xbitto": {
      "command": "npx",
      "args": ["-y", "github:blackcheet/xbitto-mcp"],
      "env": { "XBITTO_API_KEY": "xb_your_key" }
    }
  }
}
```

**Claude Code**

```sh
claude mcp add xbitto -e XBITTO_API_KEY=xb_your_key -- npx -y github:blackcheet/xbitto-mcp
```

**ChatGPT Desktop** uses the Codex settings: add this to `~/.codex/config.toml`
(Windows: `%USERPROFILE%\.codex\config.toml`) and restart ChatGPT.

```toml
[mcp_servers.xbitto]
command = "npx"
args = ["-y", "github:blackcheet/xbitto-mcp"]
startup_timeout_sec = 120

[mcp_servers.xbitto.env]
XBITTO_API_KEY = "xb_your_key"
```

**Grok Build**: add this to `~/.grok/config.toml`, then check it with `grok mcp doctor xbitto`.

```toml
[mcp_servers.xbitto]
command = "npx"
args = ["-y", "github:blackcheet/xbitto-mcp"]
env = { XBITTO_API_KEY = "xb_your_key" }
startup_timeout_sec = 120
```

The first start downloads the server from GitHub, so it can take a little longer. On Windows, if an app
can't start `npx`, use `"command": "cmd"` with `"args": ["/c", "npx", "-y", "github:blackcheet/xbitto-mcp"]`.

To stay on one version, add a tag: `github:blackcheet/xbitto-mcp#v0.1.0`.

## What It Can Do

| Tool | What it does |
|---|---|
| `whoami` | The account the key belongs to, and what it can create right now: links left today, wallets, Bunny, credits, the Sales Fee |
| `list_wallets` | Your payout wallets (paywalls use their ids) |
| `list_links`, `get_link` | Your links and their paywall settings |
| `create_link` | A short link to a URL (its destination can't be changed later) |
| `set_tag` | Tag a link, Codes item or Content item, or remove its tag |
| `get_store`, `set_store_visibility` | Your store (My Store), its tags, logo address, Telegram username and FAQ; show a paid item on it or take it off (which also ends its Featured place) |
| `set_paywall` | Sell a link: price, title, description, cover and an optional access code |
| `create_codes` | Sell codes (access credentials, including accounts such as `user:password`; license keys, proxies, gift cards), each consumer getting their own: created with its codes, from a list or a text file |
| `add_codes` | Add codes to an item's stock, up to 1000 in one call, 100 per request |
| `update_codes` | Change a Codes item's price, title, label, how many codes one order can buy, or its note |
| `add_redeem_link` | Add the redeem link to a Codes item that was made without one: once only, then it can't be changed |
| `list_codes`, `get_codes` | Your Codes items and how many codes each has left, sold and owed |
| `create_gallery` | Sell 1–20 pictures from a folder |
| `add_images` | Finish a gallery whose upload was cut off, or add pictures to it |
| `create_video` | Sell a video, with an optional preview clip |
| `create_drama` | Sell a drama of up to 100 episodes for one price, first few free |
| `add_episodes` | Add episodes to the end of a drama |
| `update_content` | Change a gallery's, video's or drama's title, price, description, label or cover |
| `get_upload_job` | Follow an upload running in the background |
| `list_content`, `get_content` | Your galleries, videos and dramas, and whether they are ready |
| `list_orders`, `get_order` | Your orders |
| `confirm_payment`, `reject_payment` | Decide a payment on hold (only when you say so) |

Every tool that sells something also takes `translations`: the title and description again in other
languages (en, zh, tr, vi, th, es, pt). Consumers see the one in their language; any other language shows the
main title and description, and so do share previews.

Example prompts:

- "Sell the keys in `keys.txt` as Pro License Keys, 9 USDT each, redeemed at https://example.com/redeem."
- "Upload the episodes in `D:\Drama\Night Train` as a drama called Night Train, 3 USDT, first 2 free."
- "Add a Spanish title and description to my Night Train drama."

Uploads run in the background, so a long drama doesn't block the agent: it starts the upload and checks
progress with `get_upload_job`. Uploads stop if the MCP server stops; what already arrived stays.
A dropped connection is tried again; if files still don't arrive, the job says how to send just those:
`add_images` for pictures, `add_episodes` for episodes.

## What a Key Can't Do

An API key can't add or change payout wallets, connect Bunny, change the password, email or other account
settings, open, close or rename the store, change its link, logo, Telegram, FAQ or Featured items, buy credits, pay promoters, run paid wallet checks, export or
delete the account, or create other keys. Do those in the dashboard. Remove a key any time on the **AI Agents** page.

Keep the key secret: anyone who has it can create and change your links, Codes and Content items.

## Network

The server connects directly to `api.xbitto.com` and to Bunny. It doesn't use the `HTTP_PROXY` setting.

Xbitto isn't available in some regions, from the dashboard or from this server. See the
[Terms](https://xbitto.com/terms).

## Settings

| Variable | Default | |
|---|---|---|
| `XBITTO_API_KEY` | — | Required |
| `XBITTO_API_URL` | `https://api.xbitto.com` | Only for testing against another server |

## Development

```sh
npm install
npm run check   # typecheck, tests, and a check that dist/ is up to date
npm run build   # rebuild dist/index.js (committed, so a GitHub install needs no build)
```

## License

MIT
