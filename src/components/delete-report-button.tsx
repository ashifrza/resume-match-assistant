"use client";

import { deleteReportAction } from "@/app/history/actions";

export function DeleteReportButton({ reportId, roleTitle }: { reportId: string; roleTitle: string }) {
  return (
    <form action={deleteReportAction} className="history-delete-form">
      <input type="hidden" name="reportId" value={reportId} />
      <button
        className="button button-outline button-small history-delete-button"
        type="submit"
        onClick={(event) => {
          const confirmed = window.confirm(
            `Delete the saved comparison for “${roleTitle}”? This also removes its saved resume and job description. It cannot be undone.`,
          );
          if (!confirmed) event.preventDefault();
        }}
        aria-label={`Delete saved comparison for ${roleTitle}`}
      >
        Delete
      </button>
    </form>
  );
}
