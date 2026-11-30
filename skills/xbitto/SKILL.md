---
name: xbitto
description: Work in a creator's Xbitto account through the xbitto MCP tools - create short links and paywall links, sell codes (access credentials, including accounts such as user:password; license keys, proxies, gift cards) in bulk, and upload galleries, videos and dramas (series of episodes) from local files. Use when the user mentions Xbitto, paywall links, license keys, access credentials, accounts or codes to sell, or uploading episodes, a short drama, videos or a picture set to sell.
---

# Xbitto

Xbitto turns a short link into a paid link: consumers pay USDC (Base or Solana) or USDT (BNB Smart Chain or
TRON) straight to the creator's wallet, and get what was sold. The `xbitto` MCP tools act in the creator's account with their
API key.

## Words

- **Creator**: the account owner (the user). **Consumer**: whoever pays. **Promoter**: sells for a commission.
- **Gated link**: a link with a paywall. After paying, the consumer gets the destination and, optionally,
  an access code, the same for everyone (an extraction code, a password).
- **Codes**: an item that sells codes (access credentials, including accounts as `user:password`; license keys, proxies, gift cards). Each
  consumer gets codes of their own from its stock, one per order or up to `maxPerOrder` (at most 50), with an
  optional redeem link and a note shown after payment.
- **Content**: what the creator sells from their own Bunny account: a gallery (1–20 pictures), a video
  (with an optional preview clip), or a **drama** (a short series of up to 100 episodes, first few free).
- **Store** (My Store): one public page of the creator's paid links, Codes and Content items, by type and then by **tag**.
  Every item is off the store until switched on.

## How to Work

1. Start with `whoami`. `canCreate` says what the account can make right now and `missing` what the user
   has to fix in the dashboard first (verified email, a payout wallet, Bunny connected, links left today,
   credits above 0). Tell the user before creating anything that couldn't sell.
2. Ask for everything a create tool needs before calling it: a link's destination can never be changed, and
   every link counts against today's allowance even if deleted. A destination is a public http(s) address,
   not an IP, a local host or an Xbitto short link. Prices are decimal strings (`"5"`, `"4.99"`), in USDT/USDC,
   and each sale costs the Sales Fee shown by `whoami` in credits.
3. Leave `payoutWalletIds` out unless the user names wallets: the first usable wallet on each network is used.
4. **Selling codes** (access credentials, including accounts; keys; proxies): `create_codes` makes the item with its codes in one call, so
   ask for the codes (a list or a file path), title, price, an optional `codeLabel` such as "License Key", an
   optional `redeemUrl` (it can never be changed once set; if left out, `add_redeem_link` can add it once later) and an optional `note` first. One code is one line, up to
   500 characters; a login goes on one line as `user:password`. The tool trims, removes repeats and sends 100
   per request, up to 1000 per call; add more with `add_codes`. An account holds up to 10,000 unsold codes.
   Ask whether one consumer may buy several at once: if so, pass `maxPerOrder` (2–50). The price is per code;
   the Sales Fee is charged once per order, on its total. `get_codes` shows what is left, sold and owed.
5. **Uploads** (`create_gallery`, `add_images`, `create_video`, `create_drama`, `add_episodes`) return a `jobId` at once.
   Poll `get_upload_job` every 30 seconds or so and report progress; don't start the same upload twice.
   After uploading, Bunny encodes videos; `get_content` shows when they are ready. If a job ends with files
   failed or skipped, never create the item again (that makes a second one): send the pictures that failed
   with `add_images` (same files, in the same order: they fill the places that are still empty) and the
   episodes skipped with `add_episodes`.
6. **Dramas**: a folder is taken in natural name order (EP2 before EP10). `freeCount` is at most half the
   episodes. It takes orders once at least `freeCount + 1` episodes (and at least 2) are ready.
7. Each item type has its own update tool, and each refuses the others: `update_content` for a gallery, video or
   drama, `set_paywall` for a paid link, `update_codes` for a Codes item. A title-only rename keeps the price, description, cover, wallets and the rest. Title and price are needed only
   for a link with no paywall yet. Pass `""` for `description` or `coverUrl` to remove them. The access code, unsold codes, the codes an order received and a
   Codes item's note are never shown to an API key; leave `accessCode` or `note` out to keep the saved one.
8. **Other languages**: every tool that sells takes `translations`, the title and description again per language,
   e.g. `{ "es": { "title": "…", "description": "…" } }` (en, zh, tr, vi, th, es, pt). Consumers see their own
   language; any other, and any field left empty, shows the main title and description, as do share previews.
   Write each language natively, not word for word. Left out, the saved ones are kept; `{}` removes them all.
9. `confirm_payment` and `reject_payment` can't be undone. Only call them after the user has decided.
10. **Store**: `set_tag` tags an item (up to 24 characters, not a web address; `""` removes it). `set_store_visibility`
   with `show: true` makes the item's title, price, picture and tag public on the store, so only do it when the user
   asks. `show: false` also ends the item's Featured place, which only the dashboard can give back, so say so first.
   `get_store` is `null` until the creator opens the store in the dashboard. It shows the logo address, Telegram username and FAQ too; opening,
   closing, naming the store, changing its link, logo, Telegram or FAQ, and choosing Featured items are dashboard only.

## What the Key Can't Do

Payout wallets, Bunny connections, account settings, opening, closing or renaming the store, its logo, Telegram, FAQ and Featured items, buying credits,
paying promoters, paid wallet checks, data export and deletion are dashboard only. Say so and point the user to https://app.xbitto.com.

## Content

Xbitto refuses unsafe addresses without saying why. It names the field: `target_unsafe` for a link's destination,
`cover_unsafe` for a cover image, `redeem_unsafe` for a Codes redeem link, `logo_unsafe` for a store logo. Words are
refused as `text_unsafe`, without naming the word. Don't try to get around a refusal by rewording. Covers and posters
are third-party https image URLs; Xbitto stores only the address.
