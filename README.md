# Obsidian Telegram Sync (v2.0.0)

**Author:** [DukeCronos](https://github.com/DukeCronos)  and Gemmini
**Version:** `2.0.0`

A modernized fork of the Obsidian Telegram Sync plugin for transferring messages, links, formatting, and files from Telegram directly into your Obsidian vault — with native **MTProto proxy** support, **autonomous user-client syncing** (without requiring Bot API access), **persistent message deduplication**, and a clean, bloat-free UI.

---

## Key Features & Improvements in v2.0.0

- **Native MTProto Proxy & SOCKS5 Support**
  - Route your Telegram connection through an **MTProxy** (`dd...` secret) or **SOCKS5** proxy directly in **Advanced settings → Proxy** — no system-wide VPN required.
- **Autonomous User-Client Syncing (MTProto)**
  - Listen for incoming messages and sync missed/offline channel & chat posts directly via your connected Telegram User account (`gramjs`), even when `api.telegram.org` (Bot API) is unreachable.
  - Automatic reactions on processed messages are sent directly via MTProto.
- **Reliable Offline Catch-Up (`Old messages sync`)**
  - Syncs missed messages immediately on Obsidian startup without 24-hour artificial delays or insider-channel paywalls.
- **Persistent Deduplication**
  - Tracks processed message IDs (`processedMessageIds`) and checks note content before appending (`appendContentToNote`) to prevent duplicate notes.
- **Full Formatting & Link Preservation**
  - Preserves inline hyperlinks (`text_link`), URLs, bold, italic, underline, strikethrough, code blocks, spoilers (`==text==`), and media captions when converting Telegram posts to Markdown.
- **Message Distribution Rules**
  - Route messages from specific chats, topics, or users to custom note paths, templates, and headings.
- **Clean Codebase**
  - Removed legacy insider-channel locks, remote beta self-updaters, donation prompts, and third-party telemetry/links.

---

## Installation

### Manual Installation
1. Copy `main.js`, `manifest.json`, and `styles.css` into your vault's plugin directory:
   ```text
   <YourVault>/.obsidian/plugins/telegram-sync/
   ```
2. Reload Obsidian (`Ctrl + R`) and enable **Telegram Sync** in **Settings → Community plugins**.

### Building from Source
Requires **Node.js** (v16+ / v20+):
```bash
npm install
npm run build
```
Or compile the production bundle directly with `esbuild` + `post-build.mjs`:
```bash
node esbuild.config.mjs production
node post-build.mjs
```

---

## Configuration

1. **User Account (MTProto)** — Open plugin settings and log in via QR code or phone/code to enable direct channel syncing, reactions, and offline catch-up.
2. **Proxy (Optional)** — Go to **Advanced settings → Proxy**, enable proxy, select **MTProxy** or **SOCKS5**, and enter host, port, and secret (for MTProxy, use a `dd`-prefixed or 32-char hex secret).
3. **Old Messages Sync** — Toggle **Process old messages** and configure target chats/channels to catch up on posts made while Obsidian was closed.
4. **Message Distribution Rules** — Configure filters, note paths, template files, and attachment folders.

---

## License

GNU Affero General Public License v3.0
