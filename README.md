# Jira Tracker

The public GitHub Pages site contains no tickets. Ticket data is stored in the
private `iswilliamwong/ww-jira-data` repository and backed up in each browser.

## Connect a device

1. In GitHub settings, create a fine-grained personal access token restricted to
   `ww-jira-data` with **Contents: Read and write** permission.
2. Open **Tools & settings → GitHub sync** (or **Connect to GitHub** in the empty
   state), enter the token and select **Connect & load**. By default
   the token is held in the current tab only. To reconnect automatically, select
   **Remember token on this browser** before connecting. The token is stored
   unencrypted in browser storage and can be read by scripts on this origin;
   use this option only on a trusted device. **Disconnect** removes it.
3. While connected, edits are backed up in the browser and automatically synced
   to GitHub after three seconds of inactivity. **Sync to GitHub** saves sooner.
   Use **Backup JSON** for a separate backup.

The tracker shows connection and sync status and the last successful sync time.
**Synced** means the browser matches its last sync, not necessarily the current
remote version. **Check for updates** checks the GitHub file version; the
tracker also checks when you return to its tab.
If GitHub has a newer version, **Load GitHub updates** loads it. Unsynced local
changes require confirmation and are kept in a downloadable recovery copy.

**Reset browser data & reload** fetches GitHub data before replacing this
tracker's browser data. It requires confirmation and removes local recovery
copies, so use **Backup JSON** first if you need to keep local changes. It does
not change the GitHub file, saved token, or view preferences.

If sync fails, automatic sync pauses and the error is shown; retry manually or
reconnect. If GitHub data changed since loading, sync stops without overwriting
it. Export local changes, reconnect to load the latest version, then import and
review your backup before syncing. When local and remote data differ, choosing
GitHub saves an additional recovery copy in browser storage, downloadable with
**Download local recovery**; cancelling keeps the current data. Browser storage
can be cleared, so keep JSON backups as well.

Choose an Action owner from the list managed under **Tools & settings → View → Action owners**.
Removing a name does not change existing tickets. The list is included in sync
and JSON backups.

**Discussion topics** are stored with tickets and included in GitHub sync,
browser recovery and JSON backups. Choose the Discussion tab and **Add topic**
to create a topic without a Jira ticket ID. A new topic stays visible until
filters are changed or re-applied. Edit fields directly in the table, using the
date picker for EDD; invalid drafts remain in browser recovery and JSON backups
and must be fixed before syncing. Convert a topic by entering its Jira ticket
ID from its Actions menu; its title, priority, owner, dates and remarks carry
over, and the original topic details remain attached to the ticket. Duplicate
ticket IDs are rejected. Filters keep their membership during edits until
changed or re-applied.

Drag a topic's grip above or below any other topic, including one in a different
Jira Project, without changing either topic's project. The up/down buttons also
work on touch screens; focus the grip and use Arrow Up / Arrow Down with a
keyboard. Escape cancels a drag. When filters are active, only visible topics
exchange positions and hidden topics keep their slots. New topics appear last;
editing, deleting or converting a topic keeps the remaining order.

The topic order is included in browser recovery, GitHub sync and JSON backups.
When importing a JSON backup, its topics are restored in their saved relative
order; topics absent from the backup keep their existing slots. The existing
snapshot and backup formats already carry this order, so older saved data
continues to load in its original order.

Discussion priority uses snapshot version 3. Older tracker versions reject
these snapshots rather than overwrite topics or priority; refresh older tabs
and update offline HTML copies before using them again. Version 1 and 2
snapshots and older JSON backups remain readable.

## Ticket order

Drag the grip below a ticket ID onto the upper or lower half of another ticket
to place it before or after that ticket. Tickets can only move within their
current **Jira Project**. Use the up/down buttons on touch screens, or focus the
grip and press Arrow Up / Arrow Down with a keyboard. Escape cancels a drag.

Reordering uses the same browser backup and GitHub sync workflow as edits:
connect and sync to share the order; other devices load GitHub updates to see it.
While filtering, only visible tickets exchange positions; hidden tickets keep
their slots. Unchanged projects still sort by priority, then ticket number.
Once manually ordered, a project keeps that order when priorities change.
New tickets (including converted discussion topics) follow manually ordered
tickets, using the usual priority/number order among themselves. Deleting a
ticket does not change the remaining tickets' relative order.

JSON backups preserve order. Importing JSON merges explicit order values;
tickets without an order retain any existing order. Equal imported order values
use priority/number as a tie-breaker. Markdown exports and copied filtered IDs
follow the displayed order, but markdown/CSV imports do not carry manual order.

Manual order uses snapshot version 4 and JSON backup version 6. Snapshot versions
1–3 and older backups remain readable. Refresh older tabs and update offline HTML
copies before loading ordered data: older trackers reject version 4 snapshots,
and older JSON importers do not preserve manual order.

The Jira browse URL is loaded from private `settings.json` on connection and
cached in the browser for offline use. The tracker can also save a browser-only
override. The URL is not published with the interface. HTML file autosave is
disabled; use GitHub sync and JSON backups to save changes.

Completed, KIV and Cancelled tickets are hidden by default; use **Show done**
to reveal them. The Action owner filter supports multiple owners and unassigned
tickets. When filters are active, ticket membership stays fixed during edits.
Change, reset, or re-apply filters to recalculate it.

Search, status, Jira Project, Action owner and EDD month filters stay visible.
Open **More filters** for type, priority, FO Dashboard and Last review filters;
its active count includes filters inside the collapsed section. Export, backup, view and
connection controls remain available under **Tools & settings**.
An empty tracker offers add, import and connect actions; when loaded items are
hidden by filters, **Reset filters** shows them again without changing data.

## Development checks

The app remains a standalone `index.html`; no build is required. With Node.js
20 or newer, run `npm ci`, `npx playwright install chromium`, then `npm test`.
The browser tests use synthetic tickets and intercept all network requests,
including GitHub reads and writes; no private repository data or token is needed.
