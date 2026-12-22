"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { restoreRevisionAction } from "@/app/admin/content/actions";
import { Dialog } from "./ui";

/** Restore an old version into the draft, or (discard) reset the draft to what is live now. */
export function RestoreButton({ pageKey, revisionId, number, version, discard = false }: { pageKey: string; revisionId: string; number: number; version: number; discard?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function restore() {
    setBusy(true);
    const r = await restoreRevisionAction(pageKey, revisionId, version);
    setBusy(false);
    if (!r.ok) return setError(r.error.code === "EDIT_CONFLICT" ? "Someone saved this page a moment ago. Refresh this list, then try again." : r.error.message);
    router.push(`/admin/content/pages/${pageKey}`);
  }
  return (
    <>
      <Button variant={discard ? "ghost" : "secondary"} onClick={() => setOpen(true)}>
        {discard ? "Discard draft" : "Restore"}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={discard ? "Discard your draft changes?" : `Restore version ${number}?`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant={discard ? "destructive" : "primary"} loading={busy} loadingLabel="Restoring" onClick={restore}>
              {discard ? "Discard changes" : "Restore to draft"}
            </Button>
          </>
        }
      >
        <p className="text-grey-700">{discard ? "Your draft goes back to exactly what visitors see now. Unpublished edits are lost." : "It replaces your current draft. The live page does not change until you publish."}</p>
        {error && <p className="mt-3 text-small text-danger-700">{error}</p>}
      </Dialog>
    </>
  );
}
