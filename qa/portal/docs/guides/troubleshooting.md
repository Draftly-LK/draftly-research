# Troubleshooting

| What the person sees | Likely cause | What to do |
| --- | --- | --- |
| "Waiting for approval" after sign-in | New account, not approved yet | An admin approves it on the Reviewers page. |
| "We couldn't confirm your access" | Account suspended or changed | Check the account on the Reviewers page and the audit history. |
| "You're offline" or "Offline: not saved" | No connection | Keep the page open; it saves when the connection returns. |
| "Not saved" with Retry now | A save was refused or failed | Read the message under the form. If the session ended, sign in again in the same tab. |
| "Changed elsewhere" | Same review open in two tabs | Compare, then keep one version. |
| "Daily limit" or "daily usage limit" | Free Firestore quota used up | Wait for the daily reset. Saved work is not affected. |
| "The portal could not finish loading" | A file failed to download, often during a connection drop or just after an update | Check the connection and use Reload the page. |
| Admin pages close and show "Access denied" | Admin rights removed | Expected after `admin revoke`. The operator can grant them again. |
| Error page with a reference code | Unexpected error | Note the reference code and the time, then contact the operator. No review text is shown in error messages. |

For operators: every command prints an error code (for example
`NOT_SUSPENDED` or `RELINK_INCOMPLETE`) with a plain explanation. Commands
are safe to re-run after fixing the cause.
