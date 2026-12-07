import Link from "next/link";
import { Icon } from "@/components/icon";
import { DeleteReportButton } from "@/components/delete-report-button";

type AnalysisHistoryRow = {
  id: string;
  role_title: string;
  company_name: string | null;
  created_at: string;
  match_score: number | null;
  summary: string | null;
};

type HistoryResultsProps = {
  analyses: AnalysisHistoryRow[];
  totalCount: number;
  page: number;
  pageCount: number;
  query: string;
  status: string;
};

function pageHref(page: number, query: string, status: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (status !== "all") params.set("status", status);
  params.set("page", String(page));
  return `/history?${params.toString()}`;
}

export function HistoryResults({ analyses, totalCount, page, pageCount, query, status }: HistoryResultsProps) {
  const firstRow = totalCount === 0 ? 0 : (page - 1) * 20 + 1;
  const lastRow = Math.min(page * 20, totalCount);

  return (
    <>
      <div className="history-toolbar">
        <span>{totalCount === 0 && !query && status === "all" ? "No saved comparisons" : `Showing ${firstRow}–${lastRow} of ${totalCount} comparisons`}</span>
        <span className="sample-chip">PRIVATE TO YOUR ACCOUNT</span>
      </div>
      <form className="history-filters" action="/history" method="get">
        <label className="history-search">
          <Icon name="search" size={15} />
          <input type="search" name="q" defaultValue={query} maxLength={100} placeholder="Search role or company" aria-label="Search comparisons by role or company" />
        </label>
        <label className="history-status-filter">
          <span>Status</span>
          <select name="status" defaultValue={status} aria-label="Filter comparisons by status">
            <option value="all">All reports</option>
            <option value="analyzed">Analyzed</option>
            <option value="draft">Drafts</option>
          </select>
        </label>
        <button className="button button-outline button-small" type="submit">Apply</button>
        {(query || status !== "all") && <Link className="history-clear-filter" href="/history">Clear filters</Link>}
      </form>
      {totalCount === 0 ? (
        <div className="history-empty-state">{query || status !== "all" ? "No comparisons match those filters. Try another search or status." : "Go to Analyze and run a comparison to add your first report."}</div>
      ) : (
        <div className="history-table-scroll">
          <table className="history-table">
            <thead><tr><th scope="col">ROLE</th><th scope="col">COMPANY</th><th scope="col">DATE</th><th scope="col">STATUS</th><th scope="col">ACTION</th></tr></thead>
            <tbody>{analyses.map((item) => <tr key={item.id}>
              <td><Link className="history-job history-job-link" href={`/reports/${item.id}`}><span className="report-icon"><Icon name="briefcase" size={14} /></span><span>{item.role_title}<small>{item.summary ?? "Saved draft; AI analysis has not been run."}</small></span></Link></td>
              <td>{item.company_name || "Not added"}</td>
              <td>{new Date(item.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</td>
              <td><span className={`report-status ${item.match_score === null ? "partial" : ""}`}>{item.match_score === null ? "Saved draft" : `${item.match_score}% match`}</span></td>
              <td><DeleteReportButton reportId={item.id} roleTitle={item.role_title} /></td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
      {pageCount > 1 && <nav className="history-pagination" aria-label="History pages">
        {page > 1 ? <Link className="button button-outline button-small" href={pageHref(page - 1, query, status)}>Previous</Link> : <span className="button button-outline button-small" aria-disabled="true">Previous</span>}
        <span>Page {page} of {pageCount}</span>
        {page < pageCount ? <Link className="button button-outline button-small" href={pageHref(page + 1, query, status)}>Next</Link> : <span className="button button-outline button-small" aria-disabled="true">Next</span>}
      </nav>}
    </>
  );
}
