// Drops restricted data from memory the moment the account loses the right to read it (Phase 08
// security review; SECURITY.md S30). The rules already deny new reads; this removes what this
// browser loaded earlier, so it can no longer be shown or reused:
// - admin rights end (claim or adminRole gone, or account not active): every ["admin", ...] query
// - the account stops being active (suspended): every cached query (questions, statutes, admin)
// - an assignment is revoked: that question's document
// The reviewer's own unsaved input lives in the review editor, not in these caches, so it is kept.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { hasAdminRights } from "@/lib/session/session-store";
import { useReviewerData } from "./reviewer-data/reviewer-data-provider";
import { useSession } from "./session/session-provider";

export function AccessCleanup() {
  const session = useSession();
  const client = useQueryClient();
  const { assignments } = useReviewerData();
  const admin = hasAdminRights(session);
  // Only a loaded profile that says "not active" counts; "still loading" is not a loss of access.
  const inactive =
    session.status === "signed-in" && session.profile.state === "ready" && session.profile.status !== "active";

  useEffect(() => {
    if (!admin) client.removeQueries({ queryKey: ["admin"] });
  }, [admin, client]);

  useEffect(() => {
    if (inactive) client.removeQueries();
  }, [inactive, client]);

  const revoked = useMemo(
    () =>
      assignments.state === "ready"
        ? assignments.items
            .filter((a) => !a.active)
            .map((a) => `${a.datasetVersion}\u001f${a.questionId}`)
            .sort()
            .join("\u001e")
        : "",
    [assignments],
  );
  useEffect(() => {
    if (!revoked) return;
    for (const key of revoked.split("\u001e")) {
      const [v, qid] = key.split("\u001f");
      client.removeQueries({ queryKey: ["question", v, qid], exact: true });
    }
  }, [revoked, client]);

  return null;
}
