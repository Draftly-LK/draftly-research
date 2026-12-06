# Security incidents

Act first to contain, then record. Every action below leaves an audit
event, except where noted.

| Situation | Contain | Then |
| --- | --- | --- |
| Reviewer account suspected compromised | Admin suspends the account (effective on the next request). The reviewer secures their Google account. | Review the audit history and the reviewer's recent drafts. Relink to a new account if needed. |
| Admin account compromised | Operator runs `admin revoke` (removes `adminRole` first, then the claim, then revokes refresh tokens) and an admin suspends the account. | Review audit events since the suspected time. Rotate operator credentials if they may be affected. |
| Operator credentials or backup key exposed | Stop using them; generate a new key and take a new backup. Old backups made with an exposed key should be treated as readable by others. | Incident note (no automatic audit event). Inform the research lead. |
| Research data or exports shared by mistake | Remove the copies you control. | Incident note; the research lead decides on notification under the approved privacy rules (LQ-08). |
| Agent assessments seen by a reviewer before submission | Check how (rules deny all client access to `agentNotes`). | Record which questions are affected; the research lead decides whether the reviews remain usable (LQ-06). |
| Quota exhausted by unexpected traffic | Suspend unknown or unexpected accounts. | Review usage in the Firebase console (Phase 10 onwards). |

Removing data from the portal does not remove copies already downloaded to
someone's computer. Describe the incident accordingly; do not claim that
data was erased from devices.
