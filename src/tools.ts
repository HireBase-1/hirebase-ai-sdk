import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { hirebaseRequest, type HirebaseOptions } from './client.js';
import { jobFilters, toApiBody, type JobFilters } from './filters.js';
import { compactJob, fullJob, type ApiJob, type CompactJob, type FullJob } from './shaping.js';

interface SearchResponse {
  jobs?: ApiJob[];
  total_count?: number;
  company_count?: number;
}

const searchJobsInput = z.object({
  query: z
    .string()
    .min(1)
    .max(500)
    .optional()
    .describe('Plain-language role description; turns on semantic search. Put places in locations.'),
  ...jobFilters,
  sort: z.enum(['relevance', 'date_posted', 'salary']).optional().describe('Ignored with query.'),
  limit: z.number().int().min(1).max(25).default(10),
});

export type SearchJobsInput = z.infer<typeof searchJobsInput>;
export interface SearchJobsResult {
  totalMatches: number | null;
  companyCount: number | null;
  jobs: CompactJob[];
}

/** Search live job postings by filters or a plain-language description. */
export function searchJobs(options: HirebaseOptions = {}): Tool<SearchJobsInput, SearchJobsResult> {
  return tool({
    description:
      'Search live job postings from company career sites, by filters or a plain-language ' +
      'description (query). Returns compact rows with application links. Each row returned ' +
      "counts against the user's Hirebase plan, so ask for only as many as needed. For pay " +
      'ranges, top hiring companies or other totals, use jobMarketInsights instead.',
    inputSchema: searchJobsInput,
    execute: async ({ query, sort, limit, ...filters }, { abortSignal }) => {
      const lexical = toApiBody(filters, { semantic: Boolean(query) });
      const data = query
        ? await hirebaseRequest<SearchResponse>(
            options,
            'POST',
            '/v2/jobs/neural-search',
            { vector: { query }, lexical, page: 1, limit },
            abortSignal,
          )
        : await hirebaseRequest<SearchResponse>(
            options,
            'POST',
            '/v2/jobs/search',
            { ...lexical, ...(sort ? { sort_by: sort } : {}), page: 1, limit },
            abortSignal,
          );
      return {
        totalMatches: data.total_count ?? null,
        companyCount: data.company_count ?? null,
        jobs: (data.jobs ?? []).map(compactJob),
      };
    },
  });
}

export interface GetJobInput {
  jobId: string;
}

/** Read one job posting in full. */
export function getJob(options: HirebaseOptions = {}): Tool<GetJobInput, FullJob> {
  return tool({
    description:
      'Read one job posting in full by its id (from searchJobs): description as plain text, ' +
      'skills, technologies, benefits, salary and the application link.',
    inputSchema: z.object({
      jobId: z
        .string()
        .regex(/^[0-9a-fA-F]{24}$/, 'A Hirebase job id is 24 hexadecimal characters')
        .describe('The id of a searchJobs row.'),
    }),
    execute: async ({ jobId }, { abortSignal }) => {
      const job = await hirebaseRequest<ApiJob>(
        options,
        'GET',
        `/v2/jobs/${jobId.toLowerCase()}`,
        undefined,
        abortSignal,
      );
      return fullJob(job);
    },
  });
}

export type Bucket = Record<string, unknown>;
interface InsightsResponse {
  headline?: Bucket;
  salary?: Bucket;
  salary_by_level?: Bucket[];
  salary_by_location_type?: Bucket[];
  level_breakdown?: Bucket[];
  location_type_split?: Bucket[];
  top_locations?: Bucket[];
  top_companies?: Bucket[];
  top_technologies?: Bucket[];
  top_skills?: Bucket[];
  top_benefits?: Bucket[];
  company_size_split?: Bucket[];
  visa_sponsorship_rate?: number;
  yoe_median?: number;
}

const top = (rows: Bucket[] | undefined, n = 10) => (rows ?? []).slice(0, n);

export type JobMarketInsightsInput = JobFilters;
export interface JobMarketInsightsResult {
  headline: Bucket | null;
  salary: Bucket;
  salaryByLevel: Bucket[];
  salaryByLocationType: Bucket[];
  experienceLevels: Bucket[];
  locationTypes: Bucket[];
  companySizes: Bucket[];
  topCompanies: Bucket[];
  topLocations: Bucket[];
  topSkills: Bucket[];
  topTechnologies: Bucket[];
  topBenefits: Bucket[];
  visaSponsorshipRatePercent: number | null;
  medianYearsExperience: number | null;
  note: string;
}

/** Salary percentiles, top hiring companies, skills and trends for a set of job filters. */
export function jobMarketInsights(
  options: HirebaseOptions = {},
): Tool<JobMarketInsightsInput, JobMarketInsightsResult> {
  return tool({
    description:
      'Job-market numbers for the open postings matching the filters, in one call: salary ' +
      'percentiles, pay by experience level, top hiring companies, locations, skills, ' +
      'technologies, remote share and how many are new this week. Use it instead of paging ' +
      'through searchJobs for counts or pay.',
    inputSchema: z.object(jobFilters),
    execute: async (filters, { abortSignal }) => {
      const d = await hirebaseRequest<InsightsResponse>(
        options,
        'POST',
        '/v2/jobs/insights',
        toApiBody(filters),
        abortSignal,
      );
      const { histogram: _h, fitted_normal: _f, ...salary } = d.salary ?? {};
      const companies = top(d.top_companies).map(({ company_logo: _logo, ...rest }) => rest);
      return {
        headline: d.headline ?? null,
        salary,
        salaryByLevel: d.salary_by_level ?? [],
        salaryByLocationType: d.salary_by_location_type ?? [],
        experienceLevels: d.level_breakdown ?? [],
        locationTypes: d.location_type_split ?? [],
        companySizes: d.company_size_split ?? [],
        topCompanies: companies,
        topLocations: top(d.top_locations),
        topSkills: top(d.top_skills),
        topTechnologies: top(d.top_technologies),
        topBenefits: top(d.top_benefits),
        visaSponsorshipRatePercent: d.visa_sponsorship_rate ?? null,
        medianYearsExperience: d.yoe_median ?? null,
        note: 'Breakdowns come from a sample of the matching postings (headline.sample_size).',
      };
    },
  });
}

/** All Hirebase tools, ready to pass to generateText or streamText. */
export function hirebaseTools(options: HirebaseOptions = {}): {
  searchJobs: Tool<SearchJobsInput, SearchJobsResult>;
  getJob: Tool<GetJobInput, FullJob>;
  jobMarketInsights: Tool<JobMarketInsightsInput, JobMarketInsightsResult>;
} {
  return {
    searchJobs: searchJobs(options),
    getJob: getJob(options),
    jobMarketInsights: jobMarketInsights(options),
  };
}
