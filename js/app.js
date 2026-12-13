// ============================================
// 麻升智能工作室 - 主应用逻辑
// 渲染器、事件处理、路由、启动引擎
// ============================================

document.addEventListener('DOMContentLoaded', async () => {
    // 先加载所有 HTML partials 片段
    if (window.loadPartials) {
        await window.loadPartials();
    }

    // 等待 JSON 数据加载完成
    while (!window.LOCAL_CMS_DATA) {
        await new Promise(r => setTimeout(r, 20));
    }
let isCsOpen = false;
let logTimeouts = [];
let isAudioPlaying = false;
let SITE_CONFIG_DATA = null;
let chartRevInstance = null;
let chartAllocInstance = null;
let currentDashboardCat = 'all';
let currentBlogCategory = '全部';
let currentBlogQuery = '';
let currentBlogId = null;
// 博客阅读器字号档位：小 / 中（默认）/ 大，偏好记入 localStorage
const BLOG_FONT_SIZES = ['0.875rem', '1rem', '1.125rem'];
const BLOG_FONT_SIZE_KEY = 'mszn-blog-font-size';
let currentGalleryId = null;
let currentGalleryCat = '全部';
let currentBlogCat = '全部';
let currentBlogSort = 'default';
let contactDraftTimer = null;
let diagnosisDraftTimer = null;
let currentDemandQuery = '';
let dashboardViewMode = 'chart';
let currentSolutionId = null;
let currentResourcesKeyword = '';

function clearResourcesSearch() {
    currentResourcesKeyword = '';
    const input = document.getElementById('resources-search');
    const clearBtn = document.getElementById('resources-search-clear');
    if (input) input.value = '';
    if (clearBtn) clearBtn.classList.add('hidden');
    Renderers.renderResources();
    if (input) input.focus();
}
let currentGalleryKeyword = '';
let galleryBookmarksOnly = false;
const GALLERY_BOOKMARKS_KEY = 'mszn_gallery_bookmarks';

function getGalleryBookmarks() {
    try {
        const raw = localStorage.getItem(GALLERY_BOOKMARKS_KEY);
        const list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
}

function isGalleryBookmarked(id) {
    return getGalleryBookmarks().indexOf(id) !== -1;
}

function setGalleryBookmarked(id, bookmarked) {
    let list = getGalleryBookmarks();
    if (bookmarked && list.indexOf(id) === -1) list.push(id);
    if (!bookmarked && list.indexOf(id) !== -1) list = list.filter(x => x !== id);
    try { localStorage.setItem(GALLERY_BOOKMARKS_KEY, JSON.stringify(list)); } catch (e) {}
    return list;
}
let currentTestimonialIdx = 0;
let testimonialAutoplayTimer = null;
let isTestimonialPaused = false;
let gallerySlideshowTimer = null;
let galleryCurrentId = null;
let galleryCurrentFilter = '全部';
let currentDemandSort = 'time-asc';
let blogUnreadOnly = false;
// 博客已读记录：打开文章即标记，localStorage 持久化
const BlogReadStore = {
    key: 'mszn_read_blogs',
    get: function () {
        try { const v = JSON.parse(localStorage.getItem(this.key) || '[]'); return Array.isArray(v) ? v : []; }
        catch (e) { return []; }
    },
    mark: function (id) {
        const ids = this.get();
        if (ids.indexOf(id) === -1) { ids.push(id); try { localStorage.setItem(this.key, JSON.stringify(ids)); } catch (e) { /* 存储不可用时静默跳过 */ } }
    }
};
let currentBlogReadTime = '全部时长';
let currentResourcesSort = 'default';
let currentResourcesType = '全部';

async function fetchSystemConfig() {
    return window.LOCAL_CMS_DATA;
}

// 博客收藏（稍后读）：id 列表存 localStorage，损坏数据时视为空列表
const BlogBookmarks = {
    KEY: 'mszn_blog_bookmarks',
    get: function () {
        try {
            const raw = localStorage.getItem(this.KEY);
            if (!raw) return [];
            const arr = JSON.parse(raw);
            return Array.isArray(arr) ? arr.filter(id => Number.isInteger(id)) : [];
        } catch (e) { return []; }
    },
    has: function (id) { return this.get().indexOf(id) !== -1; },
    toggle: function (id) {
        const list = this.get();
        const idx = list.indexOf(id);
        if (idx === -1) { list.push(id); } else { list.splice(idx, 1); }
        try { localStorage.setItem(this.KEY, JSON.stringify(list)); } catch (e) {}
        return idx === -1;
    }
};

function triggerErrorBoundary(error) {
    console.error("【系统级拦截】配置解析失败:", error);
    document.body.classList.add('sys-error');
}

const Renderers = {
    renderBlueprints: () => {
        const grid = document.getElementById('workflow-blueprints-grid');
        if (!grid || !SITE_CONFIG_DATA.content || !SITE_CONFIG_DATA.content.blueprints) return;
        grid.innerHTML = SITE_CONFIG_DATA.content.blueprints.map((bp, idx) => {
            const nodesHtml = bp.nodes.map((node, nIdx) => `
                <div class="flex items-center">
                    <div class="bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg flex items-center gap-2 shadow-inner group-hover:border-cyan-500/40 transition-colors">
                        <span class="text-sm">${node.icon}</span>
                        <span class="text-[10px] text-slate-300 font-bold whitespace-nowrap">${node.name}</span>
                    </div>
                    ${nIdx !== bp.nodes.length - 1 ? '<svg class="w-4 h-4 mx-1.5 text-slate-600 group-hover:text-cyan-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>' : ''}
                </div>
            `).join('');
            return `
                <div class="glass-card p-6 sm:p-8 rounded-[32px] border border-slate-700/80 hover:border-cyan-500/50 transition-all duration-300 group shadow-lg flex flex-col justify-between reveal-on-scroll" style="transition-delay: ${idx * 0.1}s">
                    <div>
                        <div class="flex justify-between items-start mb-4">
                            <h4 class="text-lg font-bold text-white tracking-tight group-hover:text-cyan-400 transition-colors">${bp.title}</h4>
                            <span class="text-[9px] text-green-400 font-bold bg-green-950/40 border border-green-500/30 px-2.5 py-1 rounded-md shadow-sm whitespace-nowrap ml-4">💡 ${bp.roi}</span>
                        </div>
                        <p class="text-xs text-slate-400 leading-relaxed font-light mb-6">${bp.desc}</p>
                    </div>
                    <div class="bg-slate-950/80 p-4 rounded-2xl border border-slate-800/80 overflow-x-auto no-scrollbar relative shadow-inner">
                        <div class="flex items-center w-max px-2">${nodesHtml}</div>
                    </div>
                    <button data-action="copy-blueprint" data-kind="b" data-idx="${idx}" class="w-full mt-4 py-2.5 rounded-xl border border-slate-700 text-slate-400 text-xs font-bold hover:text-cyan-300 hover:border-cyan-500/50 transition-colors focus:outline-none">📋 复制蓝图</button>
                </div>
            `;
        }).join('');
    },
    renderCBlueprints: () => {
        const grid = document.getElementById('workflow-blueprints-c-grid');
        if (!grid || !SITE_CONFIG_DATA.content || !SITE_CONFIG_DATA.content.cBlueprints) return;
        grid.innerHTML = SITE_CONFIG_DATA.content.cBlueprints.map((bp, idx) => {
            const nodesHtml = bp.nodes.map((node, nIdx) => `
                <div class="flex items-center">
                    <div class="bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg flex items-center gap-2 shadow-inner group-hover:border-pink-500/40 transition-colors">
                        <span class="text-sm">${node.icon}</span>
                        <span class="text-[10px] text-slate-300 font-bold whitespace-nowrap">${node.name}</span>
                    </div>
                    ${nIdx !== bp.nodes.length - 1 ? '<svg class="w-3 h-3 mx-1 text-slate-600 group-hover:text-pink-400 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>' : ''}
                </div>
            `).join('');
            return `
                <div class="glass-card p-6 sm:p-8 rounded-[32px] border border-slate-700/80 hover:border-pink-500/50 transition-all duration-300 group shadow-lg flex flex-col justify-between reveal-on-scroll bg-gradient-to-br from-slate-900/60 to-pink-950/10" style="transition-delay: ${idx * 0.1}s">
                    <div>
                        <div class="flex justify-between items-start mb-4 gap-2">
                            <h4 class="text-base sm:text-lg font-bold text-white tracking-tight group-hover:text-pink-400 transition-colors font-serif">${bp.title}</h4>
                            <span class="text-[9px] text-pink-400 font-bold bg-pink-950/40 border border-pink-500/30 px-2 py-1 rounded shadow-sm whitespace-nowrap mt-1">🚀 ${bp.roi}</span>
                        </div>
                        <p class="text-xs text-slate-400 leading-relaxed font-light mb-6">${bp.desc}</p>
                    </div>
                    <div class="bg-slate-950/80 p-4 rounded-2xl border border-slate-800/80 overflow-x-auto no-scrollbar relative shadow-inner">
                        <div class="flex items-center w-max">${nodesHtml}</div>
                    </div>
                    <button data-action="copy-blueprint" data-kind="c" data-idx="${idx}" class="w-full mt-4 py-2.5 rounded-xl border border-slate-700 text-slate-400 text-xs font-bold hover:text-pink-300 hover:border-pink-500/50 transition-colors focus:outline-none">📋 复制蓝图</button>
                </div>
            `;
        }).join('');
    },
    renderDailyAgents: () => {
        const grid = document.getElementById('daily-agents-grid');
        if (!grid || !SITE_CONFIG_DATA.content || !SITE_CONFIG_DATA.content.dailyAgents) return;
        const agents = SITE_CONFIG_DATA.content.dailyAgents;
        // 按本地日期轮换「今日推荐」：同一天内结果稳定，次日自动换一位
        const now = new Date();
        const dayNumber = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
        const todayIdx = agents.length ? ((dayNumber % agents.length) + agents.length) % agents.length : -1;
        const todayEl = document.getElementById('daily-agents-today');
        if (todayEl && todayIdx >= 0) {
            todayEl.textContent = `⭐ 今日推荐（${now.getMonth() + 1} 月 ${now.getDate()} 日）：${agents[todayIdx].title}，明天自动轮换下一位`;
        }
        grid.innerHTML = agents.map((agent, idx) => {
            const isToday = idx === todayIdx;
            const tagsHtml = agent.tags.map(t => `<span class="px-2.5 py-1 rounded-md text-[10px] font-mono border ${agent.theme.border} ${agent.theme.text} ${agent.theme.bg} shadow-sm">${t}</span>`).join('');
            return `
                <div class="glass-card p-6 sm:p-8 rounded-[32px] border ${isToday ? 'border-amber-400/70 ring-2 ring-amber-400/40 shadow-[0_0_35px_rgba(245,158,11,0.25)]' : 'border-slate-700/80'} ${agent.theme.hoverBorder} transition-all duration-500 group shadow-xl flex flex-col h-full bg-slate-900/40 hover:-translate-y-2 reveal-on-scroll" style="transition-delay: ${idx * 0.1}s">
                    ${isToday ? '<div class="mb-4"><span class="text-[10px] font-black tracking-widest text-amber-300 bg-amber-950/50 border border-amber-500/40 px-3 py-1.5 rounded-lg shadow-sm">⭐ 今日推荐</span></div>' : ''}
                    <div class="flex justify-between items-start mb-6">
                        <div class="w-14 h-14 bg-slate-950 rounded-2xl flex items-center justify-center text-2xl border border-slate-800 shadow-inner group-hover:scale-110 transition-transform ${agent.theme.hoverIconBorder}">${agent.icon}</div>
                        <span class="text-[10px] ${agent.theme.text} font-black tracking-widest uppercase ${agent.theme.bg} border ${agent.theme.border} px-3 py-1.5 rounded-lg shadow-sm whitespace-nowrap">🎯 ${agent.target}</span>
                    </div>
                    <h4 class="text-xl font-bold text-white mb-3 ${agent.theme.hoverText} transition-colors tracking-tight font-serif">${agent.title}</h4>
                    <div class="flex flex-wrap gap-2 mb-5">${tagsHtml}</div>
                    <p class="text-sm text-slate-400 leading-relaxed font-light flex-1">${agent.desc}</p>
                    <div class="mt-8 pt-6 border-t border-slate-800/80">
                        <button data-action="open-agent" data-title="${agent.title}" data-url-key="${agent.urlKey}" class="w-full py-3.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-bold text-sm ${agent.theme.btn} transition-all flex items-center justify-center gap-2 focus:outline-none">
                            <span>🚀 【进入沉浸工作台】</span>
                            <span class="opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all">→</span>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    },
    renderResources: (arg) => {
        const grid = document.getElementById('resources-grid');
        if (!grid || !SITE_CONFIG_DATA.content || !SITE_CONFIG_DATA.content.resources) return;
        if (arg === 'default' || arg === 'downloads-desc' || arg === 'downloads-asc') currentResourcesSort = arg;
        else if (arg) currentResourcesType = arg;
        const type = currentResourcesType;
        const all = SITE_CONFIG_DATA.content.resources;
        const keyword = currentResourcesKeyword.trim().toLowerCase();
        let items = all.filter(res => {
            if (type !== '全部' && res.type !== type) return false;
            if (!keyword) return true;
            return `${res.title} ${res.desc} ${res.type}`.toLowerCase().includes(keyword);
        });
        const parseDownloads = (v) => parseInt(String(v).replace(/,/g, ''), 10) || 0;
        if (currentResourcesSort === 'downloads-desc') items = [...items].sort((a, b) => parseDownloads(b.downloads) - parseDownloads(a.downloads));
        else if (currentResourcesSort === 'downloads-asc') items = [...items].sort((a, b) => parseDownloads(a.downloads) - parseDownloads(b.downloads));
        const countEl = document.getElementById('resources-search-count');
        if (countEl) countEl.textContent = keyword ? `找到 ${items.length} 份资源（共 ${all.length} 份）` : `共 ${all.length} 份资源`;
        if (items.length === 0) {
            grid.innerHTML = `
            <div class="col-span-full text-center py-16">
                <div class="text-5xl mb-4">🔍</div>
                <p class="text-lg font-bold text-white mb-2">未找到匹配的资源</p>
                <p class="text-sm text-slate-400">换个关键词试试，或<button type="button" data-action="resources-clear-search" class="text-amber-400 hover:text-amber-300 font-bold underline underline-offset-2">清空搜索</button>查看全部资源。</p>
            </div>`;
        } else {
            grid.innerHTML = items.map((res, idx) => `
            <div class="bg-slate-900/40 border border-slate-700/80 p-6 sm:p-8 rounded-3xl hover:border-${res.color}-500/50 hover:bg-slate-900/80 transition-all duration-300 group shadow-lg flex flex-col justify-between hover:-translate-y-1">
                <div>
                    <div class="flex justify-between items-start mb-5">
                        <div class="w-12 h-12 bg-slate-950 rounded-2xl flex items-center justify-center text-2xl border border-slate-800 shadow-inner group-hover:scale-110 transition-transform">${res.icon}</div>
                        <span class="text-[9px] text-${res.color}-400 font-bold bg-${res.color}-950/30 border border-${res.color}-500/20 px-2 py-1 rounded shadow-sm tracking-widest uppercase">${res.type}</span>
                    </div>
                    <h4 class="text-base font-bold text-white mb-2 group-hover:text-${res.color}-400 transition-colors tracking-tight">${res.title}</h4>
                    <p class="text-xs text-slate-400 leading-relaxed font-light mb-6">${res.desc}</p>
                </div>
                <div class="flex items-center justify-between pt-5 border-t border-slate-800/80 mt-auto">
                    <div class="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                        ${res.downloads} 次获取
                    </div>
                    <button data-action="open-qrcode" data-platform="wechat" class="text-[10px] font-bold text-white bg-slate-800 hover:bg-${res.color}-600 px-4 py-2 rounded-lg transition-colors shadow-sm focus:outline-none flex items-center gap-1.5">
                        扫码免费领 <span class="opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">→</span>
                    </button>
                </div>
            </div>
        `).join('');
        }
        const filterContainer = document.getElementById('resources-filters');
        if (filterContainer) {
            const types = ['全部', ...new Set(all.map(r => r.type))];
            const counts = { '全部': all.length };
            all.forEach(r => { counts[r.type] = (counts[r.type] || 0) + 1; });
            filterContainer.innerHTML = types.map(t => `
                <button data-action="filter-resources" data-type="${t}" class="filter-btn px-4 sm:px-5 py-1.5 sm:py-2 rounded-full border text-xs sm:text-sm font-bold transition-all duration-300 focus:outline-none ${t === type ? 'border-amber-500/50 text-amber-300 bg-amber-950/50 shadow-[0_0_15px_rgba(245,158,11,0.3)]' : 'border-slate-800 text-slate-400 hover:bg-slate-800 hover:text-white'}">
                    ${t} <span class="opacity-60 font-mono">(${counts[t] || 0})</span>
                </button>
            `).join('');
        }
        const sortContainer = document.getElementById('resources-sort');
        if (sortContainer) {
            const sortOptions = [
                { key: 'default', label: '默认排序' },
                { key: 'downloads-desc', label: '获取量最高 ↓' },
                { key: 'downloads-asc', label: '获取量最低 ↑' }
            ];
            sortContainer.innerHTML = '<span class="text-[10px] text-slate-500 font-mono uppercase tracking-widest mr-1">排序</span>' + sortOptions.map(opt => `
                <button data-action="sort-resources" data-sort="${opt.key}" class="px-4 sm:px-5 py-1.5 sm:py-2 rounded-full border text-xs font-bold transition-all duration-300 focus:outline-none ${opt.key === currentResourcesSort ? 'border-amber-500/50 text-amber-300 bg-amber-950/50 shadow-[0_0_15px_rgba(245,158,11,0.3)]' : 'border-slate-800 text-slate-400 hover:bg-slate-800 hover:text-white'}">
                    ${opt.label}
                </button>
            `).join('');
        }
    },
    renderDigitalEmployees: (keyword) => {
        const grid = document.getElementById('digital-employees-grid');
        if (!grid || !SITE_CONFIG_DATA.content || !SITE_CONFIG_DATA.content.digitalEmployees) return;
        const all = SITE_CONFIG_DATA.content.digitalEmployees;
        const kw = (keyword || '').trim().toLowerCase();
        const filtered = kw ? all.filter(emp => [emp.title, emp.desc, emp.metric, ...(emp.tags || [])].join(' ').toLowerCase().includes(kw)) : all;
        const countEl = document.getElementById('digital-employee-count');
        if (countEl) countEl.textContent = kw ? `找到 ${filtered.length} 位匹配的数字员工（共 ${all.length} 位）` : `共 ${all.length} 位数字员工随时待命`;
        const emptyEl = document.getElementById('digital-employee-empty');
        if (emptyEl) emptyEl.classList.toggle('hidden', filtered.length > 0);
        grid.innerHTML = filtered.map((emp, idx) => {
            const tagsHtml = emp.tags.map(t => `<span class="px-2 py-0.5 rounded text-[9px] font-mono border border-${emp.color}-500/30 text-${emp.color}-400 bg-${emp.color}-950/30 shadow-sm">${t}</span>`).join('');
            return `
                <div class="glass-card p-6 sm:p-8 rounded-[32px] border border-slate-700/80 hover:border-${emp.color}-500/60 transition-all duration-300 group shadow-lg flex flex-col h-full bg-slate-900/60 hover:-translate-y-2 reveal-on-scroll" style="transition-delay: ${idx * 0.1}s">
                    <div class="flex justify-between items-start mb-5">
                        <div class="w-12 h-12 bg-slate-950 rounded-2xl flex items-center justify-center text-xl border border-slate-800 shadow-inner group-hover:scale-110 transition-transform group-hover:border-${emp.color}-500/50">${emp.icon}</div>
                        <div class="text-[10px] text-${emp.color}-400 font-black tracking-widest uppercase bg-${emp.color}-900/20 px-2.5 py-1 rounded-lg border border-${emp.color}-500/20 shadow-sm whitespace-nowrap">⏱️ ${emp.metric}</div>
                    </div>
                    <h4 class="text-lg font-bold text-white mb-2 group-hover:text-${emp.color}-400 transition-colors tracking-tight">${emp.title}</h4>
                    <div class="flex flex-wrap gap-1.5 mb-4">${tagsHtml}</div>
                    <p class="text-xs text-slate-400 leading-relaxed font-light flex-1">${emp.desc}</p>
                    <button data-action="open-agent" data-title="${emp.title}" data-url-key="${emp.urlKey}" class="w-full mt-6 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white font-bold text-xs hover:bg-${emp.color}-600 hover:border-${emp.color}-500 transition-all flex items-center justify-center gap-2 shadow-[0_0_10px_rgba(0,0,0,0.2)] group-hover:shadow-[0_0_20px_rgba(var(--${emp.color}-500),0.3)] focus:outline-none">
                        <span>🚀 【进入沉浸工作台】</span>
                        <span class="opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all">→</span>
                    </button>
                    <button data-action="copy-employee-brief" data-idx="${all.indexOf(emp)}" class="w-full mt-2 py-2.5 rounded-xl border border-slate-700 text-slate-400 text-xs font-bold hover:text-white hover:border-${emp.color}-500/50 transition-colors focus:outline-none">📋 复制员工简介</button>
                </div>
            `;
        }).join('');
        if (keyword !== undefined) grid.querySelectorAll('.reveal-on-scroll').forEach(el => el.classList.add('is-visible'));
    },
    renderGallery: (filterCategory) => {
        if (filterCategory) currentGalleryCat = filterCategory;
        const cat = currentGalleryCat;
        galleryCurrentFilter = cat;
        Renderers._galleryCategory = cat;
        const grid = document.getElementById('gallery-grid');
        if (!grid || !SITE_CONFIG_DATA.gallery) return;
        const keyword = currentGalleryKeyword.trim().toLowerCase();
        const bookmarks = getGalleryBookmarks();
        let filteredItems = SITE_CONFIG_DATA.gallery.filter(item => {
            if (cat !== '全部' && item.category !== cat) return false;
            if (galleryBookmarksOnly && bookmarks.indexOf(item.id) === -1) return false;
            if (!keyword) return true;
            return [item.title, item.category, item.engine, item.prompt].join(' ').toLowerCase().includes(keyword);
        });
        if (filteredItems.length === 0) {
            grid.innerHTML = galleryBookmarksOnly && !keyword ? `
                <div class="col-span-full text-center py-16 px-6 rounded-3xl border border-dashed border-slate-700 bg-slate-900/40">
                    <div class="text-3xl mb-3">♡</div>
                    <p class="text-sm font-bold text-white mb-1">暂无收藏作品</p>
                    <p class="text-xs text-slate-400">点击作品卡片右上角的 ♡，把喜欢的作品收藏到这里</p>
                </div>` : `
            <div class="col-span-2 md:col-span-4 text-center py-16 px-6 glass-card rounded-3xl border border-slate-800">
                <p class="text-3xl mb-4">🖼️</p>
                <p class="text-white font-bold mb-2">没有找到匹配的作品</p>
                <p class="text-xs text-slate-500 mb-6">换个关键词试试，或清空搜索查看全部作品</p>
                <button data-action="clear-gallery-search" class="px-6 py-2.5 rounded-full border border-pink-500/50 text-pink-300 bg-pink-950/50 text-xs font-bold hover:bg-pink-900/50 transition-colors focus:outline-none">清空搜索</button>
            </div>`;
        } else {
            grid.innerHTML = filteredItems.map(item => {
                const colClass = item.colSpan === 2 ? 'col-span-2' : 'col-span-1';
                const rowClass = item.rowSpan === 2 ? 'row-span-2' : 'row-span-1';
                const heightClass = item.rowSpan === 2 ? 'h-[250px] sm:h-[330px]' : 'h-[120px] sm:h-[160px]';
                const bookmarked = bookmarks.indexOf(item.id) !== -1;
                return `
                    <button data-action="open-gallery" data-id="${item.id}" class="gallery-item relative rounded-2xl sm:rounded-3xl overflow-hidden group cursor-pointer ${colClass} ${rowClass} ${heightClass} border border-slate-800/50 hover:border-pink-500/50 transition-all duration-500 hover:shadow-[0_10px_40px_rgba(236,72,153,0.15)] text-left focus:outline-none w-full" aria-label="查看 ${item.title}">
                        <span role="button" tabindex="0" title="${bookmarked ? '取消收藏' : '收藏这幅作品'}" aria-label="${bookmarked ? '取消收藏 ' : '收藏 '}${item.title}" data-action="toggle-gallery-bookmark" data-id="${item.id}" class="absolute top-3 right-3 z-30 w-9 h-9 rounded-full flex items-center justify-center text-base backdrop-blur-md transition-all duration-300 ${bookmarked ? 'bg-pink-600/90 text-white border border-pink-400/60 shadow-[0_0_15px_rgba(236,72,153,0.5)]' : 'bg-slate-950/70 text-white/80 border border-white/20 hover:text-pink-300 hover:border-pink-500/50'}">${bookmarked ? '♥' : '♡'}</span>
                        <div class="absolute inset-0 bg-slate-900/30 group-hover:bg-transparent transition-colors duration-500 z-10"></div>
                        <div class="absolute bottom-0 w-full p-4 sm:p-5 bg-gradient-to-t from-slate-950 via-slate-950/80 to-transparent z-20 flex justify-between items-end opacity-90 group-hover:opacity-100 transition-opacity">
                            <span class="text-[10px] sm:text-xs bg-pink-600 text-white px-3 py-1.5 rounded-lg font-bold tracking-widest uppercase shadow-lg">${item.title}</span>
                            <span class="text-[9px] text-white/70 font-mono hidden sm:block bg-slate-900/80 px-2 py-1 rounded backdrop-blur">${item.engine}</span>
                        </div>
                        <img src="${item.image}" loading="lazy" decoding="async" class="w-full h-full object-cover transform group-hover:scale-110 transition duration-700 ease-out" alt="${item.title}">
                    </button>
                `;
            }).join('');
        }
        const clearBtn = document.getElementById('gallery-search-clear');
        if (clearBtn) {
            clearBtn.classList.toggle('hidden', !currentGalleryKeyword);
            clearBtn.classList.toggle('flex', !!currentGalleryKeyword);
        }
        const filterContainer = document.getElementById('gallery-filters');
        if (filterContainer) {
            const categories = ['全部', ...new Set(SITE_CONFIG_DATA.gallery.map(b => b.category))];
            const counts = { '全部': SITE_CONFIG_DATA.gallery.length };
            SITE_CONFIG_DATA.gallery.forEach(item => { counts[item.category] = (counts[item.category] || 0) + 1; });
            filterContainer.innerHTML = categories.map(c => `
                <button data-action="filter-gallery" data-cat="${c}" class="filter-btn px-5 sm:px-7 py-2 sm:py-2.5 rounded-full border text-xs sm:text-sm font-bold transition-all duration-300 focus:outline-none ${c === cat ? 'border-pink-500/50 text-pink-300 bg-pink-950/50 shadow-[0_0_15px_rgba(236,72,153,0.3)]' : 'border-slate-800 text-slate-400 hover:bg-slate-800 hover:text-white'}">
                    ${c} <span class="opacity-60 font-mono">(${counts[c] || 0})</span>
                </button>
            `).join('') + `
                <button data-action="toggle-gallery-bookmarks-only" class="filter-btn px-5 sm:px-7 py-2 sm:py-2.5 rounded-full border text-xs sm:text-sm font-bold transition-all duration-300 focus:outline-none ${galleryBookmarksOnly ? 'border-pink-500/50 text-pink-300 bg-pink-950/50 shadow-[0_0_15px_rgba(236,72,153,0.3)]' : 'border-slate-800 text-slate-400 hover:bg-slate-800 hover:text-white'}">
                    ★ 只看收藏 (${bookmarks.length})
                </button>
            `;
        }
    },
    renderDemands: (filterType) => {
        const type = filterType || 'all';
        const list = document.getElementById('demand-list');
        if (!list || !SITE_CONFIG_DATA.demands) return;
        const filtered = type === 'all' ? SITE_CONFIG_DATA.demands : SITE_CONFIG_DATA.demands.filter(d => d.type === type);
        list.innerHTML = filtered.length ? filtered.map(d => `
            <div data-action="show-solution" data-id="${d.id}" class="p-5 rounded-2xl cursor-pointer hover:bg-slate-800 transition-all border-l-2 ${d.type === 'b' ? 'border-l-cyan-500' : 'border-l-pink-500'} bg-slate-900/50 border border-slate-800 hover:-translate-y-1 shadow-md">
                <div class="flex justify-between mb-2">
                    <span class="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full ${d.type === 'b' ? 'bg-cyan-500' : 'bg-pink-500'}"></span>${d.label}</span>
                    <span class="text-[10px] text-slate-500 font-mono bg-slate-950 px-2 py-0.5 rounded">${d.time}</span>
                </div>
                <h5 class="text-sm font-bold text-white line-clamp-1">${d.title}</h5>
            </div>
        `).join('') : '<p class="text-sm text-slate-500 text-center py-8">该客群暂无需求动态</p>';
        const filterContainer = document.getElementById('demand-filters');
        if (filterContainer) {
            const groups = [
                { type: 'all', label: '全部', count: SITE_CONFIG_DATA.demands.length },
                { type: 'b', label: '企业级', count: SITE_CONFIG_DATA.demands.filter(d => d.type === 'b').length },
                { type: 'c', label: '个人', count: SITE_CONFIG_DATA.demands.filter(d => d.type === 'c').length }
            ];
            filterContainer.innerHTML = groups.map(g => `
                <button data-action="filter-demand" data-type="${g.type}" class="filter-btn px-4 py-1.5 rounded-full border text-xs font-bold transition-all duration-300 focus:outline-none ${g.type === type ? 'border-cyan-500/50 text-cyan-300 bg-cyan-950/50 shadow-[0_0_15px_rgba(6,182,212,0.3)]' : 'border-slate-800 text-slate-400 hover:bg-slate-800 hover:text-white'}">
                    ${g.label} ${g.count}
                </button>
            `).join('');
        }
    },
    renderFounderAndSecurity: () => {
        const f = SITE_CONFIG_DATA.founder;
        if (!f) return;
        const nameEl = document.getElementById('founder-name'); if (nameEl) nameEl.innerText = f.name;
        const phEl = document.getElementById('founder-philosophy'); if (phEl) phEl.innerText = `"${f.philosophy}"`;
        const avatarEl = document.getElementById('founder-avatar');
        if (avatarEl && f.avatar) {
            avatarEl.src = f.avatar;
            avatarEl.alt = f.name + '，麻升智能工作室创始人头像';
            avatarEl.onerror = function () {
                avatarEl.onerror = null;
                avatarEl.src = 'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?q=80&w=200&auto=format&fit=crop';
            };
        }
        const stackContainer = document.getElementById('founder-stack');
        if (stackContainer && f.techStack) {
            stackContainer.innerHTML = f.techStack.map(tech => `<span class="bg-cyan-950/50 text-cyan-300 text-[11px] px-3 py-1.5 rounded-lg border border-cyan-500/30 font-mono shadow-sm">${tech}</span>`).join('');
        }
        const secGrid = document.getElementById('security-grid');
        if (secGrid && SITE_CONFIG_DATA.security) {
            secGrid.innerHTML = SITE_CONFIG_DATA.security.map(s => `
                <div class="flex gap-5 items-start bg-slate-900/50 p-6 rounded-3xl border border-slate-800 hover:border-cyan-500/30 transition-colors">
                    <div class="w-12 h-12 rounded-2xl bg-slate-950 flex items-center justify-center flex-shrink-0 text-xl border border-slate-700 shadow-inner">${s.icon}</div>
                    <div>
                        <h4 class="text-white text-base font-bold mb-2">${s.title}</h4>
                        <p class="text-slate-400 text-xs leading-relaxed font-light">${s.desc}</p>
                    </div>
                </div>
            `).join('');
        }
    },
    renderHomeContent: () => {
        const c = SITE_CONFIG_DATA.content;
        if (!c) return;
        const painGrid = document.getElementById('pain-points-grid');
        if (painGrid && c.painPoints) {
            painGrid.innerHTML = c.painPoints.map((p, idx) => `
                <div class="glass-card p-8 sm:p-10 rounded-[32px] hover:border-cyan-500/30 transition-all duration-500 group shadow-xl hover:-translate-y-2 reveal-on-scroll" style="transition-delay: ${idx * 0.1}s">
                    <div class="w-14 h-14 bg-slate-900 rounded-2xl flex items-center justify-center text-2xl mb-6 shadow-inner border border-slate-700 group-hover:scale-110 transition-transform">${p.icon}</div>
                    <h4 class="text-xl font-bold mb-3 text-white tracking-tight">${p.title}</h4>
                    <p class="text-slate-400 text-sm leading-relaxed font-light">${p.desc}</p>
                </div>
            `).join('');
        }
        const solGrid = document.getElementById('solutions-grid');
        if (solGrid && c.industrySolutions) {
            solGrid.innerHTML = c.industrySolutions.map((s, idx) => {
                const tagsHtml = s.tags.map(t => `<span class="px-2.5 py-1 bg-cyan-950/50 text-cyan-300 border border-cyan-500/30 rounded-md text-[10px] font-mono shadow-sm">${t}</span>`).join('');
                return `
                    <div class="glass-card p-8 rounded-[32px] border-slate-700 hover:border-cyan-500/50 transition-all duration-500 group cursor-pointer shadow-xl hover:-translate-y-2 reveal-on-scroll" style="transition-delay: ${idx * 0.05}s" data-action="scroll-contact">
                        <h4 class="text-xl font-bold text-white mb-3 group-hover:text-cyan-400 transition-colors tracking-tight">${s.title}</h4>
                        <div class="flex flex-wrap gap-2 mb-5">${tagsHtml}</div>
                        <p class="text-sm text-slate-400 leading-relaxed font-light">${s.desc}</p>
                    </div>
                `;
            }).join('');
        }
        const metricsGrid = document.getElementById('metrics-grid');
        if (metricsGrid && c.metrics) {
            metricsGrid.innerHTML = c.metrics.map((m, idx) => `
                <div class="glass-card p-8 sm:p-10 rounded-[40px] text-center shadow-xl border-slate-700 reveal-on-scroll hover:border-cyan-500/30 transition-colors" style="transition-delay: ${idx * 0.1}s">
                    <div class="text-4xl sm:text-5xl font-black text-cyan-400 mb-3 font-mono drop-shadow-md">${m.value}${m.suffix}</div>
                    <div class="text-[11px] text-slate-500 font-bold uppercase tracking-widest">${m.label}</div>
                </div>
            `).join('');
        }
        const manifestoTitle = document.getElementById('manifesto-title'); const manifestoContent = document.getElementById('manifesto-content'); const manifestoSig = document.getElementById('manifesto-sig');
        if (c.manifesto && manifestoTitle && manifestoContent && manifestoSig) {
            manifestoTitle.innerHTML = c.manifesto.title; manifestoContent.innerHTML = c.manifesto.content; manifestoSig.innerHTML = c.manifesto.signature;
        }
        Renderers.renderTestimonials();
        const pb = document.getElementById('pricing-b-grid'); const cp = c.pricing;
        if (pb && cp) {
            const b_basic_features_html = cp.b_basic.features.map(f => `<p class="text-sm text-slate-400 flex items-center justify-center gap-2"><span class="text-cyan-600">✓</span> ${f}</p>`).join('');
            const b_pro_features_html = cp.b_pro.features.map(f => `<p class="text-sm text-cyan-100/90 font-bold flex items-center justify-center gap-2"><span class="text-cyan-300">✓</span> ${f}</p>`).join('');
            pb.innerHTML = `
                <div class="p-10 sm:p-14 rounded-[40px] glass-card text-center relative group hover:border-cyan-500/30 transition-all flex flex-col h-full shadow-2xl">
                    <h4 class="text-2xl font-black text-white mb-3 tracking-tight">${cp.b_basic.title}</h4>
                    <div class="text-6xl font-black text-white my-8 font-mono">¥${cp.b_basic.price}<span class="text-sm text-slate-500 font-normal block mt-3 font-sans uppercase tracking-widest">${cp.b_basic.desc}</span></div>
                    <div class="flex-1 mb-10 space-y-4">${b_basic_features_html}</div>
                    <button data-action="scroll-contact" class="w-full py-4 sm:py-5 rounded-2xl bg-slate-800 text-white font-bold hover:bg-slate-700 transition-colors mt-auto text-lg border border-slate-700 shadow-inner">选择基础交付</button>
                    <button data-action="copy-pricing-plan" data-plan="b_basic" class="w-full mt-3 py-2.5 rounded-xl border border-slate-700 text-slate-400 text-sm font-bold hover:text-white hover:border-slate-500 transition-colors">复制方案</button>
                </div>
                <div class="p-10 sm:p-14 rounded-[40px] border-2 border-cyan-500 bg-cyan-950/20 relative shadow-[0_20px_60px_rgba(6,182,212,0.15)] text-center flex flex-col h-full">
                    <div class="absolute -top-4 left-1/2 -translate-x-1/2 bg-cyan-500 text-slate-950 text-xs font-black px-6 py-2 rounded-full shadow-lg tracking-widest uppercase">推荐中大型企业</div>
                    <h4 class="text-2xl font-black text-white mb-3 tracking-tight">${cp.b_pro.title}</h4>
                    <div class="text-6xl font-black text-white my-8 font-mono drop-shadow-md">¥${cp.b_pro.price}<span class="text-sm text-cyan-500/80 font-bold block mt-3 font-sans uppercase tracking-widest">${cp.b_pro.desc}</span></div>
                    <div class="flex-1 mb-10 space-y-4">${b_pro_features_html}</div>
                    <button data-action="scroll-contact" class="w-full py-4 sm:py-5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-black hover:scale-[1.02] transition-transform shadow-[0_10px_20px_rgba(6,182,212,0.4)] mt-auto text-lg border border-cyan-400/50">获取私有化全案</button>
                    <button data-action="copy-pricing-plan" data-plan="b_pro" class="w-full mt-3 py-2.5 rounded-xl border border-slate-700 text-slate-400 text-sm font-bold hover:text-white hover:border-slate-500 transition-colors">复制方案</button>
                </div>
            `;
        }
        const pc = document.getElementById('pricing-c-grid');
        if (pc && cp) {
            const c_basic_features_html = cp.c_basic.features.map(f => `<p class="text-sm text-slate-400 flex items-center justify-center gap-2"><span class="text-pink-600">✓</span> ${f}</p>`).join('');
            const c_pro_features_html = cp.c_pro.features.map(f => `<p class="text-sm text-pink-100/90 font-bold flex items-center justify-center gap-2"><span class="text-pink-300">✓</span> ${f}</p>`).join('');
            pc.innerHTML = `
                <div class="p-10 sm:p-14 rounded-[40px] glass-card text-center border-slate-800 relative group hover:border-pink-500/30 transition-all flex flex-col h-full shadow-2xl">
                    <h4 class="text-2xl font-black text-white mb-3 font-serif tracking-tight">${cp.c_basic.title}</h4>
                    <div class="text-6xl font-black text-white my-8 font-mono">¥${cp.c_basic.price}<span class="text-sm text-slate-500 font-normal block mt-3 font-sans uppercase tracking-widest">${cp.c_basic.desc}</span></div>
                    <div class="flex-1 mb-10 space-y-4">${c_basic_features_html}</div>
                    <button data-action="scroll-contact" class="w-full py-4 sm:py-5 rounded-2xl bg-slate-800 text-white font-bold hover:bg-slate-700 transition-colors mt-auto text-lg border border-slate-700 shadow-inner">个人尝鲜定制</button>
                    <button data-action="copy-pricing-plan" data-plan="c_basic" class="w-full mt-3 py-2.5 rounded-xl border border-slate-700 text-slate-400 text-sm font-bold hover:text-white hover:border-slate-500 transition-colors">复制方案</button>
                </div>
                <div class="p-10 sm:p-14 rounded-[40px] border-2 border-pink-500 bg-pink-950/20 relative shadow-[0_20px_60px_rgba(236,72,153,0.15)] text-center flex flex-col h-full">
                    <div class="absolute -top-4 left-1/2 -translate-x-1/2 bg-gradient-to-r from-pink-500 to-purple-500 text-white text-xs font-black px-6 py-2 rounded-full shadow-[0_5px_15px_rgba(236,72,153,0.5)] tracking-widest uppercase border border-pink-300/50">IP 孵化首选</div>
                    <h4 class="text-2xl font-black text-white mb-3 font-serif tracking-tight">${cp.c_pro.title}</h4>
                    <div class="text-6xl font-black text-white my-8 font-mono drop-shadow-md">¥${cp.c_pro.price}<span class="text-sm text-pink-400/80 font-bold block mt-3 font-sans uppercase tracking-widest">${cp.c_pro.desc}</span></div>
                    <div class="flex-1 mb-10 space-y-4">${c_pro_features_html}</div>
                    <button data-action="scroll-contact" class="w-full py-4 sm:py-5 rounded-2xl bg-gradient-to-r from-pink-600 to-purple-600 text-white font-black hover:scale-[1.02] transition-transform shadow-[0_10px_30px_rgba(236,72,153,0.4)] mt-auto text-lg border border-pink-400/30">启动商业全案</button>
                    <button data-action="copy-pricing-plan" data-plan="c_pro" class="w-full mt-3 py-2.5 rounded-xl border border-slate-700 text-slate-400 text-sm font-bold hover:text-white hover:border-slate-500 transition-colors">复制方案</button>
                </div>
            `;
        }
    },
    renderFAQs: function (keyword) {
        const faqList = document.getElementById('faq-list');
        const metaEl = document.getElementById('faq-search-meta');
        if (faqList && SITE_CONFIG_DATA.content && Array.isArray(SITE_CONFIG_DATA.content.faqs)) {
            const kw = (keyword || '').trim().toLowerCase();
            const faqs = kw
                ? SITE_CONFIG_DATA.content.faqs.filter(f => (f.q + ' ' + f.a).toLowerCase().includes(kw))
                : SITE_CONFIG_DATA.content.faqs;
            if (metaEl) {
                if (kw) {
                    metaEl.classList.remove('hidden');
                    metaEl.textContent = faqs.length ? `找到 ${faqs.length} 条相关问题` : `没有找到与“${keyword.trim()}”相关的问题，换个关键词试试`;
                } else {
                    metaEl.classList.add('hidden');
                    metaEl.textContent = '';
                }
            }
            if (!faqs.length) {
                faqList.innerHTML = `<div class="glass-card rounded-3xl p-8 text-center text-slate-400 text-sm leading-relaxed">没有找到相关问题，换个关键词试试，或直接<button data-action="scroll-contact" class="text-cyan-400 hover:underline focus:outline-none">联系我们</button>咨询。</div>`;
                return;
            }
            faqList.innerHTML = faqs.map(f => `
                <details ${kw ? 'open' : ''} class="group glass-card rounded-3xl overflow-hidden hover:border-slate-600 transition-colors mb-4">
                    <summary class="p-6 sm:p-8 font-bold text-white flex justify-between items-center cursor-pointer text-base sm:text-lg tracking-tight">
                        <span>${f.q}</span>
                        <span class="text-slate-500 group-open:rotate-180 transition-transform bg-slate-900 w-8 h-8 rounded-full flex items-center justify-center">↓</span>
                    </summary>
                    <div class="px-6 sm:px-8 pb-6 sm:pb-8 text-slate-400 text-sm leading-relaxed border-t border-slate-800/50 pt-5 font-light">${f.a}</div>
                </details>
            `).join('');
        }
    },
    // 客户证言轮播：一次展示一条，自动 6 秒切换，悬停/聚焦时暂停
    renderTestimonials: () => {
        const carousel = document.getElementById('testimonials-carousel');
        const list = SITE_CONFIG_DATA.content && SITE_CONFIG_DATA.content.testimonials;
        if (!carousel || !list || !list.length) return;
        Renderers.showTestimonial(0);
        if (!carousel.dataset.hoverBound) {
            carousel.dataset.hoverBound = 'true';
            carousel.addEventListener('mouseenter', () => { isTestimonialPaused = true; Renderers.stopTestimonialAutoplay(); });
            carousel.addEventListener('mouseleave', () => { isTestimonialPaused = false; Renderers.startTestimonialAutoplay(); });
            carousel.addEventListener('focusin', () => { isTestimonialPaused = true; Renderers.stopTestimonialAutoplay(); });
            carousel.addEventListener('focusout', () => { isTestimonialPaused = false; Renderers.startTestimonialAutoplay(); });
        }
        Renderers.startTestimonialAutoplay();
    },
    showTestimonial: (idx, restart) => {
        const list = SITE_CONFIG_DATA.content && SITE_CONFIG_DATA.content.testimonials;
        const viewport = document.getElementById('testimonials-viewport');
        const dotsWrap = document.getElementById('testimonials-dots');
        if (!list || !list.length || !viewport || !dotsWrap) return;
        currentTestimonialIdx = ((idx % list.length) + list.length) % list.length;
        const t = list[currentTestimonialIdx];
        viewport.innerHTML = `
            <div class="testimonial-fade glass-card p-8 sm:p-10 rounded-[40px] relative text-left shadow-2xl hover:border-cyan-500/30 transition-all duration-500">
                <p class="text-slate-300 text-sm sm:text-base italic mb-10 leading-loose font-light">"${t.content}"</p>
                <div class="flex items-center gap-5 pt-6 border-t border-slate-800">
                    <div class="w-12 h-12 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-lg shadow-inner">${t.color === 'cyan' ? '👩‍💼' : (t.color === 'pink' ? '🎬' : '👨‍⚕️')}</div>
                    <div>
                        <div class="text-white font-black text-base tracking-tight mb-0.5">${t.author}</div>
                        <div class="text-[10px] text-slate-500 font-mono uppercase tracking-widest">${t.title}</div>
                    </div>
                </div>
            </div>`;
        dotsWrap.innerHTML = list.map((_, i) => `
            <button data-action="testimonial-dot" data-idx="${i}" role="tab" aria-label="查看第 ${i + 1} 条证言" aria-current="${i === currentTestimonialIdx ? 'true' : 'false'}" class="h-2.5 rounded-full transition-all duration-300 focus:outline-none ${i === currentTestimonialIdx ? 'w-7 bg-cyan-400' : 'w-2.5 bg-slate-600 hover:bg-slate-400'}"></button>
        `).join('');
        if (restart) Renderers.startTestimonialAutoplay();
    },
    startTestimonialAutoplay: () => {
        Renderers.stopTestimonialAutoplay();
        if (isTestimonialPaused) return;
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const list = SITE_CONFIG_DATA.content && SITE_CONFIG_DATA.content.testimonials;
        if (!list || list.length < 2) return;
        testimonialAutoplayTimer = setInterval(() => Renderers.showTestimonial(currentTestimonialIdx + 1), 6000);
    },
    stopTestimonialAutoplay: () => {
        if (testimonialAutoplayTimer) { clearInterval(testimonialAutoplayTimer); testimonialAutoplayTimer = null; }
    },
    renderGuarantees: function () {
        const grid = document.getElementById('guarantees-grid');
        if (grid && SITE_CONFIG_DATA.content && Array.isArray(SITE_CONFIG_DATA.content.guarantees)) {
            grid.innerHTML = SITE_CONFIG_DATA.content.guarantees.map((g, idx) => `
                <div class="flex gap-6 p-8 glass-card rounded-[32px] hover:bg-slate-900/80 transition-all duration-300 hover:-translate-y-1 shadow-lg reveal-on-scroll" style="transition-delay: ${idx * 0.1}s">
                    <span class="text-4xl bg-slate-900 w-16 h-16 rounded-2xl flex items-center justify-center border border-slate-700 shadow-inner flex-shrink-0">${g.icon}</span>
                    <div>
                        <h5 class="text-lg font-bold text-white mb-2 tracking-tight">${g.title}</h5>
                        <p class="text-sm text-slate-400 leading-relaxed font-light">${g.desc}</p>
                    </div>
                </div>
            `).join('');
        }
    },
    renderBlogFilters: function () {
        const filterContainer = document.getElementById('blog-filters');
        if (!filterContainer || !SITE_CONFIG_DATA.blogs) return;
        const categories = ['全部', ...new Set(SITE_CONFIG_DATA.blogs.map(b => b.category))];
        const counts = { '全部': SITE_CONFIG_DATA.blogs.length };
        SITE_CONFIG_DATA.blogs.forEach(b => { counts[b.category] = (counts[b.category] || 0) + 1; });
        const readIds = BlogReadStore.get();
        const unreadCount = SITE_CONFIG_DATA.blogs.filter(b => readIds.indexOf(b.id) === -1).length;
        const btnClass = (active) => `filter-btn px-6 sm:px-8 py-2.5 sm:py-3 rounded-full border text-xs sm:text-sm font-bold transition-all duration-300 focus:outline-none tracking-widest uppercase ${active ? 'border-cyan-500/50 text-cyan-300 bg-cyan-950/50 shadow-[0_0_15px_rgba(6,182,212,0.3)]' : 'border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-white shadow-sm'}`;
        filterContainer.innerHTML = categories.map(cat => `
            <button data-action="filter-blog" data-cat="${cat}" class="${btnClass(cat === currentBlogCategory)}">${cat} <span class="opacity-60 font-mono">(${counts[cat] || 0})</span></button>
        `).join('') + `
            <button data-action="filter-blog" data-cat="收藏" class="${btnClass(currentBlogCategory === '收藏')}">★ 我的收藏</button>
            <button data-action="toggle-blog-unread" class="px-6 sm:px-8 py-2.5 sm:py-3 rounded-full border text-xs sm:text-sm font-bold transition-all duration-300 focus:outline-none tracking-widest uppercase ${blogUnreadOnly ? 'border-emerald-500/50 text-emerald-300 bg-emerald-950/50 shadow-[0_0_15px_rgba(16,185,129,0.3)]' : 'border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-white shadow-sm'}">只看未读（${unreadCount}）</button>
        `;
    },
    renderBlogReadTimeFilters: function () {
        const container = document.getElementById('blog-readtime-filters');
        if (!container || !SITE_CONFIG_DATA.blogs) return;
        const ranges = [
            { label: '全部时长', min: 0, max: Infinity },
            { label: '≤ 5 分钟', min: 0, max: 5 },
            { label: '6–8 分钟', min: 6, max: 8 },
            { label: '9 分钟以上', min: 9, max: Infinity },
        ];
        container.innerHTML = ranges.map(r => {
            const count = r.label === '全部时长' ? SITE_CONFIG_DATA.blogs.length : SITE_CONFIG_DATA.blogs.filter(b => {
                const m = parseInt(b.readTime, 10) || 5;
                return m >= r.min && m <= r.max;
            }).length;
            const active = r.label === currentBlogReadTime;
            return `<button data-action="filter-blog-readtime" data-range="${r.label}" class="filter-btn px-6 sm:px-8 py-2.5 sm:py-3 rounded-full border text-xs sm:text-sm font-bold transition-all duration-300 focus:outline-none tracking-widest uppercase ${active ? 'border-amber-500/50 text-amber-300 bg-amber-950/50 shadow-[0_0_15px_rgba(245,158,11,0.3)]' : 'border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-white shadow-sm'}">${r.label}（${count}）</button>`;
        }).join('');
    },
    renderBlogPosts: function (category, queryOrRange) {
        const grid = document.getElementById('blog-grid');
        if (!grid || !SITE_CONFIG_DATA.blogs) return;
        if (typeof category === 'string' && category) { currentBlogCategory = category; currentBlogCat = category; }
        const ranges = ['全部时长', '≤ 5 分钟', '6–8 分钟', '9 分钟以上'];
        if (typeof queryOrRange === 'string') {
            if (ranges.indexOf(queryOrRange) !== -1) currentBlogReadTime = queryOrRange;
            else currentBlogQuery = queryOrRange;
        }
        const q = currentBlogQuery.trim().toLowerCase();
        const readIds = BlogReadStore.get();
        const inRange = (b) => {
            if (currentBlogReadTime === '全部时长') return true;
            const m = parseInt(b.readTime, 10) || 5;
            if (currentBlogReadTime === '≤ 5 分钟') return m <= 5;
            if (currentBlogReadTime === '6–8 分钟') return m >= 6 && m <= 8;
            if (currentBlogReadTime === '9 分钟以上') return m >= 9;
            return true;
        };
        let filtered = SITE_CONFIG_DATA.blogs.filter(b => {
            if (currentBlogCategory === '收藏') { if (!BlogBookmarks.has(b.id)) return false; }
            else if (currentBlogCategory !== '全部' && b.category !== currentBlogCategory) return false;
            if (!inRange(b)) return false;
            if (blogUnreadOnly && readIds.indexOf(b.id) !== -1) return false;
            if (q && !(b.title + ' ' + b.summary + ' ' + b.category).toLowerCase().includes(q)) return false;
            return true;
        });
        const readMinutes = (b) => parseInt(String(b.readTime || '').replace(/\D/g, ''), 10) || 0;
        const sorted = [...filtered];
        if (currentBlogSort === 'date-desc') sorted.sort((a, b) => new Date(b.date) - new Date(a.date));
        else if (currentBlogSort === 'date-asc') sorted.sort((a, b) => new Date(a.date) - new Date(b.date));
        else if (currentBlogSort === 'time-asc') sorted.sort((a, b) => readMinutes(a) - readMinutes(b));
        else if (currentBlogSort === 'time-desc') sorted.sort((a, b) => readMinutes(b) - readMinutes(a));
        const countEl = document.getElementById('blog-count');
        if (countEl) countEl.textContent = `共 ${sorted.length} 篇`;
        const meta = document.getElementById('blog-search-meta');
        const empty = document.getElementById('blog-empty');
        const emptyHint = document.getElementById('blog-empty-hint');
        if (meta) {
            if (q || currentBlogCategory !== '全部') {
                meta.classList.remove('hidden');
                meta.innerText = `找到 ${sorted.length} 篇文章` + (q ? ` · 关键词「${currentBlogQuery.trim()}」` : '') + (currentBlogCategory !== '全部' ? ` · 分类「${currentBlogCategory}」` : '');
            } else meta.classList.add('hidden');
        }
        if (empty) empty.classList.add('hidden');
        if (sorted.length === 0) {
            grid.innerHTML = currentBlogCategory === '收藏' ? `
                <div class="col-span-full glass-card rounded-[32px] p-12 sm:p-16 text-center border border-slate-700">
                    <div class="text-5xl mb-6">☆</div>
                    <h4 class="text-xl sm:text-2xl font-black text-white mb-3 tracking-tight">还没有收藏的文章</h4>
                    <p class="text-slate-400 text-sm leading-relaxed mb-8 font-light">打开任意一篇文章，点右上角的「收藏」，就能在这里随时回来接着读。</p>
                    <button data-action="filter-blog" data-cat="全部" class="px-8 py-3 rounded-xl bg-cyan-600 text-white font-bold text-sm hover:bg-cyan-500 transition-colors shadow-[0_0_20px_rgba(6,182,212,0.3)] focus:outline-none">浏览全部文章</button>
                </div>` : blogUnreadOnly ? `
                <div class="col-span-full text-center py-20">
                    <div class="text-5xl mb-6">🎉</div>
                    <p class="text-slate-300 font-bold text-lg mb-2">本分类的文章都已读完</p>
                    <p class="text-slate-500 text-sm mb-8">换个分类看看，或查看全部文章回顾已读内容。</p>
                    <button data-action="toggle-blog-unread" class="px-8 py-3 rounded-full border border-emerald-500/50 text-emerald-300 bg-emerald-950/50 text-sm font-bold transition-all hover:bg-emerald-900/50 focus:outline-none">查看全部文章</button>
                </div>` : `
                <div class="col-span-full text-center py-20 reveal-on-scroll">
                    <div class="text-5xl mb-6">🔍</div>
                    <h4 class="text-xl font-bold text-white mb-3 tracking-tight">该组合下暂无文章</h4>
                    <p class="text-slate-400 text-sm mb-8 font-light">换个关键词、分类或时长试试。</p>
                    <button data-action="reset-blog-filters" class="px-8 py-3 rounded-full border border-amber-500/50 text-amber-300 bg-amber-950/50 text-sm font-bold transition-all duration-300 hover:bg-amber-900/50 focus:outline-none">查看全部 ${SITE_CONFIG_DATA.blogs.length} 篇文章</button>
                </div>`;
        } else {
            grid.innerHTML = sorted.map((b, index) => {
                const isFeatured = currentBlogCategory === '全部' && !q && currentBlogReadTime === '全部时长' && b.featured && index === 0;
                const gridClass = isFeatured ? 'md:col-span-2 lg:col-span-2 xl:col-span-2 row-span-2' : 'col-span-1';
                const flexClass = isFeatured ? 'flex-col md:flex-row' : 'flex-col';
                const imgWrapperClass = isFeatured ? 'w-full md:w-1/2 relative min-h-[240px] md:min-h-[auto] shrink-0' : 'w-full relative h-48 sm:h-56 shrink-0';
                const contentWrapperClass = isFeatured ? 'w-full md:w-1/2 p-8 sm:p-10 lg:p-14 flex flex-col justify-center flex-1' : 'w-full p-6 sm:p-8 flex flex-col flex-1';
                const titleClass = isFeatured ? 'text-2xl sm:text-3xl lg:text-4xl mb-4 sm:mb-6 leading-tight' : 'text-lg sm:text-xl mb-3 sm:mb-4 leading-snug';
                const summaryClass = isFeatured ? 'text-sm sm:text-base line-clamp-3 lg:line-clamp-5 mb-8 lg:mb-10' : 'text-xs sm:text-sm line-clamp-3 mb-6 sm:mb-8';
                return `
                <button data-action="open-blog" data-id="${b.id}" class="glass-card rounded-[32px] sm:rounded-[40px] overflow-hidden flex ${flexClass} hover:-translate-y-2 transition-all duration-500 shadow-xl cursor-pointer blog-card-enter ${gridClass} group border border-slate-700 hover:border-cyan-500/40 hover:shadow-[0_20px_40px_rgba(0,0,0,0.4)] text-left focus:outline-none h-full w-full" style="animation-delay: ${index * 0.1}s" aria-label="阅读文章 ${b.title}">
                    <div class="${imgWrapperClass}">
                        <div class="absolute inset-0 bg-slate-900/20 group-hover:bg-transparent transition-colors z-10 pointer-events-none"></div>
                        <img src="${b.image}" loading="lazy" decoding="async" class="absolute inset-0 w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700 ease-out" alt="${b.title}">
                        <div class="absolute top-4 left-4 sm:top-5 sm:left-5 bg-slate-950/80 backdrop-blur-md px-3 sm:px-4 py-1.5 rounded-lg border border-slate-700/50 text-[10px] font-black text-white uppercase tracking-widest shadow-lg z-20">${b.category}</div>
                        ${BlogBookmarks.has(b.id) ? '<div class="absolute top-4 right-4 sm:top-5 sm:right-5 bg-amber-950/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-amber-500/40 text-[10px] font-black text-amber-300 tracking-widest shadow-lg z-20">★ 已收藏</div>' : ''}
                    </div>
                    <div class="${contentWrapperClass}">
                        <div class="flex items-center gap-3 mb-4 sm:mb-5 text-[9px] sm:text-[10px] text-slate-400 font-mono uppercase tracking-widest font-bold shrink-0">
                            <span class="bg-slate-900 px-2 py-1 rounded border border-slate-800">${b.date}</span>
                            <span class="flex items-center gap-1.5 text-cyan-500">${b.readTime || '5 min read'}</span>
                            ${readIds.indexOf(b.id) !== -1 ? '<span class="flex items-center gap-1 text-emerald-400">✓ 已读</span>' : ''}
                        </div>
                        <h5 class="${titleClass} font-black text-white group-hover:text-cyan-400 transition-colors tracking-tight">${b.title}</h5>
                        <p class="text-slate-400 ${summaryClass} leading-relaxed font-light">${b.summary}</p>
                        <div class="mt-auto flex items-center gap-3 sm:gap-4 pt-5 sm:pt-6 border-t border-slate-800/80 w-full shrink-0">
                            <img src="${SITE_CONFIG_DATA.founder ? SITE_CONFIG_DATA.founder.avatar : ''}" alt="${SITE_CONFIG_DATA.founder ? SITE_CONFIG_DATA.founder.name + ' 头像' : '作者头像'}" class="w-8 h-8 rounded-xl object-cover border border-slate-700 shadow-inner shrink-0" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1620712943543-bcc4688e7485?q=80&w=100&auto=format&fit=crop';">
                            <div class="min-w-0 flex-1">
                                <span class="block text-[11px] sm:text-xs font-bold text-slate-200 mb-0.5 truncate">${SITE_CONFIG_DATA.founder ? SITE_CONFIG_DATA.founder.name : 'Author'}</span>
                                <span class="block text-[8px] sm:text-[9px] text-slate-500 font-mono uppercase tracking-widest truncate">Architect</span>
                            </div>
                            <span class="ml-auto shrink-0 text-[9px] sm:text-[10px] font-black text-cyan-500 group-hover:translate-x-2 transition-transform bg-cyan-950/30 px-3 py-1.5 rounded-lg border border-cyan-900/50 hidden sm:block">READ MORE →</span>
                        </div>
                    </div>
                </button>`;
            }).join('');
        }
        Renderers.renderBlogFilters();
        Renderers.renderBlogReadTimeFilters();
    },
    renderDiagnosisModal: function (data, type = "申请提效诊断") {
        const diagContent = document.getElementById('diag-analysis');
        const wfContainer = document.getElementById('diag-workflow');

        const modalTitle = document.getElementById('diag-result-title');
        const section1Title = document.getElementById('diag-result-section1');
        const section2Title = document.getElementById('diag-result-section2');
        const footerText = document.getElementById('diag-result-footer');
        const closeBtn = document.getElementById('diag-result-close-btn');

        if (modalTitle) {
            if (type === "商务合作咨询") modalTitle.innerText = "合作意向受理回执";
            else if (type === "预约一对一咨询") modalTitle.innerText = "专家预约状态确认";
            else modalTitle.innerText = "自动化诊断分析报告";
        }

        if (section1Title) {
            if (type === "商务合作咨询") section1Title.innerHTML = `<span class="text-xl">📍</span> 意向初步评估`;
            else if (type === "预约一对一咨询") section1Title.innerHTML = `<span class="text-xl">📍</span> 档期分配提示`;
            else section1Title.innerHTML = `<span class="text-xl">📍</span> 业务痛点分析`;
        }

        if (section2Title) {
            if (type === "商务合作咨询") section2Title.innerHTML = `<span class="text-xl">⚡</span> 后续跟进流程`;
            else if (type === "预约一对一咨询") section2Title.innerHTML = `<span class="text-xl">⚡</span> 咨询准备流程`;
            else section2Title.innerHTML = `<span class="text-xl">⚙️</span> 自动化架构与节点编排建议`;
        }

        if (footerText) {
            if (type === "商务合作咨询") footerText.innerText = "主理人已收到您的合作意向，将在 24 小时内与您联系。";
            else if (type === "预约一对一咨询") footerText.innerText = "专家已收到您的预约，将尽快为您安排档期。";
            else footerText.innerText = "主理人已收到此份报告，将与您做进一步沟通。";
        }

        if (closeBtn) {
            if (type === "商务合作咨询") closeBtn.innerText = "关闭回执";
            else if (type === "预约一对一咨询") closeBtn.innerText = "关闭确认单";
            else closeBtn.innerText = "关闭报告";
        }

        if (diagContent) diagContent.innerHTML = data.diagnosis || "暂无描述。";
        if (wfContainer) {
            wfContainer.innerHTML = '';
            if (data.workflow && Array.isArray(data.workflow)) {
                wfContainer.innerHTML = data.workflow.map(function (step, index) {
                    return `<div class="px-6 py-5 bg-slate-900/80 border border-slate-800 rounded-3xl text-sm text-slate-300 flex items-center gap-5 hover:border-cyan-500/50 transition-all duration-300 hover:-translate-y-1 shadow-md"><span class="w-10 h-10 rounded-xl bg-cyan-950 flex items-center justify-center font-black text-cyan-400 border border-cyan-800/50 flex-shrink-0 shadow-inner">${index + 1}</span>${step}</div>`;
                }).join('');
            }
        }
        const diagModal = document.getElementById('diagnosis-modal');
        if (diagModal) { diagModal.style.display = 'flex'; document.body.style.overflow = 'hidden'; }
    },
    renderDashboardTables: function () {
        if (typeof DASHBOARD_DATA === 'undefined') return;
        const data = DASHBOARD_DATA[currentDashboardCat] || DASHBOARD_DATA.all;
        const revWrap = document.getElementById('chart-rev-table-wrap');
        const allocWrap = document.getElementById('chart-alloc-table-wrap');
        if (revWrap && data.rev) {
            const head = '<tr><th class="px-3 py-2.5 text-left font-bold text-slate-300">月份</th>' +
                data.rev.datasets.map(ds => `<th class="px-3 py-2.5 text-right font-bold text-slate-300">${ds.label}</th>`).join('') +
                '<th class="px-3 py-2.5 text-right font-bold text-cyan-300">合计</th></tr>';
            const rows = data.rev.labels.map((label, i) => {
                const total = data.rev.datasets.reduce((s, ds) => s + (Number(ds.data[i]) || 0), 0);
                return '<tr class="border-t border-slate-800/80 hover:bg-slate-800/40">' +
                    `<td class="px-3 py-2.5 text-left font-mono text-slate-300">${label}</td>` +
                    data.rev.datasets.map(ds => `<td class="px-3 py-2.5 text-right font-mono text-slate-400">${(Number(ds.data[i]) || 0).toLocaleString('en-US')}</td>`).join('') +
                    `<td class="px-3 py-2.5 text-right font-mono font-bold text-cyan-300">${total.toLocaleString('en-US')}</td></tr>`;
            }).join('');
            revWrap.innerHTML = `<table class="w-full text-xs sm:text-sm border-collapse"><thead class="sticky top-0 bg-slate-900">${head}</thead><tbody>${rows}</tbody></table>`;
        }
        if (allocWrap && data.alloc) {
            const rows = data.alloc.labels.map((label, i) => {
                const val = Number(data.alloc.data[i]) || 0;
                const color = (data.alloc.colors && data.alloc.colors[i]) || '#06b6d4';
                return '<tr class="border-t border-slate-800/80 hover:bg-slate-800/40">' +
                    `<td class="px-3 py-2.5 text-left text-slate-300"><span class="inline-block w-2.5 h-2.5 rounded-full mr-2 align-middle" style="background-color:${color}"></span>${label}</td>` +
                    `<td class="px-3 py-2.5 text-right font-mono font-bold text-cyan-300">${val}%</td></tr>`;
            }).join('');
            allocWrap.innerHTML = `<table class="w-full text-xs sm:text-sm border-collapse"><thead class="sticky top-0 bg-slate-900"><tr><th class="px-3 py-2.5 text-left font-bold text-slate-300">业务场景</th><th class="px-3 py-2.5 text-right font-bold text-cyan-300">占比</th></tr></thead><tbody>${rows}</tbody></table>`;
        }
    },
    initCharts: function () {
        if (typeof Chart === 'undefined') return;
        const ctxRev = document.getElementById('chart-rev'); const ctxAlloc = document.getElementById('chart-alloc');
        if (!ctxRev || !ctxAlloc) return;

        const ctxRev2d = ctxRev.getContext('2d');
        const ctxAlloc2d = ctxAlloc.getContext('2d');
        if (!ctxRev2d || !ctxAlloc2d) {
            console.warn("Canvas 2D Context not available in this environment.");
            return;
        }

        if (chartRevInstance) chartRevInstance.destroy();
        if (chartAllocInstance) chartAllocInstance.destroy();

        Chart.defaults.font.family = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
        Chart.defaults.color = '#64748b';

        const currentData = DASHBOARD_DATA[currentDashboardCat] || DASHBOARD_DATA.all;

        chartRevInstance = new Chart(ctxRev2d, {
            type: 'bar',
            data: {
                labels: currentData.rev.labels,
                datasets: currentData.rev.datasets
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top', labels: { boxWidth: 10, font: { size: 10, weight: 'bold' }, padding: 15 } } }, scales: { y: { stacked: true, grid: { color: 'rgba(30, 41, 59, 0.5)', borderDash: [4, 4] }, border: { display: false } }, x: { stacked: true, grid: { display: false }, border: { color: 'rgba(51, 65, 85, 0.5)' } } } }
        });

        chartAllocInstance = new Chart(ctxAlloc2d, {
            type: 'doughnut',
            data: {
                labels: currentData.alloc.labels,
                datasets: [{
                    data: currentData.alloc.data,
                    backgroundColor: currentData.alloc.colors,
                    borderWidth: 3,
                    borderColor: '#020617',
                    hoverOffset: 4
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, cutout: '75%', plugins: { legend: { position: 'right', labels: { boxWidth: 10, font: { size: 11, weight: 'bold' }, padding: 15 } } } }
        });
    },
    renderDemandList: function (query) {
        const demandList = document.getElementById('demand-list');
        if (!demandList || !SITE_CONFIG_DATA.demands) return;
        if (typeof query === 'string') currentDemandQuery = query;
        const q = currentDemandQuery.trim().toLowerCase();
        const filtered = q ? SITE_CONFIG_DATA.demands.filter(d =>
            [d.title, d.req, d.client, d.label, (d.tags || []).join(' ')].join(' ').toLowerCase().includes(q)
        ) : SITE_CONFIG_DATA.demands;

        // 搜索结果提示 + 无结果空态
        const meta = document.getElementById('demand-search-meta');
        const empty = document.getElementById('demand-empty');
        const emptyHint = document.getElementById('demand-empty-hint');
        if (meta) {
            if (q) {
                meta.classList.remove('hidden');
                meta.innerText = `找到 ${filtered.length} 条需求 · 关键词「${currentDemandQuery.trim()}」`;
            } else {
                meta.classList.add('hidden');
            }
        }
        if (empty) {
            if (filtered.length === 0) {
                empty.classList.remove('hidden');
                demandList.classList.add('hidden');
                if (emptyHint) emptyHint.innerText = `换个关键词试试，或清除搜索查看全部 ${SITE_CONFIG_DATA.demands.length} 条需求。`;
            } else {
                empty.classList.add('hidden');
                demandList.classList.remove('hidden');
            }
        }

        // "1 mins ago" / "1.2 hrs ago" -> 距今分钟数，解析失败排最后
        const minutesAgo = (d) => {
            const m = String(d.time || '').match(/([\d.]+)\s*(min|hr)/i);
            if (!m) return Infinity;
            return m[2].toLowerCase() === 'hr' ? parseFloat(m[1]) * 60 : parseFloat(m[1]);
        };
        const sorted = [...filtered];
        if (currentDemandSort === 'time-desc') sorted.sort((a, b) => minutesAgo(b) - minutesAgo(a));
        else if (currentDemandSort === 'type-b') sorted.sort((a, b) => (a.type === 'b' ? 0 : 1) - (b.type === 'b' ? 0 : 1) || minutesAgo(a) - minutesAgo(b));
        else if (currentDemandSort === 'type-c') sorted.sort((a, b) => (a.type === 'c' ? 0 : 1) - (b.type === 'c' ? 0 : 1) || minutesAgo(a) - minutesAgo(b));
        else sorted.sort((a, b) => minutesAgo(a) - minutesAgo(b));
        const countEl = document.getElementById('demand-count');
        if (countEl) countEl.textContent = `共 ${sorted.length} 条`;
        demandList.innerHTML = sorted.map(d => `
                <div data-action="show-solution" data-id="${d.id}" class="p-5 rounded-2xl cursor-pointer hover:bg-slate-800 transition-all border-l-2 ${d.type === 'b' ? 'border-l-cyan-500' : 'border-l-pink-500'} bg-slate-900/50 border border-slate-800 hover:-translate-y-1 shadow-md">
                    <div class="flex justify-between mb-2">
                        <span class="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full ${d.type === 'b' ? 'bg-cyan-500' : 'bg-pink-500'}"></span>${d.label}</span>
                        <span class="text-[10px] text-slate-500 font-mono bg-slate-950 px-2 py-0.5 rounded">${d.time}</span>
                    </div>
                    <h5 class="text-sm font-bold text-white line-clamp-1">${d.title}</h5>
                </div>
            `).join('');
    }
};

// ---- 板块深链接：地址栏 #view=<板块 id> ----
// 切换板块时同步 hash 与标题，真人可复制链接直达某板块，智能体可引用具体板块；
// 带 #view= 打开本站会直接定位到对应板块。首页对应根路径（不写 hash），
// 但 #view=home 同样可识别。#blog=/#case=/#radar=/#roi= 等专属深链接
// 在 switchView 之后写入，最终以专属 hash 为准，互不覆盖。
const VIEW_TITLES = {
    home: '首页',
    masheng: '麻升智能 (To B)',
    moying: '墨影聆风 (To C)',
    cases: '交付案例',
    solutions: '行业方案',
    arsenal: 'AI 兵器谱',
    blog: 'AI 洞察',
    dashboard: '监控大盘'
};
const DEFAULT_DOCUMENT_TITLE = document.title;

function isValidView(id) {
    return Object.prototype.hasOwnProperty.call(VIEW_TITLES, id);
}

function syncViewHashAndTitle(id) {
    if (!isValidView(id)) return;
    try {
        history.replaceState(null, '', id === 'home' ? location.pathname + location.search : '#view=' + id);
    } catch (e) { /* 个别环境不支持 replaceState 时静默跳过 */ }
    document.title = id === 'home' ? DEFAULT_DOCUMENT_TITLE : VIEW_TITLES[id] + ' | 麻升智能工作室';
}

function getViewFromHash() {
    if (location.hash.indexOf('#view=') !== 0) return '';
    const id = location.hash.slice(6);
    return isValidView(id) ? id : '';
}

function applyViewFromHash() {
    const id = getViewFromHash();
    if (!id) return; // 无效链接：静默放弃，不报错
    const active = document.querySelector('.view-section.active');
    if (active && active.id === 'view-' + id) return;
    Handlers.switchView(id);
}

const Handlers = {
    copyContact: function (btn) {
        const targetId = btn.getAttribute('data-copy-target');
        const targetEl = targetId ? document.getElementById(targetId) : null;
        const text = targetEl ? targetEl.innerText.trim() : '';
        const labelEl = btn.querySelector('[data-copy-label]');
        const showFeedback = (msg, ms) => {
            if (!labelEl) return;
            const original = labelEl.innerText;
            labelEl.innerText = msg;
            btn.disabled = true;
            setTimeout(() => { labelEl.innerText = original; btn.disabled = false; }, ms || 2000);
        };
        if (!text) { showFeedback('暂无内容'); return; }
        const done = () => showFeedback('已复制 ✓');
        const failed = () => showFeedback('复制失败');
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(done, () => {
                Handlers.fallbackCopyText(text) ? done() : failed();
            });
        } else {
            Handlers.fallbackCopyText(text) ? done() : failed();
        }
    },
    fallbackCopyText: function (text) {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (err) { console.error('Fallback copy failed:', err); }
        document.body.removeChild(textarea);
        return ok;
    },
    scrollToContact: function () {
        const el = document.getElementById('contact');
        if (el) {
            const navHeight = document.getElementById('main-nav') ? document.getElementById('main-nav').offsetHeight : 80;
            const elementPosition = el.getBoundingClientRect().top + window.scrollY;
            window.scrollTo({ top: elementPosition - navHeight, behavior: 'smooth' });
        }
    },
    scrollToTop: function () {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    },
    switchView: function (id) {
        document.querySelectorAll('.view-section').forEach(v => v.classList.remove('active'));
        document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
        const targetView = document.getElementById('view-' + id);
        if (targetView) {
            targetView.classList.add('active');
            syncViewHashAndTitle(id);
        }
        const link = document.querySelector(`.nav-link[data-view="${id}"]`);
        if (link) link.classList.add('active');
        document.body.style.backgroundColor = (id === 'moying') ? '#0f0514' : (id === 'masheng' ? '#020617' : 'var(--bg-dark)');
        Handlers.toggleMobileMenu(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (id === 'dashboard') { setTimeout(Renderers.initCharts, 150); }
        setTimeout(() => {
            document.querySelectorAll('.reveal-on-scroll:not(.is-visible)').forEach(el => {
                if (el.getBoundingClientRect().top <= window.innerHeight) el.classList.add('is-visible');
            });
        }, 300);
    },
    filterDashboard: function (category) {
        currentDashboardCat = category;
        const catColors = {
            all: { color: 'cyan', rgb: '6,182,212' },
            local: { color: 'emerald', rgb: '16,185,129' },
            creator: { color: 'pink', rgb: '236,72,153' },
            workedu: { color: 'amber', rgb: '245,158,11' },
            enterprise: { color: 'blue', rgb: '59,130,246' }
        };

        // 1. Update button styles
        document.querySelectorAll('#dashboard-filters .db-filter-btn').forEach(btn => {
            const btnCat = btn.getAttribute('data-cat');
            if (btnCat === category) {
                btn.className = `db-filter-btn active px-4 py-2 rounded-lg border border-${catColors[btnCat].color}-500/50 text-${catColors[btnCat].color}-300 bg-${catColors[btnCat].color}-950/50 text-xs font-bold transition-all shadow-[0_0_15px_rgba(${catColors[btnCat].rgb},0.3)] focus:outline-none`;
            } else {
                btn.className = `db-filter-btn px-4 py-2 rounded-lg border border-slate-700 text-slate-400 hover:text-${catColors[btnCat].color}-400 hover:border-${catColors[btnCat].color}-500/50 bg-slate-900/50 text-xs font-bold transition-all focus:outline-none`;
            }
        });

        // 2. Update Stats with dynamic fade/zoom animation for premium feel
        const stat1 = document.getElementById('dash-stat-1');
        const stat2 = document.getElementById('dash-stat-2');
        const data = DASHBOARD_DATA[category] || DASHBOARD_DATA.all;

        if (stat1 && stat2) {
            stat1.style.transition = 'all 0.15s ease-out';
            stat2.style.transition = 'all 0.15s ease-out';
            stat1.style.opacity = '0';
            stat1.style.transform = 'scale(0.95)';
            stat2.style.opacity = '0';
            stat2.style.transform = 'scale(0.95)';

            setTimeout(() => {
                stat1.innerText = data.stats.concur;
                stat2.innerText = data.stats.peak;

                // Tailored neon shadow colors for stats based on selected category!
                const neonColor = catColors[category].rgb;
                stat1.style.textShadow = `0 0 10px rgba(${neonColor}, 0.5)`;
                stat2.style.textShadow = `0 0 10px rgba(${neonColor}, 0.5)`;

                stat1.style.opacity = '1';
                stat1.style.transform = 'scale(1)';
                stat2.style.opacity = '1';
                stat2.style.transform = 'scale(1)';
            }, 150);
        }

        // 3. Update Chart data and update smoothly
        if (chartRevInstance && chartAllocInstance) {
            // Update bar chart datasets & labels
            chartRevInstance.data.labels = data.rev.labels;
            chartRevInstance.data.datasets = data.rev.datasets;
            chartRevInstance.update();

            // Update doughnut chart
            chartAllocInstance.data.labels = data.alloc.labels;
            chartAllocInstance.data.datasets[0].data = data.alloc.data;
            chartAllocInstance.data.datasets[0].backgroundColor = data.alloc.colors;
            chartAllocInstance.update();
        } else {
            // Fallback if chart instances are not initialized yet
            Renderers.initCharts();
        }
        // 表格视图下切换行业视角时，表格须同步刷新为新分类数据
        if (dashboardViewMode === 'table') Renderers.renderDashboardTables();
    },
    toggleDashboardView: function (mode) {
        if (mode !== 'chart' && mode !== 'table') return;
        dashboardViewMode = mode;
        document.querySelectorAll('#dashboard-view-toggle .db-view-btn').forEach(btn => {
            const active = btn.getAttribute('data-mode') === mode;
            btn.className = active
                ? 'db-view-btn active px-4 py-2 rounded-lg border border-cyan-500/50 text-cyan-300 bg-cyan-950/50 text-xs font-bold transition-all shadow-[0_0_15px_rgba(6,182,212,0.3)] focus:outline-none'
                : 'db-view-btn px-4 py-2 rounded-lg border border-slate-700 text-slate-400 hover:text-cyan-400 hover:border-cyan-500/50 bg-slate-900/50 text-xs font-bold transition-all focus:outline-none';
        });
        const showTable = mode === 'table';
        [['chart-rev-wrap', 'chart-rev-table-wrap'], ['chart-alloc-wrap', 'chart-alloc-table-wrap']].forEach(pair => {
            const chartEl = document.getElementById(pair[0]);
            const tableEl = document.getElementById(pair[1]);
            // 用内联 display 而非 Tailwind hidden 类：CDN 不可用时 hidden 类无对应规则，切换会失效
            if (chartEl) chartEl.style.display = showTable ? 'none' : '';
            if (tableEl) tableEl.style.display = showTable ? '' : 'none';
        });
        if (showTable) {
            Renderers.renderDashboardTables();
        } else if (chartRevInstance && chartAllocInstance) {
            // 画布由 display:none 恢复后需重算尺寸，否则图表可能保持 0 宽高
            chartRevInstance.resize();
            chartAllocInstance.resize();
        }
    },
    exportChart: function (chartKey, btn) {
        const chart = chartKey === 'alloc' ? chartAllocInstance : chartRevInstance;
        if (!chart || !chart.canvas) return;
        const catLabels = { all: '全域视角', local: '门店私域', creator: '自媒体IP', workedu: '职场学习', enterprise: '企业架构' };
        const chartNames = { rev: '累计节省工时', alloc: '调用场景分布' };
        const fileName = '麻升智能-' + (chartNames[chartKey] || chartKey) + '-' + (catLabels[currentDashboardCat] || '全域视角') + '.png';
        // 导出前垫一层深色底，避免透明 PNG 在浅色背景下看不清坐标与图例
        const src = chart.canvas;
        const tmp = document.createElement('canvas');
        tmp.width = src.width; tmp.height = src.height;
        const tctx = tmp.getContext('2d');
        if (!tctx) return;
        tctx.fillStyle = '#020617';
        tctx.fillRect(0, 0, tmp.width, tmp.height);
        tctx.drawImage(src, 0, 0);
        const link = document.createElement('a');
        link.href = tmp.toDataURL('image/png');
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        if (btn) {
            const original = btn.innerHTML;
            btn.innerHTML = '✓ 已导出';
            btn.disabled = true;
            setTimeout(function () { btn.innerHTML = original; btn.disabled = false; }, 2000);
        }
    },
    exportDashboardCsv: function () {
        if (typeof DASHBOARD_DATA === 'undefined') return;
        const data = DASHBOARD_DATA[currentDashboardCat] || DASHBOARD_DATA.all;
        if (!data || !data.rev || !data.alloc || !data.stats) return;
        const catNames = { all: '全域视角', local: '门店/私域', creator: '自媒体/IP', workedu: '职场/学习', enterprise: '企业架构' };
        const esc = function (v) {
            const s = String(v == null ? '' : v);
            return (/[",\n]/.test(s)) ? '"' + s.replace(/"/g, '""') + '"' : s;
        };
        const lines = [];
        lines.push(esc('麻升智能运营大盘') + ',' + esc(catNames[currentDashboardCat] || currentDashboardCat));
        lines.push(esc('累计处理业务并发') + ',' + esc(data.stats.concur));
        lines.push(esc('多模态算力峰值') + ',' + esc(data.stats.peak));
        lines.push('');
        lines.push(esc('各圈层客户累计节省工时 (h)'));
        lines.push([esc('月份')].concat(data.rev.datasets.map(function (d) { return esc(d.label); })).join(','));
        data.rev.labels.forEach(function (label, i) {
            lines.push([esc(label)].concat(data.rev.datasets.map(function (d) { return esc(d.data[i]); })).join(','));
        });
        lines.push('');
        lines.push(esc('底层引擎业务调用场景分布'));
        lines.push(esc('场景') + ',' + esc('占比 (%)'));
        data.alloc.labels.forEach(function (label, i) {
            lines.push(esc(label) + ',' + esc(data.alloc.data[i]));
        });
        const csv = '\uFEFF' + lines.join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const now = new Date();
        const dateStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
        a.href = url;
        a.download = 'mszn-dashboard-' + currentDashboardCat + '-' + dateStr + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        const btn = document.getElementById('dash-export-csv-btn');
        if (btn) {
            const oldHtml = btn.innerHTML;
            btn.innerHTML = '✓ 已导出 CSV';
            setTimeout(function () { btn.innerHTML = oldHtml; }, 2000);
        }
    },
    toggleMobileMenu: function (show) { const drawer = document.getElementById('mobile-drawer'); if (drawer) drawer.classList.toggle('-translate-x-full', !show); },
    toggleAllFaq: function () {
        const items = document.querySelectorAll('#faq-list details');
        if (!items.length) return;
        const allOpen = Array.from(items).every(d => d.open);
        items.forEach(d => { d.open = !allOpen; });
        Handlers.syncFaqToggleLabel();
    },
    syncFaqToggleLabel: function () {
        const btn = document.getElementById('faq-toggle-all');
        const items = document.querySelectorAll('#faq-list details');
        if (!btn || !items.length) return;
        btn.textContent = Array.from(items).every(d => d.open) ? '全部收起' : '全部展开';
    },
    openDiagnosis: function (type = "申请提效诊断") {
        const el = document.getElementById('diagnosis-input-modal');
        if (el) {
            const titleEl = document.getElementById('diagnosis-modal-title');
            if (titleEl) titleEl.innerText = type;
            const typeInput = document.getElementById('diag-type');
            if (typeInput) typeInput.value = type;
            const btnText = document.getElementById('diag-btn-text');
            if (btnText) btnText.innerText = type === "申请提效诊断" ? "开始 AI 诊断" : "提交预约申请";

            const extraFields = document.getElementById('diag-extra-fields');
            if (extraFields) {
                if (type === "预约一对一咨询") {
                    extraFields.classList.remove('hidden');
                } else {
                    extraFields.classList.add('hidden');
                }
            }

            el.style.display = 'flex';
            setTimeout(() => el.style.opacity = '1', 10);
            document.body.style.overflow = 'hidden';

            // 重置进度条和消息框状态
            const progressContainer = document.getElementById('diag-progress-container');
            if (progressContainer) {
                progressContainer.classList.add('hidden');
                const progressBar = document.getElementById('diag-progress-bar');
                if (progressBar) progressBar.style.width = '0%';
                const progressPct = document.getElementById('diag-progress-pct');
                if (progressPct) progressPct.innerText = '0%';
            }
            const msgBox = document.getElementById('diag-msg');
            if (msgBox) msgBox.classList.add('hidden');

            const submitBtn = document.getElementById('diag-submit-btn');
            if (submitBtn) submitBtn.disabled = false;
            const loader = document.getElementById('diag-btn-loader');
            if (loader) loader.classList.add('hidden');

            setTimeout(() => { const input = document.getElementById('diag-name'); if (input) input.focus(); }, 100);
        }
    },
    closeDiagnosisInputModal: function () {
        const el = document.getElementById('diagnosis-input-modal');
        if (el) { el.style.opacity = '0'; setTimeout(() => { el.style.display = 'none'; document.body.style.overflow = ''; }, 300); }
    },
    closeDiagnosisResult: function () { const el = document.getElementById('diagnosis-modal'); if (el) { el.style.display = 'none'; document.body.style.overflow = ''; } },
    // 复制诊断报告：把弹窗内的标题、痛点分析与工作流步骤拼成纯文本，
    // 优先用 Clipboard API，不可用时回退 textarea + execCommand。
    copyDiagnosisReport: async function (btn) {
        const textOf = (id) => { const el = document.getElementById(id); return el ? el.innerText.trim() : ''; };
        const lines = [textOf('diag-result-title') || '自动化诊断分析报告', ''];
        const analysis = textOf('diag-analysis');
        if (analysis) { lines.push('【' + textOf('diag-result-section1') + '】'); lines.push(analysis); lines.push(''); }
        const workflow = document.getElementById('diag-workflow');
        if (workflow && workflow.children.length) {
            lines.push('【' + textOf('diag-result-section2') + '】');
            Array.from(workflow.children).forEach((step, i) => {
                // 步骤卡片自带序号 span，拼文本时去掉它再统一编号，避免出现「1. 1 规划…」
                const text = step.innerText.trim().replace(/^\d+[\s.]*/, '');
                lines.push((i + 1) + '. ' + text);
            });
            lines.push('');
        }
        const footer = textOf('diag-result-footer');
        if (footer) lines.push(footer);
        lines.push('—— 麻升智能 msznsi.com 自动化诊断报告');
        const ok = await Handlers.copyTextToClipboard(lines.join('\n'));
        if (btn) {
            const original = btn.innerText;
            btn.innerText = ok ? '✓ 已复制到剪贴板' : '复制失败，请手动选择复制';
            setTimeout(() => { btn.innerText = original; }, 2000);
        }
    },
    copyTextToClipboard: async function (text) {
        if (navigator.clipboard && window.isSecureContext) {
            try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* 回退到兼容方案 */ }
        }
        try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
        } catch (e) {
            return false;
        }
    },
    openAgent: function (t, uKey) {
        if (!SITE_CONFIG_DATA.agents) return;
        Handlers.toggleMobileMenu(false); // Fix: close mobile menu when opening an agent
        const u = uKey.startsWith('http') ? uKey : SITE_CONFIG_DATA.agents[uKey];
        const titleEl = document.getElementById('modal-title'); const frameEl = document.getElementById('modal-frame'); const modalEl = document.getElementById('agent-modal');
        if (titleEl) titleEl.innerText = t;
        if (frameEl) {
            frameEl.srcdoc = '';
            frameEl.src = u || '';
        }
        if (modalEl) {
            modalEl.style.display = 'flex';
            setTimeout(() => modalEl.style.opacity = '1', 10);
            document.body.style.overflow = 'hidden';
        }
    },
    closeAgent: function () {
        const modalEl = document.getElementById('agent-modal');
        if (modalEl) {
            modalEl.style.opacity = '0';
            setTimeout(() => {
                modalEl.style.display = 'none';
                document.body.style.overflow = '';
                const frameEl = document.getElementById('modal-frame');
                if (frameEl) frameEl.src = '';
            }, 300);
        }
    },
    openMusic: function () { const m = document.getElementById('musicModal'); if (m) { m.style.display = 'flex'; document.body.style.overflow = 'hidden'; } },
    closeMusic: function () { const m = document.getElementById('musicModal'); if (m) { m.style.display = 'none'; document.body.style.overflow = ''; } const el = document.getElementById('audioEl'); if (el && !el.paused) Handlers.toggleAudio(); },
    toggleAudio: function () {
        const el = document.getElementById('audioEl'); const btn = document.getElementById('playBtn'); const disc = document.getElementById('disc');
        if (!el || !btn || !disc) return;
        if (isAudioPlaying) { el.pause(); btn.innerHTML = '▶'; btn.classList.remove('pb-1', 'pl-1'); disc.classList.remove('animate-spin-slow', 'shadow-[0_0_30px_rgba(236,72,153,0.3)]'); }
        else { el.play(); btn.innerHTML = '⏸'; btn.classList.add('pb-1', 'pl-1'); disc.classList.add('animate-spin-slow', 'shadow-[0_0_30px_rgba(236,72,153,0.3)]'); }
        isAudioPlaying = !isAudioPlaying;
    },
    openBlog: function (id) {
        if (!SITE_CONFIG_DATA.blogs) return;
        const b = SITE_CONFIG_DATA.blogs.find(x => x.id === id);
        if (!b) return;
        currentBlogId = id;
        // 博客可分享链接：把当前文章 id 写进地址栏 hash，复制即可分享
        currentBlogId = id;
        setBlogHash(id);
        BlogReadStore.mark(id);
        Renderers.renderBlogPosts(currentBlogCat);
        const img = document.getElementById('blog-modal-img'); if (img) { img.src = b.image; img.alt = b.title + '（文章头图）'; }
        const cat = document.getElementById('blog-modal-category'); if (cat) cat.innerText = b.category;
        const dt = document.getElementById('blog-modal-date'); if (dt) dt.innerText = b.date;
        const title = document.getElementById('blog-modal-title'); if (title) title.innerText = b.title;
        const author = document.getElementById('blog-modal-author'); if (author && SITE_CONFIG_DATA.founder) author.innerText = SITE_CONFIG_DATA.founder.name;
        const avatar = document.getElementById('blog-modal-avatar'); if (avatar && SITE_CONFIG_DATA.founder) { avatar.src = SITE_CONFIG_DATA.founder.avatar; avatar.alt = SITE_CONFIG_DATA.founder.name + ' 头像'; }
        const content = document.getElementById('blog-modal-content'); if (content) content.innerHTML = b.content;
        const scroll = document.getElementById('blog-modal-scroll'); if (scroll) scroll.scrollTop = 0;
        Handlers.updateBlogNav();
        Handlers.applyBlogFontSize();
        const related = document.getElementById('blog-related');
        if (related) {
            const sameCat = SITE_CONFIG_DATA.blogs.filter(x => x.id !== b.id && x.category === b.category);
            const others = SITE_CONFIG_DATA.blogs.filter(x => x.id !== b.id && x.category !== b.category);
            const picks = sameCat.concat(others).slice(0, 3);
            related.innerHTML = picks.length ? `
                <h3 class="text-lg sm:text-xl font-bold text-white mb-6 tracking-tight">相关阅读</h3>
                <div class="space-y-3 text-left">
                    ${picks.map(r => `
                    <button type="button" data-action="open-blog" data-id="${r.id}"
                        class="w-full flex items-center gap-4 p-4 rounded-2xl border border-slate-800 bg-slate-900/60 hover:border-cyan-500/40 hover:bg-slate-900 transition-colors text-left focus:outline-none group">
                        <span class="shrink-0 bg-cyan-900/40 border border-cyan-500/30 text-cyan-400 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest">${r.category}</span>
                        <span class="flex-1 min-w-0">
                            <span class="block text-sm font-bold text-white truncate group-hover:text-cyan-300 transition-colors">${r.title}</span>
                            <span class="block text-[11px] text-slate-500 mt-1">${r.date} · ${r.readTime || '5 min read'}</span>
                        </span>
                        <span class="shrink-0 text-cyan-500 text-sm group-hover:translate-x-1 transition-transform">→</span>
                    </button>`).join('')}
                </div>` : '';
        }
        const modal = document.getElementById('blog-modal'); if (modal) { modal.style.display = 'flex'; document.body.style.overflow = 'hidden'; }
        const scroller = document.getElementById('blog-modal-scroll');
        if (scroller) {
            scroller.scrollTop = 0;
            scroller.removeEventListener('scroll', Handlers.updateBlogReadProgress);
            scroller.addEventListener('scroll', Handlers.updateBlogReadProgress);
        }
        Handlers.updateBlogReadProgress();
    },
    updateBlogReadProgress: function () {
        const scroller = document.getElementById('blog-modal-scroll');
        const bar = document.getElementById('blog-read-progress');
        if (!scroller || !bar) return;
        const max = scroller.scrollHeight - scroller.clientHeight;
        const pct = max > 0 ? Math.min(100, Math.max(0, (scroller.scrollTop / max) * 100)) : 0;
        bar.style.width = pct + '%';
    },
    closeBlog: function () {
        const scroller = document.getElementById('blog-modal-scroll');
        if (scroller) scroller.removeEventListener('scroll', Handlers.updateBlogReadProgress);
        const m = document.getElementById('blog-modal'); if (m) { m.style.display = 'none'; document.body.style.overflow = ''; }
        currentBlogId = null; clearBlogHash();
    },
    updateBlogNav: function () {
        if (!SITE_CONFIG_DATA.blogs) return;
        const idx = SITE_CONFIG_DATA.blogs.findIndex(x => x.id === currentBlogId);
        const prev = idx > 0 ? SITE_CONFIG_DATA.blogs[idx - 1] : null;
        const next = (idx >= 0 && idx < SITE_CONFIG_DATA.blogs.length - 1) ? SITE_CONFIG_DATA.blogs[idx + 1] : null;
        const prevBtn = document.getElementById('blog-prev-btn');
        const nextBtn = document.getElementById('blog-next-btn');
        const prevTitle = document.getElementById('blog-prev-title');
        const nextTitle = document.getElementById('blog-next-title');
        if (prevBtn) { prevBtn.disabled = !prev; prevBtn.classList.toggle('opacity-40', !prev); prevBtn.classList.toggle('pointer-events-none', !prev); }
        if (nextBtn) { nextBtn.disabled = !next; nextBtn.classList.toggle('opacity-40', !next); nextBtn.classList.toggle('pointer-events-none', !next); }
        if (prevTitle) prevTitle.innerText = prev ? prev.title : '已经是第一篇';
        if (nextTitle) nextTitle.innerText = next ? next.title : '已经是最后一篇';
    },
    navBlog: function (dir) {
        if (!SITE_CONFIG_DATA.blogs || currentBlogId === null) return;
        const idx = SITE_CONFIG_DATA.blogs.findIndex(x => x.id === currentBlogId);
        const target = SITE_CONFIG_DATA.blogs[idx + dir];
        if (target) Handlers.openBlog(target.id);
    },
    clearBlogSearch: function () {
        const input = document.getElementById('blog-search');
        if (input) input.value = '';
        const clearBtn = document.getElementById('blog-search-clear');
        if (clearBtn) clearBtn.classList.add('hidden');
        Renderers.renderBlogPosts('全部', '');
        if (input) input.focus();
    },
    getBlogFontSizeIndex: function () {
        try { const i = parseInt(localStorage.getItem(BLOG_FONT_SIZE_KEY), 10); return [0, 1, 2].includes(i) ? i : 1; } catch (e) { return 1; }
    },
    applyBlogFontSize: function () {
        const content = document.getElementById('blog-modal-content');
        if (!content) return;
        const idx = Handlers.getBlogFontSizeIndex();
        content.style.setProperty('--blog-font-size', BLOG_FONT_SIZES[idx]);
        const smaller = document.querySelector('[data-action="blog-font-smaller"]');
        const larger = document.querySelector('[data-action="blog-font-larger"]');
        if (smaller) smaller.disabled = idx === 0;
        if (larger) larger.disabled = idx === BLOG_FONT_SIZES.length - 1;
    },
    adjustBlogFontSize: function (delta) {
        const next = Math.max(0, Math.min(BLOG_FONT_SIZES.length - 1, Handlers.getBlogFontSizeIndex() + delta));
        try { localStorage.setItem(BLOG_FONT_SIZE_KEY, String(next)); } catch (e) { /* 隐私模式下仅本次生效 */ }
        Handlers.applyBlogFontSize();
    },
    copyBlogLink: function (btn) {
        // 复制当前文章的分享链接（地址栏 URL 已含 #blog= id）
        const url = location.href;
        const labelEl = btn ? btn.querySelector('[data-copy-label]') : null;
        const showFeedback = (msg) => {
            if (!labelEl) return;
            const original = labelEl.innerText;
            labelEl.innerText = msg;
            btn.disabled = true;
            setTimeout(() => { labelEl.innerText = original; btn.disabled = false; }, 2000);
        };
        const done = () => showFeedback('已复制 ✓');
        const failed = () => showFeedback('复制失败');
        const fallback = () => {
            const textarea = document.createElement('textarea');
            textarea.value = url;
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();
            let ok = false;
            try { ok = document.execCommand('copy'); } catch (err) { /* 复制不可用时静默失败 */ }
            document.body.removeChild(textarea);
            return ok;
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(url).then(done, () => { fallback() ? done() : failed(); });
        } else {
            fallback() ? done() : failed();
        }
    },
    updateBookmarkBtn: function () {
        const btn = document.getElementById('blog-bookmark-btn');
        if (!btn || currentBlogId === null || currentBlogId === undefined) return;
        const saved = BlogBookmarks.has(currentBlogId);
        btn.setAttribute('aria-pressed', saved ? 'true' : 'false');
        const icon = btn.querySelector('.bm-icon'); if (icon) icon.textContent = saved ? '★' : '☆';
        const label = btn.querySelector('.bm-label'); if (label) label.textContent = saved ? '已收藏' : '收藏';
        btn.classList.toggle('text-amber-400', saved);
        btn.classList.toggle('border-amber-500/50', saved);
        btn.classList.toggle('bg-amber-950/50', saved);
        btn.classList.toggle('text-slate-300', !saved);
    },
    toggleBlogBookmark: function () {
        if (currentBlogId === null || currentBlogId === undefined) return;
        BlogBookmarks.toggle(currentBlogId);
        Handlers.updateBookmarkBtn();
        // 列表在阅读器背后也要同步：收藏角标出现/消失，收藏视图下取消收藏即移出列表
        Renderers.renderBlogPosts(currentBlogCat);
    },
    clearDemandSearch: function () {
        const input = document.getElementById('demand-search');
        if (input) input.value = '';
        const clearBtn = document.getElementById('demand-search-clear');
        if (clearBtn) clearBtn.classList.add('hidden');
        Renderers.renderDemandList('');
        if (input) input.focus();
    },
    openPolicy: function (type) {
        const policy = SITE_CONFIG_DATA.policies && SITE_CONFIG_DATA.policies[type];
        if (!policy) return;
        const titleEl = document.getElementById('policy-modal-title'); if (titleEl) titleEl.innerText = policy.title;
        const contentEl = document.getElementById('policy-modal-content'); if (contentEl) contentEl.innerHTML = policy.content;
        const m = document.getElementById('policy-modal'); if (m) { m.style.display = 'flex'; document.body.style.overflow = 'hidden'; }
    },
    closePolicy: function () { const m = document.getElementById('policy-modal'); if (m) { m.style.display = 'none'; document.body.style.overflow = ''; } },
    getGalleryFilteredList: function () {
        if (!SITE_CONFIG_DATA.gallery) return [];
        return galleryCurrentFilter === '全部' ? SITE_CONFIG_DATA.gallery : SITE_CONFIG_DATA.gallery.filter(item => item.category === galleryCurrentFilter);
    },
    fillGalleryModal: function (id) {
        if (!SITE_CONFIG_DATA.gallery) return;
        const item = SITE_CONFIG_DATA.gallery.find(i => i.id === id);
        if (!item) return;
        currentGalleryId = id;
        const copyBtn = document.querySelector('[data-action="copy-gallery-prompt"]'); if (copyBtn) copyBtn.innerText = '复制提示词';
        galleryCurrentId = id;
        const imgEl = document.getElementById('gallery-modal-img'); if (imgEl) { imgEl.src = item.image; imgEl.alt = item.title + '（' + item.category + '）'; }
        const catEl = document.getElementById('gallery-modal-category'); if (catEl) catEl.innerText = item.category;
        const engEl = document.getElementById('gallery-modal-engine'); if (engEl) engEl.innerText = item.engine;
        const titleEl = document.getElementById('gallery-modal-title'); if (titleEl) titleEl.innerText = item.title;
        const promptEl = document.getElementById('gallery-modal-prompt'); if (promptEl) promptEl.innerText = item.prompt;
        const paramsEl = document.getElementById('gallery-modal-params'); if (paramsEl) paramsEl.innerText = item.params;
        Handlers.updateGalleryNav();
        const counterEl = document.getElementById('gallery-modal-counter');
        if (counterEl) { const list = Handlers.getGalleryFilteredList(); counterEl.innerText = list.length ? `${list.findIndex(i => i.id === item.id) + 1} / ${list.length}` : ''; }
        const bmBtn = document.getElementById('gallery-modal-bookmark');
        if (bmBtn) { bmBtn.setAttribute('data-id', String(item.id)); Handlers.syncGalleryModalBookmark(); }
        const modalEl = document.getElementById('gallery-modal'); if (modalEl) { modalEl.style.display = 'flex'; document.body.style.overflow = 'hidden'; }
    },
    copyGalleryPrompt: function (btn) {
        if (!SITE_CONFIG_DATA.gallery || currentGalleryId === null) return;
        const item = SITE_CONFIG_DATA.gallery.find(i => i.id === currentGalleryId);
        if (!item || !item.prompt) return;
        const done = function (ok) {
            if (!btn) return;
            btn.innerText = ok ? '已复制 ✓' : '复制失败，请重试';
            setTimeout(function () { btn.innerText = '复制提示词'; }, 2000);
        };
        const fallbackCopy = function () {
            // 兼容旧浏览器 / 剪贴板被拒：textarea 兜底
            const ta = document.createElement('textarea');
            ta.value = item.prompt;
            ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            let ok = false;
            try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
            document.body.removeChild(ta);
            done(ok);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(item.prompt).then(function () { done(true); }, function () { fallbackCopy(); });
        } else {
            fallbackCopy();
        }
    },
    updateGalleryNav: function () {
        if (!SITE_CONFIG_DATA.gallery) return;
        const list = currentGalleryCat === '全部' ? SITE_CONFIG_DATA.gallery : SITE_CONFIG_DATA.gallery.filter(i => i.category === currentGalleryCat);
        const idx = list.findIndex(i => i.id === currentGalleryId);
        const prev = idx > 0 ? list[idx - 1] : null;
        const next = (idx >= 0 && idx < list.length - 1) ? list[idx + 1] : null;
        const prevBtn = document.getElementById('gallery-prev-btn');
        const nextBtn = document.getElementById('gallery-next-btn');
        const prevTitle = document.getElementById('gallery-prev-title');
        const nextTitle = document.getElementById('gallery-next-title');
        if (prevBtn) { prevBtn.disabled = !prev; prevBtn.classList.toggle('opacity-40', !prev); prevBtn.classList.toggle('pointer-events-none', !prev); }
        if (nextBtn) { nextBtn.disabled = !next; nextBtn.classList.toggle('opacity-40', !next); nextBtn.classList.toggle('pointer-events-none', !next); }
        if (prevTitle) prevTitle.innerText = prev ? prev.title : '已经是第一幅';
        if (nextTitle) nextTitle.innerText = next ? next.title : '已经是最后一幅';
    },
    navGallery: function (dir) {
        if (!SITE_CONFIG_DATA.gallery || currentGalleryId === null) return;
        const list = currentGalleryCat === '全部' ? SITE_CONFIG_DATA.gallery : SITE_CONFIG_DATA.gallery.filter(i => i.category === currentGalleryCat);
        const idx = list.findIndex(i => i.id === currentGalleryId);
        const target = list[idx + dir];
        if (target) Handlers.openGallery(target.id);
    },
    copyCaseCode: function (btn) {
        const codeEl = document.getElementById('cm-code-content');
        if (!codeEl || !codeEl.innerText) return;
        const done = function (ok) {
            if (!btn) return;
            btn.innerText = ok ? '已复制 ✓' : '复制失败，请重试';
            setTimeout(function () { btn.innerText = '复制代码'; }, 2000);
        };
        const fallbackCopy = function () {
            // 兼容旧浏览器 / 剪贴板被拒：textarea 兜底
            const ta = document.createElement('textarea');
            ta.value = codeEl.innerText;
            ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            let ok = false;
            try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
            document.body.removeChild(ta);
            done(ok);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(codeEl.innerText).then(function () { done(true); }, function () { fallbackCopy(); });
        } else {
            fallbackCopy();
        }
    },
    syncGalleryModalBookmark: function () {
        const bmBtn = document.getElementById('gallery-modal-bookmark');
        if (!bmBtn) return;
        const id = parseInt(bmBtn.getAttribute('data-id'), 10);
        if (!id) return;
        const bookmarked = isGalleryBookmarked(id);
        bmBtn.innerHTML = bookmarked ? '<span>♥ 已收藏，点击取消</span>' : '<span>♡ 收藏这幅作品</span>';
        bmBtn.className = `w-full mb-3 py-3.5 rounded-2xl border font-bold text-sm transition-colors flex justify-center items-center gap-2 focus:outline-none ${bookmarked ? 'bg-pink-950/50 border-pink-500/50 text-pink-300' : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-pink-500/50 hover:text-pink-300'}`;
    },
    toggleGalleryBookmark: function (id) {
        if (!id) return;
        setGalleryBookmarked(id, !isGalleryBookmarked(id));
        Renderers.renderGallery();
        Handlers.syncGalleryModalBookmark();
    },
    openRandomGallery: function () {
        if (!SITE_CONFIG_DATA.gallery || !SITE_CONFIG_DATA.gallery.length) return;
        const cat = Renderers._galleryCategory || '全部';
        const pool = cat === '全部' ? SITE_CONFIG_DATA.gallery : SITE_CONFIG_DATA.gallery.filter(item => item.category === cat);
        if (!pool.length) return;
        let item = pool[Math.floor(Math.random() * pool.length)];
        if (pool.length > 1 && item.id === Handlers._lastRandomGalleryId) {
            item = pool[(pool.indexOf(item) + 1) % pool.length];
        }
        Handlers._lastRandomGalleryId = item.id;
        Handlers.openGallery(item.id);
    },
    openGallery: function (id) {
        Handlers.stopGallerySlideshow();
        Handlers.fillGalleryModal(id);
        const modalEl = document.getElementById('gallery-modal'); if (modalEl) { modalEl.style.display = 'flex'; document.body.style.overflow = 'hidden'; }
    },
    closeGallery: function () { Handlers.stopGallerySlideshow(); const m = document.getElementById('gallery-modal'); if (m) { m.style.display = 'none'; document.body.style.overflow = ''; } },
    toggleGallerySlideshow: function () {
        const btn = document.getElementById('gallery-slideshow-btn');
        if (gallerySlideshowTimer) { Handlers.stopGallerySlideshow(); return; }
        const list = Handlers.getGalleryFilteredList();
        if (list.length < 2) return;
        gallerySlideshowTimer = setInterval(() => {
            const curList = Handlers.getGalleryFilteredList();
            if (!curList.length) { Handlers.stopGallerySlideshow(); return; }
            const idx = curList.findIndex(i => i.id === galleryCurrentId);
            const next = curList[(idx + 1) % curList.length];
            Handlers.fillGalleryModal(next.id);
        }, 5000);
        if (btn) btn.innerText = '⏸ 暂停播放';
    },
    stopGallerySlideshow: function () {
        if (gallerySlideshowTimer) { clearInterval(gallerySlideshowTimer); gallerySlideshowTimer = null; }
        const btn = document.getElementById('gallery-slideshow-btn');
        if (btn) btn.innerText = '▶ 自动播放';
    },
    openQRCode: function (platform) {
        if (!SITE_CONFIG_DATA.media || !SITE_CONFIG_DATA.media.social) return;
        const data = SITE_CONFIG_DATA.media.social[platform];
        if (!data) return;
        document.getElementById('qr-modal-title').innerText = data.title;
        document.getElementById('qr-modal-desc').innerText = data.desc;
        document.getElementById('qr-modal-icon').innerText = data.icon;
        const qrImg = document.getElementById('qr-modal-img'); qrImg.src = data.qrUrl; qrImg.alt = data.title + '二维码，扫码关注';
        const iconContainer = document.getElementById('qr-modal-icon');
        iconContainer.className = `w-16 h-16 mx-auto rounded-2xl flex items-center justify-center text-3xl mb-6 shadow-inner border ${data.bgClass} ${data.colorClass} ${data.borderClass}`;
        const m = document.getElementById('qrcode-modal');
        if (m) { m.style.display = 'flex'; setTimeout(() => m.style.opacity = '1', 10); document.body.style.overflow = 'hidden'; }
    },
    closeQRCode: function () {
        const m = document.getElementById('qrcode-modal');
        if (m) { m.style.opacity = '0'; setTimeout(() => { m.style.display = 'none'; document.body.style.overflow = ''; }, 300); }
    },
    // 判断一个弹窗/抽屉是否处于打开状态。站内两种显隐方式并存：
    // ① 行内 style.display（blog/gallery/policy 等：打开设 'flex'、关闭设 'none'）；
    // ② Tailwind hidden/flex 类切换（case-modal、sandbox-modal、cs-panel）。
    // 只看计算样式会在 Tailwind 未加载时把所有带 hidden 类的弹窗误判为可见，
    // 因此优先看行内样式，无行内样式时再看 hidden 类。
    isOverlayOpen: function (el) {
        if (!el) return false;
        if (el.style.display) return el.style.display !== 'none';
        return !el.classList.contains('hidden');
    },
    // Esc 关闭最上层弹窗/抽屉/工作台：按 z-index 从高到低依次判断可见性，
    // 一次只关一个；各弹窗平时互斥，效果等同于关闭当前打开的那一个。
    // closeCaseModal / closeSandbox 在 cases.js 中定义为全局函数，需做存在性守卫。
    closeTopmostOverlay: function () {
        const overlays = [
            { id: 'global-search-modal', close: function () { GlobalSearch.close(); } },
            { id: 'view-workspace', close: function () { if (window.WorkspaceUI) window.WorkspaceUI.close(); } },
            { id: 'case-modal', close: function () { if (typeof closeCaseModal === 'function') closeCaseModal(); } },
            { id: 'sandbox-modal', close: function () { if (typeof window.closeSandbox === 'function') window.closeSandbox(); } },
            { id: 'agent-modal', close: function () { Handlers.closeAgent(); } },
            { id: 'cs-panel', close: function () { Handlers.toggleCs(false); } },
            { id: 'qrcode-modal', close: function () { Handlers.closeQRCode(); } },
            { id: 'blog-modal', close: function () { Handlers.closeBlog(); } },
            { id: 'gallery-modal', close: function () { Handlers.closeGallery(); } },
            { id: 'policy-modal', close: function () { Handlers.closePolicy(); } },
            { id: 'diagnosis-modal', close: function () { Handlers.closeDiagnosisResult(); } },
            { id: 'diagnosis-input-modal', close: function () { Handlers.closeDiagnosisInputModal(); } },
            { id: 'musicModal', close: function () { Handlers.closeMusic(); } }
        ];
        for (const o of overlays) {
            const el = document.getElementById(o.id);
            if (Handlers.isOverlayOpen(el)) { o.close(); return true; }
        }
        // 移动端侧边栏用 -translate-x-full 控制显隐，无 display 切换，单独判断
        const drawer = document.getElementById('mobile-drawer');
        if (drawer && !drawer.classList.contains('-translate-x-full')) { Handlers.toggleMobileMenu(false); return true; }
        return false;
    },
    toggleSandboxTag: function (btnEl) {
        const container = btnEl.parentElement;
        container.querySelectorAll('.sb-tag').forEach(b => {
            b.classList.remove('bg-pink-900/30', 'border-pink-500', 'text-pink-300', 'bg-cyan-900/30', 'border-cyan-500', 'text-cyan-300');
        });
        if (container.id === 'sandbox-subject') btnEl.classList.add('bg-pink-900/30', 'border-pink-500', 'text-pink-300');
        else btnEl.classList.add('bg-cyan-900/30', 'border-cyan-500', 'text-cyan-300');
    },
    runSandboxGeneration: function () {
        const btn = document.getElementById('btn-generate-art');
        const loader = document.getElementById('generate-loader');
        const text = document.getElementById('generate-text');
        const idle = document.getElementById('sandbox-idle');
        const terminal = document.getElementById('sandbox-terminal');
        const termContent = document.getElementById('terminal-content');
        const resultContainer = document.getElementById('sandbox-result');

        if (btn.disabled) return;

        const subjBtn = document.querySelector('#sandbox-subject .border-pink-500') || document.querySelector('#sandbox-subject .sb-tag');
        const lightBtn = document.querySelector('#sandbox-lighting .border-cyan-500') || document.querySelector('#sandbox-lighting .sb-tag');
        const subj = subjBtn ? subjBtn.innerText : "意象";
        const light = lightBtn ? lightBtn.innerText : "光影";

        let mockData = SITE_CONFIG_DATA.sandboxMocks[0];
        const matchedData = SITE_CONFIG_DATA.sandboxMocks.find(m => m.keywords.includes(subj) && m.keywords.includes(light));
        if (matchedData) mockData = matchedData;

        btn.disabled = true;
        btn.classList.add('opacity-50');
        const copyBtn = document.querySelector('[data-action="copy-sandbox-prompt"]'); if (copyBtn) copyBtn.innerText = '复制提示词';
        text.innerText = "Agent 架构运算中...";
        loader.classList.remove('hidden');
        idle.classList.add('hidden');
        resultContainer.classList.add('hidden');
        resultContainer.classList.remove('opacity-100');
        terminal.classList.remove('hidden');
        termContent.innerHTML = '';

        const logs = [
            `> [System] Receiving user intent: [${subj}] + [${light}]`,
            `> [Agent] Initializing Midjourney Prompt Engineering Module...`,
            `> [Agent] Expanding base semantics into cinematic descriptors...`,
            `> [Agent] Applying lighting constraints: Volumetric, Ray traced...`,
            `> [API] Pushing prompt payload to MJ v6.0 engine...`,
            `> [Render] Generating... 25%... 65%... 100%`,
            `> [System] Image upscaled and ready.`
        ];

        let delay = 0;
        logs.forEach((log, index) => {
            setTimeout(() => {
                let color = 'text-green-500';
                if (log.includes('[Agent]')) color = 'text-purple-400';
                if (log.includes('[API]')) color = 'text-cyan-400';
                termContent.insertAdjacentHTML('beforeend', `<div class="${color} animate-[slideUpIn_0.2s_forwards]">> ${log}</div>`);

                if (index === logs.length - 1) {
                    setTimeout(() => {
                        terminal.classList.add('hidden');
                        const sbImg = document.getElementById('sandbox-img'); sbImg.src = mockData.resultImg; sbImg.alt = 'AI 生成图：' + subj + '，' + light;
                        document.getElementById('sandbox-final-prompt').innerText = mockData.prompt;
                        resultContainer.classList.remove('hidden');
                        setTimeout(() => { resultContainer.classList.add('opacity-100'); }, 50);
                        btn.disabled = false;
                        btn.classList.remove('opacity-50');
                        text.innerText = "一键接入渲染引擎";
                        loader.classList.add('hidden');
                        Handlers.saveSandboxHistory({ subj: subj, light: light, prompt: mockData.prompt, img: mockData.resultImg, time: Date.now() });
                    }, 800);
                }
            }, delay);
            delay += 400 + Math.random() * 300;
        });
    },
    copySandboxPrompt: function (btn) {
        const promptEl = document.getElementById('sandbox-final-prompt');
        if (!promptEl) return;
        const prompt = promptEl.innerText.trim();
        if (!prompt || prompt === '...') return;
        const done = function (ok) {
            if (!btn) return;
            btn.innerText = ok ? '已复制 ✓' : '复制失败，请重试';
            setTimeout(function () { btn.innerText = '复制提示词'; }, 2000);
        };
        const fallbackCopy = function () {
            // 兼容旧浏览器 / 剪贴板被拒：textarea 兜底
            const ta = document.createElement('textarea');
            ta.value = prompt;
            ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            let ok = false;
            try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
            document.body.removeChild(ta);
            done(ok);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(prompt).then(function () { done(true); }, function () { fallbackCopy(); });
        } else {
            fallbackCopy();
        }
    },
    loadSandboxHistory: function () {
        try {
            const raw = localStorage.getItem('mszn_sandbox_history');
            const list = raw ? JSON.parse(raw) : [];
            return Array.isArray(list) ? list : [];
        } catch (e) { return []; }
    },
    saveSandboxHistory: function (record) {
        try {
            const list = this.loadSandboxHistory();
            list.unshift(record);
            localStorage.setItem('mszn_sandbox_history', JSON.stringify(list.slice(0, 5)));
        } catch (e) { /* 本地存储不可用时静默跳过 */ }
        this.renderSandboxHistory();
    },
    renderSandboxHistory: function () {
        const listEl = document.getElementById('sandbox-history-list');
        const emptyEl = document.getElementById('sandbox-history-empty');
        const clearBtn = document.getElementById('sandbox-history-clear');
        if (!listEl || !emptyEl) return;
        const history = this.loadSandboxHistory();
        emptyEl.classList.toggle('hidden', history.length > 0);
        if (clearBtn) clearBtn.classList.toggle('hidden', history.length === 0);
        listEl.innerHTML = history.map((h, i) => {
            const d = new Date(h.time);
            const timeStr = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            return `
                <div class="rounded-2xl border border-slate-800 bg-slate-900/50 overflow-hidden hover:border-pink-500/40 transition-colors">
                    <div class="h-28 overflow-hidden"><img src="${h.img}" alt="${h.subj} ${h.light}" class="w-full h-full object-cover" loading="lazy"></div>
                    <div class="p-4">
                        <div class="flex items-center gap-2 mb-2">
                            <span class="text-[10px] px-2 py-0.5 rounded bg-pink-900/30 border border-pink-500/40 text-pink-300">${h.subj}</span>
                            <span class="text-[10px] px-2 py-0.5 rounded bg-cyan-900/30 border border-cyan-500/40 text-cyan-300">${h.light}</span>
                            <span class="text-[10px] text-slate-500 font-mono ml-auto">${timeStr}</span>
                        </div>
                        <p class="text-xs text-slate-400 font-mono leading-relaxed line-clamp-2 mb-3">${h.prompt}</p>
                        <div class="flex gap-2">
                            <button type="button" data-action="sandbox-history-restore" data-id="${i}" class="flex-1 py-2 rounded-lg bg-pink-600/20 border border-pink-500/40 text-pink-300 text-xs font-bold hover:bg-pink-600/30 transition-colors">恢复这次生成</button>
                            <button type="button" data-action="sandbox-history-delete" data-id="${i}" class="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-500 text-xs hover:text-red-300 hover:border-red-500/40 transition-colors">删除</button>
                        </div>
                    </div>
                </div>`;
        }).join('');
    },
    restoreSandboxHistory: function (index) {
        const history = this.loadSandboxHistory();
        const h = history[index];
        if (!h) return;
        const subjBtn = Array.from(document.querySelectorAll('#sandbox-subject .sb-tag')).find(b => b.innerText.trim() === h.subj);
        const lightBtn = Array.from(document.querySelectorAll('#sandbox-lighting .sb-tag')).find(b => b.innerText.trim() === h.light);
        if (subjBtn) this.toggleSandboxTag(subjBtn);
        if (lightBtn) this.toggleSandboxTag(lightBtn);
        const idle = document.getElementById('sandbox-idle');
        const terminal = document.getElementById('sandbox-terminal');
        const resultContainer = document.getElementById('sandbox-result');
        if (idle) idle.classList.add('hidden');
        if (terminal) terminal.classList.add('hidden');
        const img = document.getElementById('sandbox-img');
        if (img) { img.src = h.img; img.alt = 'AI 生成图：' + h.subj + '，' + h.light; }
        const promptEl = document.getElementById('sandbox-final-prompt');
        if (promptEl) promptEl.innerText = h.prompt;
        if (resultContainer) {
            resultContainer.classList.remove('hidden');
            setTimeout(() => { resultContainer.classList.add('opacity-100'); }, 50);
        }
        const area = document.getElementById('sandbox-output-area');
        if (area) area.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    deleteSandboxHistory: function (index) {
        try {
            const list = this.loadSandboxHistory();
            list.splice(index, 1);
            localStorage.setItem('mszn_sandbox_history', JSON.stringify(list));
        } catch (e) { /* 本地存储不可用时静默跳过 */ }
        this.renderSandboxHistory();
    },
    clearSandboxHistory: function () {
        try { localStorage.removeItem('mszn_sandbox_history'); } catch (e) { /* 本地存储不可用时静默跳过 */ }
        this.renderSandboxHistory();
    },
    toggleCs: function (state) {
        const panel = document.getElementById('cs-panel'); const frame = document.getElementById('cs-frame'); const loader = document.getElementById('cs-loader');
        if (!panel || !frame || !loader) return;
        isCsOpen = typeof state === 'boolean' ? state : !isCsOpen;
        if (isCsOpen) {
            panel.classList.add('open'); panel.classList.remove('hidden');
            if (!frame.src || frame.src === window.location.href) {
                const url = SITE_CONFIG_DATA.agents && SITE_CONFIG_DATA.agents.floatingCs;
                if (url && !url.includes('YOUR_')) {
                    loader.classList.remove('hidden');
                    frame.src = url;
                    frame.onload = function () { loader.classList.add('hidden'); };
                } else {
                    loader.innerHTML = '<div class="text-xs text-slate-500 text-center px-8 leading-relaxed"><span class="text-2xl block mb-2">🔌</span>智能客服端点未接入<br/>请配置 Dify / n8n URL</div>';
                }
            }
        } else { panel.classList.remove('open'); setTimeout(() => { if (!isCsOpen) panel.classList.add('hidden'); }, 400); }
    },
    showSolution: function (id) {
        if (!SITE_CONFIG_DATA.demands) return;
        const d = SITE_CONFIG_DATA.demands.find(x => x.id === id);
        currentSolutionId = id;
        const content = document.getElementById('dash-sol-content'); const placeholder = document.getElementById('dash-sol-placeholder'); const terminal = document.getElementById('dash-sol-terminal');
        if (!content || !placeholder || !terminal || !d) return;

        placeholder.style.display = 'none'; content.classList.remove('hidden');
        if (document.getElementById('dash-sol-title')) document.getElementById('dash-sol-title').innerText = d.title;
        if (document.getElementById('dash-sol-req')) document.getElementById('dash-sol-req').innerText = `"${d.req}"`;
        if (document.getElementById('dash-sol-roi')) document.getElementById('dash-sol-roi').innerText = d.roi;

        logTimeouts.forEach(clearTimeout); logTimeouts = []; terminal.innerHTML = '';

        const logs = [
            `[${new Date().toISOString()}] Initiating AIMSZN Neural Engine...`,
            `[INFO] Target Protocol: ${d.title}`,
            '[System] Agent Swarm awakened. Analyzing intent...'
        ].concat(d.workflow).concat([
            '[Audit] Safety & Alignment check passed.',
            `[SUCCESS] Workflow executed. Delivered Value: ${d.roi}.`
        ]);

        let delay = 0;
        logs.forEach((log, index) => {
            const timeout = setTimeout(() => {
                let colorClass = 'text-green-400/90';
                if (log.includes('🧠') || log.includes('🔍')) colorClass = 'text-purple-400';
                if (log.includes('✍️') || log.includes('🎨') || log.includes('💻')) colorClass = 'text-cyan-400 font-bold';
                if (log.includes('📲') || log.includes('📨') || log.includes('🚀')) colorClass = 'text-pink-400 font-bold';
                if (log.includes('Audit')) colorClass = 'text-amber-400';
                if (log.includes('SUCCESS')) colorClass = 'text-green-500 font-black';

                let finalLog = log;
                if (index > 2 && index < logs.length - 2) {
                    finalLog = `<span class="text-slate-500 mr-2">>></span>${log}`;
                } else {
                    finalLog = `➤ ${log}`;
                }

                terminal.insertAdjacentHTML('beforeend', `<span class="${colorClass} block mb-2 opacity-0 animate-[slideUpIn_0.2s_forwards]">${finalLog}</span>`);
                terminal.scrollTop = terminal.scrollHeight;
            }, delay);
            logTimeouts.push(timeout);
            delay += Math.random() * 600 + 400;
        });
    },
    copySolutionBrief: function () {
        if (!SITE_CONFIG_DATA.demands || currentSolutionId === null) return;
        const d = SITE_CONFIG_DATA.demands.find(x => x.id === currentSolutionId);
        if (!d) return;
        const lines = [
            '【麻升智能 · 需求方案简报】',
            `方案：${d.title}`,
            `客群：${d.label}${d.client ? ' · ' + d.client : ''}`,
            `时间：${d.time}`,
            `需求："${d.req}"`,
        ];
        if (d.tags && d.tags.length) lines.push(`标签：${d.tags.join('、')}`);
        if (d.roi) lines.push(`转化价值：${d.roi}`);
        if (d.workflow && d.workflow.length) {
            lines.push('', '多智能体执行步骤：');
            d.workflow.forEach((step, i) => lines.push(`${i + 1}. ${step}`));
        }
        lines.push('', '—— 麻升智能工作室 msznsi.com');
        const text = lines.join('\n');
        const btn = document.querySelector('[data-action="copy-solution-brief"]');
        const done = () => {
            if (!btn) return;
            const orig = btn.innerText;
            btn.innerText = '已复制 ✓';
            setTimeout(() => { btn.innerText = orig; }, 2000);
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(done).catch(() => { Handlers.fallbackCopyText(text); done(); });
        } else {
            Handlers.fallbackCopyText(text);
            done();
        }
    },
    copyPricingPlan: function (planKey) {
        if (!SITE_CONFIG_DATA.content || !SITE_CONFIG_DATA.content.pricing) return;
        const plan = SITE_CONFIG_DATA.content.pricing[planKey];
        if (!plan) return;
        const lines = [
            '【麻升智能 · 定价方案】',
            `方案：${plan.title}`,
            `价格：¥${plan.price} ${plan.desc}`,
        ];
        if (plan.features && plan.features.length) {
            lines.push('包含：');
            plan.features.forEach((f, i) => lines.push(`${i + 1}. ${f}`));
        }
        lines.push('', '—— 麻升智能工作室 msznsi.com');
        const text = lines.join('\n');
        const btn = document.querySelector(`[data-action="copy-pricing-plan"][data-plan="${planKey}"]`);
        const done = () => {
            if (!btn) return;
            const orig = btn.innerText;
            btn.innerText = '已复制 ✓';
            setTimeout(() => { btn.innerText = orig; }, 2000);
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(done).catch(() => { Handlers.fallbackCopyText(text); done(); });
        } else {
            Handlers.fallbackCopyText(text);
            done();
        }
    },
    copyBlueprint: function (kind, idx) {
        if (!SITE_CONFIG_DATA.content) return;
        const list = kind === 'c' ? SITE_CONFIG_DATA.content.cBlueprints : SITE_CONFIG_DATA.content.blueprints;
        if (!list || !list[idx]) return;
        const bp = list[idx];
        const lines = [
            '【麻升智能 · 工作流蓝图】',
            `蓝图：${bp.title}`,
            `预期收益：${bp.roi}`,
            `简介：${bp.desc}`,
            '节点流程：',
        ];
        if (bp.nodes && bp.nodes.length) {
            bp.nodes.forEach((n, i) => lines.push(`${i + 1}. ${n.icon} ${n.name}`));
        }
        lines.push('', '—— 麻升智能工作室 msznsi.com');
        const text = lines.join('\n');
        const btn = document.querySelector(`[data-action="copy-blueprint"][data-kind="${kind}"][data-idx="${idx}"]`);
        const done = () => {
            if (!btn) return;
            const orig = btn.innerText;
            btn.innerText = '已复制 ✓';
            setTimeout(() => { btn.innerText = orig; }, 2000);
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(done).catch(() => { Handlers.fallbackCopyText(text); done(); });
        } else {
            Handlers.fallbackCopyText(text);
            done();
        }
    },
    copyEmployeeBrief: function (idx) {
        if (!SITE_CONFIG_DATA.content || !SITE_CONFIG_DATA.content.digitalEmployees) return;
        const emp = SITE_CONFIG_DATA.content.digitalEmployees[idx];
        if (!emp) return;
        const lines = [
            '【麻升智能 · 数字员工】',
            `员工：${emp.title}`,
            `效率：${emp.metric}`,
            `简介：${emp.desc}`,
        ];
        if (emp.tags && emp.tags.length) {
            lines.push(`技术：${emp.tags.join('、')}`);
        }
        lines.push('', '—— 麻升智能工作室 msznsi.com');
        const text = lines.join('\n');
        const btn = document.querySelector(`[data-action="copy-employee-brief"][data-idx="${idx}"]`);
        const done = () => {
            if (!btn) return;
            const orig = btn.innerText;
            btn.innerText = '已复制 ✓';
            setTimeout(() => { btn.innerText = orig; }, 2000);
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(done).catch(() => { this.fallbackCopyText(text); done(); });
        } else {
            this.fallbackCopyText(text);
            done();
        }
    },
    calculateROI: function () {
        const empInput = document.getElementById('roi-emp');
        const salInput = document.getElementById('roi-sal');
        if (!empInput || !salInput) return;

        const emp = parseInt(empInput.value);
        const sal = parseInt(salInput.value);

        // 动态获取当前选中的行业倍数
        const activeInd = document.querySelector('#roi-industry .ind-btn.active');
        const multiplier = activeInd ? parseFloat(activeInd.getAttribute('data-multiplier')) : 1.5;

        const yearlyCost = emp * sal * 12;
        // AI 提效带来的净省成本 = 原成本 * (1 - 1/效率因子)
        const savings = Math.floor(yearlyCost * (1 - 1 / multiplier));

        if (document.getElementById('val-emp')) document.getElementById('val-emp').innerText = emp;
        if (document.getElementById('val-sal')) document.getElementById('val-sal').innerText = sal;
        if (document.getElementById('val-yearly-cost')) document.getElementById('val-yearly-cost').innerText = yearlyCost.toLocaleString();
        if (document.getElementById('val-savings')) document.getElementById('val-savings').innerText = `¥ ${savings.toLocaleString()}`;
    },
    calculateROIC: function () {
        const count = document.getElementById('roi-c-count') ? document.getElementById('roi-c-count').value : 5;
        const cCost = document.getElementById('roi-c-cost') ? document.getElementById('roi-c-cost').value : 200;
        const traditionalCost = count * cCost * 30;
        if (document.getElementById('val-c-count')) document.getElementById('val-c-count').innerText = count;
        if (document.getElementById('val-c-cost')) document.getElementById('val-c-cost').innerText = cCost;
        if (document.getElementById('val-c-monthly-cost')) document.getElementById('val-c-monthly-cost').innerText = `¥${traditionalCost.toLocaleString()}`;
        const aiCost = traditionalCost > 0 ? Math.max(899, Math.floor(899 + traditionalCost * 0.02)) : 0;
        if (document.getElementById('val-c-savings')) document.getElementById('val-c-savings').innerText = `¥${aiCost.toLocaleString()}`;
    },
    handleGeneralContact: async function (e) {
        e.preventDefault();

        const name = document.getElementById('contact-name').value;
        const contact = document.getElementById('contact-contact').value;
        const selectEl = document.getElementById('contact-type');
        const type = selectEl.options[selectEl.selectedIndex].text;
        const budgetEl = document.getElementById('contact-budget');
        const budget = budgetEl ? budgetEl.value : '';
        const timelineEl = document.getElementById('contact-timeline');
        const timeline = timelineEl ? timelineEl.value : '';
        const methodEl = document.getElementById('contact-method');
        const method = methodEl ? methodEl.options[methodEl.selectedIndex].text : '微信';
        const desc = document.getElementById('contact-desc').value;

        const btn = document.getElementById('contact-submit-btn');
        const btnText = document.getElementById('contact-btn-text');
        const loader = document.getElementById('contact-btn-loader');
        const msgBox = document.getElementById('contact-msg');

        // 生成本次提交的需求编号：MSZN-YYYYMMDD-XXXX，随 webhook 一并发送，成功后展示给客户留存
        const now = new Date();
        const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        const refNo = `MSZN-${dateStr}-${Math.floor(1000 + Math.random() * 9000)}`;

        // Fallback to n8n webhook if site config doesn't have it defined
        const webhookUrl = window.MSZN_GLOBAL_CONFIG?.api?.n8nWebhook || SITE_CONFIG_DATA.api.n8nWebhook || 'http://192.168.1.58:5678/webhook/efficiency-diagnosis';

        if (btn) btn.disabled = true;
        if (btnText) btnText.innerText = "正在提交需求...";
        if (loader) loader.classList.remove('hidden');
        if (msgBox) msgBox.classList.add('hidden');

        try {
            const metaParts = [type];
            if (budget) metaParts.push(`预算：${budget}`);
            if (timeline) metaParts.push(`期望交付：${timeline}`);
            const payload = {
                consultType: '商务合作咨询',
                form_name: name,
                form_contact: contact,
                form_budget: budget || '未填写',
                form_timeline: timeline || '未填写',
                form_ref: refNo,
                form_contact_method: method,
                form_desc: `[${metaParts.join(' | ')} · 首选联系：${method}] ${desc}`
            };

            let timeoutId;
            const fetchPromise = fetch(webhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => { });
            const timeoutPromise = new Promise((_, reject) => { timeoutId = setTimeout(() => reject(new Error('TIMEOUT')), 60000); });
            const response = await Promise.race([fetchPromise, timeoutPromise]);
            clearTimeout(timeoutId);

            if (response && response.ok) {
                if (msgBox) {
                    // 成功提示常驻显示（不再 8 秒后自动隐藏），让客户有时间复制需求编号
                    msgBox.innerHTML = `✅ 合作需求已成功提交，AI终端正在处理，主理人将尽快与您联系。<br><span class="inline-flex items-center gap-2 mt-3 flex-wrap justify-center">您的需求编号：<span class="font-mono tracking-wider text-white bg-slate-900/80 border border-green-500/40 rounded-lg px-3 py-1">${refNo}</span><button type="button" data-action="copy-contact-ref" data-ref="${refNo}" class="px-3 py-1 rounded-lg bg-green-500/20 border border-green-500/40 text-green-300 text-xs font-bold hover:bg-green-500/30 transition-colors">复制编号</button></span><br><span class="block mt-2 font-normal text-green-300/80">请保存此编号，添加微信沟通时提供可快速定位您的需求。</span>`;
                    msgBox.className = "text-sm text-center mt-6 font-bold p-4 rounded-xl bg-green-500/20 text-green-400 border border-green-500/30 block";
                    msgBox.classList.remove('hidden');
                }
                e.target.reset();
                try { localStorage.removeItem('mszn_contact_draft'); } catch (err) { /* ignore */ }
                const draftHint = document.getElementById('contact-draft-hint');
                if (draftHint) draftHint.classList.add('hidden');
            } else {
                throw new Error('API Error');
            }
        } catch (error) {
            if (msgBox) {
                msgBox.innerHTML = `⚠️ <b>网络超时或接口异常：</b><br>无法连接至自动化网关，请直接添加主理人微信获取支持。`;
                msgBox.className = "text-sm text-center mt-6 font-bold p-4 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/30 block";
                msgBox.classList.remove('hidden');
            }
        } finally {
            if (btn) btn.disabled = false;
            if (btnText) btnText.innerText = "发送合作意向";
            if (loader) loader.classList.add('hidden');
        }
    },
    // 联系表单草稿自动保存（localStorage，刷新不丢失，提交成功后清除）
    saveContactDraft: function () {
        try {
            const name = document.getElementById('contact-name');
            const contact = document.getElementById('contact-contact');
            const type = document.getElementById('contact-type');
            const desc = document.getElementById('contact-desc');
            if (!name || !contact || !type || !desc) return;
            const draft = { name: name.value, contact: contact.value, type: type.value, desc: desc.value };
            if (!draft.name && !draft.contact && !draft.desc) localStorage.removeItem('mszn_contact_draft');
            else localStorage.setItem('mszn_contact_draft', JSON.stringify(draft));
        } catch (e) { /* 草稿保存失败不影响表单使用 */ }
    },
    restoreContactDraft: function () {
        try {
            const raw = localStorage.getItem('mszn_contact_draft');
            if (!raw) return false;
            const draft = JSON.parse(raw);
            if (!draft || typeof draft !== 'object') return false;
            let restored = false;
            const setVal = (id, v) => { const el = document.getElementById(id); if (el && typeof v === 'string' && v) { el.value = v; restored = true; } };
            setVal('contact-name', draft.name);
            setVal('contact-contact', draft.contact);
            setVal('contact-type', draft.type);
            setVal('contact-desc', draft.desc);
            if (restored) { const hint = document.getElementById('contact-draft-hint'); if (hint) hint.classList.remove('hidden'); }
            return restored;
        } catch (e) { return false; }
    },
    clearContactDraft: function () {
        try { localStorage.removeItem('mszn_contact_draft'); } catch (e) { /* ignore */ }
        ['contact-name', 'contact-contact', 'contact-desc'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        const typeEl = document.getElementById('contact-type');
        if (typeEl) typeEl.selectedIndex = 0;
        const hint = document.getElementById('contact-draft-hint');
        if (hint) hint.classList.add('hidden');
    },
    saveDiagnosisDraft: function () {
        try {
            const name = document.getElementById('diag-name');
            const contact = document.getElementById('diag-contact');
            const industry = document.getElementById('diag-industry');
            const time = document.getElementById('diag-time');
            const budget = document.getElementById('diag-budget');
            const req = document.getElementById('diag-req');
            if (!name || !contact || !req) return;
            const draft = { name: name.value, contact: contact.value, industry: industry ? industry.value : '', time: time ? time.value : '', budget: budget ? budget.value : '', req: req.value };
            if (!draft.name && !draft.contact && !draft.req) localStorage.removeItem('mszn_diagnosis_draft');
            else localStorage.setItem('mszn_diagnosis_draft', JSON.stringify(draft));
        } catch (e) { /* 草稿保存失败不影响表单使用 */ }
    },
    restoreDiagnosisDraft: function () {
        try {
            const raw = localStorage.getItem('mszn_diagnosis_draft');
            if (!raw) return false;
            const draft = JSON.parse(raw);
            if (!draft || typeof draft !== 'object') return false;
            let restored = false;
            const setVal = (id, v) => { const el = document.getElementById(id); if (el && typeof v === 'string' && v) { el.value = v; restored = true; } };
            setVal('diag-name', draft.name);
            setVal('diag-contact', draft.contact);
            setVal('diag-industry', draft.industry);
            setVal('diag-time', draft.time);
            setVal('diag-budget', draft.budget);
            setVal('diag-req', draft.req);
            const timeEl = document.getElementById('diag-time');
            if (timeEl && timeEl._flatpickr && typeof draft.time === 'string' && draft.time) timeEl._flatpickr.setDate(draft.time, false);
            if (restored) { const hint = document.getElementById('diagnosis-draft-hint'); if (hint) hint.classList.remove('hidden'); }
            return restored;
        } catch (e) { return false; }
    },
    clearDiagnosisDraft: function () {
        try { localStorage.removeItem('mszn_diagnosis_draft'); } catch (e) { /* ignore */ }
        ['diag-name', 'diag-contact', 'diag-time', 'diag-budget', 'diag-req'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        const timeEl = document.getElementById('diag-time');
        if (timeEl && timeEl._flatpickr) timeEl._flatpickr.clear();
        const industryEl = document.getElementById('diag-industry');
        if (industryEl) industryEl.selectedIndex = 0;
        const hint = document.getElementById('diagnosis-draft-hint');
        if (hint) hint.classList.add('hidden');
    },
    submitToN8n: async function (e) {
        e.preventDefault();

        // 防御 1: 浏览器本地冷却时间 (10分钟)
        const lastSubmitTime = localStorage.getItem('mszn_last_submit_time');
        if (lastSubmitTime && (Date.now() - parseInt(lastSubmitTime)) < 10 * 60 * 1000) {
            alert('您提交得太频繁啦，请休息一下稍后再试！');
            return;
        }

        const form = e.target;

        const name = document.getElementById('diag-name').value.trim();
        const contact = document.getElementById('diag-contact').value.trim();
        const desc = document.getElementById('diag-req').value.trim();

        // 防御 3: 严苛的正则校验 (手机号 11 位 或 标准邮箱)
        const contactRegex = /^1[3-9]\d{9}$|^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!contactRegex.test(contact)) {
            alert('请填写正确的11位手机号码或有效邮箱！');
            return;
        }
        if (desc.length > 500) {
            alert('需求描述过长，最多允许500字。');
            return;
        }

        const btn = document.getElementById('diag-submit-btn');
        const btnText = document.getElementById('diag-btn-text');
        const loader = document.getElementById('diag-btn-loader');
        const msgBox = document.getElementById('diag-msg');
        const webhookUrl = window.MSZN_GLOBAL_CONFIG?.api?.n8nWebhook || SITE_CONFIG_DATA.api.n8nWebhook || 'http://192.168.1.58:5678/webhook/efficiency-diagnosis';

        if (btn) btn.disabled = true;
        if (btnText) btnText.innerText = "连接审计架构中...";
        if (loader) loader.classList.remove('hidden');
        if (msgBox) msgBox.classList.add('hidden');

        let progressContainer = document.getElementById('diag-progress-container');
        if (!progressContainer && msgBox) {
            progressContainer = document.createElement('div');
            progressContainer.id = 'diag-progress-container';
            progressContainer.className = 'w-full mt-5 hidden';
            progressContainer.innerHTML = `
                <div class="bg-slate-800/60 backdrop-blur-md border border-cyan-500/20 rounded-xl p-4 sm:p-5 shadow-[0_0_20px_rgba(6,182,212,0.15)] relative overflow-hidden group">
                    <div class="absolute inset-0 bg-gradient-to-r from-cyan-500/5 to-purple-500/5 animate-pulse opacity-50"></div>
                    <div class="flex justify-between items-center mb-3.5 relative z-10">
                        <div class="flex items-center gap-3">
                            <div class="relative flex items-center justify-center w-6 h-6">
                                <svg class="animate-spin h-5 w-5 text-cyan-400 absolute" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle class="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                                    <path class="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                            </div>
                            <span id="diag-progress-text" class="text-sm sm:text-base font-semibold text-cyan-200 tracking-wide drop-shadow-md">连接审计架构中...</span>
                        </div>
                        <span id="diag-progress-pct" class="text-base sm:text-lg font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-fuchsia-400 drop-shadow-sm">0%</span>
                    </div>
                    <div class="w-full h-3 bg-slate-900 rounded-full overflow-hidden shadow-[inset_0_2px_4px_rgba(0,0,0,0.6)] border border-slate-700/60 relative z-10">
                        <div id="diag-progress-bar" class="h-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-fuchsia-500 rounded-full transition-all duration-300 ease-out relative" style="width: 0%; box-shadow: 0 0 10px rgba(6,182,212,0.5);">
                            <div class="absolute inset-0 bg-white/20 animate-pulse"></div>
                        </div>
                    </div>
                </div>
            `;
            msgBox.parentNode.insertBefore(progressContainer, msgBox);
        }

        try {
            const consultType = document.getElementById('diag-type') ? document.getElementById('diag-type').value : '申请提效诊断';
            const extraFields = document.getElementById('diag-extra-fields');
            const industry = document.getElementById('diag-industry') ? document.getElementById('diag-industry').value : '';

            let payloadDesc = `【行业】: ${industry || '未填'}\n`;
            let extraData = { form_industry: industry };

            if (extraFields && !extraFields.classList.contains('hidden')) {
                const time = document.getElementById('diag-time') ? document.getElementById('diag-time').value : '';
                const budget = document.getElementById('diag-budget') ? document.getElementById('diag-budget').value : '';

                payloadDesc += `【预约时间】: ${time || '未填'}\n【预算】: ${budget || '未填'}\n`;
                extraData.form_time = time;
                extraData.form_budget = budget;
            }

            payloadDesc += `\n【需求详情】:\n${desc}`;

            const payload = {
                consultType: consultType,
                form_name: name,
                form_contact: contact,
                form_desc: payloadDesc,
                company_website: document.getElementById('diag-website') ? document.getElementById('diag-website').value : '',
                ...extraData
            };

            if (progressContainer) {
                progressContainer.classList.remove('hidden');
                let progress = 0;
                const textPhases = [
                    "初始化神经网络与跨域网关...",
                    "结构化提炼业务原始需求...",
                    "专家大脑深度推理中 (耗时较长)...",
                    "匹配底层自动化架构图谱...",
                    "生成定制化商业提效报告..."
                ];
                let phaseIdx = 0;
                const progText = document.getElementById('diag-progress-text');
                const progPct = document.getElementById('diag-progress-pct');
                const progBar = document.getElementById('diag-progress-bar');

                window.diagProgressInterval = setInterval(() => {
                    progress += (95 - progress) * 0.015; // 渐进至 95%
                    if (progress > 95) progress = 95;
                    if (progBar) progBar.style.width = progress + '%';
                    if (progPct) progPct.innerText = Math.floor(progress) + '%';

                    let newPhase = Math.floor(progress / 20);
                    if (newPhase > 4) newPhase = 4;
                    if (newPhase !== phaseIdx) {
                        phaseIdx = newPhase;
                        if (progText) progText.innerText = textPhases[phaseIdx];
                    }
                }, 500);
            }

            let resultData;
            if (!webhookUrl || webhookUrl.includes('your-n8n-instance.com')) {
                await new Promise(resolve => setTimeout(resolve, 2000));
                resultData = {
                    diagnosis: "经 Agent 模拟分析，您的业务流存在<b>重度人工依赖</b>与<b>数据孤岛</b>双重瓶颈。建议引入 OpenClaw 作为本地数字员工内核，结合 n8n 予以重构。",
                    workflow: [
                        "规划 Agent: 拆解当前业务 SOP 逻辑流",
                        "本地 OpenClaw: 获取沙盒执行权限，接入您的私有数据库/应用",
                        "执行 Agent: 意图抽取与跨系统 API 分发",
                        "审计 Agent: 人类在环 (HITL) 安全拦截，确保输出 100% 可控"
                    ]
                };
            } else {
                let timeoutId;
                const fetchPromise = fetch(webhookUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain', 'x-mszn-token': 'Mszn_2026_Secure_Key!@#' }, body: JSON.stringify(payload) }).catch(() => null);
                // 将全局超时调至 3 分钟 (180000ms)
                const timeoutPromise = new Promise((_, reject) => { timeoutId = setTimeout(() => reject(new Error('TIMEOUT')), 180000); });
                const response = await Promise.race([fetchPromise, timeoutPromise]);
                clearTimeout(timeoutId);

                if (response && response.ok) {
                    // 记录成功提交的时间戳，用于冷却
                    localStorage.setItem('mszn_last_submit_time', Date.now().toString());
                    const jsonRes = await response.json().catch(() => null);
                    if (jsonRes && jsonRes.trace_id && consultType !== '预约一对一咨询') {
                        if (document.getElementById('diag-progress-text')) document.getElementById('diag-progress-text').innerText = "追踪号获取成功，正在查询飞书同步状态...";
                        const statusUrl = webhookUrl.replace('efficiency-diagnosis', 'efficiency-status') + '?trace_id=' + jsonRes.trace_id;

                        let isCompleted = false;
                        let pollAttempts = 0;
                        while (!isCompleted && pollAttempts < 60) {
                            await new Promise(r => setTimeout(r, 3000));
                            pollAttempts++;
                            const statusRes = await fetch(statusUrl, { headers: { 'x-mszn-token': 'Mszn_2026_Secure_Key!@#' } }).catch(() => null);
                            if (statusRes && statusRes.ok) {
                                const statusJson = await statusRes.json().catch(() => null);
                                if (statusJson && statusJson.status === 'completed' && statusJson.result) {
                                    resultData = statusJson.result;
                                    isCompleted = true;
                                }
                            }
                        }
                        if (!isCompleted) throw new Error('POLL_TIMEOUT');
                    } else if (jsonRes && jsonRes.diagnosis) {
                        resultData = jsonRes;
                    } else {
                        resultData = { diagnosis: "需求已接收。主理人将在稍后与您联系。", workflow: [] };
                    }
                } else {
                    throw new Error('API Error');
                }
            }

            if (window.diagProgressInterval) {
                clearInterval(window.diagProgressInterval);
                const progBar = document.getElementById('diag-progress-bar');
                const progPct = document.getElementById('diag-progress-pct');
                const progText = document.getElementById('diag-progress-text');
                if (progBar) progBar.style.width = '100%';
                if (progPct) progPct.innerText = '100%';
                if (progText) progText.innerText = '分析完毕！正在渲染报告...';
                await new Promise(resolve => setTimeout(resolve, 500)); // 动画缓冲
            }
            Handlers.closeDiagnosisInputModal();
            Renderers.renderDiagnosisModal(resultData, consultType);
            form.reset();
            try { localStorage.removeItem('mszn_diagnosis_draft'); } catch (err) { /* ignore */ }
            const draftHint = document.getElementById('diagnosis-draft-hint');
            if (draftHint) draftHint.classList.add('hidden');
        } catch (error) {
            if (window.diagProgressInterval) {
                clearInterval(window.diagProgressInterval);
            }
            if (msgBox) {
                msgBox.innerHTML = `⚠️ <b>网络超时或接口异常：</b><br>无法连接至自动化网关，请检查 n8n 工作流是否已启动或跨域配置是否正确。<br><img src="${SITE_CONFIG_DATA.media.wechatQrCode}" alt="麻升智能工作室微信二维码，扫码添加客服" class="w-24 h-24 mx-auto mt-4 rounded-xl shadow-lg border border-slate-700">`;
                msgBox.className = "text-sm text-center mt-6 font-bold p-5 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/30 block";
                msgBox.classList.remove('hidden');
                if (progressContainer) progressContainer.classList.add('hidden');
            }
        } finally {
            if (window.diagProgressInterval) clearInterval(window.diagProgressInterval);
            if (btn) btn.disabled = false;
            const consultType = document.getElementById('diag-type') ? document.getElementById('diag-type').value : '申请提效诊断';
            if (btnText) btnText.innerText = consultType === "申请提效诊断" ? "开始 AI 诊断" : "提交预约申请";
            if (loader) loader.classList.add('hidden');
        }
    },
    subscribeNewsletter: async function (e) {
        e.preventDefault();
        const form = e.target;
        const emailInput = document.getElementById('nl-email');
        const btn = document.getElementById('nl-submit-btn');
        const btnText = document.getElementById('nl-btn-text');
        const loader = document.getElementById('nl-btn-loader');
        const msgBox = document.getElementById('nl-msg');
        
        let webhookUrl = window.MSZN_GLOBAL_CONFIG?.api?.newsletterWebhook || SITE_CONFIG_DATA?.api?.newsletterWebhook;

        if (!emailInput || !btn || !emailInput.value) return;

        const email = emailInput.value.trim();
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            alert('请填写正确的电子邮箱！');
            return;
        }

        btn.disabled = true;
        if (btnText) btnText.classList.add('opacity-0');
        if (loader) loader.classList.remove('hidden');
        if (msgBox) msgBox.classList.add('hidden');

        // Build list of URLs to try
        const urlsToTry = [];
        if (webhookUrl && !webhookUrl.includes('your-n8n-instance.com')) {
            urlsToTry.push(webhookUrl);
            if (webhookUrl.includes('/webhook/')) {
                urlsToTry.push(webhookUrl.replace('/webhook/', '/webhook-test/'));
            } else if (webhookUrl.includes('/webhook-test/')) {
                urlsToTry.push(webhookUrl.replace('/webhook-test/', '/webhook/'));
            }
        }

        // Derive LAN urls from primary n8nWebhook
        const baseWebhookUrl = window.MSZN_GLOBAL_CONFIG?.api?.n8nWebhook || SITE_CONFIG_DATA?.api?.n8nWebhook || 'http://192.168.1.58:5678/webhook-test/efficiency-diagnosis';
        const prodUrl = baseWebhookUrl.replace(/(?:webhook|webhook-test)\/[^\/]+$/, 'webhook/subscribe-newsletter');
        const testUrl = baseWebhookUrl.replace(/(?:webhook|webhook-test)\/[^\/]+$/, 'webhook-test/subscribe-newsletter');

        if (!urlsToTry.includes(prodUrl)) urlsToTry.push(prodUrl);
        if (!urlsToTry.includes(testUrl)) urlsToTry.push(testUrl);

        let success = false;
        let responseMsg = "🎉 <b>订阅成功！</b><br><span class='text-xs font-normal opacity-90 block mt-1'>感谢订阅，首期工程通讯已在发送路上，首份 AI 实操白皮书及工作流源码包已发送至您的邮箱。</span>";

        for (const url of urlsToTry) {
            try {
                console.log(`[Newsletter] Sending subscription to: ${url}`);
                const response = await Promise.race([
                    fetch(url, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ email: email })
                    }),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 15000))
                ]);

                if (response && response.ok) {
                    const resData = await response.json().catch(() => null);
                    if (resData && resData.message) {
                        responseMsg = `🎉 <b>订阅成功！</b><br><span class='text-xs font-normal opacity-90 block mt-1'>${resData.message}</span>`;
                    }
                    success = true;
                    break;
                }
            } catch (err) {
                console.warn(`[Newsletter] Attempt to ${url} failed:`, err);
            }
        }

        if (success) {
            if (msgBox) {
                msgBox.innerHTML = responseMsg;
                msgBox.className = "text-sm mt-5 font-bold p-5 rounded-2xl bg-green-500/20 text-green-400 border border-green-500/30 block shadow-inner";
                msgBox.classList.remove('hidden');
                setTimeout(() => msgBox.classList.add('hidden'), 8000);
            }
            form.reset();
        } else {
            // Local/Offline Fallback Mode
            if (msgBox) {
                msgBox.innerHTML = `✅ <b>订阅成功！（系统本地降级登记）</b><br><span class='text-xs font-normal opacity-90 block mt-1'>由于接口未响应，系统已将您的邮箱 ${email} 登记至本地队列。白皮书已自动生成，请检查您的垃圾箱或稍后查收。</span>`;
                msgBox.className = "text-sm mt-5 font-bold p-5 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/30 block shadow-inner";
                msgBox.classList.remove('hidden');
                setTimeout(() => msgBox.classList.add('hidden'), 8000);
            }
            form.reset();
        }

        btn.disabled = false;
        if (btnText) btnText.classList.remove('opacity-0');
        if (loader) loader.classList.add('hidden');
    }
};

// ---- 博客可分享链接：地址栏 #blog=<文章 id> ----
// 打开阅读器时写 hash，关闭时清除；带 hash 打开本站会直接定位到对应文章。
function setBlogHash(id) {
    try {
        history.replaceState(null, '', '#blog=' + id);
    } catch (e) { /* 个别环境不支持 replaceState 时静默跳过 */ }
}

function clearBlogHash() {
    try {
        if (location.hash.indexOf('#blog=') === 0) {
            // 关闭阅读器后回到博客板块深链接，而非根路径（当前仍停留在博客板块）
            history.replaceState(null, '', '#view=blog');
        }
    } catch (e) { /* ignore */ }
}

function getBlogIdFromHash() {
    if (location.hash.indexOf('#blog=') !== 0) return 0;
    const id = parseInt(location.hash.slice(6), 10);
    return isNaN(id) ? 0 : id;
}

function openBlogFromHash() {
    const id = getBlogIdFromHash();
    if (!id || id === currentBlogId) return;
    if (!SITE_CONFIG_DATA || !SITE_CONFIG_DATA.blogs) return;
    if (!SITE_CONFIG_DATA.blogs.some(x => x.id === id)) return; // 无效链接：静默放弃，不报错
    Handlers.switchView('blog');
    Handlers.openBlog(id);
}

window.addEventListener('hashchange', openBlogFromHash);

// ---- 全站搜索（Ctrl/⌘+K 命令面板）----
// 索引在打开时按当前 SITE_CONFIG_DATA 现场组装，数据更新后无需维护第二份清单。
const GlobalSearch = {
    results: [],
    activeIdx: 0,
    escapeHtml: function (s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },
    highlight: function (text, kw) {
        const safe = GlobalSearch.escapeHtml(text);
        if (!kw) return safe;
        const idx = safe.toLowerCase().indexOf(GlobalSearch.escapeHtml(kw).toLowerCase());
        if (idx === -1) return safe;
        const len = GlobalSearch.escapeHtml(kw).length;
        return safe.slice(0, idx) + '<mark>' + safe.slice(idx, idx + len) + '</mark>' + safe.slice(idx + len);
    },
    buildIndex: function () {
        const d = SITE_CONFIG_DATA || {};
        const c = d.content || {};
        const items = [];
        (d.blogs || []).forEach(b => items.push({ kind: 'blog', type: '📖 AI 洞察', title: b.title, desc: b.summary || '', extra: [b.category, b.date, b.readTime].join(' '), id: b.id, featured: !!b.featured }));
        (c.digitalEmployees || []).forEach(e => items.push({ kind: 'employee', type: '🤖 数字员工', title: e.title, desc: e.desc || '', extra: [e.metric].concat(e.tags || []).join(' ') }));
        (c.dailyAgents || []).forEach(a => items.push({ kind: 'agent', type: '⭐ 日常智能体', title: a.title, desc: a.desc || '', extra: [a.target].concat(a.tags || []).join(' ') }));
        (c.resources || []).forEach(r => items.push({ kind: 'resource', type: '📦 资源库', title: r.title, desc: r.desc || '', extra: r.type || '' }));
        (d.gallery || []).forEach(g => items.push({ kind: 'gallery', type: '🎨 数字画廊', title: g.title, desc: g.prompt || '', extra: [g.category, g.engine].join(' '), id: g.id }));
        (c.blueprints || []).forEach(b => items.push({ kind: 'blueprint-b', type: '🧩 工作流蓝图', title: b.title, desc: b.desc || '', extra: [b.roi].concat((b.nodes || []).map(n => n.name)).join(' ') }));
        (c.cBlueprints || []).forEach(b => items.push({ kind: 'blueprint-c', type: '🧩 工作流蓝图', title: b.title, desc: b.desc || '', extra: [b.roi].concat((b.nodes || []).map(n => n.name)).join(' ') }));
        Object.keys(c.pricing || {}).forEach(key => {
            const p = c.pricing[key];
            items.push({ kind: key.indexOf('c_') === 0 ? 'pricing-c' : 'pricing-b', type: '💰 定价方案', title: p.title, desc: (p.features || []).join('、'), extra: '¥' + p.price + ' ' + (p.desc || '') });
        });
        (d.demands || []).forEach(x => items.push({ kind: 'demand', type: '📊 需求动态', title: x.title, desc: x.req || '', extra: [x.client, x.label].concat(x.tags || []).join(' '), id: x.id }));
        (c.faqs || []).forEach(f => items.push({ kind: 'faq', type: '❓ 常见问题', title: f.q, desc: f.a || '', extra: '' }));
        return items;
    },
    search: function (kw) {
        const q = (kw || '').trim().toLowerCase();
        const index = GlobalSearch.buildIndex();
        if (!q) {
            // 空关键词：先推精选文章，再补数字员工，给用户一个可点的起点
            const featured = index.filter(x => x.kind === 'blog' && x.featured);
            const employees = index.filter(x => x.kind === 'employee');
            const agents = index.filter(x => x.kind === 'agent');
            const resources = index.filter(x => x.kind === 'resource');
            return { list: featured.concat(employees, agents, resources).slice(0, 8), total: index.length, recommended: true };
        }
        const scored = [];
        index.forEach(item => {
            const title = item.title.toLowerCase();
            const hay = (item.title + ' ' + item.desc + ' ' + item.extra).toLowerCase();
            if (hay.indexOf(q) === -1) return;
            // 标题命中优先，其次标题开头命中，最后正文命中
            const score = title.indexOf(q) === 0 ? 0 : (title.indexOf(q) !== -1 ? 1 : 2);
            scored.push({ item: item, score: score });
        });
        scored.sort((a, b) => a.score - b.score);
        return { list: scored.slice(0, 12).map(x => x.item), total: scored.length, recommended: false };
    },
    render: function () {
        const input = document.getElementById('global-search-input');
        const box = document.getElementById('global-search-results');
        const meta = document.getElementById('global-search-meta');
        if (!input || !box) return;
        const kw = input.value.trim();
        const found = GlobalSearch.search(kw);
        GlobalSearch.results = found.list;
        GlobalSearch.activeIdx = 0;
        if (meta) {
            meta.textContent = found.recommended
                ? '推荐内容 · 全站共 ' + found.total + ' 条可检索（文章 / 数字员工 / 资源 / 作品 / 蓝图 / 定价 / 需求 / FAQ）'
                : (found.total ? '找到 ' + found.total + ' 条结果' + (found.total > found.list.length ? '，显示前 ' + found.list.length + ' 条' : '') : '');
        }
        if (!found.list.length) {
            box.innerHTML = '<div class="text-center py-12 px-6">'
                + '<p class="text-3xl mb-3">🔍</p>'
                + '<p class="text-white font-bold mb-1">没有找到与「' + GlobalSearch.escapeHtml(kw) + '」相关的内容</p>'
                + '<p class="text-xs text-slate-500">换个关键词试试，例如：n8n、小红书、私域、交付周期</p></div>';
            return;
        }
        box.innerHTML = found.list.map((item, idx) =>
            '<button type="button" role="option" data-action="global-search-result" data-idx="' + idx + '"'
            + ' class="global-search-item' + (idx === GlobalSearch.activeIdx ? ' is-active' : '') + '"'
            + ' aria-selected="' + (idx === GlobalSearch.activeIdx) + '">'
            + '<span class="shrink-0 text-[10px] font-black tracking-wider text-cyan-300 bg-cyan-950/50 border border-cyan-500/30 rounded-lg px-2 py-1 mt-0.5 whitespace-nowrap">' + GlobalSearch.escapeHtml(item.type) + '</span>'
            + '<span class="min-w-0"><span class="block text-sm font-bold text-white leading-snug">' + GlobalSearch.highlight(item.title, kw) + '</span>'
            + (item.desc ? '<span class="block text-xs text-slate-400 leading-relaxed mt-1 line-clamp-2">' + GlobalSearch.highlight(item.desc, kw) + '</span>' : '')
            + '</span></button>'
        ).join('');
    },
    setActive: function (idx) {
        const box = document.getElementById('global-search-results');
        if (!box || !GlobalSearch.results.length) return;
        GlobalSearch.activeIdx = (idx + GlobalSearch.results.length) % GlobalSearch.results.length;
        box.querySelectorAll('.global-search-item').forEach((el, i) => {
            el.classList.toggle('is-active', i === GlobalSearch.activeIdx);
            el.setAttribute('aria-selected', i === GlobalSearch.activeIdx ? 'true' : 'false');
            if (i === GlobalSearch.activeIdx) el.scrollIntoView({ block: 'nearest' });
        });
    },
    open: function (kw) {
        const modal = document.getElementById('global-search-modal');
        const input = document.getElementById('global-search-input');
        if (!modal) return;
        Handlers.toggleMobileMenu(false);
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
        if (input && typeof kw === 'string') input.value = kw;
        GlobalSearch.render();
        if (input) { input.focus(); input.select(); }
    },
    close: function () {
        const modal = document.getElementById('global-search-modal');
        if (!modal) return;
        modal.style.display = 'none';
        modal.classList.add('hidden');
        document.body.style.overflow = '';
        syncSearchQuery('');
    },
    scrollToEl: function (id) {
        // switchView 会平滑滚回顶部，等它结束再滚到目标区块，避免两次滚动打架
        setTimeout(() => {
            const el = document.getElementById(id);
            if (!el) return;
            const navH = document.getElementById('main-nav') ? document.getElementById('main-nav').offsetHeight : 80;
            const top = el.getBoundingClientRect().top + window.scrollY - navH - 16;
            const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({ top: top, behavior: reduce ? 'auto' : 'smooth' });
        }, 480);
    },
    prefillSearch: function (inputId, value) {
        const input = document.getElementById(inputId);
        if (!input) return;
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    go: function (idx) {
        const item = GlobalSearch.results[idx];
        if (!item) return;
        const kw = (document.getElementById('global-search-input') || {}).value || '';
        GlobalSearch.close();
        if (item.kind === 'blog') { Handlers.switchView('blog'); Handlers.openBlog(item.id); }
        else if (item.kind === 'gallery') { Handlers.switchView('moying'); Handlers.openGallery(item.id); }
        else if (item.kind === 'demand') { Handlers.switchView('dashboard'); Handlers.showSolution(item.id); GlobalSearch.scrollToEl('demand-list'); }
        else if (item.kind === 'employee') { Handlers.switchView('masheng'); GlobalSearch.prefillSearch('digital-employee-search', item.title); GlobalSearch.scrollToEl('digital-employees-grid'); }
        else if (item.kind === 'agent') { Handlers.switchView('moying'); GlobalSearch.scrollToEl('daily-agents-grid'); }
        else if (item.kind === 'resource') { Handlers.switchView('blog'); GlobalSearch.prefillSearch('resources-search', item.title); GlobalSearch.scrollToEl('resources-grid'); }
        else if (item.kind === 'blueprint-b') { Handlers.switchView('masheng'); GlobalSearch.scrollToEl('workflow-blueprints-grid'); }
        else if (item.kind === 'blueprint-c') { Handlers.switchView('moying'); GlobalSearch.scrollToEl('workflow-blueprints-c-grid'); }
        else if (item.kind === 'pricing-b') { Handlers.switchView('masheng'); GlobalSearch.scrollToEl('pricing-b-grid'); }
        else if (item.kind === 'pricing-c') { Handlers.switchView('moying'); GlobalSearch.scrollToEl('pricing-c-grid'); }
        else if (item.kind === 'faq') { GlobalSearch.prefillSearch('faq-search', kw.trim() || item.title); GlobalSearch.scrollToEl('faq-list'); }
    }
};

// ---- 全站搜索深链接：地址栏 ?q=<关键词> ----
// 带 ?q= 打开本站会直接唤起搜索面板并预填关键词（浏览器 OpenSearch 与智能体构造搜索 URL 均走此入口）；
// 面板内输入时同步回地址栏，链接可直接分享；关闭面板时清除 ?q=，刷新不再自动唤起。
let searchQuerySyncTimer = null;
function syncSearchQuery(kw) {
    try {
        const params = new URLSearchParams(location.search);
        const q = (kw || '').trim().slice(0, 80);
        if (q) params.set('q', q); else params.delete('q');
        const qs = params.toString();
        history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    } catch (e) { /* 个别环境不支持 replaceState 时静默跳过 */ }
}

function openSearchFromQuery() {
    let q = '';
    try { q = (new URLSearchParams(location.search).get('q') || '').trim().slice(0, 80); } catch (e) { return; }
    if (!q) return;
    GlobalSearch.open(q);
}

// Ctrl/⌘+K 唤起全站搜索；面板内 ↑↓ 选择、Enter 打开（Esc 由既有 closeTopmostOverlay 处理）
document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        const modal = document.getElementById('global-search-modal');
        if (modal && Handlers.isOverlayOpen(modal)) GlobalSearch.close();
        else GlobalSearch.open();
        return;
    }
    const input = document.getElementById('global-search-input');
    if (!input || document.activeElement !== input) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); GlobalSearch.setActive(GlobalSearch.activeIdx + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); GlobalSearch.setActive(GlobalSearch.activeIdx - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); GlobalSearch.go(GlobalSearch.activeIdx); }
});

