// modules/passport.js — 「河东印记 · 运城 12 地标打卡护照」 (MIT, zero binary assets, zero dynamic lights).
// Tracks player proximity to 12 iconic Yuncheng landmarks, persists unlocked crimson-gold seals in
// localStorage, and renders a sleek frosted check-in drawer with one-click teleport.

export const PASSPORT_STAMPS = Object.freeze([
  { id: 'zhonglou', spot: 'zhonglou', name: '运城钟楼', seal: '钟', x: 0.0, z: 0.0, radius: 65, lore: '老城中轴原点，明代砖台木阁，四门通衢。' },
  { id: 'gulou', spot: 'gulou', name: '运城鼓楼', seal: '鼓', x: 320.0, z: -67.7, radius: 65, lore: '东街重檐歇山古建，晨钟暮鼓相映成趣。' },
  { id: 'gujie', spot: 'zhonglou', name: '盬街牌楼', seal: '盬', x: 152.0, z: 468.0, radius: 70, lore: '四柱三楼青砖琉璃双牌楼，市井烟火老街。' },
  { id: 'nanfeng', spot: 'nanfeng', name: '南风广场', seal: '凤', x: 568.3, z: -1432.5, radius: 95, lore: '取意舜帝《南风歌》，凤凰腾飞城市会客厅。' },
  { id: 'temple', spot: 'temple', name: '池神庙', seal: '池', x: 782.2, z: 826.4, radius: 90, lore: '卧云岗上三大殿勾心斗角，俯瞰七彩盐湖。' },
  { id: 'rainbow', spot: 'rainbow', name: '盐湖彩虹门', seal: '虹', x: 2024.6, z: 2514.7, radius: 95, lore: '跨度 52.5 m 双肋彩拱，跨湖堤路生态地标。' },
  { id: 'guandi', spot: 'guandi', name: '解州关帝庙', seal: '武', x: -13522.3, z: 11388.5, radius: 140, lore: '武庙之祖，崇宁殿盘龙石柱与春秋楼悬楼。' },
  { id: 'shundi', spot: 'shundi', name: '舜帝陵', seal: '德', x: -6791.3, z: -12058.0, radius: 160, lore: '中华德孝祖庭，千米神道苍柏与皇城轴线。' },
  { id: 'museum', spot: 'museum', name: '运城博物馆', seal: '博', x: 3240.8, z: -2653.8, radius: 95, lore: '《大河之东》青铜圆鼎，浓缩河东五千年文明。' },
  { id: 'station', spot: 'station', name: '运城站', seal: '站', x: -546.5, z: -1291.0, radius: 95, lore: '1987 经典站房，深古铜关公雕塑迎宾广场。' },
  { id: 'northstation', spot: 'northstation', name: '运城北站', seal: '铁', x: -1222.9, z: -9386.6, radius: 110, lore: '大西高铁晋派重檐枢纽，畅通八方旅途。' },
  { id: 'airport', spot: 'airport', name: '盐湖国际机场', seal: '航', x: 4145.9, z: -11347.4, radius: 120, lore: '展翅钛银航站楼，河东腾飞空中门户。' },
]);

/** Pure helper returning the first unvisited stamp whose radius contains (px, pz), or null. */
export function findNearbyStamp(px, pz, visitedSet, stamps = PASSPORT_STAMPS) {
  if (!Number.isFinite(px) || !Number.isFinite(pz)) return null;
  for (const s of stamps) {
    if (visitedSet && visitedSet.has(s.id)) continue;
    if (Math.hypot(px - s.x, pz - s.z) <= s.radius) return s;
  }
  return null;
}

export function initPassport({ buttonEl, drawerEl, onTeleport, showToast, storageKey = 'yh_passport_v1' } = {}) {
  const visited = new Set();
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(storageKey) : null;
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) for (const id of arr) if (typeof id === 'string') visited.add(id);
    }
  } catch {}

  const save = () => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(storageKey, JSON.stringify([...visited]));
    } catch {}
  };

  const render = () => {
    const n = visited.size;
    const total = PASSPORT_STAMPS.length;
    if (buttonEl) buttonEl.textContent = `印记 ${n}/${total}`;
    if (!drawerEl) return;
    const pct = Math.round((n / total) * 100);
    drawerEl.innerHTML = `
      <div class="pp-head">
        <div><b>河东印记 · 运城护照</b><small>已点亮 ${n}/${total} 处地标 (${pct}%)</small></div>
        <div class="pp-bar"><i style="width:${pct}%"></i></div>
      </div>
      <div class="pp-grid">
        ${PASSPORT_STAMPS.map((s) => {
          const on = visited.has(s.id);
          return `<button class="pp-card${on ? ' on' : ''}" data-pp-spot="${s.spot}" data-pp-id="${s.id}">
            <span class="pp-seal">${s.seal}</span>
            <span class="pp-meta"><strong>${s.name}</strong><small>${s.lore}</small></span>
          </button>`;
        }).join('')}
      </div>`;
    drawerEl.querySelectorAll('.pp-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const spot = btn.dataset.ppSpot;
        close();
        if (spot && typeof onTeleport === 'function') onTeleport(spot);
      });
    });
  };

  const open = () => { render(); drawerEl?.classList.add('open'); buttonEl?.classList.add('on'); };
  const close = () => { drawerEl?.classList.remove('open'); buttonEl?.classList.remove('on'); };
  const toggle = () => (drawerEl?.classList.contains('open') ? close() : open());

  const checkPosition = (px, pz) => {
    const hit = findNearbyStamp(px, pz, visited);
    if (!hit) return null;
    visited.add(hit.id);
    save();
    render();
    if (typeof showToast === 'function') {
      showToast(`已点亮河东印记 · ${hit.name} (${visited.size}/${PASSPORT_STAMPS.length})`, hit.lore);
    }
    return hit;
  };

  render();

  const api = {
    get count() { return visited.size; },
    total: PASSPORT_STAMPS.length,
    unlocked: () => [...visited],
    checkPosition,
    open,
    close,
    toggle,
  };
  if (typeof window !== 'undefined') window.__yhPassport = api;
  return api;
}
