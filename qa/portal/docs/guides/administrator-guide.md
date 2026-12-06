# Administrator guide

Admin rights are granted by the operator, not in the portal. They need both
the admin claim and the `adminRole` field (see the operator guide). When
either is removed, admin pages close on the next request.

## Pages

| Page | What you do there |
| --- | --- |
| Overview | Progress per reviewer and per dataset version: assigned, drafts, submitted. |
| Reviewers | Approve pending accounts (with a pseudonym such as R04), suspend, reactivate. |
| Assignments | Assign questions to a reviewer by ID, or revoke an assignment. |
| Datasets | See imported dataset versions and their counts. |
| Audit history | Every account change, assignment, revocation, submission, admin grant and relink. |
| Research exports | The exact operator command for an export. Exports are not run from the browser. |

## Approving and suspending

- Approve gives the account a pseudonym. The pseudonym is what appears in
  exports; emails and account IDs never do. A pseudonym cannot be used
  twice.
- Suspend takes effect on the reviewer's next request. A reason is
  required and recorded in the audit history.
- You cannot change your own account or another admin's account.
- An account marked "Replaced by …" was moved to a new Google account by
  the operator's relink. It can no longer be changed.

## Assigning and revoking

Assign by pasting question IDs for one dataset version. The preview shows
which are new, already assigned, or unknown before anything is written.
Revoking an assignment keeps the reviewer's saved work; a submitted review
stays submitted.

If someone else changes the same account or assignment at the same time,
the portal reloads the list and asks you to check and try again. It never
overwrites the other change silently.

## Messages you may see

- "Your administrator access was refused": your rights were removed or
  the account changed. The page closes by itself.
- "Daily usage limit": the free Firebase quota for the day is used up.
  Nothing saved is lost; try again after the daily reset.
- "The connection to the server was lost": check the connection and use
  Try again.
