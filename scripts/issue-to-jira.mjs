#!/usr/bin/env node
// 수동 검증에서 제보한 GitHub 이슈([QA-MANUAL] …)를 Jira 이슈로 등록한다.
// manual-issue.yml 이 저장소 주인이 올린 이슈에 대해서만 실행한다.
//
//   1) 이슈에 이미 Jira 등록 코멘트가 있으면 건너뛴다 (중복 방지)
//   2) 본문(Markdown)을 Jira 문서 형식(ADF)으로 바꿔 Bug 를 만든다 (labels: qa-manual, gh-번호)
//   3) GitHub 이슈에 Jira 키를 코멘트로 남기고 qa-manual 라벨을 붙인다
//
// 환경변수는 report-to-jira.mjs 와 같다. 이슈 내용은 GITHUB_EVENT_PATH 파일에서만 읽는다.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

process.env.QA_REPORT_LIBRARY = '1';
const jira = await import('./report-to-jira.mjs');
const { CFG } = jira;

const MARKER = '<!-- qa-manual-jira -->';

/** 제보 양식에서 쓰는 제목·목록·코드 블록만 옮기고, 나머지는 문단으로 둔다. */
export function markdownToAdf(markdown) {
  const nodes = [];
  const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  const listItem = (text) => ({ type: 'listItem', content: [jira.adfParagraph(text)] });

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) continue;

    const fence = line.match(/^(`{3,})/);
    if (fence) {
      const code = [];
      for (i += 1; i < lines.length && !lines[i].startsWith(fence[1]); i += 1) code.push(lines[i]);
      nodes.push(jira.adfCodeBlock(code.join('\n')));
      continue;
    }
    const heading = line.match(/^#{1,6}\s+(.+)/);
    if (heading) {
      nodes.push(jira.adfHeading(3, heading[1]));
      continue;
    }
    const pattern = /^\d+\.\s+/.test(line) ? /^\d+\.\s+(.+)/ : /^[-*]\s+(.+)/;
    if (pattern.test(line)) {
      const items = [];
      for (; i < lines.length && pattern.test(lines[i]); i += 1) items.push(lines[i].match(pattern)[1]);
      i -= 1;
      const ordered = pattern.source.startsWith('^\\d');
      nodes.push({ type: ordered ? 'orderedList' : 'bulletList', content: items.map(listItem) });
      continue;
    }
    nodes.push(jira.adfParagraph(line));
  }
  return nodes;
}

export function buildPayload(issue) {
  return {
    fields: {
      project: { key: CFG.jiraProjectKey },
      issuetype: { name: CFG.jiraIssueType },
      summary: jira.truncate(issue.title.replace(/\s+/g, ' ').trim(), 250),
      labels: ['qa-manual', `gh-${issue.number}`],
      description: jira.adfDoc([
        jira.adfParagraph([
          jira.adfText('수동 검증 제보. 스크린샷과 로그 파일: '),
          jira.adfLink(`GitHub 이슈 #${issue.number}`, issue.html_url),
        ]),
        ...markdownToAdf(issue.body),
      ]),
    },
  };
}

async function main() {
  const { issue } = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
  if (!CFG.jiraBaseUrl || !CFG.jiraEmail || !CFG.jiraToken || !CFG.jiraProjectKey) {
    console.log('! Jira 설정이 비어 있어 등록을 건너뜁니다.');
    return;
  }
  const issuePath = `/repos/${CFG.githubRepo}/issues/${issue.number}`;

  const comments = await jira.githubFetch(`${issuePath}/comments?per_page=100`);
  // 다른 사람이 표시를 흉내 내도 속지 않도록 Actions 봇의 코멘트만 본다.
  if (comments.some((c) => c.user?.login === 'github-actions[bot]' && c.body?.includes(MARKER))) {
    console.log(`• #${issue.number} 는 이미 Jira 에 등록되어 있어 건너뜁니다.`);
    return;
  }

  const created = await jira.jiraFetch('/rest/api/3/issue', { method: 'POST', body: JSON.stringify(buildPayload(issue)) });
  console.log(`✓ Jira 생성: ${created.key} ← GitHub #${issue.number}`);

  await jira.githubFetch(`${issuePath}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body: `${MARKER}\nJira에 등록했습니다: [${created.key}](${CFG.jiraBaseUrl}/browse/${created.key})` }),
  });
  await jira.githubFetch(`${issuePath}/labels`, { method: 'POST', body: JSON.stringify({ labels: ['qa-manual'] }) });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
