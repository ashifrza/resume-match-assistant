"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { sampleJob, sampleResume, sampleResult } from "@/lib/demo-data";

export function AnalysisForm() {
  const [resume, setResume] = useState(sampleResume);
  const [job, setJob] = useState(sampleJob);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showResult, setShowResult] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (resume.trim().length < 40 || job.trim().length < 40) {
      setError("Add at least a few lines to both boxes before previewing the result.");
      setShowResult(false);
      return;
    }
    setError("");
    setLoading(true);
    setShowResult(false);
    window.setTimeout(() => {
      setLoading(false);
      setShowResult(true);
    }, 650);
  }

  function resetSample() {
    setResume(sampleResume);
    setJob(sampleJob);
    setError("");
    setShowResult(false);
  }

  return <>
    <div className="analysis-form-grid">
      <form className="panel form-panel" onSubmit={handleSubmit}>
        <div className="form-field">
          <div className="field-heading"><label htmlFor="resume-text">Resume text</label><span>{resume.length.toLocaleString()} characters</span></div>
          <textarea id="resume-text" value={resume} onChange={(event) => setResume(event.target.value)} maxLength={12000} required aria-describedby="resume-hint" />
          <div className="field-hint" id="resume-hint"><span>Paste resume text for this local prototype.</span><span>Max 12,000</span></div>
        </div>
        <div className="form-field">
          <div className="field-heading"><label htmlFor="job-text">Job description</label><span>{job.length.toLocaleString()} characters</span></div>
          <textarea id="job-text" value={job} onChange={(event) => setJob(event.target.value)} maxLength={12000} required aria-describedby="job-hint" />
          <div className="field-hint" id="job-hint"><span>Paste the specific role you are considering.</span><span>Max 12,000</span></div>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions"><p>Demo only: the button shows a fixed example report.</p><button className="button button-primary" type="submit" disabled={loading}>{loading ? "Preparing preview…" : "Preview sample feedback"}<Icon name="arrow-right" size={15} /></button></div>
      </form>
      <aside className="panel how-panel">
        <h2>What this prototype does</h2>
        <ol className="how-list">
          <li><span>1</span>Keep the sample or paste text to explore the form.</li>
          <li><span>2</span>Preview a fixed report with example matches and gaps.</li>
          <li><span>3</span>Use each suggestion as a question to verify yourself.</li>
        </ol>
        <div className="privacy-note" style={{ marginTop: 17 }}><Icon name="shield" size={15} />Nothing is uploaded or sent to an AI service in this prototype. Avoid pasting private information into demo software.</div>
        <button type="button" className="text-link" onClick={resetSample} style={{ marginTop: 15, background: "none", border: 0, padding: 0, cursor: "pointer" }}>Restore sample text</button>
      </aside>
    </div>
    {showResult && <section className="result-section" aria-live="polite">
      <div className="panel-header"><h2>Example feedback</h2><span className="sample-chip">FIXED SAMPLE RESULT</span></div>
      <div className="result-card">
        <div className="result-summary"><span className="result-summary-icon"><Icon name="sparkles" size={17} /></span><div><h3>{sampleResult.title}</h3><p>{sampleResult.summary}</p></div></div>
        <div className="result-columns">
          <div><h4><Icon name="check" size={14} />Evidence found in example</h4>{sampleResult.matches.map((item) => <div className="result-item" key={item.title}><strong>{item.title}</strong><p>{item.evidence}</p></div>)}</div>
          <div><h4><Icon name="search" size={14} />Items to check in example</h4>{sampleResult.gaps.map((item) => <div className="result-item" key={item.title}><strong>{item.title}</strong><p>{item.evidence}</p></div>)}</div>
        </div>
        <div className="result-suggestion"><Icon name="sparkles" size={14} /><span><strong>Possible next step:</strong> {sampleResult.suggestion}</span></div>
      </div>
    </section>}
  </>;
}
