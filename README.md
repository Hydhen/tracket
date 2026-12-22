# Tracket

A lightweight desktop client for Jira Cloud. Browse and search tickets, move them through their workflow,
edit them in bulk, track time and post worklogs, and start working on a ticket in a fresh git worktree.

Windows only for now (the installer is built with NSIS and the app relies on WebView2).

Website: <https://hydhen.github.io/tracket-site/>, which lives in its own repository,
[Hydhen/tracket-site](https://github.com/Hydhen/tracket-site). This repository contains the application only.

## Install

Download `Tracket_<version>_x64-setup.exe` from the [latest release](https://github.com/Hydhen/tracket/releases/latest)
and run it. The installer isn't code-signed yet, so Windows SmartScreen may warn about an unknown publisher: choose
**More info**, then **Run anyway**.

Tracket then keeps itself up to date: it offers new versions inside the app, and every update is signed and verified
before it is installed (Settings > About lets you check by hand, or turn the check off).

## Getting started

1. Create an API token at <https://id.atlassian.com/manage-profile/security/api-tokens>.
2. Start Tracket and enter your Jira site (`acme` or `acme.atlassian.net`), your Atlassian email and the token.

Tracket only ever talks to the Jira site you sign in to.

### Pinned tickets, views and new tickets

- **Pin** a ticket (the pin on its row, or in its top row) to keep it at the top of the list, in a Pinned group you
  reorder by dragging. The Open list shows every pinned ticket, also one assigned to someone else; a view shows the
  pinned tickets it finds.
- **Panels**: each group of the list (Pinned, In progress, In review…), the Agents panel and the Timers panel fold and
  unfold on their title, with a slide, and Tracket remembers which. The groups scroll together as one list. The list and
  the open panels at the bottom of the sidebar share its height evenly: drag the divider above a panel to resize it
  against the pane above, double-click the divider to even the two out again.
- **Timers** (the last panel of the sidebar, folded until you open it): every ticket you are timing, running ones first,
  with pause and resume on each. Folded, its title still shows how many tickets have a timer, the time on all of them
  and, while some run, a button that stops them all (the time is kept).
- **My views** (off until you turn it on in Settings > Appearance > Sidebar), under the tabs: lists of your own, made with chips (project, status, assignee, due date) or with JQL,
  or from one of your starred Jira filters, grouped by status, assignee or project. The builder previews what Jira
  finds, and each view's chip says how many.
- **Assignee** (in the ticket's details): click it to give the ticket to you, to a favorite assignee, or to anyone who can be
  assigned in its project (type to search), or to unassign it. A toast offers Undo.
- **Status rules** (Settings > Status rules): moving a ticket to In Progress assigns it to you, also when someone else
  has it. The status menu says so before you pick, and Undo gives the ticket back. You can change the statuses, keep
  it to unassigned tickets, or turn it off.
- **New ticket** (Ctrl N, or the button next to the search, in the title bar): pick the project, the type and the repository it is worked
  in (Automatic: the one linked to its Jira project), write it, create it in Jira.
  With Sprocket, you can write a sentence instead and let an agent draft it (see below).
- **New comment** (Ctrl M, on an open ticket): opens the Comments section on a new comment, with the focus in it and
  the page scrolled to it. With a ticket in both the main and the side view, it goes to the one you used last.
- **Refresh** (Ctrl R, on an open ticket): asks Jira again for that ticket only, like its refresh button. Ctrl Shift R
  reloads the whole app.
- **Back and Forward** (the arrows at the left of the title bar, Alt+Left and Alt+Right, or the mouse's back and forward
  buttons): through the tickets you opened, like a browser. Opening something new from the middle of the history drops
  what was ahead.
- **Settings** (Ctrl `,`, or the cog in the title bar): the categories on the left, and who you are signed
  in as under them. Account signs you out.

### "Start working" (optional)

For a ticket, Tracket can create a git worktree named after it (`<repo>/.claude/worktrees/<KEY>`, on a branch
named `<KEY>`) and open it in:

- **VS Code**, which needs the `code` command on your `PATH`;
- **herdr**, which opens a space that runs [Claude Code](https://claude.com/claude-code) (the `claude` command)
  with the ticket as its first message. If a space is already open there, it is shown, and Claude Code is
  started in a first tab when it isn't running yet.

When that folder is in the way (a leftover folder git no longer lists as a worktree, or the branch already checked out
in another worktree), nothing is touched and Tracket asks what to do: use what is there, delete it and create a fresh
worktree (never over uncommitted changes), or create it in a folder of your own as `<folder>/<repo>/<KEY>`, picked with
a folder picker. The folder proposed is `~/.herdr/worktrees` for herdr and `~/.tracket/worktrees` otherwise; avoid
`.vscode` folders, which VS Code keeps its extensions and settings in.

You link projects to local repositories in Settings > Quick start: a project takes the tickets with its 1 or 2
metadata (a Jira project, a component…), or, set to **Manual**, the tickets you put in it yourself with the arrow next
to Start working. A ticket put in a project by hand goes there whatever its metadata; Automatic gives it back to them.
Git must be installed.

### Sprocket agents (optional)

[Sprocket](https://github.com/LucMenard/Sprocket) is a companion app that runs Claude agent workflows on tickets:
plan, wait for your approval, implement, open a pull request. When you sign in to it in Settings > Sprocket, a ticket
gets:

- an **Agents** button next to Start working, to start one of Sprocket's workflows on the ticket. The ticket's worktree
  is made first, as Start working makes it, and the agents work in it;
- an **Agents** section under the ticket's fields: the latest run, its steps, the agents at work (a team's members
  too), what waits for your approval, which you can approve or reject (with a reason sent back to the agent) from
  there, and the run's board: the notes its agents leave each other, where you can post one for them. **Open run**
  brings Sprocket up on the run, and a failed run can be retried or closed;
- an **Agents** panel at the bottom of the sidebar, above the Timers panel and folded until you open it: your tickets an agent
  works on, with a dot when one needs you. Each row of the lists says it too (Needs you, Agent running, Run failed);
- **Hand to agents** while dragging tickets: drop them on one of Sprocket's workflows (each ticket gets its own run, in
  its own worktree), on **Ask an agent…** to say in words what you want done, or on Approve, Retry or Stop for the runs
  they have. Dropping them on the Agents panel starts each ticket's default workflow, set in Settings > Sprocket per
  repository (the Quick start project the ticket is worked in) and per Jira project for tickets whose repository has none;
- a Windows notification when an agent waits for your approval or a run fails;
- comments a workflow posted on the ticket marked **via Sprocket**;
- **Draft with Sprocket** in New ticket: you write a sentence, Tracket looks for similar open tickets of the project,
  and one of Sprocket's agents (the `planner` agent type by default) reads the project's repository and drafts the
  title, type, priority, labels, description and sub-tasks, and points out a duplicate. You edit the draft, ask for
  changes, then create it in Jira, create it and start working, or create it and hand it to the project's default
  workflow. Or comment on the duplicate instead. It needs the Jira project linked to a repository in
  Settings > Quick start.

Each of the ticket section, the tab, the notifications, the button and drafting can be turned off in Settings > Sprocket.
Nothing shows until you sign in. Sprocket runs on this computer
(`http://127.0.0.1:47821`), and Tracket reads Sprocket's token from the keychain when you sign in, so there is nothing
to paste; a Sprocket elsewhere needs https and its token.

## Your data

Tracket is built so you can check what it does with your data.

| What | Where it lives | Who sees it |
| --- | --- | --- |
| Jira API token, email, site | System keychain (Windows Credential Manager) | Only the Rust side of the app. The interface never gets the token, and it is only sent to your Jira site. |
| Timers, settings, folders linked to projects, which tickets are expanded | The app's local storage, in `%LOCALAPPDATA%\com.tracket.app` | Only on this computer. It holds ticket keys, field names and choices and folder paths, never ticket titles or descriptions. |
| Ticket content (titles, descriptions, comments, attachments) | Fetched from Jira when displayed, kept in memory | Attachments and images are marked `no-store`, so they are not written to disk. |
| Sprocket address and token | System keychain (Windows Credential Manager) | Only the Rust side of the app. The token is only sent to that Sprocket. Only when you sign in to Sprocket. |
| Ticket key, title, link and worktree folder | Sent to Sprocket when you start a workflow on the ticket | Sprocket and its agents, which read the full ticket from Jira themselves. |
| What you ask an agent to do | Sent to Sprocket with "Ask an agent" | Sprocket and the run's agents. |
| Sprocket's runs, steps, approvals and board | Fetched from Sprocket when displayed, and every half minute for the tickets' agent states; kept in memory | Only on this computer. |
| Default workflow per project | The app's local storage | Only on this computer. |
| A note you post on a run's board | Sent to Sprocket, with your display name | Sprocket and the run's agents. |
| A new ticket's note, its project, the tickets you link and similar open tickets (key, title, status) | Sent to Sprocket with "Draft with Sprocket", with the project's repository folder and your display name | Sprocket and the drafting agent, which reads that folder and never changes it. |
| Pinned tickets and saved views | The app's local storage | Only on this computer. They hold ticket keys, names and JQL. |
| The prompt for Claude Code | Passed as a command-line argument to `herdr-app` | The ticket key, title and link. It is visible in this computer's process list while the command starts, then goes to Claude Code, which has its own data policy. Only when you use herdr. |

- **No telemetry.** There is no analytics and no crash reporting. The network destinations are your Jira site
  (plus the avatar and image hosts Atlassian serves from) and github.com, to look for updates, and, once you sign in
  to it, your Sprocket.
- **Update checks** ask `github.com/Hydhen/tracket` for the latest release, once when the app starts. GitHub sees
  your IP address, like any web request. Nothing about you or your Jira is sent. Turn it off in Settings > About.
- **Signing out erases everything.** Settings > Account > Sign out removes the token from the keychain and wipes
  all of the app's local storage (settings, timers, linked folders, cached pages). It warns you first if some
  timers hold time that was never posted as a worklog.
- To remove all traces after uninstalling, delete `%LOCALAPPDATA%\com.tracket.app` too.

### Security notes

- A strict Content Security Policy is set (`src-tauri/tauri.conf.json`): scripts only from the app itself, no
  frames, no forms, no network requests from the interface.
- Jira HTML is sanitised with DOMPurify. Images from your Jira site are loaded through a small proxy inside the
  app that only forwards `GET` requests to a fixed list of Jira paths, on the site you signed in to.
- API requests use Basic auth with your token, over HTTPS only (an `http://` site is refused).

Found a vulnerability? Please report it privately rather than in a public issue.

## Development

Requirements: Node.js, Rust (1.90 or newer) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```bash
npm install
npm run tauri dev      # run "Tracket Dev" with hot reload: own icon, runs next to the installed app
npm run tauri build    # produce the installer
npm run lint           # oxlint
cargo test --manifest-path src-tauri/Cargo.toml
```

`npm run tauri dev` adds `src-tauri/tauri.dev.conf.json`: its own identifier (so it runs alongside the installed app) and an icon of its own.
It shares the installed app's configuration: the Jira login sits in the OS keychain under a fixed name, and settings,
timers and the tree are kept in `%APPDATA%\com.tracket.app\state.json`. Signing out of one signs out of the other.

Stack: Tauri 2 (Rust), React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, Zustand.

### Release notes: changesets

The notes on the release page are written as the work happens, with [Changesets](https://github.com/changesets/changesets).
Every pull request that changes the app adds a changeset, a small file in `.changeset/` that says what changed in a
sentence its users would understand:

```bash
npm run changeset            # pick minor for a feature, patch for a fix, then describe it
npm run changeset -- --empty # for a change nobody will notice (docs, CI, refactor)
```

Commit the file with the change; it survives a squash merge. A check on the pull request fails without one when the
app's code changed.

### Releasing

Work lands on `develop`; `release` is production. Pushing to `release` is what releases.

1. Pull requests go into `develop`, each with its changeset.
2. To release, fast-forward `release` to `develop`:

   ```bash
   git push origin origin/develop:release
   ```

   (or merge a pull request from `develop` into `release` with a merge commit, never a squash)
3. The **Release** workflow does the rest. It gathers the changesets into `CHANGELOG.md` and raises the version in
   `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, commits that to `release` and merges the
   commit back into `develop` (so the changesets aren't gathered twice). Then it lints and tests, builds and signs the
   installer, publishes `v<version>` with the changelog as its notes, and checks that the release has the installer,
   its signature and a valid `latest.json`.
4. Installed apps pick the update up from that `latest.json`.

A push to `release` with no changeset to gather releases nothing, since its version is already tagged. If the build
fails after the version commit, run the **Release** workflow again from the **Actions** tab, on the `release` branch.

Updates are signed with a key kept outside the repository. The public half is in `src-tauri/tauri.conf.json`; the
private half and its password are the repository secrets `TAURI_SIGNING_PRIVATE_KEY` and
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. **Keep a backup of that key**: apps already installed accept updates signed
by it only, so losing it means everyone has to reinstall by hand.

## Third-party notices

See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
