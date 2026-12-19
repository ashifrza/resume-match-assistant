import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleHelp,
  FileText,
  LockKeyhole,
  MessageSquareText,
  SearchCheck,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { LandingNavigation } from "@/components/landing-navigation";
import { LandingMotion } from "@/components/landing-motion";

const steps = [
  {
    number: "01",
    title: "Bring both sides",
    example: "The role asks for dashboards. Your resume mentions a weekly sales report.",
    text: "Paste your resume and the job post. Upload a PDF, DOCX, or text file if that is easier.",
    Icon: Upload,
  },
  {
    number: "02",
    title: "Compare the evidence",
    example: "SQL reporting is supported. Dashboard ownership is still unclear.",
    text: "Matchwise checks the role against what your resume actually says, not what it guesses you might know.",
    Icon: SearchCheck,
  },
  {
    number: "03",
    title: "Choose what to improve",
    example: "Did you build the dashboard? If so, name the tool and who used it.",
    text: "Review the strengths, gaps, and questions worth answering before you tailor your application.",
    Icon: MessageSquareText,
  },
];

const faqs = [
  {
    question: "Does a match score predict an interview or offer?",
    answer: "No. It summarizes how much of the job post is supported by the resume text you provided. Hiring decisions depend on far more than this comparison.",
  },
  {
    question: "Will Matchwise add skills that are missing from my resume?",
    answer: "It should not. Missing or unclear requirements are called out as questions to check. Only add a skill or result if it is true for you.",
  },
  {
    question: "What happens to my resume and job description?",
    answer: "Matchwise reads uploads on the server without saving the file. If a scan needs text extraction, we ask before sending the entire PDF to Gemini. When you analyze, Gemini receives the text and Matchwise saves it with your report in private history.",
  },
  {
    question: "Can I try it without paying?",
    answer: "Yes. The Free plan includes five analyses per account each UTC month. Pro checkout runs in test mode. No money changes hands.",
  },
];

