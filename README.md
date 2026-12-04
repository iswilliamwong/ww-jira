# Jira Tracker

The public GitHub Pages site contains no tickets. Ticket data is stored in the
private `iswilliamwong/ww-jira-data` repository and backed up in each browser.

## Connect a device

1. In GitHub settings, create a fine-grained personal access token restricted to
   `ww-jira-data` with **Contents: Read and write** permission.
2. Open **Tools & settings → GitHub sync** (or **Connect to GitHub** in the empty
   state), expand **Connection & recovery**, enter the token and select
   **Connect & load**. By default
   the token is held in the current tab only. To reconnect automatically, select
   **Remember token on this browser** before connecting. The token is stored
   unencrypted in browser storage and can be read by scripts on this origin;
   use this option only on a trusted device. **Disconnect** removes it.
3. While connected, edits are backed up in the browser and automatically synced
   to GitHub after three seconds of inactivity. **Browser → GitHub** saves sooner.
   Use **Backup JSON** for a separate backup.

While connected, the sync panel shows just two direction buttons:

| Compared content | GitHub → browser | Browser → GitHub |
| --- | --- | --- |
| Same | Dimmed | Dimmed |
| Only browser changed | Download, with confirmation and recovery copy | Upload now (also automatic after three seconds) |
| GitHub changed, or both changed independently | Download; unsynced browser edits require confirmation and recovery copy | Disabled to protect GitHub changes |
| Checking, offline, unknown, or invalid discussion drafts | Disabled; see status | Disabled; see status |

The comparison includes tickets, discussions, owners, config and shared order,
not just timestamps or file SHA. Equivalent content with a new SHA does not
create a false conflict or an unnecessary upload. Uploads still use the latest
safe SHA and stop if GitHub changes between checking and writing.

The tracker shows connection/sync status and the last confirmed matching time.
**Synced** means content matched at the latest successful comparison, not a
guarantee that another device cannot change GitHub afterward. The tracker checks
when opening the sync panel, returning to its tab, reconnecting to the internet,
and once per minute while the tab is visible. Both direction actions fetch again
before acting. No background check replaces browser data.

**Connection & recovery** keeps token preferences, **Check for updates**,
**Disconnect**, **Download local recovery**, and the destructive reset out of the
main button row. After an unknown/failed check, use **Check for updates** to retry.
Invalid discussion drafts must be fixed first. Ordinary **GitHub → browser**
never deletes existing recovery copies. Cancelling a replacement keeps browser
data and an existing connection, and pauses automatic uploads until you choose
an available upload or download action.

**Reset browser data & reload** fetches GitHub data before replacing this
tracker's browser data. It requires confirmation and removes local recovery
copies, so use **Backup JSON** first if you need to keep local changes. It does
not change the GitHub file, saved token, or view preferences.

If sync fails, automatic sync pauses and the error is shown; check for updates
before retrying or reconnect. If GitHub content changed since loading, sync stops
without overwriting it. Export local changes, download the latest version, then import and
review your backup before syncing. When local and remote data differ, choosing
GitHub saves an additional recovery copy in browser storage, downloadable with
**Download local recovery**; cancelling keeps the current data. Browser storage
can be cleared, so keep JSON backups as well.

## Configuration

Open the **Config** tab to manage **Ticket Status**, **Ticket Type**, **Priority**,
**Discussion topic Status** and **Action owners**. Add options, edit a row and
select **Save**, or remove unused values. Changes apply to filters, inline
editors, new/edit forms and topic conversion.

Drag a row's grip above or below another option in the same list to reorder it.
Alternatively, focus the grip and press Arrow Up / Arrow Down, or use the
up/down buttons on touch screens. Escape cancels a drag. In-use options can be
reordered without renaming them. Moving a row saves its position immediately
but keeps unsaved row edits in the form until you select **Save**.
All five lists use their configured order throughout Jira and Discussion;
special All/unassigned choices keep their fixed positions.

