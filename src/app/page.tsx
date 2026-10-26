import Link from "next/link";
import { Brand } from "@/components/brand";
import { Icon } from "@/components/icon";

const steps = [
  {
    number: "01",
    title: "Add your resume",
    copy: "Start with the experience and skills you already have on paper.",
  },
  {
    number: "02",
    title: "Choose a role",
    copy: "Paste a job description so the feedback has a real target.",
  },
  {
    number: "03",
    title: "Review the evidence",
    copy: "See what matches, what is not mentioned, and what you could clarify.",
  },
];

export default function Home() {
  return (
    <main className="landing-page">
      <header className="landing-nav page-container">
        <Brand />
        <nav className="landing-links" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <Link className="button button-small button-dark" href="/login">
            Sign in <Icon name="arrow-up-right" size={15} />
          </Link>
        </nav>
      </header>

      <section className="hero page-container">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> A clearer way to tailor your resume</div>
          <h1>Know what your resume <em>shows.</em></h1>
          <p className="hero-description">
            Compare your experience with a role you want. Get practical feedback grounded in the words already on your resume.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary" href="/signup">
              Create an account <Icon name="arrow-right" size={17} />
            </Link>
            <a className="text-link" href="#how-it-works">See how it works</a>
          </div>
          <div className="trust-note">
            <span className="trust-check"><Icon name="check" size={13} /></span>
            Suggestions stay yours to review and edit
          </div>
        </div>

        <div className="hero-visual" aria-label="Example resume feedback preview">
          <div className="visual-glow" />
          <div className="preview-window">
            <div className="preview-topbar">
              <div className="window-dots"><i /><i /><i /></div>
              <span>ROLE COMPARISON</span>
              <span className="preview-demo-label">SAMPLE</span>
            </div>
            <div className="preview-content">
              <div className="preview-role">
                <div className="company-mark">N</div>
                <div>
                  <strong>Product Analyst</strong>
                  <span>Northstar · Full time</span>
                </div>
                <span className="match-pill">Good match</span>
              </div>
              <div className="preview-divider" />
              <div className="preview-section-title">
                <span className="preview-icon"><Icon name="sparkles" size={15} /></span>
                What your resume already shows
              </div>
              <div className="evidence-row">
                <span className="evidence-check"><Icon name="check" size={12} /></span>
                <div><strong>SQL analysis</strong><span>Supported by your sales reporting project</span></div>
                <span className="evidence-tag">FOUND</span>
              </div>
              <div className="evidence-row evidence-row-muted">
                <span className="evidence-question">?</span>
                <div><strong>Dashboard ownership</strong><span>Not mentioned in the resume text</span></div>
                <span className="evidence-tag tag-muted">CHECK</span>
              </div>
              <div className="preview-suggestion">
                <span className="suggestion-spark"><Icon name="sparkles" size={14} /></span>
                <p><strong>A useful next step</strong><br />If you built dashboards, add what you tracked and who used them.</p>
                <Icon name="arrow-up-right" size={15} />
              </div>
              <div className="preview-footnote"><Icon name="shield" size={13} /> Example feedback · Review every suggestion yourself</div>
            </div>
          </div>
          <div className="floating-note">
            <span className="floating-note-icon"><Icon name="file" size={16} /></span>
            <span><strong>Evidence first</strong><small>No made-up experience</small></span>
          </div>
        </div>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="page-container">
          <div className="section-heading">
            <span className="section-kicker">A simple process</span>
            <h2>Useful feedback, in three steps.</h2>
          </div>
          <div className="steps-grid">
            {steps.map((step) => (
              <article className="step-card" key={step.number}>
                <span className="step-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </article>
            ))}
          </div>
          <div className="demo-callout">
            <div>
              <span className="section-kicker">Try the sample flow</span>
              <h3>Create an account to open your workspace.</h3>
            </div>
            <Link className="button button-light" href="/signup">
              Get started <Icon name="arrow-right" size={16} />
            </Link>
          </div>
        </div>
      </section>

      <footer className="landing-footer page-container">
        <Brand />
        <p>Resume Match Assistant · Demo prototype</p>
      </footer>
    </main>
  );
}