function SampleReport() {
  return (
    <div className="sample-report-wrap" id="sample-report">
      <article className="sample-report glass-surface" aria-label="Sample resume comparison report">
        <div className="sample-report-header">
          <div className="sample-product-brand"><span className="sample-brand-mark">M</span><span>Matchwise <small>ROLE COMPARISON</small></span></div>
          <span className="sample-label">SAMPLE DATA</span>
        </div>
        <div className="sample-report-body">
          <div className="sample-role-line">
            <div>
              <span className="sample-overline">PRODUCT ANALYST · NORTHSTAR MARKET</span>
              <h2>Evidence match</h2>
            </div>
            <div className="sample-score" role="img" aria-label="Sample evidence match score, 72 out of 100">
              <span data-score-value="72" aria-hidden="true">72</span><small>/ 100</small>
            </div>
          </div>
          <p className="sample-summary">The resume supports the role’s SQL and reporting needs. Dashboard ownership and experimentation need a closer look.</p>
          <div className="sample-evidence-grid">
            <section className="sample-evidence sample-evidence-positive">
              <div className="sample-evidence-heading"><span className="sample-evidence-icon"><Check size={15} /></span><h3>Already supported</h3><span>02</span></div>
              <p><strong>SQL analysis</strong><span>Combined customer and sales data with SQL.</span></p>
              <p><strong>Reporting</strong><span>Built a recurring report for the sales team.</span></p>
            </section>
            <section className="sample-evidence sample-evidence-question">
              <div className="sample-evidence-heading"><span className="sample-evidence-icon"><CircleHelp size={15} /></span><h3>Worth checking</h3><span>02</span></div>
              <p><strong>Dashboard ownership</strong><span>Reports are mentioned; dashboards are not.</span></p>
              <p><strong>Experimentation</strong><span>No experiment work appears in this resume.</span></p>
            </section>
          </div>
          <div className="sample-report-foot"><ShieldCheck size={15} /><span>Example feedback only. Add experience only if it is yours.</span><ArrowUpRight size={15} /></div>
        </div>
      </article>
      <div className="sample-version glass-surface" aria-label="Sample version comparison">
        <div className="sample-version-icon"><ArrowDownRight size={16} /></div>
        <div><small>AFTER A NEW DRAFT</small><strong>64 <span>→</span> 72 <em>+8</em></strong></div>
        <span className="sample-version-label">SAMPLE</span>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <main className="landing-page">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <LandingMotion />
      <LandingNavigation>
        <Brand />
        <nav className="landing-nav-links" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#plans">Plans</a>
          <ThemeToggle />
          <Link className="landing-signin" href="/login">Sign in <ArrowUpRight size={15} /></Link>
        </nav>
      </LandingNavigation>

      <section className="landing-hero page-container" id="main-content" tabIndex={-1}>
        <div className="landing-hero-copy">
          <p className="landing-kicker"><span />RESUME FEEDBACK WITH RECEIPTS</p>
          <h1>See how your resume <em>fits the role.</em></h1>
          <p className="landing-hero-description">Paste the job post. Add your resume. See what the evidence supports, what is missing, and what to check before you apply.</p>
          <div className="landing-hero-actions">
            <Link className="button button-primary landing-primary-cta" href="/analyze">Analyze my resume <ArrowRight size={17} /></Link>
            <a className="landing-secondary-cta" href="#sample-report">See a sample report</a>
          </div>
          <div className="landing-proofline"><span><Check size={14} /></span>Suggestions stay yours to review. No invented experience.</div>
        </div>
        <SampleReport />
      </section>

      <section className="workflow-section" id="how-it-works">
        <div className="workflow-track">
          <div className="page-container workflow-layout">
            <div className="workflow-intro">
              <p className="landing-kicker">THREE STEPS, ONE CLEARER DRAFT</p>
              <h2>From job post to useful next step.</h2>
              <p>Matchwise compares the words on both sides, then gives you a report you can question and use.</p>
              <div className="workflow-example">
                <strong>From the sample report</strong>
                <div>
                  {steps.map(({ number, example }) => <p key={number}>{example}</p>)}
                </div>
              </div>
              <Link href="/analyze" className="section-text-link">Start a comparison <ArrowRight size={15} /></Link>
            </div>
            <ol className="workflow-steps">
              {steps.map(({ number, title, text, Icon }) => (
                <li className="workflow-step" key={number}>
                  <span className="workflow-step-number">{number}</span>
                  <span className="workflow-step-icon"><Icon size={19} strokeWidth={1.7} /></span>
                  <div><h3>{title}</h3><p>{text}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="report-detail-section page-container" aria-labelledby="report-detail-title">
        <div className="report-detail-heading">
          <p className="landing-kicker">A REPORT YOU CAN ACTUALLY USE</p>
          <h2 id="report-detail-title">Clear evidence. A fair comparison.</h2>
        </div>
        <div className="report-detail-layout">
          <div className="report-detail-aside">
            <p className="report-detail-lede">A single score is only a starting point. The report shows which resume lines support a requirement and which ones do not say enough yet.</p>
            <div className="version-explainer">
              <span className="version-explainer-icon"><FileText size={18} /></span>
              <div><h3>Compare saved drafts</h3><p>Run the same role again after editing. Review what changed between reports before deciding whether the new wording is clearer.</p></div>
            </div>
            <p className="report-detail-caveat">Scores and extracted skills can vary between AI runs. A score change is not proof that your abilities changed.</p>
          </div>
          <div className="report-example-panel">
            <div className="report-example-top"><span>REPORT SECTIONS</span><span>PRIVATE HISTORY</span></div>
            <div className="report-example-row"><span className="example-row-index">01</span><span className="example-row-copy"><strong>Resume evidence</strong><small>Skills and experience supported by your text</small></span><span className="example-row-mark positive-mark"><Check size={15} /></span></div>
            <div className="report-example-row"><span className="example-row-index">02</span><span className="example-row-copy"><strong>Requirements to check</strong><small>Job needs that are missing or unclear</small></span><span className="example-row-mark question-mark"><CircleHelp size={15} /></span></div>
            <div className="report-example-row"><span className="example-row-index">03</span><span className="example-row-copy"><strong>Next steps</strong><small>Specific questions to help improve a truthful draft</small></span><span className="example-row-mark next-mark"><ArrowRight size={15} /></span></div>
            <div className="report-example-bottom"><LockKeyhole size={14} />Saved to your account history</div>
          </div>
        </div>
      </section>

      <section className="honesty-section">
        <div className="page-container honesty-inner">
          <div className="honesty-mark"><ShieldCheck size={24} strokeWidth={1.6} /></div>
          <div><p className="landing-kicker">HONEST FEEDBACK, BY DESIGN</p><h2>Missing is a useful answer.</h2></div>
          <p className="honesty-copy">If the job asks for something your resume does not mention, Matchwise flags the gap. It will not turn a guess into your experience. You decide what is accurate enough to add.</p>
          <Link href="/analyze" className="honesty-link">Check a role <ArrowRight size={15} /></Link>
        </div>
      </section>

      <section className="pricing-section page-container" id="plans">
        <div className="pricing-intro">
          <p className="landing-kicker">PLANS THAT STAY PLAIN</p>
          <h2>Start with five. Upgrade when you need more.</h2>
          <p>Both limits reset each UTC month. Pro checkout is currently in test mode.</p>
        </div>
        <div className="pricing-grid">
          <article className="pricing-card pricing-free">
            <div className="pricing-card-top"><span>FREE</span><span className="pricing-availability">Included</span></div>
            <div className="pricing-price">₹0 <small>/ month</small></div>
            <p className="pricing-description">A good place to compare a few roles.</p>
            <ul><li><Check size={15} />5 Gemini analyses per UTC month</li><li><Check size={15} />Resume upload and saved reports</li><li><Check size={15} />Private account history</li></ul>
            <Link className="pricing-link pricing-link-quiet" href="/signup">Create an account <ArrowRight size={15} /></Link>
          </article>
          <article className="pricing-card pricing-pro">
            <div className="pricing-card-top"><span>PRO · TEST MODE</span><span className="pricing-availability">No real charge</span></div>
            <div className="pricing-price">₹499 <small>/ month</small></div>
            <p className="pricing-description">For an active Pro test subscription.</p>
            <ul><li><Check size={15} />50 Gemini analyses per UTC month</li><li><Check size={15} />Subscription status from signed webhooks</li><li><Check size={15} />Test checkout; no real payment</li></ul>
            <Link className="pricing-link" href="/billing">View plan details <ArrowRight size={15} /></Link>
          </article>
        </div>
      </section>

      <section className="faq-section">
        <div className="page-container faq-layout">
          <div className="faq-intro"><p className="landing-kicker">BEFORE YOU START</p><h2>Questions worth asking.</h2><p>Use the report as a second set of eyes, not the final word on your experience.</p></div>
          <div className="faq-list">
            {faqs.map((faq) => <details className="faq-item" key={faq.question}><summary>{faq.question}<span aria-hidden="true">+</span></summary><p>{faq.answer}</p></details>)}
          </div>
        </div>
      </section>

      <section className="privacy-section page-container" aria-label="Privacy note">
        <div className="privacy-icon"><LockKeyhole size={18} /></div>
        <div><p className="landing-kicker">YOUR TEXT, YOUR ACCOUNT</p><p>Use sample data without personal or confidential details. Gemini receives your text for analysis. You can export saved reports in Settings and delete them in History.</p></div>
        <Link href="/settings">Account data <ArrowUpRight size={15} /></Link>
      </section>

      <footer className="landing-footer page-container">
        <div className="footer-brand"><Brand /><p>Resume Match Assistant</p></div>
        <p className="footer-note">A clearer comparison, before you apply.</p>
        <nav aria-label="Footer">
          <Link href="/login">Sign in</Link><Link href="/signup">Create an account</Link><a href="#plans">Plans</a>
          <Link href="/help#privacy">Privacy</Link><Link href="/help#terms">Terms</Link>
          <Link href="/help#refunds">Refunds</Link><Link href="/help#contact">Contact</Link>
        </nav>
        <span className="footer-copyright">© Matchwise · AI feedback for your review</span>
      </footer>
    </main>
  );
}
