import { ChevronDown } from "lucide-react";
import { jobRoles } from "@/lib/job-fit";
import { cn } from "@/lib/utils";

export function toggleRole(roles: string[], id: string) {
  if (!id) return [];
  return roles.includes(id) ? roles.filter(role => role !== id) : [...roles, id];
}

export function RoleChoices({ selected, onChange }: { selected: string[]; onChange: (ids: string[]) => void }) {
  return (
    <div className="grid gap-x-3 sm:grid-cols-2">
      {Object.entries(jobRoles).map(([id, label]) => (
        <label key={id} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-sage">
          <input type="checkbox" className="size-4" value={id} checked={selected.includes(id)}
            onChange={() => onChange(toggleRole(selected, id))} />{label}
        </label>
      ))}
    </div>
  );
}

export function RolePicker({ selected, onChange }: { selected: string[]; onChange: (ids: string[]) => void }) {
  const label = selected.length === 1 ? jobRoles[selected[0] as keyof typeof jobRoles] : "";
  return (
    <details className="relative min-w-0" onBlur={e => {
      if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
    }} onKeyDown={e => {
      if (e.key === "Escape") {
        e.currentTarget.open = false;
        e.currentTarget.querySelector("summary")?.focus();
      }
    }}>
      <summary className={cn("flex h-11 cursor-pointer items-center justify-between rounded-xl border border-edge px-3 text-sm font-medium sm:h-10 [&::-webkit-details-marker]:hidden", selected.length && "bg-pill text-brand")}>
        <span className="truncate">{label || (selected.length ? selected.length + " roles" : "All roles")}</span><ChevronDown className="size-4 shrink-0" />
      </summary>
      <fieldset className="editorial-panel absolute top-full left-0 z-20 mt-2 max-h-[55svh] w-[min(26rem,78vw)] overflow-y-auto p-3">
        <legend className="sr-only">Kind of work</legend>
        <div className="flex items-center justify-between px-2 py-2 text-sm">
          <strong>Match any selection</strong>
          <button type="button" className="cursor-pointer text-brand underline" onClick={() => onChange([])}>Reset roles</button>
        </div>
        <RoleChoices selected={selected} onChange={onChange} />
      </fieldset>
    </details>
  );
}
