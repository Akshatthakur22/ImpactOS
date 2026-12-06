"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { AcademyBranch } from "@sportdesk/contracts";
import { PageLoader } from "@/components/brand/page-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { createBranch, getBranches, updateBranch } from "@/lib/operations-api";
import { useAuth } from "@/hooks/use-auth";

type BranchForm = {
  name: string;
  address: string;
  latitude: string;
  longitude: string;
  radius: string;
  isActive: boolean;
};

const EMPTY_FORM: BranchForm = {
  name: "",
  address: "",
  latitude: "",
  longitude: "",
  radius: "150",
  isActive: true,
};

function hasCheckInLocation(branch: AcademyBranch) {
  return branch.geofenceLatitude !== null && branch.geofenceLongitude !== null;
}

/** Branches (grounds, courts, studios) and the area coaches must be in to check in to a class. */
export default function FacilitiesOperationsPage() {
  const { accessToken, refreshSession, user } = useAuth();
  const canManage = user?.role === "owner" || user?.permissions?.includes("settings:manage") === true;

  const [branches, setBranches] = useState<AcademyBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [search, setSearch] = useState("");
  /** null: dialog closed; "new": adding; otherwise the branch being edited. */
  const [editing, setEditing] = useState<AcademyBranch | "new" | null>(null);
  const [form, setForm] = useState<BranchForm>(EMPTY_FORM);

  async function load(token: string) {
    try {
      const res = await getBranches(token, refreshSession);
      setBranches(res.branches);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load facilities.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!accessToken) return;
    void load(accessToken);
  }, [accessToken]);

  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();
    return branches.filter(
      (branch) =>
        (!query ||
          branch.name.toLowerCase().includes(query) ||
          (branch.address ?? "").toLowerCase().includes(query)) &&
        (statusFilter === "all" || branch.isActive === (statusFilter === "active")),
    );
  }, [branches, search, statusFilter]);

  function openDialog(branch: AcademyBranch | "new") {
    setEditing(branch);
    setForm(
      branch === "new"
        ? EMPTY_FORM
        : {
            name: branch.name,
            address: branch.address ?? "",
            latitude: branch.geofenceLatitude?.toString() ?? "",
            longitude: branch.geofenceLongitude?.toString() ?? "",
            radius: String(branch.geofenceRadiusMeters),
            isActive: branch.isActive,
          },
    );
    setError(null);
    setNotice(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!accessToken || !editing) return;
    if (!!form.latitude.trim() !== !!form.longitude.trim()) {
      setError("Enter both map coordinates, or leave both blank.");
      return;
    }
    setBusy(true);
    setError(null);
    const details = {
      name: form.name.trim(),
      address: form.address.trim() || null,
      geofenceLatitude: form.latitude.trim() ? Number(form.latitude) : null,
      geofenceLongitude: form.longitude.trim() ? Number(form.longitude) : null,
      geofenceRadiusMeters: Number(form.radius),
    };
    try {
      if (editing === "new") {
        await createBranch(accessToken, refreshSession, details);
        setNotice(`${details.name} added.`);
      } else {
        await updateBranch(accessToken, refreshSession, editing.id, {
          ...details,
          isActive: form.isActive,
        });
        setNotice(`${details.name} updated.`);
      }
      setEditing(null);
      await load(accessToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this facility.");
    } finally {
      setBusy(false);
    }
  }

  const missingLocation = branches.filter((branch) => branch.isActive && !hasCheckInLocation(branch));

  return (
    <div className="w-full space-y-4">
      {error && !editing && (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-[#f1d8d2] bg-[#fff7f5] px-4 py-3 text-sm text-[#984d3f]">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs font-semibold hover:underline">Dismiss</button>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center justify-between rounded-xl border border-[#cce3dd] bg-[#eff8f5] px-4 py-3 text-sm text-[#1d6b31]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-semibold hover:underline">Dismiss</button>
        </div>
      )}
      {missingLocation.length > 0 && (
        <p role="status" className="rounded-xl border border-[#fde68a] bg-[#fffbeb] px-4 py-3 text-sm text-[#92400e]">
          Coaches can’t check in to classes at {missingLocation.map((branch) => branch.name).join(", ")} until
          {missingLocation.length === 1 ? " its" : " their"} check-in location is added.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by status"
            className="h-9 rounded-lg border border-line bg-[#f8fafb] px-3 text-xs font-medium text-foreground outline-none focus:border-accent"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <div className="relative min-w-[220px]">
            <Input
              aria-label="Search facilities"
              placeholder="Search facilities…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 pl-8 text-xs"
            />
            <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 text-muted">🔍</span>
          </div>
        </div>
        {canManage && (
          <Button
            className="rounded-xl bg-accent font-semibold text-white shadow-sm hover:bg-accent-strong"
            onClick={() => openDialog("new")}
          >
            <Icon name="plus" size={16} />
            Add facility
          </Button>
        )}
      </div>

      <div className="flex max-h-[calc(100vh-240px)] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
        <div className="flex-1 overflow-auto">
          {loading ? (
            <PageLoader label="Loading facilities…" size={40} className="min-h-[160px] py-6" />
          ) : (
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-line bg-[#f8fafb] text-[11px] font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3.5">Facility</th>
                  <th className="px-4 py-3.5">Address</th>
                  <th className="px-4 py-3.5">Coach check-in</th>
                  <th className="px-4 py-3.5">Status</th>
                  {canManage && <th className="px-5 py-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((branch) => (
                  <tr key={branch.id} className="transition-colors hover:bg-[#fbfcfc]">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl bg-[#e0f2fe] text-[#0369a1]">
                          <Icon name="academy" size={16} />
                        </span>
                        <span className="text-sm font-semibold text-foreground">{branch.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-muted">{branch.address || "No address added"}</td>
                    <td className="px-4 py-3.5 font-medium">
                      {hasCheckInLocation(branch) ? (
                        <span className="text-foreground">Within {branch.geofenceRadiusMeters} m</span>
                      ) : (
                        <span className="text-[#b45309]">Location not added</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          branch.isActive ? "bg-[#dcfce7] text-[#15803d]" : "bg-[#f1f5f9] text-[#64748b]"
                        }`}
                      >
                        {branch.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-5 py-3.5 text-right">
                        <Button size="sm" variant="ghost" onClick={() => openDialog(branch)} className="h-7 px-2 text-xs">
                          Edit
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-sm text-muted">
                      {branches.length === 0
                        ? "No facilities yet. Classes can still be scheduled without one."
                        : "No facilities match these filters."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="facility-dialog-title"
            className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h3 id="facility-dialog-title" className="text-base font-bold text-foreground">
                {editing === "new" ? "Add facility" : `Edit ${editing.name}`}
              </h3>
              <button type="button" aria-label="Close" onClick={() => setEditing(null)} className="text-muted hover:text-foreground">✕</button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
              {error && (
                <p role="alert" className="rounded-lg bg-[#fff7f5] px-3 py-2 text-[#984d3f]">{error}</p>
              )}
              <label className="block font-medium">
                Name
                <Input
                  placeholder="e.g. Main ground, Indoor hall"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  maxLength={120}
                  required
                  className="mt-1 h-9 text-xs"
                />
              </label>
              <label className="block font-medium">
                Address
                <Input
                  placeholder="Optional"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  maxLength={500}
                  className="mt-1 h-9 text-xs"
                />
              </label>

              <fieldset className="space-y-2 rounded-xl border border-line p-3">
                <legend className="px-1 font-medium">Coach check-in area</legend>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    Latitude
                    <Input
                      type="number"
                      step="any"
                      min={-90}
                      max={90}
                      value={form.latitude}
                      onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                      className="mt-1 h-9 text-xs"
                    />
                  </label>
                  <label className="block">
                    Longitude
                    <Input
                      type="number"
                      step="any"
                      min={-180}
                      max={180}
                      value={form.longitude}
                      onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                      className="mt-1 h-9 text-xs"
                    />
                  </label>
                </div>
                <label className="block">
                  Radius in meters
                  <Input
                    type="number"
                    min={25}
                    max={1000}
                    value={form.radius}
                    onChange={(e) => setForm({ ...form, radius: e.target.value })}
                    required
                    className="mt-1 h-9 text-xs"
                  />
                </label>
                <p className="leading-5 text-muted">
                  Copy the pin’s coordinates from a map app. Coaches can check in to a class only from
                  within this distance.
                </p>
              </fieldset>

              {editing !== "new" && (
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="size-4 accent-accent"
                  />
                  Active (new classes can be scheduled here)
                </label>
              )}

              <div className="flex justify-end gap-2 border-t border-line pt-3">
                <Button type="button" variant="outline" onClick={() => setEditing(null)} disabled={busy}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-accent text-white hover:bg-accent-strong" disabled={busy || !form.name.trim()}>
                  {busy ? "Saving…" : editing === "new" ? "Add facility" : "Save changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
