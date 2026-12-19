import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import styles from "./help.module.css";

export const metadata = {
  title: "Privacy, terms and help",
  description: "How Matchwise processes resumes, stores reports and handles test subscriptions.",
};

const topics = [
  ["privacy", "Privacy"],
  ["terms", "Terms of use"],
  ["refunds", "Cancellations and refunds"],
  ["contact", "Contact"],
];

export default function HelpPage() {
  return (
    <div className={styles.page}>
      <header className={styles.bar}><Brand /><ThemeToggle /></header>
      <main className={styles.content}>
        <div className={styles.intro}>
          <h1>Help &amp; policies</h1>
          <nav aria-label="On this page">
            {topics.map(([id, label]) => (
              <a key={id} href={`#${id}`}><ArrowDownRight size={16} aria-hidden="true" />{label}</a>
            ))}
          </nav>
        </div>
        <article className={styles.topics}>
          <section id="privacy">
            <h2>Privacy</h2>
            <p>Remove phone numbers, addresses and confidential details before uploading a resume. Matchwise extracts the text on the server. If a PDF needs image recognition, you can choose whether to send it to Gemini or paste the text yourself.</p>
            <p>Gemini processes your text to compare it with a job post and draft suggestions. Supabase handles sign-in and stores your resume text, job description, saved results, usage and subscription status. Your browser keeps your session cookies and appearance preference.</p>
            <p>Delete individual reports in <Link href="/history">History</Link>. In <Link href="/settings">Settings</Link>, you can export your data or permanently delete your account. Cancel any active test subscription first.</p>
          </section>
          <section id="terms">
            <h2>Terms of use</h2>
            <p>Only submit material you have permission to share. The score measures the evidence in your resume against one job post. It cannot predict a hiring decision. Check each suggested edit against your actual experience before you apply.</p>
            <p>Free accounts include 5 AI requests per UTC month. An active Pro test plan includes 50. Check your remaining requests in <Link href="/billing">Plan &amp; billing</Link>.</p>
          </section>
          <section id="refunds">
            <h2>Cancellations and refunds</h2>
            <p>Checkout runs in test mode. Use test payment details only. No money changes hands, so there is no payment to refund.</p>
            <p>Open <Link href="/billing">Plan &amp; billing</Link> and use the subscription controls for your provider. If you cancel through Stripe, return to Matchwise and refresh to check your plan and effective end date.</p>
          </section>
          <section id="contact">
            <h2>Contact</h2>
            <p>For account, privacy or billing questions, use the contact section on <a href="https://www.ashifrza.in/" rel="noreferrer">Ashif Rza’s website <ArrowUpRight size={16} aria-hidden="true" /></a>. Include the page name and what went wrong. Leave out resumes, passwords, verification links and payment details.</p>
          </section>
        </article>
      </main>
    </div>
  );
}
