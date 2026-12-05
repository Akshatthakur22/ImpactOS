"use client";

import { Button } from "@/components/ui/button";

export function OfflineRetryButton() {
  return (
    <Button className="mt-6 w-full" onClick={() => window.location.reload()}>
      Try again
    </Button>
  );
}