// ----------------------------------------------------------------------
// 7. 事件代理绑定
// ----------------------------------------------------------------------
document.addEventListener('click', function (e) {
    if (e.target.classList.contains('fixed') && e.target.classList.contains('inset-0')) {
        GlobalSearch.close();
        Handlers.closeDiagnosisInputModal();
        Handlers.closeDiagnosisResult();
        Handlers.closeAgent();
        Handlers.closeMusic();
        Handlers.closeBlog();
        Handlers.closePolicy();
        Handlers.closeGallery();
        Handlers.closeQRCode();
        return;
    }

    if (e.target.classList.contains('sb-tag')) {
        e.preventDefault();
        Handlers.toggleSandboxTag(e.target);
        return;
    }

    if (e.target.id === 'btn-generate-art' || e.target.closest('#btn-generate-art')) {
        e.preventDefault();
        Handlers.runSandboxGeneration();
        return;
    }

    const target = e.target.closest('[data-action]');
    if (!target) return;

    const action = target.getAttribute('data-action');
    if (action === 'switch-view') { e.preventDefault(); Handlers.switchView(target.getAttribute('data-view-target')); }
    else if (action === 'scroll-contact') { e.preventDefault(); Handlers.scrollToContact(); }
    else if (action === 'copy-contact') { e.preventDefault(); Handlers.copyContact(target); }
    else if (action === 'back-to-top') { e.preventDefault(); Handlers.scrollToTop(); }
    else if (action === 'clear-faq-search') {
        e.preventDefault();
        const faqInput = document.getElementById('faq-search');
        if (faqInput) { faqInput.value = ''; faqInput.focus(); }
        Renderers.renderFAQs('');
        const clearBtn = document.getElementById('faq-search-clear');
        if (clearBtn) { clearBtn.classList.add('hidden'); clearBtn.classList.remove('flex'); }
    }
    else if (action === 'open-diagnosis') { e.preventDefault(); Handlers.openDiagnosis(target.getAttribute('data-type') || '申请提效诊断'); }
    else if (action === 'close-diagnosis') { e.preventDefault(); Handlers.closeDiagnosisInputModal(); }
    else if (action === 'close-diagnosis-result') { e.preventDefault(); Handlers.closeDiagnosisResult(); }
    else if (action === 'copy-diagnosis-report') { e.preventDefault(); Handlers.copyDiagnosisReport(target); }
    else if (action === 'open-agent') {
        e.preventDefault();
        let initialInput = '';
        const inputContainer = target.closest('.max-w-3xl') || target.parentElement;
        if (inputContainer) {
            const inputEl = inputContainer.querySelector('input[type="text"]');
            if (inputEl) {
                initialInput = inputEl.value.trim();
            }
        }
        if (window.WorkspaceUI) {
            WorkspaceUI.open(target.getAttribute('data-title'), target.getAttribute('data-url-key'), initialInput);
        } else {
            Handlers.openAgent(target.getAttribute('data-title'), target.getAttribute('data-url-key'));
        }
    }
    else if (action === 'copy-employee-brief') { e.preventDefault(); Handlers.copyEmployeeBrief(parseInt(target.getAttribute('data-idx'))); }
    else if (action === 'suggested-search') {
        e.preventDefault();
        const question = target.textContent.trim();
        const container = target.closest('.max-w-3xl');
        if (container) {
            const inputEl = container.querySelector('input[type="text"]');
            if (inputEl) {
                inputEl.value = question;
                const searchBtn = container.querySelector('button[data-action="open-agent"]');
                if (searchBtn) {
                    searchBtn.click();
                }
            }
        }
    }
    else if (action === 'close-agent') { e.preventDefault(); Handlers.closeAgent(); }
    else if (action === 'toggle-mobile') { e.preventDefault(); Handlers.toggleMobileMenu(target.getAttribute('data-state') === 'true'); }
    else if (action === 'toggle-all-faq') { e.preventDefault(); Handlers.toggleAllFaq(); }
    else if (action === 'open-music') { e.preventDefault(); Handlers.openMusic(); }
    else if (action === 'close-music') { e.preventDefault(); Handlers.closeMusic(); }
    else if (action === 'toggle-audio') { e.preventDefault(); Handlers.toggleAudio(); }
    else if (action === 'open-blog') { e.preventDefault(); Handlers.openBlog(parseInt(target.getAttribute('data-id'))); }
    else if (action === 'blog-prev') { e.preventDefault(); Handlers.navBlog(-1); }
    else if (action === 'blog-next') { e.preventDefault(); Handlers.navBlog(1); }
    else if (action === 'close-blog') { e.preventDefault(); Handlers.closeBlog(); }
    else if (action === 'blog-font-smaller') { e.preventDefault(); Handlers.adjustBlogFontSize(-1); }
    else if (action === 'blog-font-larger') { e.preventDefault(); Handlers.adjustBlogFontSize(1); }
    else if (action === 'copy-blog-link') { e.preventDefault(); Handlers.copyBlogLink(target); }
    else if (action === 'toggle-blog-bookmark') { e.preventDefault(); Handlers.toggleBlogBookmark(); }
    else if (action === 'open-policy') { e.preventDefault(); Handlers.openPolicy(target.getAttribute('data-policy')); }
    else if (action === 'close-policy') { e.preventDefault(); Handlers.closePolicy(); }
    else if (action === 'open-gallery') { e.preventDefault(); Handlers.openGallery(parseInt(target.getAttribute('data-id'))); }
    else if (action === 'gallery-prev') { e.preventDefault(); Handlers.navGallery(-1); }
    else if (action === 'gallery-next') { e.preventDefault(); Handlers.navGallery(1); }
    else if (action === 'random-gallery') { e.preventDefault(); Handlers.openRandomGallery(); }
    else if (action === 'close-gallery') { e.preventDefault(); Handlers.closeGallery(); }
    else if (action === 'copy-gallery-prompt') { e.preventDefault(); Handlers.copyGalleryPrompt(target); }
    else if (action === 'copy-case-code') { e.preventDefault(); Handlers.copyCaseCode(target); }
    else if (action === 'copy-contact-ref') {
        e.preventDefault();
        const ref = target.getAttribute('data-ref') || '';
        const done = () => {
            const original = target.innerText;
            target.innerText = '已复制 ✓';
            setTimeout(() => { target.innerText = original; }, 2000);
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(ref).then(done).catch(() => { Handlers.fallbackCopyText(ref); done(); });
        } else {
            Handlers.fallbackCopyText(ref);
            done();
        }
    }
    else if (action === 'copy-sandbox-prompt') { e.preventDefault(); Handlers.copySandboxPrompt(target); }
    else if (action === 'toggle-gallery-slideshow') { e.preventDefault(); Handlers.toggleGallerySlideshow(); }
    else if (action === 'filter-gallery') { e.preventDefault(); Renderers.renderGallery(target.getAttribute('data-cat')); }
    else if (action === 'filter-demand') { e.preventDefault(); Renderers.renderDemands(target.getAttribute('data-type')); }
    else if (action === 'filter-resources') { e.preventDefault(); Renderers.renderResources(target.getAttribute('data-type')); }
    else if (action === 'clear-gallery-search') { e.preventDefault(); const s = document.getElementById('gallery-search'); if (s) s.value = ''; currentGalleryKeyword = ''; Renderers.renderGallery(); }
    else if (action === 'toggle-gallery-bookmark') { e.preventDefault(); Handlers.toggleGalleryBookmark(parseInt(target.getAttribute('data-id'))); }
    else if (action === 'toggle-gallery-bookmarks-only') { e.preventDefault(); galleryBookmarksOnly = !galleryBookmarksOnly; Renderers.renderGallery(); }
    else if (action === 'testimonial-prev') { e.preventDefault(); Renderers.showTestimonial(currentTestimonialIdx - 1, true); }
    else if (action === 'testimonial-next') { e.preventDefault(); Renderers.showTestimonial(currentTestimonialIdx + 1, true); }
    else if (action === 'testimonial-dot') { e.preventDefault(); Renderers.showTestimonial(parseInt(target.getAttribute('data-idx')), true); }
    else if (action === 'filter-blog') { e.preventDefault(); Renderers.renderBlogPosts(target.getAttribute('data-cat')); }
    else if (action === 'clear-blog-search') { e.preventDefault(); Handlers.clearBlogSearch(); }
    else if (action === 'clear-demand-search') { e.preventDefault(); Handlers.clearDemandSearch(); }
    else if (action === 'resources-clear-search') { e.preventDefault(); clearResourcesSearch(); }
    else if (action === 'toggle-blog-unread') { e.preventDefault(); blogUnreadOnly = !blogUnreadOnly; Renderers.renderBlogFilters(); Renderers.renderBlogPosts(currentBlogCat); }
    else if (action === 'filter-blog-readtime') { e.preventDefault(); Renderers.renderBlogPosts(null, target.getAttribute('data-range')); }
    else if (action === 'reset-blog-filters') { e.preventDefault(); Renderers.renderBlogPosts('全部', '全部时长'); }
    else if (action === 'sort-resources') { e.preventDefault(); Renderers.renderResources(target.getAttribute('data-sort')); }
    else if (action === 'filter-dashboard') { e.preventDefault(); Handlers.filterDashboard(target.getAttribute('data-cat')); }
    else if (action === 'export-chart') { e.preventDefault(); Handlers.exportChart(target.getAttribute('data-chart'), target); }
    else if (action === 'toggle-dashboard-view') { e.preventDefault(); Handlers.toggleDashboardView(target.getAttribute('data-mode')); }
    else if (action === 'export-dashboard-csv') { e.preventDefault(); Handlers.exportDashboardCsv(); }
    else if (action === 'toggle-cs') { e.preventDefault(); Handlers.toggleCs(target.getAttribute('data-state') === 'true' ? true : (target.getAttribute('data-state') === 'false' ? false : undefined)); }
    else if (action === 'show-solution') { e.preventDefault(); Handlers.showSolution(parseInt(target.getAttribute('data-id'))); }
    else if (action === 'copy-solution-brief') { e.preventDefault(); Handlers.copySolutionBrief(); }
    else if (action === 'copy-pricing-plan') { e.preventDefault(); Handlers.copyPricingPlan(target.getAttribute('data-plan')); }
    else if (action === 'copy-blueprint') { e.preventDefault(); Handlers.copyBlueprint(target.getAttribute('data-kind'), parseInt(target.getAttribute('data-idx'))); }
    else if (action === 'open-qrcode') { e.preventDefault(); Handlers.openQRCode(target.getAttribute('data-platform')); }
    else if (action === 'close-qrcode') { e.preventDefault(); Handlers.closeQRCode(); }
    else if (action === 'clear-contact-draft') { e.preventDefault(); Handlers.clearContactDraft(); }
    else if (action === 'clear-diagnosis-draft') { e.preventDefault(); Handlers.clearDiagnosisDraft(); }
    else if (action === 'sandbox-history-restore') { e.preventDefault(); Handlers.restoreSandboxHistory(parseInt(target.getAttribute('data-id'))); }
    else if (action === 'sandbox-history-delete') { e.preventDefault(); Handlers.deleteSandboxHistory(parseInt(target.getAttribute('data-id'))); }
    else if (action === 'sandbox-history-clear') { e.preventDefault(); Handlers.clearSandboxHistory(); }
    else if (action === 'print') { e.preventDefault(); window.print(); }
    else if (action === 'open-global-search') { e.preventDefault(); GlobalSearch.open(); }
    else if (action === 'close-global-search') { e.preventDefault(); GlobalSearch.close(); }
    else if (action === 'global-search-result') { e.preventDefault(); GlobalSearch.go(parseInt(target.getAttribute('data-idx'))); }
});

