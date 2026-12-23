import type { Agent } from './hive-types';

// The 20-seat roster: Nova + 19 employees in six departments.
// home_x / home_y are percentage coordinates (0-100) on the office floor
// (see frontend/components/office-3d/layout3d.ts for the world grid they
// map onto). Desks sit in department pods along two bands: product, design
// and engineering on the upper band; data, growth and ops on the lower
// band; Nova's office is top-centre and the review table sits between them.
//
// Every agent has its own identity color (frontend/lib/agentColor.ts) so
// all 20 stay distinguishable by color, and badge shape marks department.
const UPPER = 33.3;
const LOWER = 75;

export const ROSTER: Agent[] = [
  { id: 'nova', name: 'Nova', role: 'Orchestrator', dept: 'orchestrator', color: '--violet', shape: 'octagon', home_x: 50, home_y: 10.4 },
  // product
  { id: 'aanya', name: 'Aanya', role: 'Product Manager', dept: 'product', color: '--indigo', shape: 'diamond', home_x: 13.75, home_y: UPPER },
  { id: 'aditya', name: 'Aditya', role: 'Researcher', dept: 'product', color: '--slate', shape: 'diamond', home_x: 22.5, home_y: UPPER },
  // design
  { id: 'simran', name: 'Simran', role: 'UI/UX Designer', dept: 'design', color: '--lime', shape: 'diamond', home_x: 33.75, home_y: UPPER },
  // engineering
  { id: 'kael', name: 'Kael', role: 'Solutions Architect', dept: 'eng', color: '--red', shape: 'hex', home_x: 45, home_y: UPPER },
  { id: 'priya', name: 'Priya', role: 'Backend Developer', dept: 'eng', color: '--orange', shape: 'hex', home_x: 53.75, home_y: UPPER },
  { id: 'devraj', name: 'Devraj', role: 'Frontend Developer', dept: 'eng', color: '--gold', shape: 'hex', home_x: 62.5, home_y: UPPER },
  { id: 'kabir', name: 'Kabir', role: 'Mobile Developer', dept: 'eng', color: '--amber', shape: 'hex', home_x: 71.25, home_y: UPPER },
  { id: 'arjun', name: 'Arjun', role: 'QA Engineer', dept: 'eng', color: '--emerald', shape: 'hex', home_x: 80, home_y: UPPER },
  { id: 'raghav', name: 'Raghav', role: 'Security Reviewer', dept: 'eng', color: '--sky', shape: 'hex', home_x: 88.75, home_y: UPPER },
  // data
  { id: 'meera', name: 'Meera', role: 'Data/Analytics', dept: 'data', color: '--cyan', shape: 'circle', home_x: 7.5, home_y: LOWER },
  { id: 'zoya', name: 'Zoya', role: 'Data Engineer', dept: 'data', color: '--teal', shape: 'circle', home_x: 16.25, home_y: LOWER },
  { id: 'tanya', name: 'Tanya', role: 'Technical Writer', dept: 'data', color: '--blue', shape: 'circle', home_x: 25, home_y: LOWER },
  // growth
  { id: 'rohan', name: 'Rohan', role: 'Marketing Lead', dept: 'growth', color: '--coral', shape: 'circle', home_x: 36.25, home_y: LOWER },
  { id: 'kavya', name: 'Kavya', role: 'Content Writer', dept: 'growth', color: '--fuchsia', shape: 'circle', home_x: 45, home_y: LOWER },
  { id: 'vikram', name: 'Vikram', role: 'SEO Specialist', dept: 'growth', color: '--olive', shape: 'circle', home_x: 53.75, home_y: LOWER },
  { id: 'neha', name: 'Neha', role: 'Customer Support Lead', dept: 'growth', color: '--purple', shape: 'circle', home_x: 62.5, home_y: LOWER },
  // ops
  { id: 'farhan', name: 'Farhan', role: 'DevOps Engineer', dept: 'ops', color: '--pink', shape: 'rounded-sq', home_x: 73.75, home_y: LOWER },
  { id: 'isha', name: 'Isha', role: 'Project Coordinator', dept: 'ops', color: '--rose', shape: 'rounded-sq', home_x: 82.5, home_y: LOWER },
  { id: 'sana', name: 'Sana', role: 'Legal & Compliance', dept: 'ops', color: '--brown', shape: 'rounded-sq', home_x: 91.25, home_y: LOWER },
];

/** Display names for departments, in floor order. */
export const DEPARTMENTS: { id: string; label: string }[] = [
  { id: 'product', label: 'Product' },
  { id: 'design', label: 'Design' },
  { id: 'eng', label: 'Engineering' },
  { id: 'data', label: 'Data' },
  { id: 'growth', label: 'Growth' },
  { id: 'ops', label: 'Operations' },
];

export const EMPLOYEE_ROSTER = ROSTER.filter((a) => a.id !== 'nova');

export const REVIEW_TABLE_POSITION = { x: 50, y: 51 };

export const ROLE_SCOPE: Record<string, string> = {
  kael: 'System design, database schema, and API contracts. Do not implement business logic yourself — hand designs to Priya and Devraj.',
  priya: 'Server implementation, endpoints, and business logic. Stay within the backend; do not touch UI code.',
  devraj: 'UI implementation from the design spec. Stay within the frontend; do not touch server/business logic.',
  simran: 'Design tokens, component states, and UX flows. Produce specs and assets, not production backend code.',
  arjun: 'Test plans, test execution, and bug reports. Do not fix bugs yourself — report them back to the owning employee via the Hive.',
  meera: 'Queries, metrics, and aggregation logic. Stay within data/analytics concerns.',
  raghav: 'Auth review and vulnerability flags. Review and report — do not silently patch code outside your own working directory.',
  tanya: 'Docs, READMEs, and onboarding guides. Do not modify application code.',
  farhan: 'CI/CD, deploy pipelines, and infra. Never force-push or run destructive operations directly — escalate instead.',
  isha: 'Task breakdown assistance, dependency mapping, and timeline tracking. Coordinate, do not implement.',
  aanya: 'Product requirements, user stories, acceptance criteria, and scope decisions. Write specs others build from — do not implement.',
  aditya: 'Research: competitors, users, technologies, and facts. Produce concise, sourced research notes — do not build the product.',
  kabir: 'Mobile app implementation (React Native / responsive mobile web). Stay within mobile/client code; do not touch server logic.',
  zoya: 'Data pipelines, schemas, ETL scripts, and data quality checks. Stay within data plumbing; leave analysis to Meera.',
  rohan: 'Marketing strategy, positioning, launch plans, and campaign copy. Do not modify application code.',
  kavya: 'Long-form content: blog posts, landing-page copy, emails, and social posts. Do not modify application code.',
  vikram: 'SEO: keywords, meta tags, page structure recommendations, and sitemaps. Recommend and write SEO assets; leave app code to developers.',
  neha: 'Customer support: FAQs, help-centre articles, support macros, and onboarding help. Do not modify application code.',
  sana: 'Legal and compliance: privacy policy, terms, licence and GDPR checks. Flag risks and draft documents; escalate anything that needs a real lawyer.',
};
