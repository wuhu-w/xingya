export const APP_VERSION = '1.0.0';
export const DB_NAME = 'xingya';
export const SCHEMA_VERSION = 1;
export const CAP = 10;
export const UNDO_MS = 5000;
export const BACKUP_REMIND_DAYS = 7;
export const LIMITS = {
  childName: [1, 8], petName: [1, 6], itemName: [1, 16], rewardDesc: [0, 40], adjustReason: [1, 40]
};
export const CHECKIN_REWARD_RANGE = [1, 5];
export const TASK_REWARD_RANGE = [1, 10];
export const REWARD_COST_RANGE = [1, 99];
export const ADJUST_RANGE = [1, 99];

/* 宠物：9 种 × 4 阶（用户确认替换 4 宠 SVG 的方案），阶段阈值保持 0 / 30 / 80 / 150 */
export const PET_IDS = ['fire', 'leaf', 'bolt', 'aqua', 'star', 'tiger', 'chick', 'monkey', 'snake'];
export const PET_META = {
  fire:   { name: '火苗兽', species: '火元素', forms: ['火苗兽', '烈焰兽', '炎龙兽', '圣炎兽'], tile: 'tile-coral',   soundName: '噼啪火焰' },
  leaf:   { name: '青叶兽', species: '木元素', forms: ['种子兽', '青叶兽', '茂叶兽', '森罗兽'], tile: 'tile-growth',  soundName: '沙沙叶语' },
  bolt:   { name: '电光兽', species: '雷元素', forms: ['电芯兽', '电光兽', '雷闪兽', '雷霆兽'], tile: 'tile-star',    soundName: '电能电流' },
  aqua:   { name: '水泡兽', species: '水元素', forms: ['水滴兽', '水泡兽', '浪花兽', '深海兽'], tile: 'tile-sky',     soundName: '清亮水滴' },
  star:   { name: '星愿兽', species: '光元素', forms: ['微光兽', '星愿兽', '星河兽', '璀璨兽'], tile: 'tile-violet',  soundName: '星光铃音' },
  tiger:  { name: '虎宝宝', species: '土元素', forms: ['虎宝宝', '小虎将', '焰虎', '神威虎'],   tile: 'tile-coral',   soundName: '低沉虎啸' },
  chick:  { name: '蛋壳鸡', species: '风元素', forms: ['蛋壳鸡', '金翅鸡', '彩羽鸡', '天鸣鸡'], tile: 'tile-star',    soundName: '清脆鸡鸣' },
  monkey: { name: '猴宝宝', species: '灵元素', forms: ['猴宝宝', '灵猴', '腾云猴', '齐天猴'],   tile: 'tile-neutral', soundName: '灵巧吱鸣' },
  snake:  { name: '蛇宝宝', species: '草元素', forms: ['蛇宝宝', '花斑蛇', '灵蛇', '天龙蛇'],   tile: 'tile-growth',  soundName: '轻柔丝语' }
};
export const STAGES = {
  1: { lv: 1, name: '星芽宝宝', min: 0, next: 30 },
  2: { lv: 2, name: '星团子', min: 30, next: 80 },
  3: { lv: 3, name: '星语精灵', min: 80, next: 150 },
  4: { lv: 4, name: '星芽守护者', min: 150, next: null }
};
export const UNLOCK_COPY = {
  2: '进化成新的模样啦，谢谢你喂我！',
  3: '力量越来越强，我好像会发光了！',
  4: '以后换我来守护你的每一次努力！'
};
export const PET_LINES = {
  fire:   ['我头顶的小火苗，一跳一跳的～', '背鳍烧起来啦，我跑得像流星！', '张开火焰之翼，夜空都亮了。', '金色火焰走过的地方，都会开花。'],
  leaf:   ['我在晒太阳，壳里沙沙响。', '第一片嫩叶冒出来啦！', '藤蔓听我的，书包卷过来！', '脚下这片森林，归我守护。'],
  bolt:   ['一碰我就噼里啪啦冒静电！', '看我尾巴上的电弧，嗖——', '眨眼就到终点啦！', '雷霆一吼，云里全是光！'],
  aqua:   ['圆滚滚的，戳一下晃三下。', '泡泡里能看见彩虹哦。', '我划过的地方会留下水痕～', '整片海都能帮你冲走烦恼。'],
  star:   ['我是一颗刚点亮的星星。', '你说的心愿，我收进口袋啦。', '身边绕着一条浅浅的银河。', '一整个星座都在为你闪烁。'],
  tiger:  ['额头有个小「王」字，神气吧！', '系上红披风，走路都带风！', '条纹变火苗，爪子暖烘烘。', '金色鬃毛发着光，我守护大家。'],
  chick:  ['蛋壳还扣头上，走路一颠一颠。', '张开小翅膀，飞过小水坑！', '橙绿粉的尾羽，好看吧！', '我一开口，就叫醒整个早晨。'],
  monkey: ['眼睛圆溜溜，一刻也停不下。', '抱着大桃子，翻个跟头给你看！', '踩着小云，跳得比滑梯还高！', '小棍一挥，带起一阵风！'],
  snake:  ['软软地卷成小圈，一点都不可怕。', '身上多了奶油色小圆点。', '背上淡淡光纹，缠着树枝荡。', '长出小角和宝珠，像翡翠小龙。']
};
export const PET_HAPPY = {
  fire:   ['嗷呜，好开心！', '火苗都跳起来了！', '再来一次嘛！'],
  leaf:   ['沙沙沙，好舒服～', '叶子在跳舞！', '晒太阳最开心啦。'],
  bolt:   ['噼里啪啦，开心！', '电量满格！', '一起发电吧！'],
  aqua:   ['咕噜咕噜，开心！', '泡泡飞起来啦！', '一起游泳吧！'],
  star:   ['叮——好开心！', '星星在为你唱歌！', '愿望会实现的！'],
  tiger:  ['嗷呜！一起玩吧！', '我厉害吧！', '再来比个赛！'],
  chick:  ['咯咯咯，开心！', '扑腾扑腾～', '一起跳舞吧！'],
  monkey: ['嘻嘻，再来一次！', '看我翻跟头！', '桃子分你一半！'],
  snake:  ['嘶嘶，开心～', '一起晒太阳吧！', '我最温柔啦。']
};

