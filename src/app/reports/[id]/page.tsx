import { recordFailure } from "@/lib/monitoring";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/icon";
import { PrintReportButton } from "@/components/print-report-button";
import { ResumeRewrite } from "@/components/resume-rewrite";
import { requireUser } from "@/lib/auth/require-user";
import type { EvidencePoint } from "@/lib/ai/analyze-resume";
import { createClient } from "@/lib/supabase/server";
import { getAnalysisUsage } from "@/lib/usage/analysis-quota";

type SavedReport = {
  id: string;
  source_analysis_id: string | null;
  role_title: string;
  company_name: string | null;
  created_at: string;
  match_score: number | null;
  summary: string | null;
  resume_text: string;
  job_description: string;
  strengths: EvidencePoint[] | null;
  skill_gaps: EvidencePoint[] | null;
  recommendations: string[] | null;
};

type LearningGuide = { learn: string; practice: string };

function isEvidencePoint(value: unknown): value is EvidencePoint {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "skill" in value &&
    typeof value.skill === "string" &&
    "evidence" in value &&
    typeof value.evidence === "string"
  );
}

function getLearningGuide(skill: string): LearningGuide {
  const normalized = skill.toLowerCase();

  if (/\b(sql|database|query|postgres|mysql)\b/.test(normalized)) {
    return {
      learn:
        "Practice SELECT, filtering, JOINs, GROUP BY, CTEs, and basic window functions. Focus on the parts named in the job post.",
      practice:
        "Use a public or sample dataset to answer three realistic questions. Save the queries and explain what each result means.",
    };
  }
  if (
    /\b(product analytics|analytics|metrics|funnel|retention|cohort)\b/.test(
      normalized,
    )
  ) {
    return {
      learn:
        "Study event tracking, conversion funnels, retention, cohorts, and how to define a useful metric clearly.",
      practice:
        "Analyze a sample product dataset. Define one metric, find a pattern, and write one recommendation supported by the numbers.",
    };
  }
  if (
    /\b(dashboard|power bi|tableau|looker|visuali[sz]ation)\b/.test(normalized)
  ) {
    return {
      learn:
        "Learn the dashboard tool named in the job post. If none is named, choose one tool and practice clean charts, filters, and KPI definitions.",
      practice:
        "Build a one-page dashboard from sample data with three to five relevant metrics. Add a short note explaining one useful finding.",
    };
  }
  if (
    /\b(a.?b testing|experimentation|experiment|statistical significance)\b/.test(
      normalized,
    )
  ) {
    return {
      learn:
        "Study hypotheses, control and test groups, primary and guardrail metrics, and how to interpret experiment results carefully.",
      practice:
        "Work through a sample A/B test dataset. State the hypothesis, compare the groups, and explain what you can and cannot conclude.",
    };
  }
  if (
    /\b(stakeholder|communication|cross.functional|presentation)\b/.test(
      normalized,
    )
  ) {
    return {
      learn:
        "Practice explaining a technical finding in plain language: the problem, evidence, recommendation, and trade-offs.",
      practice:
        "Create a one-page summary or a short presentation for a non-technical audience, then ask someone to explain the takeaway back to you.",
    };
  }
  if (
    /\b(api|backend|microservice|server|authentication|system design)\b/.test(
      normalized,
    )
  ) {
    return {
      learn:
        "Review the core concepts and tools named in the job post, such as API design, authentication, data modeling, testing, or service boundaries.",
      practice:
        "Build or extend a small API that demonstrates this skill. Include input validation, useful errors, and a few tests where relevant.",
    };
  }
  if (
    /\b(cloud|aws|azure|gcp|devops|docker|deployment|ci\/cd|monitoring)\b/.test(
      normalized,
    )
  ) {
    return {
      learn:
        "Learn the cloud or delivery tool named in the job post, starting with deployment, environment configuration, logs, and basic monitoring.",
      practice:
        "Deploy a small project and document how to configure it, check its health, and diagnose one simulated failure.",
    };
  }

  return {
    learn: `Study the core concepts, common tools, and typical tasks behind ${skill}. Use the job description as your checklist.`,
    practice: `Complete a small work sample that uses ${skill}. Write down the problem, what you did, and the result so you can explain it clearly.`,
  };
}

function getScoreMessage(score: number) {
  if (score >= 75) {
    return {
      title: "Your resume shows strong evidence for this role.",
      detail:
        "A few focused edits may make the most relevant experience easier to spot.",
      tone: "strong",
    };
  }
  if (score >= 50) {
    return {
      title: "Your resume shows some evidence for this role.",
      detail:
        "Make the matching work more specific, then focus on the requirements listed below.",
      tone: "building",
    };
  }
  return {
    title: "Your resume shows limited evidence for this role so far.",
    detail:
      "Start with the first focus area below. This score describes the resume text, not your ability.",
    tone: "focus",
  };
}