Ticket statuses have an explicit **Done** flag, used by **Show done**, and a
color. Ticket and discussion statuses each have a **Default status** for new
records; conversion uses the default ticket status. New labels have no implied
meaning: a new status named "Closed" is not automatically done or converted
to "Completed". Existing legacy aliases still migrate when old data is loaded.

Priorities have a color and **Sort rank** (lower first). Equal ranks use ticket
number as the tie-breaker; P2 and P2 Inno retain their original equal rank.
Manual ticket order still takes precedence. Types and owners have no special
status or priority semantics. Unassigned owner, type and priority remain
available without adding blank options.
Reordering Priority options changes only the option menus, not their **Sort
rank**, automatic ticket priority sorting, or manual ticket/topic order.

Renaming or removing a value referenced by a ticket, topic or converted topic
history is blocked. Reassign live records first. Converted history is preserved
and continues to protect its values while its ticket exists. Choose another
default before removing a default status. Duplicate labels are rejected
case-insensitively; `none` and `__none__` are reserved filter values for status,
type and priority lists.

Config uses the existing private `tickets.json` sync workflow, not
`settings.json`. Action owners remain in the shared top-level `actionOwners`
list; other lists and their semantics are in `config`. Config-only edits are
backed up and auto-synced just like ticket edits. A conflicting GitHub revision
stops writes; loading GitHub updates keeps the local config in the downloadable
recovery copy.

Shared config uses **snapshot version 5** and **JSON backup version 7**.
Refresh old tabs and offline HTML copies before using the feature. Older
trackers reject the new snapshots; do not import new backups into old trackers,
whose JSON importers may not understand config.

Snapshot versions 1–4 load the original defaults and preserve legacy owner
references, including converted history. Old JSON imports use the current
config and reject unsupported values without changing data. New JSON imports
validate their config and all resulting record references before applying
anything, and ask before replacing a different config or owner list order.
New-format backups restore owners in backup order, followed by local-only owners
in their existing order, to preserve local records. Legacy imports keep the
current owner order and append missing owners. Invalid or missing config in a new
format is an error, never a request to reset to defaults. A malformed browser
recovery copy is preserved and blocks config edits until repaired or explicitly
reset from GitHub.

JSON backups and local recovery include all lists, colors, defaults, Done flags,
priority ranks, and ticket/topic order. The public HTML contains only empty
initial data and default options; private values are never embedded in it.
Option order uses the existing list arrays, including top-level `actionOwners`;
no new snapshot or backup version is required. Reload, sync, conflict recovery
and JSON backups preserve it.

## Discussion topics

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

Choose **Actions → Color** for a topic marker: Blue, Purple, Teal, Green, Orange,
Pink, or **No color**. Only the title area is tinted, in both light and dark
themes; color is independent of Status, Priority, Last review and topic order.
The named radio choices work with Tab, arrow keys and Space; Escape closes the
palette. The title's accessible description and hover text identify its color.

Topic color is an optional `color` field containing a lowercase palette name.
**No color** removes that field, and topics without it remain neutral. Invalid
color values are rejected before loading or importing data. Color follows the
topic through browser recovery, GitHub sync/conflict recovery and JSON backups,
and is retained in the original topic history when converted to a ticket.
Importing the same topic ID with different content (including color) still
reports a conflict rather than silently replacing it.

Snapshot version **5** and JSON backup version **7** are unchanged: the preceding
config-aware tracker preserves extra topic fields on load, edits, sync, backup
and conversion, even though it does not display the marker. Older pre-config
trackers remain subject to the version restrictions above. Refresh existing tabs
and offline HTML copies to see and edit colors.

The topic order is included in browser recovery, GitHub sync and JSON backups.
When importing a JSON backup, its topics are restored in their saved relative
order; topics absent from the backup keep their existing slots. The existing
snapshot and backup formats already carry this order, so older saved data
continues to load in its original order.

