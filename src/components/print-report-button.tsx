"use client";

import { Icon } from "@/components/icon";

export function PrintReportButton() {
  return (
    <button className="button button-outline" type="button" onClick={() => window.print()}>
      <Icon name="file" size={15} /> Save as PDF
    </button>
  );
}
