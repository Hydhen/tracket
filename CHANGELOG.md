# tracket

## 0.18.0

### Minor Changes

- [`bb341df`](https://github.com/Hydhen/tracket/commit/bb341dfef7a0d130ba279735d9fd3c62172e08ec) Thanks [@Hydhen](https://github.com/Hydhen)! - A link to a merge request or pull request (GitLab, GitHub, Bitbucket) in a description or a comment now shows as a tag with an icon. A pasted address is shortened to the repository and number, such as `repo!12`.

## 0.17.0

### Minor Changes

- [`88555c4`](https://github.com/Hydhen/tracket/commit/88555c401070455c54e162d472ae27b54a03c0ef) Thanks [@Hydhen](https://github.com/Hydhen)! - Your own comments can now be deleted, with the trash button that shows next to the pencil when you point at them. Tracket asks you to confirm first.

- [`88555c4`](https://github.com/Hydhen/tracket/commit/88555c401070455c54e162d472ae27b54a03c0ef) Thanks [@Hydhen](https://github.com/Hydhen)! - Ctrl+R now refreshes only the open ticket, instead of reloading the whole app. Ctrl+Shift+R still reloads the app.

## 0.16.0

### Minor Changes

- [`12660da`](https://github.com/Hydhen/tracket/commit/12660dad4315315c97506298d697ad11b0f2fab5) Thanks [@Hydhen](https://github.com/Hydhen)! - New ticket now asks for the fields a project's create screen requires and the dialog didn't have, such as a custom "Dev Team" list, instead of Jira refusing the ticket. A required field Tracket can't fill in yet is named in the dialog. Settings › New ticket sets the value each of these fields starts with.

## 0.15.1

### Patch Changes

- [`8ccbd79`](https://github.com/Hydhen/tracket/commit/8ccbd79a9d4c43b80ebb4d7d7b2f720daa8c1283) Thanks [@Hydhen](https://github.com/Hydhen)! - A pinned ticket now shows its current status. It could keep an older one when it had been listed on its own before it joined your Open list.

## 0.15.0

### Minor Changes

- [`d9cc941`](https://github.com/Hydhen/tracket/commit/d9cc941852deadaab5f7f84c306feab9d0788eab) Thanks [@Hydhen](https://github.com/Hydhen)! - The prompt Claude Code starts with when you use Start working can now be customized in Settings › Quick start, for all projects and, optionally, for each project on its own. It can mention the ticket's key, summary and link with `{key}`, `{summary}` and `{url}`, and can be reset to the default.

### Patch Changes

- [`26989c7`](https://github.com/Hydhen/tracket/commit/26989c7ae47e0118a7338e64197ffd7471cb7e42) Thanks [@Hydhen](https://github.com/Hydhen)! - The "New" badge on Sprocket in the settings goes away for good once you have opened Sprocket there or signed in to it, instead of showing every time.

## 0.14.2

### Patch Changes

- [`94bec00`](https://github.com/Hydhen/tracket/commit/94bec00b1b68b73b6aa63c2e986bd9cd5410e4e6) Thanks [@Hydhen](https://github.com/Hydhen)! - A ticket mentioned by its key in a description or a comment is now the same tag as a link to a ticket: its key and, for a ticket of your own site, its status, instead of an icon and an underlined name. The status in a ticket's tag is also centered in it, with as much space above as below.

## 0.14.1

### Patch Changes

- [`6c16b90`](https://github.com/Hydhen/tracket/commit/6c16b901b8ad2be7a8a5d790284473a1aaebeb91) Thanks [@Hydhen](https://github.com/Hydhen)! - The Start working button and the caret that picks the project are now one joined button, instead of two with a gap between them.

## 0.14.0

### Minor Changes

- [#54](https://github.com/Hydhen/tracket/pull/54) [`e00ad0b`](https://github.com/Hydhen/tracket/commit/e00ad0b34f9fd874252f17c704000b3151c2d2b1) Thanks [@Hydhen](https://github.com/Hydhen)! - The assignee in a ticket's details is now a menu: give the ticket to yourself or to a favorite assignee, search anyone who can be assigned in its project, or unassign it. A toast offers Undo, like the other ways to assign.

- [#53](https://github.com/Hydhen/tracket/pull/53) [`087ea68`](https://github.com/Hydhen/tracket/commit/087ea680ee9168cef093b8a119d026ba2f439892) Thanks [@Hydhen](https://github.com/Hydhen)! - A link to a ticket in a description or a comment that shows its whole address (Atlassian cloud: `…atlassian.net/browse/KEY-1`, or a board's `selectedIssue=KEY-1`) is now a tag with the ticket's key and, for a ticket of your own site, its status. A click opens that ticket in the side view; Ctrl+click opens it in the browser. A link you gave a text of your own keeps it.

## 0.13.0

### Minor Changes

- [#48](https://github.com/Hydhen/tracket/pull/48) [`33b665c`](https://github.com/Hydhen/tracket/commit/33b665c1c04562209815d00d35741118791d5d4e) Thanks [@Hydhen](https://github.com/Hydhen)! - My views are now hidden until you turn them on in Settings > Appearance > Sidebar (your saved views are kept). The row is as tall as the tabs above it, and a plain + at its end makes a new view instead of the dashed "New view" pill.

- [#51](https://github.com/Hydhen/tracket/pull/51) [`c3ca72f`](https://github.com/Hydhen/tracket/commit/c3ca72f6b4e810f15a790449489a3ce28cb3cfcc) Thanks [@Hydhen](https://github.com/Hydhen)! - Back and Forward through the tickets you opened, like a browser: arrows at the left of the title bar, Alt+Left and Alt+Right, or the mouse's back and forward buttons. They bring back what the main and the side view showed, and opening something new from the middle of the history drops what was ahead.

### Patch Changes

- [#49](https://github.com/Hydhen/tracket/pull/49) [`0ea6c67`](https://github.com/Hydhen/tracket/commit/0ea6c67f32618edaddada9f37c4cc5568902ecdb) Thanks [@Hydhen](https://github.com/Hydhen)! - The grips on the dividers are gone (the dividers are plain lines you can still drag), and the buttons on the divider between the main and the side view are whole again: the ticket's top row was covering the half over the side view.

- [#50](https://github.com/Hydhen/tracket/pull/50) [`35d6058`](https://github.com/Hydhen/tracket/commit/35d6058ffc26af64c4d34a9d57672b43ffba49de) Thanks [@Hydhen](https://github.com/Hydhen)! - The window itself no longer scrolls: when something is laid out taller than the window (after resizing it, say), the excess is cut off instead of letting you scroll the whole view over an empty region.

- [#46](https://github.com/Hydhen/tracket/pull/46) [`547e93e`](https://github.com/Hydhen/tracket/commit/547e93e66a874672f9239a9558ede69939866e22) Thanks [@Hydhen](https://github.com/Hydhen)! - On a ticket's row, the pin now sticks to the right edge, with the side view button on its left, and a pinned row no longer keeps an empty strip after it.

- [#47](https://github.com/Hydhen/tracket/pull/47) [`bdd9f40`](https://github.com/Hydhen/tracket/commit/bdd9f405b025932a03741849df486f4ea20ba993) Thanks [@Hydhen](https://github.com/Hydhen)! - Pinning or unpinning a ticket no longer changes what is open: it used to move the main view to the pinned ticket when none was picked yet, and take the side view's ticket away if it was that one.

## 0.12.0

### Minor Changes

- [#44](https://github.com/Hydhen/tracket/pull/44) [`57c4e66`](https://github.com/Hydhen/tracket/commit/57c4e6655160043ee859b154365e6dacf850b18d) Thanks [@Hydhen](https://github.com/Hydhen)! - The timers become a panel at the bottom of the sidebar, like the agents: folded until you open it, with a slide, instead of a view that replaced the ticket list. Its title shows how many tickets have a timer and the time on all of them, with a button to stop the running ones. The tickets and the open panels (agents, timers) share the sidebar's height evenly, with a divider above each open panel to resize it and a double-click to even things out.

### Patch Changes

- [#45](https://github.com/Hydhen/tracket/pull/45) [`65fc63a`](https://github.com/Hydhen/tracket/commit/65fc63a9ddc5b80cd5e255b149d62efcb2118d0a) Thanks [@Hydhen](https://github.com/Hydhen)! - On the Board, a ticket opened from the search, a link, a timer or a new ticket now opens in the side view (replacing the one that is there) instead of in the main pane, where the board hid it.

## 0.11.0

### Minor Changes

- [#38](https://github.com/Hydhen/tracket/pull/38) [`4cc3c42`](https://github.com/Hydhen/tracket/commit/4cc3c42246eb03b07d8516aedeb0fc2b77b8ad9d) Thanks [@Hydhen](https://github.com/Hydhen)! - The sidebar's Agents tab becomes an Agents panel at the bottom, above the timers: folded until you open it, it lists the tickets an agent works on, and dropping tickets on its title still starts their default workflow. The groups of the ticket list (Pinned, In progress, In review…) can be folded too, and the list and the Agents panel, when it is open, share the sidebar's height 50/50, with a divider to drag (double-click it to even them out); what you fold is remembered.

- [#36](https://github.com/Hydhen/tracket/pull/36) [`0d4c386`](https://github.com/Hydhen/tracket/commit/0d4c3861eb5e465b5246a3faefa5332029826e43) Thanks [@Hydhen](https://github.com/Hydhen)! - Ctrl+M on an open ticket starts a new comment: the Comments section opens, the new comment takes the focus and is scrolled into view. With the ticket in both the main and the side view, it goes to the one you used last.

- [#38](https://github.com/Hydhen/tracket/pull/38) [`4cc3c42`](https://github.com/Hydhen/tracket/commit/4cc3c42246eb03b07d8516aedeb0fc2b77b8ad9d) Thanks [@Hydhen](https://github.com/Hydhen)! - The Settings cog moves from the bottom of the sidebar to the title bar, next to the window buttons, and Ctrl+, opens (and closes) the settings. Who you are signed in as is now at the bottom of the settings instead of the bottom of the sidebar.

### Patch Changes

- [#42](https://github.com/Hydhen/tracket/pull/42) [`9c01eaa`](https://github.com/Hydhen/tracket/commit/9c01eaa21320a7da6605d5856a6df5af2d193cf2) Thanks [@Hydhen](https://github.com/Hydhen)! - On a ticket's row, the agent's state (Needs you, Agent running, Run failed) now sticks to the right side, next to the due date.

- [#39](https://github.com/Hydhen/tracket/pull/39) [`a0d8fd3`](https://github.com/Hydhen/tracket/commit/a0d8fd35b6130288e3bfe0b6ee71a1e6ab6d7227) Thanks [@Hydhen](https://github.com/Hydhen)! - Folding or unfolding a group of the ticket list (Pinned, In progress, In review…) now slides instead of jumping, and so does the Agents panel above the timers.

- [#43](https://github.com/Hydhen/tracket/pull/43) [`eb53680`](https://github.com/Hydhen/tracket/commit/eb536805742f6758917f9de1616a7c189d9445e5) Thanks [@Hydhen](https://github.com/Hydhen)! - The search and the New ticket button move from the top of the sidebar to the title bar, after the name.

## 0.10.0

### Minor Changes

- [#32](https://github.com/Hydhen/tracket/pull/32) [`ac42c2d`](https://github.com/Hydhen/tracket/commit/ac42c2d5bb73ea64158139ef6867735228da6fcf) Thanks [@Hydhen](https://github.com/Hydhen)! - A ticket now shows its Development: the pull requests and branches that GitLab (or whichever tool is connected to Jira) reports for it, with whether they are open, merged or declined, and a link to each. It reads Jira's development panel, and says so when a ticket has nothing there yet.

- [#32](https://github.com/Hydhen/tracket/pull/32) [`ac42c2d`](https://github.com/Hydhen/tracket/commit/ac42c2d5bb73ea64158139ef6867735228da6fcf) Thanks [@Hydhen](https://github.com/Hydhen)! - The Agents and Development sections of a ticket are folded until you open them: click anywhere on their row. Folded, the row tells you where things stand: whether agents are running, wait for you or aren't running (with a dot per stage of the run), or the pull requests by state.

- [#28](https://github.com/Hydhen/tracket/pull/28) [`207c5b9`](https://github.com/Hydhen/tracket/commit/207c5b95c770e1fa4dae87b0e3f8b2625255941a) Thanks [@LucMenard](https://github.com/LucMenard)! - In a ticket's Agents section, an agent's tool request now offers Allow once, Always allow in this workflow and Deny, with the command it wants to run. Each decision is held for a few seconds, with Undo, before the agent hears of it, and Ask opens a conversation with the agent that is asking. Under the run, Talk to lists its agents: pick one to read what it said and did, write to it, and see whether it is working or waits for your decision, also after its step has ended. This needs a Sprocket version with these calls; with an older one, decisions apply at once and the conversation shows an error.

- [#28](https://github.com/Hydhen/tracket/pull/28) [`207c5b9`](https://github.com/Hydhen/tracket/commit/207c5b95c770e1fa4dae87b0e3f8b2625255941a) Thanks [@LucMenard](https://github.com/LucMenard)! - Pin tickets to keep them at the top of the list, in an order you drag them into; the Open list shows every pinned ticket, also one assigned to someone else. Make your own views under the tabs (My views): chips for project, status, assignee and due date, or JQL, or one of your starred Jira filters, grouped by status, assignee or project, with a preview and a count on each chip. Moving a ticket to In Progress now assigns it to you, also when someone else has it: the status menu says so first, Undo gives it back, and Settings > Status rules changes the statuses or turns it off. New ticket (Ctrl N) creates tickets in Jira; signed in to Sprocket, you can write a sentence and let an agent draft the fields, the description and sub-tasks and point out a duplicate, then create it, start working on it or hand it to the project's default workflow. When Sprocket stops answering, its parts leave the screen at once instead of showing what it last said. A project in Settings > Quick start can be Manual: it has no metadata, and you put tickets in it yourself with the arrow next to Start working, which can also move any ticket to another project than its metadata say. New ticket also asks which repository the ticket is worked in. Settings > Sprocket sets a default workflow per repository, with the Jira project's as a fallback: the Agents menu, New ticket and drops on the Agents tab use the ticket's repository first.

### Patch Changes

- [#34](https://github.com/Hydhen/tracket/pull/34) [`1cbe86d`](https://github.com/Hydhen/tracket/commit/1cbe86d213b59a00233dbe17af95e482739c70af) Thanks [@Hydhen](https://github.com/Hydhen)! - The Agents menu in the header of a ticket opens over the timer bar instead of going under it.

## 0.9.0

### Minor Changes

- [#22](https://github.com/Hydhen/tracket/pull/22) [`bbcf513`](https://github.com/Hydhen/tracket/commit/bbcf5138b1e51789bd3e48363c58c1860e93393d) Thanks [@LucMenard](https://github.com/LucMenard)! - Tracket can work with Sprocket, a companion app that runs Claude agent workflows on tickets. Sign in to it in Settings > Sprocket: a ticket then gets an Agents button to start a workflow in its worktree, and an Agents section that follows the run (its steps, the agents at work, the notes they leave each other on the run's board, where you can post too) and lets you approve or reject what its agents ask, retry or stop it, or open it in Sprocket. The sidebar gets an Agents tab with your tickets an agent works on, and each row says when an agent needs you. Dragging tickets offers Hand to agents: start a workflow on each of them, ask an agent in words, or approve, retry or stop their runs; dropping them on the Agents tab starts each project's default workflow. A Windows notification tells you when an agent needs you, and comments posted by a workflow are marked via Sprocket. Nothing changes until you sign in.

### Patch Changes

- [`e28d111`](https://github.com/Hydhen/tracket/commit/e28d111187abb9fb7c4b42f1eef888da89bddf2e) Thanks [@Hydhen](https://github.com/Hydhen)! - On the board, the Unassigned, Anyone and Mine filter becomes a drop-down list when the board is too narrow for the toolbar to fit on one line.

- [`ebb6d51`](https://github.com/Hydhen/tracket/commit/ebb6d518ea7eb1b2a88384c4aecf9a64b66ce077) Thanks [@Hydhen](https://github.com/Hydhen)! - What you are typing in a comment is no longer lost when the ticket refreshes in the background: the comment box stays where it is, and gets its text back if it was ever closed under you.

## 0.8.0

### Minor Changes

- [`ff2e925`](https://github.com/Hydhen/tracket/commit/ff2e925a0cc60a09f87261a25097d9fa132146eb) Thanks [@Hydhen](https://github.com/Hydhen)! - A new Appearance page in the settings to choose the theme, with six fun themes besides System, Light and Dark: Terminal (green on black in monospace, with a moving line and CRT edges you can switch off), Neo-brutalist (a cream page with thick black outlines and hard shadows), Mission control (amber on black, with a T+ countdown on every running timer and glitches you can switch off), Quest log (blue windows, white borders and a pixel font, like an old role-playing game), Neon cyberpunk (cut corners, neon colours and scanlines you can switch off) and Windows 98 (bevelled grey windows, a navy title bar, system fonts).

## 0.7.7

### Patch Changes

- [`8ad2d41`](https://github.com/Hydhen/tracket/commit/8ad2d418fcb0a5ad62dd2c2e45dbeb24190f8183) Thanks [@Hydhen](https://github.com/Hydhen)! - The icon of a ticket mentioned in a comment stays in the line of text, instead of dropping below it and leaving a gap.

- [`8672f86`](https://github.com/Hydhen/tracket/commit/8672f86e11cb8c3fc0256af33177fd659e3a6c02) Thanks [@Hydhen](https://github.com/Hydhen)! - The title of a ticket moves up into its header as you scroll, and the timer bar widens to the whole pane when it sticks to the top.

## 0.7.6

### Patch Changes

- [`3e14775`](https://github.com/Hydhen/tracket/commit/3e1477530bb00446c572abc70923124977dafe9a) Thanks [@Hydhen](https://github.com/Hydhen)! - The timer bar of a ticket stays at the top while you scroll, under the ticket's header and as wide as it.

## 0.7.5

### Patch Changes

- [`d3e9aa5`](https://github.com/Hydhen/tracket/commit/d3e9aa58654619863c6b47ee1014ca530e3749ee) Thanks [@Hydhen](https://github.com/Hydhen)! - When a ticket's worktree folder is in the way (a leftover folder that git no longer knows, or the branch already checked out in another worktree), quick start now asks what to do instead of opening the wrong folder: use what is there, delete it and create a fresh worktree, or create it in a folder of your own picked with a folder picker.

## 0.7.4

### Patch Changes

- [`f55b99f`](https://github.com/Hydhen/tracket/commit/f55b99ff6615a4842910bacb78e4a2b700639560) Thanks [@Hydhen](https://github.com/Hydhen)! - Ctrl+Enter submits the dialogs that edit or move tickets, and the form that logs time, from whichever field you are typing in.

## 0.7.3

### Patch Changes

- [#19](https://github.com/Hydhen/tracket/pull/19) [`99ad5bc`](https://github.com/Hydhen/tracket/commit/99ad5bcd841de949a00ddc621078bcc55757ad6b) Thanks [@Hydhen](https://github.com/Hydhen)! - A small red dot shows on Tracket's icon in the Windows taskbar while at least one timer is running.

## 0.7.2

### Patch Changes

- [#18](https://github.com/Hydhen/tracket/pull/18) [`272ff8e`](https://github.com/Hydhen/tracket/commit/272ff8e56f5c0bd892f638b2fbcc24ad558f3f6c) Thanks [@Hydhen](https://github.com/Hydhen)! - Paste a picture (a screenshot, a copied image) into a comment or a description and it is attached to the ticket and shown where you pasted it. It is attached when you post or save, so cancelling leaves nothing on the ticket.

- [#18](https://github.com/Hydhen/tracket/pull/18) [`03d37ad`](https://github.com/Hydhen/tracket/commit/03d37ad45f432a8f61e42e705d3e46dd245dce53) Thanks [@Hydhen](https://github.com/Hydhen)! - Moving a ticket no longer asks for required fields the ticket already has (a component, a category…): they are checked on the ticket when you move it, and are only asked for when one is empty. The ones left out stay under "Also on Jira's screen for this move" if you want to change them.

## 0.7.1

### Patch Changes

- [#17](https://github.com/Hydhen/tracket/pull/17) [`87ee98d`](https://github.com/Hydhen/tracket/commit/87ee98dfff447df398e277e79a705b8f0220414f) Thanks [@Hydhen](https://github.com/Hydhen)! - The side view now opens in the layout that suits the window: side by side when the window is wider than tall, stacked when it is taller. The button on the divider switches the open side view to the other layout, and the next one opens from the window's shape again. The buttons on the divider also show the pointer cursor instead of the resize one.

## 0.7.0

### Minor Changes

- [#16](https://github.com/Hydhen/tracket/pull/16) [`0070143`](https://github.com/Hydhen/tracket/commit/0070143126fbefbc6c6597cec0589afd3f8b6880) Thanks [@Hydhen](https://github.com/Hydhen)! - Drag tickets onto the new "Assign to…" zone to give them to someone. Your favorite people (up to 12, chosen in Settings under Favorite assignees) come first, with a search for anyone else. Undo gives the tickets back.

- [#16](https://github.com/Hydhen/tracket/pull/16) [`893082b`](https://github.com/Hydhen/tracket/commit/893082b816addd5628ee67cf3e5a3a291e0d3afb) Thanks [@Hydhen](https://github.com/Hydhen)! - Tickets dragged from the Board now get the same drop zones as the ones of the lists: edit their fields, assign them to someone, unassign them, or move them to another status. Dropping them on the Open list still takes them.

- [#14](https://github.com/Hydhen/tracket/pull/14) [`a0777fd`](https://github.com/Hydhen/tracket/commit/a0777fdb70271917fbc2f64d8b01424b7b9d5940) Thanks [@Hydhen](https://github.com/Hydhen)! - The side view can now sit below the main view instead of beside it. Use the new button next to the one that closes the side view to switch between the two layouts; Tracket remembers your choice.

- [#16](https://github.com/Hydhen/tracket/pull/16) [`dc832f1`](https://github.com/Hydhen/tracket/commit/dc832f1174714655965b1f3bea8ff29d4da3a26b) Thanks [@Hydhen](https://github.com/Hydhen)! - Pictures and videos open full size in a viewer. Zoom with the buttons, the wheel or a double-click, drag to move around, and take it to full screen.

- [#16](https://github.com/Hydhen/tracket/pull/16) [`62df517`](https://github.com/Hydhen/tracket/commit/62df517ea4a0a238fc60beec1c2785432063d4ae) Thanks [@Hydhen](https://github.com/Hydhen)! - A new "Resolve defaults" page in Settings: choose the fields (a resolution, a comment, the time spent, components…) and the values they get when you move a ticket to a done status. When these cover everything Jira asks for, the ticket moves straight away, without the dialog; otherwise the dialog opens with them already filled in.

- [#16](https://github.com/Hydhen/tracket/pull/16) [`dc832f1`](https://github.com/Hydhen/tracket/commit/dc832f1174714655965b1f3bea8ff29d4da3a26b) Thanks [@Hydhen](https://github.com/Hydhen)! - Videos attached to a ticket now play, in the description, in the comments and from the attachments list. Pictures embedded in a description or a comment show too, and the list opens pictures as well.

- [#16](https://github.com/Hydhen/tracket/pull/16) [`dc832f1`](https://github.com/Hydhen/tracket/commit/dc832f1174714655965b1f3bea8ff29d4da3a26b) Thanks [@Hydhen](https://github.com/Hydhen)! - The ticket view has a refresh button and an "Edit metadata" button next to the others.

- [#16](https://github.com/Hydhen/tracket/pull/16) [`dc832f1`](https://github.com/Hydhen/tracket/commit/dc832f1174714655965b1f3bea8ff29d4da3a26b) Thanks [@Hydhen](https://github.com/Hydhen)! - The top row of a ticket stays in view while you scroll: its key, its buttons and, once you scroll past the big title, a shortened title.

- [#16](https://github.com/Hydhen/tracket/pull/16) [`dc832f1`](https://github.com/Hydhen/tracket/commit/dc832f1174714655965b1f3bea8ff29d4da3a26b) Thanks [@Hydhen](https://github.com/Hydhen)! - "Unassign" now sits below "Assign to…" wherever you drag tickets, not only from the Board.

- [#16](https://github.com/Hydhen/tracket/pull/16) [`dc832f1`](https://github.com/Hydhen/tracket/commit/dc832f1174714655965b1f3bea8ff29d4da3a26b) Thanks [@Hydhen](https://github.com/Hydhen)! - A new "What's new" view lists what changed in each version, in a few readable lines. It opens on its own the first time you start a new version, and from Settings, under About.

### Patch Changes

- [#16](https://github.com/Hydhen/tracket/pull/16) [`bb34553`](https://github.com/Hydhen/tracket/commit/bb3455318dfe4fa392421bcf1e904d4469a9f7c8) Thanks [@Hydhen](https://github.com/Hydhen)! - In the bulk edit dialog, the arrow keys on the "Add" and "Remove" menus of a field such as Components now only spin through the options instead of adding each one: press Space or Tab to add the one shown, Delete to go back to "Choose…", and Enter to open the menu.

- [#15](https://github.com/Hydhen/tracket/pull/15) [`80d783d`](https://github.com/Hydhen/tracket/commit/80d783dc2052bcc051a2348706500906e262a215) Thanks [@Hydhen](https://github.com/Hydhen)! - The main view and the side view now share the space evenly when the side view opens, on the Board too. Double-clicking the divider between them brings the split back to even.

## 0.6.0

### Minor Changes

- [#13](https://github.com/Hydhen/tracket/pull/13) [`3d73201`](https://github.com/Hydhen/tracket/commit/3d73201c608567d88b843d49df33824820ca654c) Thanks [@Hydhen](https://github.com/Hydhen)! - A new Board tab next to Open, Closed and Tree: explore a Jira board (its current sprint, another sprint, the backlog or the whole board) or any project, and feed your Open list from it. Boards and projects are listed by project name and can be searched. Columns can be folded into a narrow strip, and the board remembers which ones. Drag a ticket onto the Open list, or use "Assign to me" on it, to take it. Tickets that someone else has ask for a confirmation first, and Undo gives them back. Dragging a ticket of the Open list out onto the board unassigns it. The lists change right away and are not reloaded from Jira afterwards, since its search is slow to show the change.

- [#13](https://github.com/Hydhen/tracket/pull/13) [`3d73201`](https://github.com/Hydhen/tracket/commit/3d73201c608567d88b843d49df33824820ca654c) Thanks [@Hydhen](https://github.com/Hydhen)! - Starting work on a ticket that no project of the Quick start settings fits now opens those settings with a new entry for the ticket's Jira project, and the cursor in its name. Before, that only happened when there were no projects at all; otherwise the button just showed an error.

## 0.5.0

### Minor Changes

- [#10](https://github.com/Hydhen/tracket/pull/10) [`5d7b4d3`](https://github.com/Hydhen/tracket/commit/5d7b4d3256e41e02d1c8a9fda54ca643de4819eb) Thanks [@Hydhen](https://github.com/Hydhen)! - In the settings, each field the bulk edit starts with can now have a default value (a priority, an assignee, labels to add…), filled in when the dialog opens. Those fields are also reordered by dragging their handle instead of with the up and down arrows (the arrow keys still work on the handle).

## 0.4.0

### Minor Changes

- [#8](https://github.com/Hydhen/tracket/pull/8) [`e66b244`](https://github.com/Hydhen/tracket/commit/e66b244e1c856120b96d8df4073724fd3c6a1484) Thanks [@Hydhen](https://github.com/Hydhen)! - The window has its own title bar, in the colours of the app, with the logo, the title and the window buttons. Drag it to move the window and double-click it to maximise.

- [#8](https://github.com/Hydhen/tracket/pull/8) [`e66b244`](https://github.com/Hydhen/tracket/commit/e66b244e1c856120b96d8df4073724fd3c6a1484) Thanks [@Hydhen](https://github.com/Hydhen)! - While a timer runs, a rounded notch in the middle of the title bar shows a red light and the running time. Point at it and a button shrinks the whole window to that notch, which stays on top of the other windows; a button on it brings the app back.

## 0.3.0

### Minor Changes

- [`1637733`](https://github.com/Hydhen/tracket/commit/1637733bfd0b2cfa404b14a9be7f3ea8b50ecb44) Thanks [@Hydhen](https://github.com/Hydhen)! - Add a comment to a ticket: the "Add comment" button above its comments opens an editor (Ctrl+Enter posts). Type @ to mention someone who can see the ticket, with the list of people right under the cursor. Your own comments can be edited with the pencil that shows when you point at them.

### Patch Changes

- [`d47c503`](https://github.com/Hydhen/tracket/commit/d47c50397c4f85d69241a7eebc7810cfe23ddf75) Thanks [@Hydhen](https://github.com/Hydhen)! - The loading spinner is now the chevrons of the logo, the light passing from one to the next. It also shows while the app starts, on the system theme's background, instead of a blank white window: the window appears once the page has loaded.

- [`b46c05e`](https://github.com/Hydhen/tracket/commit/b46c05ec4f02a253188a5e4b4d2742664128ff6c) Thanks [@Hydhen](https://github.com/Hydhen)! - Show the pictures of people who haven't uploaded one (their initials), which the installed app was blocking.

- [`e1e0ff9`](https://github.com/Hydhen/tracket/commit/e1e0ff9befdef0a538800b7fda69349185d759e6) Thanks [@Hydhen](https://github.com/Hydhen)! - When Jira asks for more fields while you move a ticket, what you already filled in stays until the ticket has moved, so you don't type it again. The time spent asked by a move is now sent the way Jira expects it (as text, like "90m").

- [`bbe6cfa`](https://github.com/Hydhen/tracket/commit/bbe6cfa66858d3cd45d6db28756b52eb5721111a) Thanks [@Hydhen](https://github.com/Hydhen)! - The window's title bar follows the theme chosen in Tracket (light or dark), not only the one of Windows.

## 0.2.1

### Patch Changes

- [`af5be8a`](https://github.com/Hydhen/tracket/commit/af5be8ae273eee98a53010597419ed7f8b20b7a8) Thanks [@Hydhen](https://github.com/Hydhen)! - Keep settings, timers and the tree in a file shared by every build, so a development build sees the same configuration as the installed app. Your existing settings are moved over the first time this version starts.

## 0.2.0

### Minor Changes

- [`cb1ff96`](https://github.com/Hydhen/tracket/commit/cb1ff961ac73b5b06a922c3818fa40b5860a9338) Thanks [@Hydhen](https://github.com/Hydhen)! - Keep a parent ticket pinned at the top of the tree while you scroll through its children.

### Patch Changes

- [`cb1ff96`](https://github.com/Hydhen/tracket/commit/cb1ff961ac73b5b06a922c3818fa40b5860a9338) Thanks [@Hydhen](https://github.com/Hydhen)! - Fix ticket titles showing through the group headers when scrolling the ticket list.