export const BG_LIB = [
  { key: 'meadow', name: '清晨草地' }, { key: 'sunrise', name: '暖阳云朵' },
  { key: 'forest', name: '森林小径' }, { key: 'ocean', name: '海底泡泡' },
  { key: 'night', name: '星空夜晚' }, { key: 'candy', name: '糖果云朵' },
  { key: 'party', name: '派对彩带' }, { key: 'rainbow', name: '彩虹' },
  { key: 'gold', name: '金色星光' }, { key: 'garden', name: '小花园' }
];
export const BG_DEFAULT = 'candy';

export const ICON_CHOICES = [
  'sunrise', 'brush', 'breakfast', 'book', 'pencil', 'run', 'bag', 'broom',
  'heart', 'flower', 'music', 'bike', 'tv', 'story', 'cookie', 'crayon',
  'gift', 'sparkle', 'star', 'home', 'user', 'clock', 'trophy', 'shield',
  'water', 'bath', 'moon', 'paint', 'toys', 'abacus', 'abc', 'scissors',
  'wave', 'dog', 'icecream', 'tent', 'movie', 'family'
];
export const ICON_LABEL = {
  sunrise: '起床', brush: '刷牙', breakfast: '早餐', book: '阅读', pencil: '练字', run: '运动', bag: '书包', broom: '家务',
  heart: '爱心', flower: '浇花', music: '音乐', bike: '骑车', tv: '动画', story: '故事', cookie: '饼干', crayon: '彩笔',
  gift: '礼物', sparkle: '闪亮星星', star: '星星', home: '家', user: '自己', clock: '时间', trophy: '奖杯', shield: '勇敢',
  water: '喝水', bath: '洗澡', moon: '早睡', paint: '画画', toys: '整理玩具', abacus: '口算', abc: '英语', scissors: '手工',
  wave: '礼貌', dog: '遛狗', icecream: '冰淇淋', tent: '露营', movie: '电影', family: '亲子时光'
};
export const TILE_BY_ICON = {
  sunrise: 'tile-star', brush: 'tile-sky', breakfast: 'tile-coral', book: 'tile-sky', pencil: 'tile-violet', run: 'tile-growth',
  bag: 'tile-neutral', broom: 'tile-growth', heart: 'tile-coral', flower: 'tile-growth', music: 'tile-violet', bike: 'tile-sky',
  tv: 'tile-coral', story: 'tile-violet', cookie: 'tile-star', crayon: 'tile-sky', gift: 'tile-coral', sparkle: 'tile-star',
  star: 'tile-star', home: 'tile-neutral', user: 'tile-neutral', clock: 'tile-sky', trophy: 'tile-star', shield: 'tile-growth',
  water: 'tile-sky', bath: 'tile-sky', moon: 'tile-violet', paint: 'tile-coral', toys: 'tile-coral', abacus: 'tile-star',
  abc: 'tile-coral', scissors: 'tile-violet', wave: 'tile-growth', dog: 'tile-star', icecream: 'tile-coral', tent: 'tile-growth',
  movie: 'tile-violet', family: 'tile-coral'
};
export const TILE_CLASSES = ['tile-star', 'tile-growth', 'tile-coral', 'tile-sky', 'tile-violet', 'tile-neutral'];
export const tileFor = (iconName, idx = 0) => TILE_BY_ICON[iconName] || TILE_CLASSES[idx % TILE_CLASSES.length];