function getSkillNames(items: EvidencePoint[]) {
  return [
    ...new Map(
      items.map((item) => [
        item.skill.trim().toLocaleLowerCase(),
        item.skill.trim(),
      ]),
    ).values(),
  ];
}

function getSkillChanges(current: EvidencePoint[], previous: EvidencePoint[]) {
  const currentNames = getSkillNames(current);
  const previousKeys = new Set(
    getSkillNames(previous).map((skill) => skill.toLocaleLowerCase()),
  );
  const currentKeys = new Set(
    currentNames.map((skill) => skill.toLocaleLowerCase()),
  );
  return {
    added: currentNames.filter(
      (skill) => !previousKeys.has(skill.toLocaleLowerCase()),
    ),
    removed: getSkillNames(previous).filter(
      (skill) => !currentKeys.has(skill.toLocaleLowerCase()),
    ),
  };
}

export const metadata = { title: "Resume match report" };

export default async function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    notFound();

  const [user, usage, reportResult] = await Promise.all([
    requireUser(`/reports/${id}`),
    getAnalysisUsage(),
    (async () => {
      const supabase = await createClient();
      return supabase
        .from("resume_analyses")
        .select(
          "id, source_analysis_id, role_title, company_name, created_at, match_score, summary, resume_text, job_description, strengths, skill_gaps, recommendations",
        )
        .eq("id", id)
        .maybeSingle();
    })(),
  ]);
  const { data, error } = reportResult;

  if (error) {
    recordFailure("reports.read");
    return (
      <AppShell active="history" userEmail={user.email} usage={usage}>
        <div className="panel history-empty-state" role="alert">
          This report could not be loaded. Return to History and try again.
        </div>
        <Link className="button button-outline" href="/history">
          Back to history
        </Link>
      </AppShell>
    );
  }

  if (!data) notFound();
  const report = data as unknown as SavedReport;
  const versionClient = await createClient();
  const [sourceResult, childVersionsResult] = await Promise.all([
    report.source_analysis_id
      ? versionClient
          .from("resume_analyses")
          .select(
            "id, role_title, company_name, created_at, match_score, strengths, skill_gaps",
          )
          .eq("id", report.source_analysis_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    versionClient
      .from("resume_analyses")
      .select("id, role_title, company_name, created_at, match_score")
      .eq("source_analysis_id", report.id)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);
  const source = sourceResult?.data;
  const childVersions = childVersionsResult.data ?? [];
  const strengths = Array.isArray(report.strengths)
    ? report.strengths.filter(isEvidencePoint)
    : [];
  const skillGaps = Array.isArray(report.skill_gaps)
    ? report.skill_gaps.filter(isEvidencePoint)
    : [];
  const recommendations = Array.isArray(report.recommendations)
    ? report.recommendations.filter(
        (item): item is string => typeof item === "string",
      )
    : [];
  const score = report.match_score ?? 0;
  const scoreMessage = getScoreMessage(score);

  return (
    <AppShell active="history" userEmail={user.email} usage={usage}>
      <div className="report-page">
        <header className="page-heading report-heading">
          <div>
            <div className="breadcrumb">Workspace / History / Report</div>
            <h1>Your resume match report</h1>
            <p>
              {report.role_title}
              {report.company_name ? ` at ${report.company_name}` : ""} · Saved{" "}
              {new Date(report.created_at).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
                timeZone: "UTC",
              })}
            </p>
          </div>
          <div className="report-actions">
            {report.match_score !== null && <PrintReportButton />}
            <Link className="button button-outline" href="/history">
              Back to history
            </Link>
            <Link
              className="button button-primary"
              href={`/analyze?from=${report.id}`}
            >
              <Icon name="plus" size={15} /> Run again
            </Link>
          </div>
        </header>

        {report.match_score === null ? (
          <section className="panel history-empty-state">
            This saved draft does not have an AI report yet. Start a new
            analysis to compare it with a job description.
          </section>
        ) : (
          <>
            {((report.source_analysis_id && source) ||
              childVersions.length > 0) && (
              <section
                className="report-version-card"
                aria-labelledby="report-version-title"
              >
                <div className="report-version-heading">
                  <span className="report-version-icon">
                    <Icon name="history" size={17} />
                  </span>
                  <div>
                    <p className="report-eyebrow">REPORT VERSION</p>
                    <h2 id="report-version-title">
                      {source
                        ? "Compared with an earlier report"
                        : "Reports based on this comparison"}
                    </h2>
                    {source ? (
                      <p>
                        Based on{" "}
                        <Link href={`/reports/${source.id}`}>
                          {source.role_title}
                          {source.company_name
                            ? ` at ${source.company_name}`
                            : ""}
                        </Link>
                        , saved{" "}
                        {new Date(source.created_at).toLocaleDateString(
                          "en-US",
                          {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            timeZone: "UTC",
                          },
                        )}
                        .
                      </p>
                    ) : (
                      <p>
                        This report is the starting point for the later runs
                        listed below.
                      </p>
                    )}
                  </div>
                </div>
                {source && (
                  <>
                    <div className="report-version-metrics">
                      <div>
                        <span>Report score</span>
                        <strong className="score-value">
                          {source.match_score ?? "—"} <small>→</small>{" "}
                          {report.match_score ?? "—"}
                        </strong>
                      </div>
                      <div>
                        <span>Evidence match score change</span>
                        <strong className="score-value">
                          {source.match_score === null ||
                          report.match_score === null
                            ? "—"
                            : `${report.match_score - source.match_score > 0 ? "+" : ""}${report.match_score - source.match_score} points`}
                        </strong>
                      </div>
                    </div>
                    {(() => {
                      const strengthChanges = getSkillChanges(
                        strengths,
                        Array.isArray(source.strengths)
                          ? source.strengths.filter(isEvidencePoint)
                          : [],
                      );
                      const gapChanges = getSkillChanges(
                        skillGaps,
                        Array.isArray(source.skill_gaps)
                          ? source.skill_gaps.filter(isEvidencePoint)
                          : [],
                      );
                      const renderChange = (
                        label: string,
                        changes: { added: string[]; removed: string[] },
                      ) => (
                        <div className="report-version-change">
                          <h3>{label}</h3>
                          <p>
                            <strong>Now listed:</strong>{" "}
                            {changes.added.length
                              ? changes.added.join(", ")
                              : "No new items"}
                          </p>
                          <p>
                            <strong>No longer listed:</strong>{" "}
                            {changes.removed.length
                              ? changes.removed.join(", ")
                              : "No items removed"}
                          </p>
                        </div>
                      );
                      return (
                        <div className="report-version-changes">
                          {renderChange("Resume evidence", strengthChanges)}
                          {renderChange("Requirements to check", gapChanges)}
                        </div>
                      );
                    })()}
                    <p className="report-version-note">
                      These are differences between AI reports. Wording, scores,
                      and listed skills can vary between runs; they do not prove
                      a change in your abilities.
                    </p>
                  </>
                )}
                {childVersions.length > 0 && (
                  <div className="report-version-list">
                    <h3>Direct re-runs</h3>
                    {childVersions.map((version) => (
                      <Link
                        className="report-version-link"
                        href={`/reports/${version.id}`}
                        key={version.id}
                      >
                        <span>
                          <strong>
                            {version.role_title}
                            {version.company_name
                              ? ` at ${version.company_name}`
                              : ""}
                          </strong>
                          <small>
                            Saved{" "}
                            {new Date(version.created_at).toLocaleDateString(
                              "en-US",
                              {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                                timeZone: "UTC",
                              },
                            )}
                          </small>
                        </span>
                        <span>
                          {version.match_score === null
                            ? "Draft"
                            : `${version.match_score}/100`}
                          <Icon name="arrow-right" size={14} />
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            )}
            <section
              className={`report-overview report-overview-${scoreMessage.tone}`}
              aria-label="Match overview"
            >
              <div className="report-overview-main">
                <span className="report-eyebrow">
                  <Icon name="sparkles" size={14} />
                  Your match, explained
                </span>
                <h2>{scoreMessage.title}</h2>
                <p className="report-summary">
                  {report.summary ||
                    "This report compares the evidence in your resume with the requirements in the job description."}
                </p>
                <p className="report-score-explainer">
                  {scoreMessage.detail} A missing item means it was not clearly
                  shown in the resume, not that you cannot do it.
                </p>
              </div>
              <div className="report-score-block">
                <div
                  className="report-score-ring"
                  aria-label={`Evidence match score ${score} out of 100`}
                >
                  <strong className="score-value">{score}</strong>
                  <span>out of 100</span>
                </div>
                <div>
                  <strong>Evidence match</strong>
                  <span>Resume text compared with this role</span>
                </div>
              </div>
            </section>

            <div className="report-counts" aria-label="Report contents">
              <div>
                <span className="report-count-icon positive">
                  <Icon name="check" size={16} />
                </span>
                <span>
                  <strong>{strengths.length}</strong>
                  <small>strengths found</small>
                </span>
              </div>
              <div>
                <span className="report-count-icon focus">
                  <Icon name="search" size={16} />
                </span>
                <span>
                  <strong>{skillGaps.length}</strong>
                  <small>areas to build or show</small>
                </span>
              </div>
              <div>
                <span className="report-count-icon action">
                  <Icon name="sparkles" size={16} />
                </span>
                <span>
                  <strong>{recommendations.length}</strong>
                  <small>next-step suggestions</small>
                </span>
              </div>
            </div>

            <ResumeRewrite
              key={report.id}
              reportId={report.id}
              remaining={usage.available ? Math.max(0, usage.limit - usage.used) : null}
            />

            <section
              className="report-section"
              aria-labelledby="report-strengths-title"
            >
              <div className="report-section-heading">
                <span className="report-section-number">01</span>
                <div>
                  <p className="report-eyebrow">
                    WHAT YOUR RESUME ALREADY SHOWS
                  </p>
                  <h2 id="report-strengths-title">Your relevant strengths</h2>
                  <p>
                    Keep these examples clear and easy to find near the top of
                    your resume.
                  </p>
                </div>
              </div>
              {strengths.length ? (
                <div className="report-strength-grid">
                  {strengths.map((item, index) => (
                    <article
                      className="report-strength-card"
                      key={`${item.skill}-${index}`}
                    >
                      <span className="report-card-icon">
                        <Icon name="check" size={15} />
                      </span>
                      <div>
                        <h3>{item.skill}</h3>
                        <p>{item.evidence}</p>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="report-empty">
                  The report did not find clear evidence to list here. Check the
                  resume text and try again if it missed relevant work.
                </p>
              )}
            </section>

            <section
              className="report-section"
              aria-labelledby="report-focus-title"
            >
              <div className="report-section-heading">
                <span className="report-section-number focus-number">02</span>
                <div>
                  <p className="report-eyebrow">
                    SKILLS TO LEARN OR MAKE CLEARER
                  </p>
                  <h2 id="report-focus-title">Your improvement plan</h2>
                  <p>
                    Start with Focus 1. These are requirements the resume did
                    not clearly prove, not a verdict on what you know.
                  </p>
                </div>
              </div>
              {skillGaps.length ? (
                <div className="report-focus-list">
                  {skillGaps.map((item, index) => {
                    const guide = getLearningGuide(item.skill);
                    return (
                      <article
                        className="report-focus-card"
                        key={`${item.skill}-${index}`}
                      >
                        <div className="report-focus-topline">
                          <span>FOCUS {index + 1}</span>
                          <span>Skill area</span>
                        </div>
                        <h3>{item.skill}</h3>
                        <div className="report-gap-explanation">
                          <strong>What the report noticed</strong>
                          <p>{item.evidence}</p>
                        </div>
                        <div className="report-learning-steps">
                          <div>
                            <span className="report-step-label">LEARN</span>
                            <p>{guide.learn}</p>
                          </div>
                          <div>
                            <span className="report-step-label">PRACTICE</span>
                            <p>{guide.practice}</p>
                          </div>
                          <div>
                            <span className="report-step-label">SHOW IT</span>
                            <p>
                              After you do the work, add a truthful resume
                              bullet with the task, tool, and result. Never
                              claim a skill you have not practiced.
                            </p>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="report-positive-note">
                  <Icon name="check" size={17} />
                  <p>
                    No major evidence gaps were returned. Strengthen your resume
                    with specific tasks, tools, and measurable results for the
                    skills it already shows.
                  </p>
                </div>
              )}
            </section>

            <section
              className="report-section"
              aria-labelledby="report-actions-title"
            >
              <div className="report-section-heading">
                <span className="report-section-number action-number">03</span>
                <div>
                  <p className="report-eyebrow">SMALL, PRACTICAL NEXT MOVES</p>
                  <h2 id="report-actions-title">What to do next</h2>
                  <p>
                    Use these suggestions to improve the resume and your
                    evidence for the role.
                  </p>
                </div>
              </div>
              {recommendations.length ? (
                <ol className="report-action-list">
                  {recommendations.map((item, index) => (
                    <li key={`${index}-${item}`}>
                      <span>{index + 1}</span>
                      <p>{item}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="report-empty">
                  No extra suggestions were included. Start with the first skill
                  focus above.
                </p>
              )}
            </section>

            <aside className="report-truth-note">
              <Icon name="shield" size={16} />
              <p>
                <strong>Keep it accurate.</strong> Add learning or project work
                to your resume only after you have completed it. This report is
                a writing aid, not a hiring decision or a prediction of getting
                an interview.
              </p>
            </aside>
            <footer className="report-footer">
              <span>
                <Icon name="check" size={14} />
                Saved to your private history
              </span>
              <Link href="/analyze">
                Compare another role <Icon name="arrow-right" size={14} />
              </Link>
            </footer>
          </>
        )}
      </div>
    </AppShell>
  );
}
