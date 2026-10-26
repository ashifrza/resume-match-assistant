import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/icon";
import { sampleHistory } from "@/lib/demo-data";
import { requireUser } from "@/lib/auth/require-user";

export default async function HistoryPage() {
  const user = await requireUser("/history");
  return (
    <AppShell active="history" userEmail={user.email}>
      <header className="page-heading">
        <div><div className="breadcrumb">Workspace / History</div><h1>Your comparison history.</h1><p>Review sample entries to see how past analyses could be organized.</p></div>
      </header>
      <section className="panel">
        <div className="history-toolbar"><span>3 sample comparisons</span><span className="sample-chip">FICTIONAL EXAMPLES</span></div>
        <div style={{ overflowX: "auto" }}>
          <table className="history-table">
            <thead><tr><th scope="col">ROLE</th><th scope="col">COMPANY</th><th scope="col">DATE</th><th scope="col">STATUS</th></tr></thead>
            <tbody>{sampleHistory.map((item) => <tr key={`${item.role}-${item.company}`}>
              <td><span className="history-job"><span className="report-icon"><Icon name="briefcase" size={14} /></span><span>{item.role}<small>Resume comparison</small></span></span></td>
              <td>{item.company}</td><td>{item.date}</td><td><span className={`report-status ${item.status === "partial" ? "partial" : ""}`}>{item.match}</span></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="history-footer-note">These rows are sample content. Save, search, and delete actions will be added after the prototype stage.</div>
      </section>
      <div className="privacy-note" style={{ marginTop: 16 }}><Icon name="clock" size={15} />In a later step, this page will show the signed-in user’s saved reports from the database.</div>
    </AppShell>
  );
}