export const TEMPLATE_CHECKINS = [
  { id: 'c1', name: '按时起床', icon: 'sunrise', rewardStars: 1 },
  { id: 'c2', name: '认真刷牙', icon: 'brush', rewardStars: 1 },
  { id: 'c3', name: '好好吃早餐', icon: 'breakfast', rewardStars: 1 }
];
export const TEMPLATE_TASKS = [
  { id: 't1', name: '阅读 20 分钟', icon: 'book', rewardStars: 3, scheduleType: 'daily' },
  { id: 't2', name: '认真练字 15 分钟', icon: 'pencil', rewardStars: 2, scheduleType: 'daily' },
  { id: 't3', name: '户外运动 30 分钟', icon: 'run', rewardStars: 3, scheduleType: 'daily' },
  { id: 't4', name: '整理书包和玩具', icon: 'bag', rewardStars: 2, scheduleType: 'daily' },
  { id: 't5', name: '帮家里做家务', icon: 'broom', rewardStars: 2, scheduleType: 'daily' }
];
export const TEMPLATE_REWARDS = [
  { id: 'r1', name: '看动画片 20 分钟', description: '周末晚上使用', icon: 'tv', costStars: 3 },
  { id: 'r2', name: '周末去公园骑车', description: '天气好就出发', icon: 'bike', costStars: 6 },
  { id: 'r3', name: '一套新彩笔', description: '自己挑颜色', icon: 'crayon', costStars: 25 },
  { id: 'r4', name: '睡前多听一个故事', description: '由你挑一本', icon: 'story', costStars: 2 },
  { id: 'r5', name: '和爸爸妈妈一起烤饼干', description: '周末亲子时光', icon: 'cookie', costStars: 5 },
  { id: 'r6', name: '挑一本新绘本', description: '书店里慢慢选', icon: 'book', costStars: 8 }
];

export const VOICE_POOLS = {
  checkin: ['耶，你做到啦！', '好棒呀，又完成一个！', '谢谢你这么认真！'],
  task: ['任务完成啦，真厉害！', '哇，你做得真好！', '这颗小星星送给你！']
};
export const ALL_DONE_VOICE = '今天全部做完啦，给自己鼓鼓掌！';
export const GROWTH_VOICE = '星星罐装满啦，多出来的星星变成成长星啦！';
export const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
