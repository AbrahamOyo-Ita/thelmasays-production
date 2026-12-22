"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { assignEnquiry, type ActionState } from "@/app/admin/(app)/enquiries/actions";
import { ActionMessage } from "./action-message";

export function AssignForm({ id, ownerId, viewerId, staff }: { id: string; ownerId: string | null; viewerId: string; staff: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(assignEnquiry, null);
  const canTakeIt = ownerId !== viewerId && staff.some((s) => s.id === viewerId);
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-2">
        <input type="hidden" name="id" value={id} />
        <label htmlFor="enq-owner" className="sr-only">
          Owner
        </label>
        <Select id="enq-owner" name="owner" defaultValue={ownerId ?? ""} key={ownerId ?? "none"}>
          <option value="">Unassigned</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary" loading={pending}>
          Save owner
        </Button>
      </form>
      {canTakeIt && (
        <form action={action}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="owner" value={viewerId} />
          <Button type="submit" variant="ghost" loading={pending} className="w-full">
            Assign to me
          </Button>
        </form>
      )}
      <ActionMessage state={state} />
    </div>
  );
}
