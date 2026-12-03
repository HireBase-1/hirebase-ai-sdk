// Calls the real Hirebase API. Runs only when HIREBASE_API_KEY is set; uses a few units.
// HIREBASE_BASE_URL points it at another environment (default production).
import { generateText, isStepCount } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import { getJob, hirebaseTools, jobMarketInsights, searchJobs } from '../src/index.js';

const live = Boolean(process.env.HIREBASE_API_KEY);
const options = { baseUrl: process.env.HIREBASE_BASE_URL };
const call = { toolCallId: 'test', messages: [] } as never;

// execute() may return a value or a stream; these tools return values.
type Exec = (input: never, options: never) => unknown;
async function run<T extends { execute?: Exec }>(
  t: T,
  input: Parameters<NonNullable<T['execute']>>[0],
): Promise<Exclude<Awaited<ReturnType<NonNullable<T['execute']>>>, AsyncIterable<unknown>>> {
  return (await t.execute!(input as never, call)) as never;
}

describe.runIf(live)('live API', () => {
  it('searches jobs, then reads the first one', async () => {
    const result = await run(searchJobs(options), {
      jobTitles: ['Software Engineer'],
      locationTypes: ['Remote'],
      limit: 2,
    });
    expect(result.totalMatches).toBeGreaterThan(0);
    expect(result.jobs.length).toBeGreaterThan(0);
    const first = result.jobs[0]!;
    expect(first.id).toMatch(/^[0-9a-f]{24}$/);
    expect(first.applyUrl).toMatch(/^https?:\/\//);

    const job = await run(getJob(options), { jobId: first.id! });
    expect(job.title).toBe(first.title);
    expect(job.description.length).toBeGreaterThan(0);
  }, 60_000);

  it('runs a semantic search', async () => {
    const result = await run(searchJobs(options), {
      query: 'backend engineer building payments APIs',
      limit: 2,
    });
    expect(result.jobs.length).toBeGreaterThan(0);
  }, 60_000);

  it('works inside generateText (a scripted model calls searchJobs)', async () => {
    let calls = 0;
    let offered: string[] = [];
    const model = new MockLanguageModelV4({
      doGenerate: async (request) => {
        calls += 1;
        offered = (request.tools ?? []).map((t) => t.name);
        const usage = {
          inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: 1, text: 1, reasoning: undefined },
        };
        if (calls === 1) {
          return {
            content: [
              {
                type: 'tool-call',
                toolCallId: 'call-1',
                toolName: 'searchJobs',
                input: JSON.stringify({ jobTitles: ['Data Engineer'], limit: 2 }),
              },
            ],
            finishReason: { unified: 'tool-calls', raw: undefined },
            usage,
            warnings: [],
          };
        }
        return {
          content: [{ type: 'text', text: 'Done.' }],
          finishReason: { unified: 'stop', raw: undefined },
          usage,
          warnings: [],
        };
      },
    });
    const result = await generateText({
      model,
      prompt: 'Find data engineer jobs',
      tools: hirebaseTools(options),
      stopWhen: isStepCount(3),
    });
    expect(offered.sort()).toEqual(['getJob', 'jobMarketInsights', 'searchJobs']);
    const output = result.steps[0]!.toolResults[0]!.output as { jobs: unknown[] };
    expect(output.jobs.length).toBeGreaterThan(0);
    expect(result.text).toBe('Done.');
  }, 60_000);

  it('returns market insights', async () => {
    const result = await run(jobMarketInsights(options), { jobTitles: ['Data Scientist'] });
    expect(result.headline).not.toBeNull();
    expect(result.topCompanies.length).toBeGreaterThan(0);
  }, 90_000);
});

describe('missing API key', () => {
  it('fails with a clear message', async () => {
    const saved = process.env.HIREBASE_API_KEY;
    delete process.env.HIREBASE_API_KEY;
    try {
      await expect(run(searchJobs(), { limit: 1 })).rejects.toThrow(/HIREBASE_API_KEY/);
    } finally {
      if (saved !== undefined) process.env.HIREBASE_API_KEY = saved;
    }
  });
});
