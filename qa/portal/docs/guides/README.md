# Operating guides

Short guides for the people who use and run the legal QA review portal. They
describe the portal as built at the end of Phase 09. Everything still runs
on the local Firebase emulators: no Firebase cloud project exists, and the
operator commands refuse to run against anything else until Phase 10 is
approved.

| Guide | For |
| --- | --- |
| [Reviewer guide](reviewer-guide.md) | Lawyers who review questions |
| [Administrator guide](administrator-guide.md) | Research-team members with admin rights |
| [Operator guide](operator-guide.md) | The research operator who runs the command-line tools |
| [Backup and restore](backup-and-restore.md) | Operator and backup key custodian |
| [Deployment preparation](deployment.md) | Operator, project owner (Phase 10) |
| [Troubleshooting](troubleshooting.md) | Anyone supporting a reviewer or admin |
| [Security incidents](security-incidents.md) | Admins, operator, research lead |

Technical readiness and permission to use real data are separate. A
working portal does not authorise anyone to load real research data or to
invite real reviewers. That needs the research team's decisions in
[LEGAL_OPEN_QUESTIONS.md](../LEGAL_OPEN_QUESTIONS.md), in particular LQ-08
(consent, retention and data location) and OQ-02 (project ownership).