Discussion priority uses snapshot version 3. Older tracker versions reject
these snapshots rather than overwrite topics or priority; refresh older tabs
and update offline HTML copies before using them again. Version 1 and 2
snapshots and older JSON backups remain readable.

## Long text fields

Ticket descriptions and remarks, and discussion topic titles and remarks, show
up to four lines in the table. Longer fields offer **Expand** / **Collapse**;
expanded editors remain height-limited and scroll internally. All text stays
editable and is saved in full. Expansion survives table refreshes in the current
tab; reloading the page starts collapsed.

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

Manual order was introduced in snapshot version 4 and JSON backup version 6. Snapshot versions
1–3 and older backups remain readable. Refresh older tabs and update offline HTML
copies before loading ordered data: older trackers reject version 4 snapshots,
and older JSON importers do not preserve manual order.

The Jira browse URL is loaded from private `settings.json` on connection and
cached in the browser for offline use. The tracker can also save a browser-only
override. The URL is not published with the interface. HTML file autosave is
disabled; use GitHub sync and JSON backups to save changes.

Completed, KIV and Cancelled are the default Done statuses; use **Show done**
to reveal tickets marked done by the shared config. The Action owner filter supports multiple owners and unassigned
tickets. When filters are active, ticket membership stays fixed during edits.
Change, reset, or re-apply filters to recalculate it.

Search, status, Jira Project, Action owner and EDD month filters stay visible.
The outlined **FO Dashboard** checkbox sits at the far right, before **More filters**,
and stays right-aligned when the filters wrap. A tinted background marks an active FO filter.
Check **FO Dashboard** for Y tickets; uncheck it to remove only the FO restriction.
The checkbox shares the saved **FO Dashboard: All / Yes / No** filter in
**More filters**. Selecting **No** there shows a mixed checkbox; checking it
switches to Yes, and unchecking clears the restriction. Reset clears both controls.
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
They cover configuration CRUD and reference guards, defaults and Done behavior,
priority ranking, cross-device sync and conflicts, backup/import/recovery,
legacy formats, malformed config rejection, desktop/mobile layouts, and ticket
and topic reordering, bounded long-text editors, and batched layout on tab switches.
Config reorder checks cover drag, keyboard and touch controls, in-use values,
unsaved edits, option order propagation, and owner order import/sync/recovery.
Topic color checks cover assignment/reset, keyboard selection, both themes'
contrast and desktop/mobile layouts, legacy field preservation, malformed data,
reload, backup/import, conversion history, autosync and conflict recovery.
Sync checks cover both direction buttons, equivalent content, local/remote edits,
three-second automatic uploads, conflicts and stale-SHA races, in-flight edits,
offline/check failures, connection/disconnection, confirmation cancellation,
invalid drafts, recovery downloads, storage rollback, and desktop/mobile layouts
in light and dark modes.

The opt-in Jira switch benchmark uses 50, 100 and 200 synthetic tickets across
five projects, with 80% containing 20-line descriptions and remarks (2,260
characters each), plus 20 discussion topics. It intercepts all network traffic
and uses fresh browser storage. At both 1400px and 390px widths it discards one
warm-up switch and reports five samples and their median. Timing starts at the
actual Jira button click and ends after two animation frames, a subsequent task,
and checking that every editor is visible and sized; it includes rendering, not
just scheduling. Chromium layout counts and durations help detect forced reflows.

In PowerShell:

```powershell
$env:TRACKER_BENCHMARK = '1'
npm.cmd test -- --grep 'Jira switch benchmark' --workers=1 --reporter=line
Remove-Item Env:\TRACKER_BENCHMARK
```

Set `TRACKER_BENCHMARK_HTML` to an absolute path to a baseline HTML copy to
compare the same fixtures against an earlier version. `TRACKER_CPU_RATE=4`
optionally adds Chromium CPU throttling; the default is unthrottled. Run
comparisons sequentially on the same machine without other test runs. These are
local headless-browser measurements, not real-device or production INP results.
