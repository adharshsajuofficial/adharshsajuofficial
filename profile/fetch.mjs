import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const DATA_DIR = path.join(__dirname, "data");
const OUTPUT_PATH = path.join(DATA_DIR, "github.json");

const QUERY = `
  query ProfileData($login: String!, $cursor: String) {
    user(login: $login) {
      login
      followers {
        totalCount
      }
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      repositories(
        first: 100
        after: $cursor
        ownerAffiliations: OWNER
        isFork: false
        privacy: PUBLIC
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          stargazerCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

async function graphql(token, username, cursor = null) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": `${username}-profile-cards`,
    },
    body: JSON.stringify({
      query: QUERY,
      variables: { login: username, cursor },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data.user;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log("No GITHUB_TOKEN set; skipping GitHub API fetch (cards will use sample data).");
    process.exit(0);
  }

  const config = JSON.parse(await readFile(CONFIG_PATH, "utf8"));
  const username = config.username;
  if (!username) {
    throw new Error("Missing username in profile/config.json");
  }

  let cursor = null;
  let userSummary = null;
  const allRepos = [];

  do {
    const user = await graphql(token, username, cursor);
    if (!user) {
      throw new Error(`GitHub user "${username}" not found.`);
    }
    if (!userSummary) {
      userSummary = user;
    }
    const repos = user.repositories;
    allRepos.push(...(repos.nodes || []));
    cursor = repos.pageInfo?.hasNextPage ? repos.pageInfo.endCursor : null;
  } while (cursor);

  const langTotals = new Map();
  let totalStars = 0;

  for (const repo of allRepos) {
    totalStars += repo.stargazerCount || 0;
    for (const edge of repo.languages?.edges || []) {
      const name = edge.node?.name;
      if (!name || !edge.size) continue;
      const prev = langTotals.get(name) || { name, size: 0, color: edge.node.color || null };
      prev.size += edge.size;
      langTotals.set(name, prev);
    }
  }

  const totalLangBytes = Array.from(langTotals.values()).reduce((sum, l) => sum + l.size, 0);
  const languages = Array.from(langTotals.values())
    .sort((a, b) => b.size - a.size)
    .map((l) => ({
      name: l.name,
      size: l.size,
      color: l.color,
      percentage: totalLangBytes > 0 ? (l.size / totalLangBytes) * 100 : 0,
    }));

  const cc = userSummary.contributionsCollection;
  const payload = {
    fetchedAt: new Date().toISOString(),
    username: userSummary.login,
    stats: {
      commits: cc.totalCommitContributions,
      prs: cc.totalPullRequestContributions,
      issues: cc.totalIssueContributions,
      stars: totalStars,
      repos: userSummary.repositories.totalCount,
      followers: userSummary.followers.totalCount,
    },
    languages,
    calendar: {
      totalContributions: cc.contributionCalendar.totalContributions,
      weeks: cc.contributionCalendar.weeks,
    },
  };

  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`Saved GitHub data for ${username} to ${path.relative(ROOT_DIR, OUTPUT_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
