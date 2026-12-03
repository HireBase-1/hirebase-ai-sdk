import { describe, expect, it } from 'vitest';
import { toApiBody } from '../src/filters.js';
import { compactJob, fullJob, htmlToText } from '../src/shaping.js';

describe('toApiBody', () => {
  it('maps filters to API field names and always hides agency postings', () => {
    expect(
      toApiBody({
        jobTitles: ['Data Engineer (Senior)', '[ ]'],
        keywords: ['dbt'],
        locations: [{ city: 'Austin', country: 'United States' }],
        locationTypes: ['Remote'],
        experience: ['Senior'],
        jobTypes: ['Full Time'],
        salaryMin: 150000,
        daysAgo: 7,
      }),
    ).toEqual({
      hide_recruiting_agencies: 'true',
      job_titles: ['Data Engineer Senior'],
      keywords: ['dbt'],
      geo_locations: [{ city: 'Austin', country: 'United States' }],
      geofilter_params: { mode: 'auto' },
      location_types: ['Remote'],
      experience: ['Senior'],
      job_types: ['Full Time'],
      salary: { min: 150000 },
      include_no_salary: 'false',
      currency: 'USD',
      days_ago: 7,
    });
  });

  it('drops experience for semantic search, which ignores it', () => {
    expect(toApiBody({ experience: ['Mid'] }, { semantic: true })).toEqual({
      hide_recruiting_agencies: 'true',
    });
  });

  it('upper-cases a salary currency', () => {
    expect(toApiBody({ salaryMin: 50000, currency: 'gbp' }).currency).toBe('GBP');
  });
});

describe('shaping', () => {
  const job = {
    _id: '6ada0a41b6fa8ea9bfe0f0fb',
    job_title: 'Software Engineer',
    company_name: 'Acme',
    company_slug: 'acme',
    locations: [
      { city: 'Toronto', region: 'Ontario', country: 'Canada' },
      { city: null, region: null, country: 'Canada' },
    ],
    location_type: 'Hybrid',
    salary_range: { min: 120000, max: 150000, currency: 'CAD', period: 'year' },
    requirements_summary: 'x'.repeat(400),
    application_link: 'https://jobs.example.com/1',
    description: '<h2>Role</h2><p>Build &amp; ship.</p><ul><li>Go</li><li>SQL</li></ul><script>x()</script>',
  };

  it('returns a compact row with one formatted location and a cut summary', () => {
    const row = compactJob(job);
    expect(row.location).toBe('Toronto, Ontario, Canada');
    expect(row.otherLocations).toBe(1);
    expect(row.salary).toEqual({ min: 120000, max: 150000, currency: 'CAD', period: 'year' });
    expect(row.summary.length).toBe(301);
    expect(row.applyUrl).toBe('https://jobs.example.com/1');
  });

  it('returns null salary when the posting has none', () => {
    expect(compactJob({ ...job, salary_range: null }).salary).toBeNull();
  });

  it('turns posting HTML into readable text', () => {
    expect(htmlToText(job.description)).toBe('Role\nBuild & ship.\n- Go\n- SQL');
    expect(fullJob(job).locations).toEqual(['Toronto, Ontario, Canada', 'Canada']);
  });
});
