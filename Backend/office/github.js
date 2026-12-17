// Chỉ đọc: nhánh của các vai đi trước main bao nhiêu, lần build gần nhất ra sao.
const { ROLES } = require('./rules');

function githubStatus({ repo, token, fetchImpl = fetch, ttl = 300000 }) {
  let cache = { at: 0, value: null };
  async function get(path) {
    const res = await fetchImpl(`https://api.github.com/repos/${repo}${path}`, {
      headers: { Accept: 'application/vnd.github+json', ...(token && { Authorization: `Bearer ${token}` }) },
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    return res.json();
  }
  return async function status() {
    // Không token thì GitHub chỉ cho 60 lượt/giờ, nên giữ kết quả 5 phút.
    if (Date.now() - cache.at < ttl) return cache.value;
    try {
      const branches = [];
      const commits = [];
      for (const role of ROLES.filter((r) => r.category)) {
        const diff = await get(`/compare/main...${role.branch}`);
        branches.push({ branch: role.branch, ahead: diff?.ahead_by ?? null });
        for (const { commit } of diff?.commits ?? []) {
          commits.push({ branch: role.branch, message: commit.message, date: commit.committer?.date });
        }
      }
      const run = (await get('/actions/runs?branch=main&per_page=1'))?.workflow_runs?.[0];
      cache = { at: Date.now(), value: { branches, commits, build: run ? { state: run.conclusion ?? run.status, url: run.html_url } : null } };
    } catch (err) {
      cache = { at: Date.now(), value: { error: err.message } };
    }
    return cache.value;
  };
}

module.exports = { githubStatus };
