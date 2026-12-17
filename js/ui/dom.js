export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
export const pad2 = (n) => String(n).padStart(2, '0');
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"/></svg>`;
/* 事项图标（打卡 / 任务 / 奖励）：Krea2 奶油绘本 PNG，256×256 透明底。
   图片加载失败时移除 img，紧随其后的 .item-fallback 线性 SVG 自动显示（app.js 捕获 error 事件）。 */
export const itemIcon = (name, cls = '') => `<img class="item-icon ${cls}" src="assets/icons/items/${esc(name)}.png" alt="" draggable="false"><span class="item-fallback">${icon(name)}</span>`;
