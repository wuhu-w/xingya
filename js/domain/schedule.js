/* 任务调度与日期辅助（纯函数） */
export function parseDateKey(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export function weekdayMon1(dateStr) {
  const js = parseDateKey(dateStr).getDay(); // 0=Sun..6=Sat
  return ((js + 6) % 7) + 1; // Mon=1..Sun=7
}
export function isTaskOnDate(task, dateStr) {
  if (!task || !task.active) return false;
  if (task.scheduleType === 'daily') return true;
  if (task.scheduleType === 'weekly') {
    return Array.isArray(task.weekdays) && task.weekdays.includes(weekdayMon1(dateStr));
  }
  if (task.scheduleType === 'once') return task.date === dateStr;
  return false;
}
export function isTaskToday(task, dateStr) {
  return isTaskOnDate(task, dateStr);
}
export function isOnceExpired(task, todayStr) {
  return !!task && task.scheduleType === 'once' && task.active && task.date < todayStr;
}
const WD = ['', '一', '二', '三', '四', '五', '六', '日'];
export function taskScheduleLabel(task) {
  if (!task) return '';
  if (task.scheduleType === 'daily') return '每天';
  if (task.scheduleType === 'weekly') {
    const days = (task.weekdays || []).slice().sort((a, b) => a - b);
    if (!days.length) return '未选择星期';
    if (days.length === 7) return '每天';
    return '每周' + days.map((d) => WD[d] || d).join('、');
  }
  if (task.scheduleType === 'once') return task.date ? `仅 ${task.date}` : '未选择日期';
  return '';
}
export function sortTasksForToday(tasks) {
  return tasks.slice().sort((a, b) => (a.sortOrder - b.sortOrder) || String(a.createdAt).localeCompare(String(b.createdAt)));
}
