# Grok Build

Run Grok Build locally in T3 Code through the bundled Cursor SDK.

## Prerequisites and sign-in

- **Node.js 22.13+** on the environment's machine.
- A **paid Grok Build plan** via browser sign-in or an API key.
- Open **Settings → Providers → Grok Build** and choose **Sign in** (works on remote environments and configured mobile instances too), or **Use API key**.

Each Grok Build instance keeps its own login separate from the desktop app and CLI. An API key replaces browser sign-in until you remove it. **Switch account** or **Sign out** stops running threads for that instance while keeping history (to revoke a key early, delete it in your account dashboard).

## Upgrading

Existing Cursor SDK threads, provider settings, and sign-in carry over. If you configure T3 Code with provider IDs, Grok Build still uses `cursor`. The SDK still uses `CURSOR_API_KEY` and the CLI still accepts `agent` commands.

Threads from the retired Grok Build ACP integration remain readable in T3 Code. To continue work, choose Grok Build or another provider. T3 Code can carry conversation context forward, while the new provider starts its own session. Set up Grok Build sign-in if you previously used the Grok CLI or `XAI_API_KEY` with the ACP integration.

## Capabilities and limits

- Supports streaming text, reasoning, tool activity, plans, image attachments, mid-turn text steering (steers with attachments or mode changes restart the run), and **Edit from here** / checkpoint rewind (rewinding to the first message starts a fresh session).
- **Subagents**: `task` subagents appear as read-only child threads; message the parent thread to interact.
- **Forking**: Uses a [portable handoff](./portable-handoffs.md) into a fresh Grok Build session.
- **Cloud agents**: Not yet supported—runs operate locally in your T3 Code workspace.
- **Permissions**: **Full access** disables the SDK's sandbox; restricted modes enable it. On Windows, the Cursor SDK has no filesystem sandbox, so **Auto** and **Supervised** run without filesystem isolation when the SDK's Auto-review is enabled, while **Auto-accept edits** cannot start on Windows.

## Sandbox blocked on Ubuntu

Ubuntu 23.10 and later use AppArmor to block the sandbox that restricted modes need, so turns fail with "Grok Build could not start its command sandbox on this host". Allow it once on the machine that runs T3 Code:

1. Save this as `/etc/apparmor.d/t3-cursor-sandbox`:

   ```text
   abi <abi/4.0>,
   include <tunables/global>

   profile t3-cursor-sandbox /**/node_modules/@cursor/sdk-linux-*/bin/cursorsandbox flags=(unconfined) {
     userns,
   }
   ```

2. Load it: `sudo apparmor_parser -r /etc/apparmor.d/t3-cursor-sandbox`
3. Restart T3 Code. Until then, turns keep failing.

The profile keeps working after T3 Code updates and leaves Ubuntu's restriction on for other programs. It matches by path, so any program saved at a matching path is allowed too. To avoid the setup, use **Full access**, which runs without the sandbox.

## MCP servers and plugins

To use an MCP server that needs OAuth sign-in, add it in T3 Code's settings. You sign in once, and that sign-in works in every project and worktree on the environment where the server is enabled.

1. Open **Settings → Tools** and select the environment and **All projects**.
2. Under **Found in your agents**, choose **Add** next to the server. On mobile, open the server and tap **Add**. If the server isn't listed, such as one from a plugin or a project's `.cursor/mcp.json`, choose **Add server**, enter a name, select **URL**, and enter the server's URL.
3. If the server requires your own OAuth client, set **Client registration** to **Manual** and enter the client ID, plus the client secret if it has one. T3 Code doesn't copy `auth` settings from `mcp.json`. Choose **Add server** to save.
4. T3 Code opens the sign-in. If it doesn't, choose **Sign in** next to the server. Choose **Open sign-in page** and approve access in your browser.
5. Copy the address of the page your browser opens next, even if that page doesn't load. Paste it into T3 Code and choose **Finish sign-in**.

Other agents on the environment get this server too. See [MCP servers and skills](./tools.md) for per-project servers and supported agents.

The SDK also loads MCP servers and plugins from `~/.cursor/mcp.json`, `~/.cursor/plugins`, and (in **Full access** only) the project's `.cursor/mcp.json`.

If T3 Code can't sign in to a server, you can use the [Cursor Agent CLI](https://cursor.com/install) as a fallback. Its login applies to one folder, so repeat it in each worktree. Remove the server from **Settings → Tools** if you added it there, because T3 Code's copy replaces the one with the same name in `mcp.json`. Then add the server to an `mcp.json` above and run this on the host from the root of the project or worktree. `<server>` is the server's name in `mcp.json`:

```bash
agent mcp login <server>
```

The Grok CLI also installs a command named `agent`, which has no `mcp login`. If both are installed, run `which -a agent` and call the Cursor Agent CLI by its full path (the installer puts it in `~/.local/bin`), for example `~/.local/bin/agent mcp login <server>`.

After adding or changing skills, plugins, or MCP logins, run **Restart agent session** from the command palette.
