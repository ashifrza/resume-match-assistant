export const sampleResume = `MAYA PATEL | Product Analyst

SUMMARY
Analyst with 3 years of experience turning customer and sales data into practical recommendations.

EXPERIENCE
Product Analyst, Northstar Market (2022–present)
- Used SQL to combine sales and customer data for weekly reporting.
- Built a recurring report that helped the sales team spot changes in product demand.
- Worked with product and sales teammates to define useful performance measures.

PROJECT
Customer retention analysis
- Cleaned survey and transaction data, then summarized patterns for a class project.

SKILLS
SQL, spreadsheets, data cleaning, reporting, stakeholder communication`;

export const sampleJob = `Product Analyst

We are looking for an analyst who can use SQL to explore product and customer data, build dashboards, define product metrics, and explain findings to product managers. Experience with experimentation, analytics tools, and cross-functional teams is helpful.`;

export const sampleResult = {
  title: "Product Analyst · Northstar Market",
  date: "Today · Sample analysis",
  summary: "This resume shows relevant SQL, reporting, and teamwork experience. The job asks for dashboards and experimentation, but the sample resume does not clearly mention either. Treat these as prompts to check, not claims to add unless they are true.",
  matches: [
    { title: "SQL and data analysis", evidence: "The resume says Maya combined sales and customer data using SQL." },
    { title: "Reporting and communication", evidence: "It describes weekly reporting and sharing product demand patterns with sales teammates." },
  ],
  gaps: [
    { title: "Dashboard ownership", evidence: "The role asks for dashboards. The resume mentions reports, but not dashboards or who used them." },
    { title: "Experimentation", evidence: "The job lists experimentation. No experiment work appears in this sample resume." },
  ],
  suggestion: "If accurate, name the reporting tool, the measures you tracked, and the decision your report helped someone make. Do not add dashboard or experiment experience unless you actually have it.",
};

export const sampleHistory = [
  { role: "Product Analyst", company: "Northstar Market", date: "Today", match: "Good match", status: "partial" },
  { role: "Customer Success Analyst", company: "Brightside", date: "Oct 22, 2026", match: "Good match", status: "complete" },
  { role: "Junior Data Analyst", company: "Fieldnote", date: "Oct 18, 2026", match: "Review gaps", status: "partial" },
];
