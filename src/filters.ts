import { z } from 'zod';

const location = z
  .object({
    city: z.string().optional(),
    region: z.string().optional().describe('State or region'),
    country: z.string().optional(),
  })
  .refine((l) => l.city || l.region || l.country, {
    message: 'A location needs a city, region or country',
  });

/** Job filters shared by searchJobs and jobMarketInsights. */
export const jobFilters = {
  jobTitles: z
    .array(z.string())
    .optional()
    .describe('Job titles, any of which may match. Quote for an exact phrase.'),
  keywords: z
    .array(z.string())
    .optional()
    .describe('Skills, technologies or other terms to match in the posting.'),
  locations: z
    .array(location)
    .optional()
    .describe('Where the job is. Matches the surrounding metro area.'),
  locationTypes: z.array(z.enum(['Remote', 'Hybrid', 'In-Person'])).optional(),
  experience: z
    .array(z.enum(['Entry', 'Junior', 'Mid', 'Senior', 'Executive']))
    .optional()
    .describe('Years-of-experience bands (Entry 0-2y, Mid 2-5y, ...), not a seniority label.'),
  jobTypes: z.array(z.enum(['Full Time', 'Part Time', 'Contract', 'Internship'])).optional(),
  salaryMin: z
    .number()
    .min(0)
    .optional()
    .describe('Minimum yearly salary. Only postings that state a salary match.'),
  currency: z.string().length(3).optional().describe('Currency for salaryMin. Default USD.'),
  daysAgo: z.number().int().min(1).max(90).optional().describe('Posted in the last N days.'),
};

const jobFiltersSchema = z.object(jobFilters);
export type JobFilters = z.infer<typeof jobFiltersSchema>;

/** Maps the tool filters to a Hirebase API request body. */
export function toApiBody(f: JobFilters, opts: { semantic?: boolean } = {}) {
  const body: Record<string, unknown> = { hide_recruiting_agencies: 'true' };
  // The API rejects brackets in text filters.
  const titles = (f.jobTitles ?? []).map((t) => t.replace(/[()[\]]/g, '').trim()).filter(Boolean);
  if (titles.length) body.job_titles = titles;
  if (f.keywords?.length) body.keywords = f.keywords;
  if (f.locations?.length) {
    body.geo_locations = f.locations;
    body.geofilter_params = { mode: 'auto' };
  }
  if (f.locationTypes?.length) body.location_types = f.locationTypes;
  // Semantic search ignores experience.
  if (f.experience?.length && !opts.semantic) body.experience = f.experience;
  if (f.jobTypes?.length) body.job_types = f.jobTypes;
  if (f.salaryMin !== undefined) {
    body.salary = { min: f.salaryMin };
    body.include_no_salary = 'false';
    body.currency = (f.currency ?? 'USD').toUpperCase();
  }
  if (f.daysAgo !== undefined) body.days_ago = f.daysAgo;
  return body;
}