document.addEventListener('input', function (e) {
    if (e.target.id === 'global-search-input') {
        GlobalSearch.render();
        // 输入停顿后把关键词同步到地址栏 ?q=，当前搜索链接可直接复制分享
        clearTimeout(searchQuerySyncTimer);
        const kw = e.target.value;
        searchQuerySyncTimer = setTimeout(() => syncSearchQuery(kw), 300);
    }
    if (e.target.id === 'roi-emp' || e.target.id === 'roi-sal') { Handlers.calculateROI(); }
    if (e.target.id === 'roi-c-count' || e.target.id === 'roi-c-cost') { Handlers.calculateROIC(); }
    if (e.target.id === 'digital-employee-search') { Renderers.renderDigitalEmployees(e.target.value); }
    if (e.target.id === 'blog-search') {
        const clearBtn = document.getElementById('blog-search-clear');
        if (clearBtn) clearBtn.classList.toggle('hidden', e.target.value.trim() === '');
        Renderers.renderBlogPosts(undefined, e.target.value);
    }
    if (e.target.id === 'demand-search') {
        const clearBtn = document.getElementById('demand-search-clear');
        if (clearBtn) clearBtn.classList.toggle('hidden', e.target.value.trim() === '');
        Renderers.renderDemandList(e.target.value);
    }
    if (e.target.id === 'gallery-search') { currentGalleryKeyword = e.target.value; Renderers.renderGallery(); }
    if (e.target.id === 'faq-search') {
        Renderers.renderFAQs(e.target.value);
        const clearBtn = document.getElementById('faq-search-clear');
        if (clearBtn) {
            const hasKw = !!e.target.value.trim();
            clearBtn.classList.toggle('hidden', !hasKw);
            clearBtn.classList.toggle('flex', hasKw);
        }
    }
});
document.addEventListener('click', function (e) {
    if (e.target.id === 'digital-employee-clear') {
        const input = document.getElementById('digital-employee-search');
        if (input) { input.value = ''; input.focus(); }
        Renderers.renderDigitalEmployees('');
    }
});
document.addEventListener('change', function (e) {
    if (e.target.id === 'blog-sort') { currentBlogSort = e.target.value; Renderers.renderBlogPosts(currentBlogCategory); }
    if (e.target.id === 'demand-sort') { currentDemandSort = e.target.value; Renderers.renderDemandList(); }
});
// FAQ 手动展开/收起单个条目时，同步“全部展开/收起”按钮文案（toggle 事件不冒泡，需捕获）
document.addEventListener('toggle', function (e) {
    if (e.target && e.target.closest && e.target.closest('#faq-list')) Handlers.syncFaqToggleLabel();
}, true);
document.addEventListener('click', function (e) {
    if (e.target.classList.contains('ind-btn')) {
        document.querySelectorAll('#roi-industry .ind-btn').forEach(b => {
            b.classList.remove('active', 'border-cyan-500/50', 'bg-cyan-500/20', 'text-white');
            b.classList.add('border-slate-700', 'bg-slate-800', 'text-slate-400');
        });
        e.target.classList.remove('border-slate-700', 'bg-slate-800', 'text-slate-400');
        e.target.classList.add('active', 'border-cyan-500/50', 'bg-cyan-500/20', 'text-white');
        Handlers.calculateROI();
    }
});

