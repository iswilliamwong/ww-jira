# Jira Tracker

The public GitHub Pages site contains no tickets. Ticket data is stored in the
private `iswilliamwong/ww-jira-data` repository and backed up in each browser.

## Connect a device

1. In GitHub settings, create a fine-grained personal access token restricted to
   `ww-jira-data` with **Contents: Read and write** permission.
2. Open the tracker, enter the token and select **Connect & load**. The token is
   held in the current tab only; enter it again after reopening the page.
3. Use **Sync to GitHub** to save changes explicitly. Edits are backed up in the
   browser but are not automatically uploaded. Use **Backup JSON** for a separate
   backup.

If GitHub data changed since loading, sync stops without overwriting it. Export
local changes, reconnect to load the latest version, then import and review your
backup before syncing. When local and remote data differ at connection, choosing
GitHub saves an additional recovery copy in browser storage, downloadable with
**Download local recovery**; cancelling keeps the current data. Browser storage
can be cleared, so keep JSON backups as well.

For clickable ticket links, enter the Jira browse URL in the tracker on each
device. It is stored locally, not published with the interface. HTML autosave
remains available only when opening a local HTML file, never on the Pages site.

When filters are active, ticket membership stays fixed during edits. Change,
reset, or re-apply filters to recalculate it.
