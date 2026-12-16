/* 界面状态：渲染模块与动作层共享同一个对象（用 Object.assign 就地更新） */
export const state = {
  facts: null,
  derived: { S: 0, G: 0, xp: {}, stages: {}, daily: {}, pendingCount: 0 },
  S: 0, G: 0, clock: '12:00', childName: '', pin: null,
  voiceOn: true, petSoundOn: true, cardBg: 'candy', lastBackupAt: null,
  onboardingDone: false, activePetId: null, pets: {},
  checkinItems: [], tasks: [], rewards: [], redemptions: [], feedings: [], adjustments: [],
  today: '', recordsYear: new Date().getFullYear()
};

export const UI = {
  page: 'today', parentSection: 'checkin', returnPage: 'today', shopTab: 'rewards',
  filters: { checkin: 'active', task: 'active', reward: 'active' },
  records: { month: new Date().getMonth() + 1, selected: new Date().getDate() },
  guide: { step: 0, childName: '', petName: '', templateOn: true, pinPhase: 'new', pinInput: '', pinFirst: '', error: '', errors: {}, shake: false },
  modal: null, pin: null, evo: null, toast: null,
  anim: { bouncePet: null, eatPet: null, happyText: null },
  reviewLog: '',
  lastTapAt: 0,
  childDraft: null, petDrafts: null, settingsErr: {},
  evoShowTimer: null, evoCloseTimer: null, toastTimer: null,
  seq: 1,
  // production extras
  pinNext: null,
  importParsed: null,
  lastUndo: null, // { type:'completion'|'feeding', id, prevFacts? } for Toast undo
  writeLock: false,
  updateReady: false,
  todayStale: false,
  offline: { supported: false, controlled: false, ready: false, cached: 0, total: 0, version: '' }
};
