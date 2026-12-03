// Shapes Hirebase job records into small, model-friendly objects. Posting text comes from
// employers' sites, so it is only ever returned as data.

interface ApiLocation {
  city?: string | null;
  region?: string | null;
  country?: string | null;
}

export interface ApiJob {
  _id?: string;
  job_title?: string;
  company_name?: string;
  company_slug?: string;
  locations?: ApiLocation[];
  location_type?: string;
  salary_range?: { min?: number; max?: number; currency?: string; period?: string } | null;
  experience_level?: string;
  yoe_range?: { min?: number; max?: number } | null;
  job_type?: string;
  date_posted?: string;
  requirements_summary?: string;
  application_link?: string;
  description?: string;
  skills?: string[];
  technologies?: string[];
  benefits?: string[];
  education_level?: string;
  visa_sponsored?: boolean;
}

const SUMMARY_CHARS = 300;
const DESCRIPTION_CHARS = 6000;

function formatLocation(l?: ApiLocation): string | null {
  if (!l) return null;
  return [l.city, l.region, l.country].filter(Boolean).join(', ') || null;
}

function salary(job: ApiJob) {
  const s = job.salary_range;
  if (!s || !(s.min || s.max)) return null;
  return { min: s.min ?? null, max: s.max ?? null, currency: s.currency ?? null, period: s.period ?? null };
}

function cut(text: string | undefined, limit: number): string {
  const t = text ?? '';
  return t.length <= limit ? t : `${t.slice(0, limit).trimEnd()}…`;
}

/** Plain text from posting HTML: keeps paragraphs and bullets, drops tags and scripts. */
export function htmlToText(html: string | undefined): string {
  if (!html) return '';
  return html
    .replace(/<(script|style|noscript|template|svg)[\s\S]*?<\/\1>/gi, '')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<\/?(p|div|h[1-6]|ul|ol|section|article|header|footer|table|tr|blockquote|pre)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line && line !== '-')
    .join('\n');
}

export interface CompactJob {
  id: string | null;
  title: string | null;
  company: string | null;
  companySlug: string | null;
  location: string | null;
  otherLocations: number;
  locationType: string | null;
  salary: { min: number | null; max: number | null; currency: string | null; period: string | null } | null;
  seniority: string | null;
  yearsExperience: { min?: number; max?: number } | null;
  jobType: string | null;
  datePosted: string | null;
  summary: string;
  applyUrl: string | null;
}

export interface FullJob extends CompactJob {
  locations: string[];
  description: string;
  skills: string[];
  technologies: string[];
  benefits: string[];
  education: string | null;
  visaSponsored: boolean | null;
}

export function compactJob(job: ApiJob): CompactJob {
  const locations = job.locations ?? [];
  return {
    id: job._id ?? null,
    title: job.job_title ?? null,
    company: job.company_name ?? null,
    companySlug: job.company_slug ?? null,
    location: formatLocation(locations[0]),
    otherLocations: Math.max(0, locations.length - 1),
    locationType: job.location_type ?? null,
    salary: salary(job),
    seniority: job.experience_level ?? null,
    yearsExperience: job.yoe_range ?? null,
    jobType: job.job_type ?? null,
    datePosted: job.date_posted ?? null,
    summary: cut(job.requirements_summary, SUMMARY_CHARS),
    applyUrl: job.application_link ?? null,
  };
}

export function fullJob(job: ApiJob): FullJob {
  return {
    ...compactJob(job),
    locations: (job.locations ?? []).map(formatLocation).filter((l): l is string => Boolean(l)),
    description: cut(htmlToText(job.description), DESCRIPTION_CHARS),
    skills: job.skills ?? [],
    technologies: job.technologies ?? [],
    benefits: job.benefits ?? [],
    education: job.education_level ?? null,
    visaSponsored: job.visa_sponsored ?? null,
  };
}
