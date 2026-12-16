// Lớp nối giữa giao diện pixel-agents và văn phòng FinSight. Chép vào webview-ui/src/ lúc build.
import { dispatchMockMessages, initBrowserMock } from './browserMock.js';
import type { OfficeState } from './office/engine/officeState.js';

const BOSS = 1;
const ROLES = [
  { id: 'db', agent: 2, name: 'Dữ liệu', category: 'Dữ liệu' },
  { id: 'be', agent: 3, name: 'Logic', category: 'Logic' },
  { id: 'fe', agent: 4, name: 'Giao diện', category: 'Giao diện' },
  { id: 'dp', agent: 5, name: 'Điều phối', category: null },
];
const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
};

interface Task { title: string; category: string; status: string }

const send = (data: unknown) => window.dispatchEvent(new MessageEvent('message', { data }));

// Cùng khóa đăng nhập với trang văn phòng.
function authHeader(): Record<string, string> {
  try {
    const auth = JSON.parse(sessionStorage.getItem('finsight_auth') ?? 'null');
    if (!auth) return {};
    const bytes = new TextEncoder().encode(`${auth.username}:${auth.password}`);
    return { Authorization: `Basic ${btoa(String.fromCharCode(...bytes))}` };
  } catch {
    return {};
  }
}

const shown = new Map<number, string>();

function setRole(agent: number, task: string, needsUser: boolean) {
  const state = `${needsUser}|${task}`;
  if (shown.get(agent) === state) return;
  shown.set(agent, state);
  send({ type: 'agentToolsClear', id: agent });
  send({ type: 'agentToolPermissionClear', id: agent });
  send({ type: 'agentStatus', id: agent, status: task ? 'active' : 'waiting' });
  if (task) send({ type: 'agentToolStart', id: agent, toolId: `task-${agent}`, status: task, toolName: 'Edit' });
  if (needsUser) send({ type: 'agentToolPermission', id: agent });
}

async function refresh() {
  const res = await fetch('/api/office/board', { headers: authHeader() });
  if (!res.ok) return;
  const { tasks } = (await res.json()) as { tasks: Task[] };
  for (const role of ROLES) {
    const mine = tasks.filter((t) => t.category === role.category);
    const doing = role.category
      ? mine.find((t) => t.status === 'Doing')?.title
      : tasks.some((t) => t.status === 'Chờ tích hợp') ? 'Có task chờ gộp' : undefined;
    setRole(role.agent, doing ?? '', mine.some((t) => t.status === 'Blocked' || t.status === 'Cần sửa'));
  }
}

function controlBoss(office: () => OfficeState) {
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const os = office();
    const boss = os.characters.get(BOSS);
    if (!boss) return;
    if (KEYS[event.code]) {
      event.preventDefault();
      // Đang đi dở một ô thì chờ xong mới nhận bước tiếp.
      if (boss.path.length === 0) {
        const [dx, dy] = KEYS[event.code];
        os.walkToTile(BOSS, boss.tileCol + dx, boss.tileRow + dy);
      }
    } else if (event.code === 'Enter' || event.code === 'KeyE') {
      const near = ROLES.find((r) => {
        const ch = os.characters.get(r.agent);
        return ch && Math.abs(ch.tileCol - boss.tileCol) + Math.abs(ch.tileRow - boss.tileRow) <= 2;
      });
      if (near) window.parent.postMessage({ type: 'finsight:role', role: near.id }, window.location.origin);
    }
  });
  // Boss không tự đi lang thang: chỉ đi khi người dùng điều khiển.
  setInterval(() => {
    const boss = office().characters.get(BOSS);
    if (boss) boss.wanderTimer = Number.POSITIVE_INFINITY;
  }, 200);
}

let started = false;

export async function mountFinsight(office: () => OfficeState) {
  if (started) return;
  started = true;
  await initBrowserMock();
  dispatchMockMessages();
  [{ agent: BOSS, name: 'Boss (bạn)' }, ...ROLES].forEach((role, i) => {
    send({ type: 'agentCreated', id: role.agent, nickname: role.name, directoryName: role.name, palette: i });
  });
  controlBoss(office);
  await refresh();
  setInterval(() => {
    if (!document.hidden) void refresh();
  }, 30000);
}
