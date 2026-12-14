"use client";

import { useActionState, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { FileScan } from "lucide-react";
import { useRouter } from "next/navigation";
import { analyzeResumeAction, type AnalyzeResumeState } from "@/app/analyze/actions";
import { Icon } from "@/components/icon";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { sampleJob, sampleResume } from "@/lib/demo-data";

const initialAnalysisState: AnalyzeResumeState = {
  status: "idle",
  message: "",
  analysis: null,
  saved: false,
  resultFor: null,
};

export type ReusableAnalysis = {
  sourceId: string;
  roleTitle: string;
  companyName: string | null;
  resumeText: string;
  jobDescription: string;
};

export function AnalysisForm({ monthlyLimit, initialData }: { monthlyLimit: number; initialData?: ReusableAnalysis | null }) {
  const router = useRouter();
  const [roleTitle, setRoleTitle] = useState(initialData?.roleTitle ?? "Product Analyst");
  const [companyName, setCompanyName] = useState(initialData?.companyName ?? "");
  const [resume, setResume] = useState(initialData?.resumeText ?? sampleResume);
  const [job, setJob] = useState(initialData?.jobDescription ?? sampleJob);
  const [editedResult, setEditedResult] = useState<AnalyzeResumeState["analysis"]>(null);
  const [uploadPending, setUploadPending] = useState(false);
  const [scan, setScan] = useState<File | null>(null);
  const resumeEditor = useRef<HTMLTextAreaElement>(null);
  const [dropActive, setDropActive] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [state, formAction, pending] = useActionState(analyzeResumeAction, initialAnalysisState);

  const hasEditedAfterResult = Boolean(state.analysis && editedResult === state.analysis);

  function editInput(setter: (value: string) => void, value: string) {
    setter(value);
    if (state.analysis) setEditedResult(state.analysis);
  }

  function resetSample() {
    setRoleTitle("Product Analyst");
    setCompanyName("");
    setResume(sampleResume);
    setJob(sampleJob);
    setUploadFeedback(null);
    if (state.analysis) setEditedResult(state.analysis);
  }

  async function uploadResumeFile(file: File, allowOcr = false) {
    if (uploadPending || pending) return;

    setScan(null);
    setUploadPending(true);
    setUploadFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (allowOcr) formData.append("allowOcr", "true");
      const response = await fetch("/api/resume/parse", { method: "POST", body: formData });
      const result: unknown = await response.json();
      if (!allowOcr && response.ok && typeof result === "object" && result !== null &&
          "needsOcr" in result && result.needsOcr === true) {
        setScan(file);
        return;
      }
      if (!response.ok || typeof result !== "object" || result === null || !("text" in result) || typeof result.text !== "string") {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error
          : "We could not read this file. Try again or paste the resume text instead.";
        throw new Error(message);
      }

      setResume(result.text);
      if (state.analysis) setEditedResult(state.analysis);
      const usedOcr = "usedOcr" in result && result.usedOcr === true;
      setUploadFeedback({
        type: "success",
        message: usedOcr
          ? `Loaded ${file.name} with Gemini OCR. Review the text before using another request for analysis.`
          : `Loaded ${file.name}. Review the extracted text before analyzing.`,
      });
    } catch (error) {
      setUploadFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "We could not read this file. Try again or paste the resume text instead.",
      });
    } finally {
      setUploadPending(false);
      // A failed transcription can still consume a request.
      if (allowOcr) router.refresh();
    }
  }

  function uploadResume(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void uploadResumeFile(file);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!uploadPending && !pending) setDropActive(true);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDropActive(false);
    const file = event.dataTransfer.files[0];
    if (file && !uploadPending && !pending) void uploadResumeFile(file);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropActive(false);
  }

  const analysis = state.analysis;
  const hasActionError = state.status === "error";

  return <>
    <div className="analysis-form-grid">
      <form className="panel form-panel" action={formAction}>
        {initialData && <input type="hidden" name="sourceAnalysisId" value={initialData.sourceId} />}
        {initialData && <p className="saved-analysis-notice" role="status">Loaded the saved comparison for <strong>{initialData.roleTitle}</strong>. Review the resume and job description before running it again.</p>}
        <div className="analysis-inputs">
          <div className="form-field">
            <div className="field-heading"><label htmlFor="role-title">Target role</label><span>Required</span></div>
            <input id="role-title" name="roleTitle" type="text" value={roleTitle} onChange={(event) => editInput(setRoleTitle, event.target.value)} maxLength={120} required />
          </div>
          <div className="form-field">
            <div className="field-heading"><label htmlFor="company-name">Company</label><span>Optional</span></div>
            <input id="company-name" name="companyName" type="text" value={companyName} onChange={(event) => editInput(setCompanyName, event.target.value)} maxLength={160} />
          </div>
          <div className="form-field">
            <div className="field-heading"><label htmlFor="resume-text">Resume</label><span>{resume.length.toLocaleString()} / 12,000</span></div>
            <textarea ref={resumeEditor} id="resume-text" name="resumeText" value={resume} readOnly={uploadPending} onChange={(event) => editInput(setResume, event.target.value)} minLength={40} maxLength={12000} required aria-describedby="resume-hint" />
            <div className="field-hint" id="resume-hint"><span>Use sample data. Leave out names, contact details and confidential information.</span></div>
            <div className={`resume-upload${dropActive ? " is-drop-active" : ""}`} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
              <label className={`button button-outline resume-upload-button${uploadPending || pending ? " disabled" : ""}`} htmlFor="resume-file" aria-disabled={uploadPending || pending}>
                {uploadPending ? "Reading resume…" : "Upload a file"}
              </label>
              <input
                className="resume-file-input"
                id="resume-file"
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                onChange={uploadResume}
                disabled={uploadPending || pending}
                aria-describedby="resume-upload-hint"
              />
              <span id="resume-upload-hint">Drop a PDF, DOCX or TXT here. Up to 4 MB and 10 PDF pages. We’ll ask before sending a scan to Gemini.</span>
            </div>
            {uploadFeedback && <p className={`upload-feedback ${uploadFeedback.type}`} role={uploadFeedback.type === "error" ? "alert" : "status"}>{uploadFeedback.message}</p>}
          </div>
          <div className="form-field">
            <div className="field-heading"><label htmlFor="job-text">Job description</label><span>{job.length.toLocaleString()} / 12,000</span></div>
            <textarea id="job-text" name="jobDescription" value={job} onChange={(event) => editInput(setJob, event.target.value)} minLength={40} maxLength={12000} required aria-describedby="job-hint" />
            <div className="field-hint" id="job-hint"><span>Paste the specific role you are considering.</span></div>
          </div>
        </div>
        {hasActionError && !analysis && <p className="form-error" role="alert">{state.message}</p>}
        <p className="analysis-pending" role="status">{pending ? "Comparing the resume with the job description..." : ""}</p>
        <div className="form-actions"><p><strong>Uses 1 monthly request.</strong> Your submitted text is sent to Gemini and saved with the report in private history.</p><button className="button button-primary" type="submit" disabled={pending || uploadPending}>{pending || uploadPending ? <span className="analysis-spinner" aria-hidden="true" /> : <Icon name="arrow-right" size={15} />}{pending ? "Analyzing your resume…" : uploadPending ? "Reading resume…" : "Analyze and save report"}</button></div>
      </form>
      <Dialog open={scan !== null} onOpenChange={open => { if (!open) setScan(null); }}>
        <DialogContent onCloseAutoFocus={event => {
          event.preventDefault();
          resumeEditor.current?.focus();
        }}>
          <DialogHeader>
            <DialogTitle>Send this PDF to Gemini?</DialogTitle>
          </DialogHeader>
          <div className="ocr-file">
            <FileScan size={22} aria-hidden="true" />
            <span>{scan?.name}</span>
          </div>
          <DialogDescription>
            We couldn’t extract enough text. To read the scan, Google Gemini needs the entire PDF,
            including images and personal details. Only continue with sample data.
          </DialogDescription>
          <p>
            OCR uses <strong>1 monthly request</strong> once it starts, even if it fails.
            Analysis uses another. You can cancel and paste text instead.
          </p>
          <div className="dialog-actions">
            <DialogClose asChild>
              <button type="button" className="button button-outline">Cancel</button>
            </DialogClose>
            <button type="button" className="button button-primary" disabled={!scan || uploadPending}
              onClick={() => { if (scan) void uploadResumeFile(scan, true); }}>
              Send PDF to Gemini
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <aside className="panel how-panel">
        <h2>How this step works</h2>
        <ol className="how-list">
          <li><span>1</span>Upload a resume or paste its text, then add the job description.</li>
          <li><span>2</span>Review the extracted text. If the PDF needs OCR, you choose whether to send the file to Gemini.</li>
          <li><span>3</span>The report and submitted text are saved to your Supabase history. Uploaded files are not stored.</li>
        </ol>
        <div className="privacy-note" style={{ marginTop: 17 }}><Icon name="shield" size={15} /><span>Use fictional examples. Google may use inputs to improve its products under the unpaid Gemini terms. You can delete saved reports in History or export them from Settings.</span></div>
        <p className="quota-note">Your account gets {monthlyLimit} Gemini requests per UTC month. A request uses one slot when it starts, even if Gemini returns an error.</p>
        <button type="button" className="text-link" onClick={resetSample} disabled={uploadPending || pending} style={{ marginTop: 15, background: "none", border: 0, padding: 0, cursor: "pointer" }}>Restore sample text</button>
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
          <div className="analysis-score" aria-label={`Evidence match score ${analysis.match_score} out of 100`}><strong className="score-value">{analysis.match_score}</strong><span>Evidence match</span></div>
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
