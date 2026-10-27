"use client";

import { useActionState, useEffect, useState } from "react";
import { analyzeResumeAction, type AnalyzeResumeState } from "@/app/analyze/actions";
import { Icon } from "@/components/icon";
import { sampleJob, sampleResume } from "@/lib/demo-data";

const initialAnalysisState: AnalyzeResumeState = {
  status: "idle",
  message: "",
  analysis: null,
  saved: false,
  resultFor: null,
};

export function AnalysisForm() {
  const [roleTitle, setRoleTitle] = useState("Product Analyst");
  const [companyName, setCompanyName] = useState("");
  const [resume, setResume] = useState(sampleResume);
  const [job, setJob] = useState(sampleJob);
  const [hasEditedAfterResult, setHasEditedAfterResult] = useState(false);
  const [state, formAction, pending] = useActionState(analyzeResumeAction, initialAnalysisState);

  useEffect(() => {
    if (state.analysis) setHasEditedAfterResult(false);
  }, [state.analysis]);

  function editInput(setter: (value: string) => void, value: string) {
    setter(value);
    if (state.analysis) setHasEditedAfterResult(true);
  }

  function resetSample() {
    setRoleTitle("Product Analyst");
    setCompanyName("");
    setResume(sampleResume);
    setJob(sampleJob);
    if (state.analysis) setHasEditedAfterResult(true);
  }

  const analysis = state.analysis;
  const hasActionError = state.status === "error";

  return <>
    <div className="analysis-form-grid">
      <form className="panel form-panel" action={formAction}>
        <div className="form-field">
          <div className="field-heading"><label htmlFor="role-title">Target role</label><span>Required</span></div>
          <input id="role-title" name="roleTitle" type="text" value={roleTitle} onChange={(event) => editInput(setRoleTitle, event.target.value)} maxLength={120} required />
        </div>
        <div className="form-field">
          <div className="field-heading"><label htmlFor="company-name">Company</label><span>Optional</span></div>
          <input id="company-name" name="companyName" type="text" value={companyName} onChange={(event) => editInput(setCompanyName, event.target.value)} maxLength={160} />
        </div>
        <div className="form-field">
          <div className="field-heading"><label htmlFor="resume-text">Resume text</label><span>{resume.length.toLocaleString()} characters</span></div>
          <textarea id="resume-text" name="resumeText" value={resume} onChange={(event) => editInput(setResume, event.target.value)} minLength={40} maxLength={12000} required aria-describedby="resume-hint" />
          <div className="field-hint" id="resume-hint"><span>Paste resume text. A text-only resume is enough for this step.</span><span>Max 12,000</span></div>
        </div>
        <div className="form-field">
          <div className="field-heading"><label htmlFor="job-text">Job description</label><span>{job.length.toLocaleString()} characters</span></div>
          <textarea id="job-text" name="jobDescription" value={job} onChange={(event) => editInput(setJob, event.target.value)} minLength={40} maxLength={12000} required aria-describedby="job-hint" />
          <div className="field-hint" id="job-hint"><span>Paste the specific role you are considering.</span><span>Max 12,000</span></div>
        </div>
        {hasActionError && !analysis && <p className="form-error" role="alert">{state.message}</p>}
        <div className="form-actions"><p>Clicking Analyze sends both texts to Gemini and saves the report and inputs in your private history.</p><button className="button button-primary" type="submit" disabled={pending}>{pending ? "Analyzing your resume…" : "Analyze and save report"}<Icon name="arrow-right" size={15} /></button></div>
      </form>
      <aside className="panel how-panel">
        <h2>How this step works</h2>
        <ol className="how-list">
          <li><span>1</span>Paste a resume and the job description.</li>
          <li><span>2</span>The server sends the text to Gemini. Your API key stays on the server.</li>
          <li><span>3</span>The report and the text you submitted are saved to your Supabase history.</li>
        </ol>
        <div className="privacy-note" style={{ marginTop: 17 }}><Icon name="shield" size={15} />Your text is sent to Google Gemini and saved in Supabase. Google may use content submitted through the free Gemini tier to improve its products. Use sample text instead of real personal information. This app does not yet enforce an account usage limit.</div>
        <p className="quota-note">This version does not yet limit how many analyses an account can run. Keep it local until the usage-limit step is added.</p>
        <button type="button" className="text-link" onClick={resetSample} style={{ marginTop: 15, background: "none", border: 0, padding: 0, cursor: "pointer" }}>Restore sample text</button>
      </aside>
    </div>
    {state.message && analysis && <p className={`save-feedback ${hasActionError ? "error" : "success"}`} role={hasActionError ? "alert" : "status"}>{state.message}</p>}
    {analysis && <section className="result-section" aria-live="polite">
      <div className="panel-header"><h2>AI comparison</h2><span className="sample-chip">{state.saved ? "SAVED TO HISTORY" : "NOT SAVED"}</span></div>
      {hasEditedAfterResult && <p className="result-stale-note">You have edited the form since this report was created. Run the analysis again to compare the new text.</p>}
      <div className="result-card">
        <div className="result-summary">
          <span className="result-summary-icon"><Icon name="sparkles" size={17} /></span>
          <div><h3>{state.resultFor?.roleTitle ?? "Resume comparison"}{state.resultFor?.companyName ? ` · ${state.resultFor.companyName}` : ""}</h3><p>{analysis.summary}</p></div>
          <div className="analysis-score" aria-label={`Evidence match score ${analysis.match_score} out of 100`}><strong>{analysis.match_score}</strong><span>Evidence match</span></div>
        </div>
        <div className="result-columns">
          <div><h4><Icon name="check" size={14} />Evidence in your resume</h4>{analysis.strengths.length ? analysis.strengths.map((item, index) => <div className="result-item" key={`${item.skill}-${index}`}><strong>{item.skill}</strong><p>{item.evidence}</p></div>) : <p className="result-empty">No clear matching evidence was found.</p>}</div>
          <div><h4><Icon name="search" size={14} />Requirements to check</h4>{analysis.skill_gaps.length ? analysis.skill_gaps.map((item, index) => <div className="result-item" key={`${item.skill}-${index}`}><strong>{item.skill}</strong><p>{item.evidence}</p></div>) : <p className="result-empty">The resume appears to address the listed requirements.</p>}</div>
        </div>
        <div className="result-suggestion"><Icon name="sparkles" size={14} /><div><strong>Possible next steps</strong><ul>{analysis.recommendations.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul></div></div>
        <p className="result-disclaimer">This score reflects evidence written in the resume. It is not a prediction of an interview or job offer. Check every suggestion and keep your application truthful.</p>
      </div>
    </section>}
  </>;
}
