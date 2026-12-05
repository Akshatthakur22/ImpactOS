"use client";

import { useState } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import { errorText } from "@/lib/portal-api";
import { EmptyState, Notice, PageHeading, Panel, Spinner } from "@/features/portal/portal-ui";
import { useParent } from "./parent-provider";
import { academyDate } from "./parent-format";

export default function ParentNoticesPage() {
  const { announcements, announcementsLoading, announcementsError, markAnnouncementRead, timeZone, user } =
    useParent();
  const [error, setError] = useState<string | null>(null);
  const [marking, setMarking] = useState<string | null>(null);

  async function handleMarkRead(id: string) {
    setError(null);
    setMarking(id);
    try {
      await markAnnouncementRead(id);
    } catch (caught) {
      setError(errorText(caught, "Could not update this notice."));
    } finally {
      setMarking(null);
    }
  }

  return (
    <>
      <PageHeading title="Notices" description={`Updates from ${user.academyName}.`} />
      {error || announcementsError ? <Notice tone="error">{error ?? announcementsError}</Notice> : null}
      {announcementsLoading ? (
        <Spinner label="Loading notices…" />
      ) : announcements.length === 0 ? (
        <EmptyState icon="bell" title="You’re all caught up" detail="Academy updates will appear here." />
      ) : (
        <ul className="space-y-2">
          {announcements.map((item) => (
            <li key={item.id}>
              <Panel as="article">
                <div className="flex items-start gap-2">
                  <h2 className="min-w-0 flex-1 font-semibold">{item.title}</h2>
                  {!item.readAt ? <StatusBadge status="scheduled" label="New" /> : null}
                </div>
                <p className="mt-0.5 text-xs text-text-secondary">
                  {item.batchName ?? user.academyName} ·{" "}
                  {academyDate(item.publishedAt, timeZone, { day: "numeric", month: "short", year: "numeric" })}
                </p>
                <p className="mt-2 whitespace-pre-line text-sm leading-6">{item.body}</p>
                {!item.readAt ? (
                  <button
                    type="button"
                    disabled={marking === item.id}
                    onClick={() => void handleMarkRead(item.id)}
                    className="-ml-2 mt-2 min-h-11 rounded-lg px-2 text-sm font-semibold text-accent hover:bg-accent-soft disabled:opacity-50"
                  >
                    {marking === item.id ? "Marking…" : "Mark as read"}
                  </button>
                ) : null}
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
