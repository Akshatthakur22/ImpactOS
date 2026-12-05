"use client";

import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState, Notice, PageHeading, Panel, SectionHeading, Spinner } from "@/features/portal/portal-ui";
import { ChildPage } from "./parent-layout";
import { useParent } from "./parent-provider";
import { academyDate, balanceDue, money } from "./parent-format";

const methodLabels = { cash: "Cash", upi: "UPI", bank_transfer: "Bank transfer" } as const;

export default function ParentPaymentsPage() {
  const { finance, sections, timeZone, user } = useParent();
  const due = balanceDue(finance);

  return (
    <>
      <PageHeading title="Payments" description="Fee statements and receipts from the academy." />
      <ChildPage>
        {sections.payments.loading ? (
          <Spinner label="Loading statements…" />
        ) : sections.payments.error ? (
          <Notice tone="error">{sections.payments.error}</Notice>
        ) : !finance || finance.charges.length === 0 ? (
          <EmptyState icon="receipt" title="No statements yet" detail="Fee statements and receipts from the academy will appear here." />
        ) : (
          <>
            <Panel className="p-5">
              <p className="text-sm text-text-secondary">Balance due</p>
              <p className="mt-1 text-3xl font-bold tracking-tight">{money(due, finance.currency)}</p>
              <p className="mt-2 text-sm leading-6 text-text-secondary">
                Payments are collected by {user.academyName}. Contact them about paying a balance or a
                question on a statement.
              </p>
            </Panel>

            <SectionHeading title="Statements" action={{ label: `${finance.charges.length} in total` }} />
            <ul className="space-y-2">
              {finance.charges.map((charge) => {
                const state =
                  charge.status === "voided"
                    ? { key: "voided", label: "Voided" }
                    : charge.balancePaise === 0
                      ? { key: "paid", label: "Paid" }
                      : { key: "pending", label: "Due" };
                return (
                  <li key={charge.id}>
                    <Panel as="article">
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="font-semibold">{charge.description}</h3>
                          <p className="text-sm text-text-secondary">
                            {charge.invoiceNumber} · due{" "}
                            {academyDate(`${charge.dueDate}T12:00:00.000Z`, "UTC", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                        </div>
                        <StatusBadge status={state.key} label={state.label} />
                      </div>
                      <dl className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-surface-secondary p-3 text-sm">
                        <div>
                          <dt className="text-text-secondary">Amount</dt>
                          <dd className="font-semibold">{money(charge.amountPaise, charge.currency)}</dd>
                        </div>
                        <div>
                          <dt className="text-text-secondary">Balance</dt>
                          <dd className="font-semibold">
                            {charge.status === "voided" ? "—" : money(charge.balancePaise, charge.currency)}
                          </dd>
                        </div>
                        {charge.discountPaise > 0 ? (
                          <div className="col-span-2">
                            <dt className="text-text-secondary">Discount</dt>
                            <dd>
                              {money(charge.discountPaise, charge.currency)}
                              {charge.discountReason ? ` · ${charge.discountReason}` : ""}
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                      {charge.payments.length ? (
                        <ul className="mt-3 divide-y divide-line">
                          {charge.payments.map((payment) => (
                            <li key={payment.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                              <span className="min-w-0">
                                <span className="block font-medium">Receipt {payment.receiptNumber}</span>
                                <span className="text-text-secondary">
                                  {academyDate(payment.receivedAt, timeZone, {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })}{" "}
                                  · {methodLabels[payment.method]}
                                  {payment.refunds.length ? " · partly refunded" : ""}
                                </span>
                              </span>
                              <span className="shrink-0 font-semibold">
                                {money(payment.amountPaise, charge.currency)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </Panel>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </ChildPage>
    </>
  );
}