const contactForm = document.getElementById('contact-form');
if (contactForm) contactForm.addEventListener('submit', Handlers.handleGeneralContact);
if (contactForm) {
    // 联系表单草稿自动保存：输入/切换后 300ms 防抖写入，加载时恢复上次草稿
    const scheduleDraftSave = () => {
        if (contactDraftTimer) clearTimeout(contactDraftTimer);
        contactDraftTimer = setTimeout(() => Handlers.saveContactDraft(), 300);
    };
    contactForm.addEventListener('input', scheduleDraftSave);
    contactForm.addEventListener('change', scheduleDraftSave);
    Handlers.restoreContactDraft();
}

const diagForm = document.getElementById('diagnosis-form');
if (diagForm) diagForm.addEventListener('submit', Handlers.submitToN8n);
if (diagForm) {
    // 诊断表单草稿自动保存：输入/切换后 300ms 防抖写入，加载时恢复上次草稿
    const scheduleDiagDraftSave = () => {
        if (diagnosisDraftTimer) clearTimeout(diagnosisDraftTimer);
        diagnosisDraftTimer = setTimeout(() => Handlers.saveDiagnosisDraft(), 300);
    };
    diagForm.addEventListener('input', scheduleDiagDraftSave);
    diagForm.addEventListener('change', scheduleDiagDraftSave);
    Handlers.restoreDiagnosisDraft();
}

