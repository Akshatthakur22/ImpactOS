"use client";

import { useEffect, useRef, useState } from "react";
import { EmptyState, PageHeading, Panel, Spinner } from "@/features/portal/portal-ui";
import { StatusBadge } from "@/components/ui/status-badge";
import { useCoach } from "./coach-provider";
import { formatDate } from "./coach-time";

export default function CoachNoticesPage() {
  const { announcements, loading, timeZone, markAnnouncementRead } = useCoach();
  const unreadIds = announcements.filter((item) => !item.readAt).map((item) => item.id).join(",");
  const requested = useRef(new Set<string>());
  // Keep the "New" label for this visit even after the notices are marked read.
  const [newThisVisit, setNewThisVisit] = useState<ReadonlySet<string>>(new Set());

  // Opening the notices page marks what's shown as read, like an inbox.
  useEffect(() => {
    if (!unreadIds) return;
    setNewThisVisit((current) => new Set([...current, ...unreadIds.split(",")]));
    for (const id of unreadIds.split(",")) {
      if (requested.current.has(id)) continue;
      requested.current.add(id);
      void markAnnouncementRead(id).catch(() => requested.current.delete(id));
    }
  }, [unreadIds, markAnnouncementRead]);

  return (
    <>
      <PageHeading title="Notices" description="Announcements from the academy." />
      {loading ? (
        <Spinner label="Loading notices…" />
      ) : announcements.length === 0 ? (
        <EmptyState icon="bell" title="No notices" detail="Academy announcements will appear here." />
      ) : (
        <ul className="space-y-2">
          {announcements.map((item) => (
            <li key={item.id}>
              <Panel as="article">
                <div className="flex items-start gap-2">
                  <h2 className="min-w-0 flex-1 font-semibold">{item.title}</h2>
                  {!item.readAt || newThisVisit.has(item.id) ? (
                    <StatusBadge status="scheduled" label="New" />
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-text-secondary">
                  {item.batchName ? `${item.batchName} · ` : ""}
                  {formatDate(item.publishedAt, timeZone)}
                </p>
                <p className="mt-2 whitespace-pre-line text-sm leading-6">{item.body}</p>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
