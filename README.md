# hirebase-ai-sdk

[Hirebase](https://www.hirebase.org) job data tools for the [Vercel AI SDK](https://ai-sdk.dev). Give your agent live job postings from company career sites, full posting details, and salary and hiring-trend numbers.

```bash
npm install hirebase-ai-sdk
```

Requires `ai` 6 or 7. Get a free API key at [app.hirebase.org](https://app.hirebase.org/user/settings?section=api) and set it as `HIREBASE_API_KEY`.

## Quick start

```ts
import { generateText, isStepCount } from 'ai';
import { hirebaseTools } from 'hirebase-ai-sdk';

const { text } = await generateText({
  model: 'openai/gpt-5-mini',
  prompt: 'Find remote senior data engineer jobs posted this week that pay over $180k.',
  tools: hirebaseTools(),
  stopWhen: isStepCount(5),
});

console.log(text);
```

## Tools

| Tool | What it does |
| --- | --- |
| `searchJobs` | Search live postings by title, keywords, location, remote, experience, job type, salary or posting date, or by a plain-language description (`query`). Returns compact rows with application links. |
| `getJob` | Read one posting in full: description as plain text, skills, technologies, benefits, salary. |
| `jobMarketInsights` | Salary percentiles, pay by experience level, top hiring companies, locations, skills and technologies for any set of filters, in one call. |

Use them all with `hirebaseTools()`, or pick one:

```ts
import { searchJobs, jobMarketInsights } from 'hirebase-ai-sdk';

const tools = {
  searchJobs: searchJobs(),
  jobMarketInsights: jobMarketInsights(),
};
```

## Options

Every tool factory takes the same options:

```ts
hirebaseTools({
  apiKey: 'hb_...', // default: process.env.HIREBASE_API_KEY
  baseUrl: 'https://api.hirebase.org', // default
});
```

## Usage and pricing

Calls count against your Hirebase plan: each job row returned by `searchJobs` and each `getJob` uses one job unit, and `jobMarketInsights` uses one insights call. The free plan covers testing; see [pricing](https://www.hirebase.org/pricing). When a limit is reached the tool returns an error telling the model not to retry.

## Links

- [AI SDK guide](https://www.hirebase.org/docs/ai-sdk)
- [API reference](https://www.hirebase.org/docs)
- [Hirebase MCP server](https://www.hirebase.org/docs/mcp-server), if your agent speaks MCP

## License

MIT