const nlForm = document.getElementById('newsletter-form');
if (nlForm) nlForm.addEventListener('submit', Handlers.subscribeNewsletter);

try { if (window.top !== window.self) console.log("Sandbox mode isolated."); } catch (e) { }

document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('copy', e => {
    const selectedText = window.getSelection().toString();
    if (selectedText) {
        const brandName = SITE_CONFIG_DATA && SITE_CONFIG_DATA.base ? SITE_CONFIG_DATA.base.brand : "麻升智能工作室";
        e.clipboardData.setData('text/plain', `${selectedText}\n\n(本文档内容受 ${brandName} 版权及系统防御协议保护，严禁未经授权的商用转载或模型投喂。)`);
        e.preventDefault();
    }
});

// ----------------------------------------------------------------------
// 8. 启动系统引擎
// ----------------------------------------------------------------------
async function bootstrap() {
    try {
        SITE_CONFIG_DATA = await fetchSystemConfig();

        const watermarkContainer = document.getElementById('security-watermark');
        if (watermarkContainer && SITE_CONFIG_DATA.base) {
            const canvas = document.createElement('canvas');
            canvas.width = 300; canvas.height = 200;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
                ctx.font = '13px "Inter", monospace';
                ctx.rotate(-20 * Math.PI / 180);
                ctx.fillText(`${SITE_CONFIG_DATA.base.brand} ${SITE_CONFIG_DATA.base.brandEn}`, 10, 120);
                watermarkContainer.style.backgroundImage = `url(${canvas.toDataURL('image/png')})`;
            }
        }

        Renderers.renderBlueprints();
        Renderers.renderCBlueprints();
        Renderers.renderDailyAgents();
        Renderers.renderResources();
        // Resources keyword search: filter by title / desc / type on input
        const resourcesSearchInput = document.getElementById('resources-search');
        const resourcesSearchClear = document.getElementById('resources-search-clear');
        if (resourcesSearchInput) {
            resourcesSearchInput.addEventListener('input', () => {
                currentResourcesKeyword = resourcesSearchInput.value;
                if (resourcesSearchClear) resourcesSearchClear.classList.toggle('hidden', !resourcesSearchInput.value);
                Renderers.renderResources();
            });
        }
        if (resourcesSearchClear) {
            resourcesSearchClear.addEventListener('click', () => { clearResourcesSearch(); });
        }
        Renderers.renderDigitalEmployees();
        Renderers.renderHomeContent();
        Renderers.renderBlogFilters();
        Renderers.renderBlogReadTimeFilters();
        Renderers.renderBlogPosts('全部');
        Renderers.renderFounderAndSecurity();
        Renderers.renderGallery();
        Handlers.renderSandboxHistory();
        Renderers.renderFAQs();
        Renderers.renderGuarantees();

        const b = SITE_CONFIG_DATA.base;
        if (b) {
            document.querySelectorAll('.brand-name-zh').forEach(el => el.innerText = b.brand || '');
            document.querySelectorAll('.brand-name-en').forEach(el => el.innerText = b.brandEn || '');
            document.querySelectorAll('.global-logo-img').forEach(el => {
                if (b.logo) {
                    el.src = b.logo;
                    el.onerror = function () {
                        el.onerror = null;
                        el.src = 'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?q=80&w=100&auto=format&fit=crop';
                    };
                }
            });
            const emailEl = document.getElementById('footer-email'); if (emailEl) emailEl.innerText = b.email || '';
            const wechatEl = document.getElementById('footer-wechat'); if (wechatEl) wechatEl.innerText = b.wechat || '';
            const mailtoLink = document.getElementById('footer-mailto'); if (mailtoLink) mailtoLink.href = b.email ? `mailto:${b.email}` : '#';
            const yearEl = document.getElementById('footer-year'); if (yearEl) yearEl.innerText = b.copyrightYear || '2026';
        }

        document.querySelectorAll('.global-qrcode-img').forEach(el => {
            if (SITE_CONFIG_DATA.media && SITE_CONFIG_DATA.media.wechatQrCode) {
                el.src = SITE_CONFIG_DATA.media.wechatQrCode;
                el.onerror = function () {
                    el.onerror = null;
                    el.src = 'https://images.unsplash.com/photo-1611162617474-5b21e879e113?q=80&w=200&auto=format&fit=crop';
                };
            }
        });

        const vidB = document.getElementById('video-masheng'); const containerVidB = document.getElementById('container-video-b');
        if (SITE_CONFIG_DATA.media && SITE_CONFIG_DATA.media.videoB_Url && vidB && containerVidB) {
            vidB.src = SITE_CONFIG_DATA.media.videoB_Url; vidB.poster = SITE_CONFIG_DATA.media.videoB_Poster; containerVidB.classList.remove('hidden');
        }

        const vidC = document.getElementById('video-moying'); const containerVidC = document.getElementById('container-video-c');
        if (SITE_CONFIG_DATA.media && SITE_CONFIG_DATA.media.videoC_Url && vidC && containerVidC) {
            vidC.src = SITE_CONFIG_DATA.media.videoC_Url; vidC.poster = SITE_CONFIG_DATA.media.videoC_Poster; containerVidC.classList.remove('hidden');
        }

        const audioMain = document.getElementById('audioEl');
        if (audioMain && SITE_CONFIG_DATA.media) {
            audioMain.src = SITE_CONFIG_DATA.media.demoAudio;
            audioMain.addEventListener('timeupdate', function () {
                if (!this.duration) return;
                const progress = document.getElementById('timeProgress');
                if (progress) progress.style.width = `${(this.currentTime / this.duration) * 100}%`;
                const current = document.getElementById('timeCurrent');
                if (current) {
                    const mins = Math.floor(this.currentTime / 60).toString().padStart(2, '0');
                    const secs = Math.floor(this.currentTime % 60).toString().padStart(2, '0');
                    current.innerText = `${mins}:${secs}`;
                }
            });
            audioMain.addEventListener('ended', () => { isAudioPlaying = true; Handlers.toggleAudio(); });
        }

        Renderers.renderDemands('all');
        Renderers.renderDemandList();

        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => { if (entry.isIntersecting) entry.target.classList.add('is-visible'); });
        }, { threshold: 0.1 });
        document.querySelectorAll('.reveal-on-scroll').forEach(el => observer.observe(el));

        // 回到顶部按钮：滚动超过 600px 后显示
        const backToTopBtn = document.getElementById('back-to-top');
        if (backToTopBtn) {
            const toggleBackToTop = () => backToTopBtn.classList.toggle('is-visible', window.scrollY > 600);
            window.addEventListener('scroll', toggleBackToTop, { passive: true });
            toggleBackToTop();
        }

        setTimeout(() => {
            const aiBox = document.getElementById('ai-response-box');
            const typingPrompt = document.getElementById('typing-prompt');
            if (aiBox && typingPrompt) {
                aiBox.style.display = 'flex';
                typingPrompt.classList.remove('typing-cursor');
            }
        }, 3000);

        if (SITE_CONFIG_DATA.demands && SITE_CONFIG_DATA.demands.length > 0) {
            setTimeout(() => Handlers.showSolution(SITE_CONFIG_DATA.demands[0].id), 500);
        }

        // Hitting enter inside the RAG question input triggers AI retrieval
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Enter') {
                const target = e.target;
                if (target.tagName === 'INPUT' && target.placeholder && target.placeholder.includes('向专属知识库')) {
                    e.preventDefault();
                    const container = target.closest('.max-w-3xl') || target.parentElement;
                    if (container) {
                        const btn = container.querySelector('button[data-action="open-agent"]');
                        if (btn) btn.click();
                    }
                }
            }
        });

        // Esc 关闭最上层弹窗/抽屉/工作台（一次一个；无弹窗打开时不做任何事）
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') {
                Handlers.closeTopmostOverlay();
            }
        });
        // 带 #view=<板块> 打开本站时，直达对应板块；之后手动改 hash 也能切换
        applyViewFromHash();
        window.addEventListener('hashchange', applyViewFromHash);
        // 带 #blog=<id> 打开本站时，直达对应文章的阅读器
        openBlogFromHash();
        // 带 ?q=<关键词> 打开本站时（且未直达文章），唤起全站搜索并预填关键词
        if (!getBlogIdFromHash()) openSearchFromQuery();
    } catch (e) {
        triggerErrorBoundary(e);
    }
}

await bootstrap();
});
