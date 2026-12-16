;
;
;
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BossStory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = 12;
  const BEFORE_ALARM = 11;
  const BEFORE_RECEIPT_MOVE = 10;
  const BEFORE_FLOW_UPDATE = 9;
  const PRE_BLACKOUT_VERSION = 8;
  const PRE_RECEIPT_VERSION = 7;
  const PRE_WAIT_VERSION = 6;
  const CASES = ['alarm', 'elevator', 'train', 'question', 'typing', 'help', 'revision', 'escape'];
  const REVISION_EXTRA_ERRORS = 9;
  const REVISION_ASKED_ERRORS = 6;
  const KINDS = ['alarm', 'train', 'typing', 'revision', 'escape'];
  const clone = value => JSON.parse(JSON.stringify(value));
  const clamp = stress => Math.max(0, Math.min(100, stress));
  function seedNumber(value) {
    if (Number.isInteger(value)) return value >>> 0;
    const seedText = String(value === undefined ? Date.now() + ':' + Math.random() : value);
    let seedHash = 2166136261;
    for (let index = 0; index < seedText.length; index++) seedHash = Math.imul(seedHash ^ seedText.charCodeAt(index), 16777619);
    return seedHash >>> 0;
  }
  function frame(scene, speaker, text, extra) {
    return Object.assign({ scene: scene, speaker: speaker, text: text, motion: 'still', effect: 'none', tone: 'calm' }, extra || {});
  }
  function initialState() {
    return { screen: 'title', stage: 'title', paused: false, act: 0, stress: 60,
      sequenceId: 'v' + VERSION + '-0-title', sequenceCounter: 0, frameIndex: 0, frame: null,
      clock: '07:30', chapter: '어느 평범한 월요일', actionLabel: '계속', mini: null, history: [],
      flags: { route: null, asked: null, helped: null, leftOnTime: null },
      miniResults: { alarm: null, train: null, typing: null, revision: null, escape: null },
      caseId: null, caseNote: '', assumedFlags: [], ending: null, digCompleted: false, beerCompleted: false };
  }
  function condition(stress) {
    if (stress >= 81) return { level: 'edge', line: '한마디만 더 하면 진짜…' };
    if (stress >= 61) return { level: 'tired', line: '아… 슬슬 짜증 나는데.' };
    return { level: 'calm', line: '아직은 괜찮아.' };
  }
  function getChoice(storyState) {
    if (storyState.stage === 'elevator') return {
      id: 'elevator', title: '아직도 1층', scene: 'elevator', speaker: '나',
      prompt: '아까부터 계속 1층이네.\n이러다 지각하겠는데.',
      options: [
        { label: '조금 더 기다린다' },
        { label: '계단으로 뛰어간다' }
      ]
    };
    if (storyState.stage === 'question') return {
      id: 'question', title: '정리 기준이 애매한데…', scene: 'work', speaker: '부장',
      prompt: '{이름} 씨, 이 자료 오늘 안에 정리해서 보내 주세요.',
      options: [
        { label: '정리 기준을 물어본다' },
        { label: '내 판단대로 일단 시작한다' }
      ]
    };
    return {
      id: 'help', title: '지수를 먼저 도와줄까?', scene: 'coworker', speaker: '지수',
      prompt: '{이름}, 이것 좀 같이 봐줄래?\n합계가 자꾸 안 맞네.',
      options: [
        { label: '응. 어디 보자' },
        { label: '미안. 내 것부터 끝내야 할 것 같아' }
      ]
    };
  }
  function makeEnding(storyState, id) {
    if (id === 'burial') return {
      id: 'burial', title: '상사를 묻었다', subtitle: '오늘은 여기까지.',
      scene: 'burial', stress: storyState.stress,
      text: storyState.digCompleted ? '흙을 덮고 삽을 내려놓았다.\n이제야 조용하다.'
        : '정신을 차리니 옥상 화단이었다.\n내가 부장을 죽였다.'
    };
    const workedLate = storyState.flags.leftOnTime === false;
    const helpedJisoo = storyState.flags.helped === true;
    let endingText = workedLate ? '결국 야근했네.\n그래도 오늘 일은 끝났다.' : '밖이 아직 밝다.\n얼마 만의 칼퇴냐.';
    if (storyState.beerCompleted) endingText = helpedJisoo ? '잔을 내려놓는데 전화가 울렸다.\n지수다.' : '씻고 맥주 한 캔.\n오늘도 끝.';
    return {
      id: 'safe', title: workedLate ? '퇴근 완료' : '무사 퇴근',
      subtitle: helpedJisoo && storyState.beerCompleted ? '내일 출근은 좀 설레겠네.' : '',
      scene: 'safe', stress: storyState.stress, text: endingText,
      ...(helpedJisoo && storyState.beerCompleted ? { call: { name: '지수', line: '내일 점심 같이 먹을래?' } } : {})
    };
  }

  function createGame(options) {
    options = options || {};
    const fixedSeed = options.seed !== undefined;
    let seed = seedNumber(options.seed);
    let storyState = initialState(), journal = [], listeners = [];
    function getState() {
      return clone(Object.assign({}, storyState, {
        choice: storyState.screen === 'choice' ? getChoice(storyState) : null, condition: condition(storyState.stress),
        completedDecisions: storyState.history.filter(entry => entry.type === 'choice').length
      }));
    }
    function emit() { listeners.slice().forEach(listener => listener(getState())); }
    function subscribe(fn) {
      if (typeof fn !== 'function') throw new TypeError('상태를 받을 함수를 넣어 주세요.');
      listeners.push(fn);
      return () => { listeners = listeners.filter(listener => listener !== fn); };
    }
    function moved(screen, stage, currentFrame, clock, chapter, label) {
      storyState.screen = screen; storyState.stage = stage; storyState.frameIndex = 0; storyState.frame = currentFrame || null;
      if (clock) storyState.clock = clock;
      if (chapter) storyState.chapter = chapter;
      storyState.actionLabel = label || '계속';
      storyState.sequenceCounter += 1; storyState.sequenceId = 'v' + VERSION + '-' + storyState.sequenceCounter + '-' + stage;
    }
    function event(id, title, delta, extra) {
      const previousStress = storyState.stress; storyState.stress = clamp(previousStress + delta);
      storyState.history.push(Object.assign({ type: 'event', id: id, title: title, delta: delta,
        actualDelta: storyState.stress - previousStress, stressBefore: previousStress, stressAfter: storyState.stress }, extra || {}));
    }
    function accepted(storyCommand) { journal.push(storyCommand); emit(); return true; }
    function finishEnding(id) {
      storyState.mini = null;
      storyState.ending = makeEnding(storyState, id);
      if (id === 'safe') storyState.clock = storyState.flags.leftOnTime === false ? '21:10' : '18:00';
      if (storyState.ending.id === 'burial') {
        const last = storyState.history[storyState.history.length - 1];
        const line = last && last.id === 'question' ? '그것도 질문이라고 해요?'
          : last && last.id === 'escape' ? '지금 퇴근하려고요?' : '이거 오늘 안에 다시 해 와요.';
        const scene = last && last.id === 'escape' ? 'last' : last && last.id === 'revision' ? 'revision' : 'work';
        moved('result', 'burial-blackout',
          frame(scene, '나', (last && last.id === 'question' ? '' : '“' + line + '”\n') + '…더는 못 참겠다.\n그 뒤로는 기억이 없다.',
            { sfx: 'blackout', tone: 'tense' }), storyState.clock, '암전', '계속');
      } else {
        moved('ending', 'ending-' + storyState.ending.id, null, storyState.clock, '오늘의 결말');
      }
    }
    function showReceipt() {
      if (storyState.paused || storyState.screen !== 'ending' || !storyState.ending) return false;
      if (storyState.ending.id === 'burial' && !storyState.digCompleted) return false;
      if (storyState.ending.id === 'safe' && !storyState.beerCompleted) return false;
      moved('receipt', 'stress-receipt', null, storyState.clock, '오늘의 영수증');
      return accepted(['showReceipt']);
    }
    function reachedLimit() {
      if (storyState.stress < 100) return false;
      finishEnding('burial'); return true;
    }
    function enterChoice(id) {
      storyState.mini = null; storyState.act = id === 'elevator' ? 1 : id === 'question' ? 2 : 3;
      moved('choice', id, null,
        id === 'elevator' ? '08:10' : id === 'question' ? (storyState.flags.route === 'taxi' ? '09:20' : '09:05') : '11:20',
        id === 'elevator' ? '출근길' : id === 'question' ? '첫 업무' : '동료의 부탁');
    }
    function enterMini(kind) {
      const asked = storyState.flags.asked === true;
      const config = {
        alarm: { durationMs: 7000, total: 100, difficulty: 'normal' },
        train: { durationMs: 15000, total: 1, opportunities: 6, difficulty: 'hard' },
        typing: { durationMs: 30000, total: 3, difficulty: 'hard' },
        revision: { durationMs: 15000, total: asked ? REVISION_ASKED_ERRORS : REVISION_EXTRA_ERRORS, difficulty: asked ? 'hard' : 'extreme' },
        escape: { durationMs: 20000, total: 1, difficulty: 'hard' }
      }[kind];
      storyState.mini = Object.assign({ kind: kind, asked: asked, seed: seedNumber(seed + ':' + kind) }, config);
      const frames = {
        alarm: frame('home', '나', '아… 월요일.\n일어나야 하는데 눈이 안 떠진다.', { sfx: 'ring', tone: 'tense' }),
        train: frame('train', '나', '탔다…!\n저 사람, 다음 역에서 내리려나?', { sfx: 'train' }),
        typing: frame('work', '나', '좋아. 이것만 쓰고 보내자.\n오타만 내지 말고.', { sfx: 'paper' }),
        revision: frame('revision', '부장', asked
          ? '아까 같이 본 기준표 있죠?\n그 기준대로 여섯 군데만 고쳐 주세요.'
          : '기준이 다른데 왜 안 물어봤어요?\n아홉 군데 고쳐서 다시 보내 주세요.', { sfx: 'message', tone: 'tense' }),
        escape: frame('last', '나', '6시까지 20초.\n오늘은 무조건 칼퇴한다.', { sfx: 'door', tone: 'tense' })
      };
      const clocks = { alarm: '07:30', train: '08:18', typing: '09:30', revision: '16:50', escape: '17:59:40' };
      const chapters = { alarm: '아침 알람', train: '출근길 지하철', typing: '첫 자료 작성', revision: '수정 요청', escape: '칼퇴 작전' };
      moved('mini-ready', 'ready-' + kind, frames[kind], clocks[kind], chapters[kind]);
    }
    function start() {
      if (storyState.paused || storyState.screen !== 'title') return false;
      // 알람 도입 전 저장본은 기존 순서로 복원한다.
      if (options.skipAlarm) moved('result', 'home', frame('home', '나', '출근도 안 했는데 벌써 피곤하네.\n오늘은 꼭 칼퇴한다.'), '07:42', '집', '출근하기');
      else enterMini('alarm');
      return accepted(['start']);
    }
    function next() {
      if (storyState.paused) return false;
      if (storyState.screen === 'result') {
        if (storyState.stage === 'home') enterChoice('elevator');
        else if (storyState.stage === 'wait-elevator') {
          moved('result', 'after-elevator',
            frame('taxi', '나', '택시비까지 나갔는데… 결국 지각이네.', { sfx: 'door', tone: 'tense' }),
            '09:16', '출근길', '회사로 들어간다');
        } else if (storyState.stage === 'after-elevator') {
          if (storyState.flags.route === 'taxi') enterChoice('question'); else enterMini('train');
        } else if (storyState.stage === 'limit-question') finishEnding('burial');
        else if (storyState.stage === 'after-question') enterMini('typing');
        else if (storyState.stage === 'after-help') enterMini('revision');
        else if (storyState.stage === 'coffee-offer') {
          event('coffee', '지수가 사 온 커피', -30);
          moved('result', 'after-coffee', frame('coffee', '나', '아, 살겠다.\n…근데 왜 이렇게 두근거리지.', { sfx: 'coffee' }), '17:35', '동료의 커피');
        }
        else if (storyState.stage === 'after-coffee') enterMini('escape');
        else if (storyState.stage === 'burial-blackout') moved('ending', 'ending-burial', null, storyState.clock, '오늘의 결말');
        else return false;
      } else if (storyState.screen === 'mini-result') {
        if (storyState.stage === 'after-alarm') enterChoice('elevator');
        else if (storyState.stage === 'after-train') enterChoice('question');
        else if (storyState.stage === 'after-typing') enterChoice('help');
        else if (storyState.stage === 'after-revision') {
          if (storyState.flags.helped) {
            storyState.mini = null;
            moved('result', 'coffee-offer', frame('coffee', '지수', '아까 고마웠어. 커피 마셔.\n네가 좋아하는 거 맞지?'), '17:30', '동료의 커피', '커피 마시기');
          } else enterMini('escape');
        } else return false;
      } else return false;
      return accepted(['next']);
    }
    function choose(index) {
      if (storyState.paused || storyState.screen !== 'choice' || (index !== 0 && index !== 1)) return false;
      const choice = getChoice(storyState), id = choice.id, previousStress = storyState.stress;
      let delta = 0;
      if (id === 'elevator') { storyState.flags.route = index === 0 ? 'taxi' : 'train'; delta = index === 0 ? 10 : -10; }
      else if (id === 'question') { storyState.flags.asked = index === 0; delta = storyState.flags.route === 'taxi' && storyState.flags.asked ? 10 : -10; }
      else { storyState.flags.helped = index === 0; delta = storyState.flags.helped ? 5 : -10; }
      storyState.stress = clamp(previousStress + delta);
      storyState.history.push({ type: 'choice', id: id, title: storyState.chapter, index: index, label: choice.options[index].label,
        delta: delta, actualDelta: storyState.stress - previousStress, stressBefore: previousStress, stressAfter: storyState.stress });
      if (id === 'question' && storyState.stress === 100) {
        storyState.ending = makeEnding(storyState, 'burial');
        moved('result', 'limit-question', frame('work', '부장', '그것도 물어봐야 알아요?\n지난달 자료 기준으로 하면 되잖아요.', { sfx: 'message', tone: 'tense' }), storyState.clock, '첫 업무', '계속');
        return accepted(['choose', index]);
      }
      if (id !== 'elevator' && reachedLimit()) return accepted(['choose', index]);
      if (id === 'elevator') {
        if (index === 0) {
          moved('result', 'wait-elevator',
            frame('elevator', '나', '…이제야 오네.\n지하철 시간은 이미 지났겠다.', { tone: 'tense' }),
            '08:23', '출근길', '택시를 타러 나간다');
        } else {
          moved('result', 'after-elevator',
            frame('elevator', '나', '하… 죽겠다.\n그래도 이번 열차는 타겠네.', { sfx: 'door' }),
            '08:13', '출근길', '열차에 오른다');
        }
      } else if (id === 'question') {
        let responseFrame;
        if (index === 0 && storyState.flags.route === 'taxi') responseFrame = frame('work', '부장', '늦게 와 놓고 그것도 물어봐야 알아요?\n지난달 자료 기준으로 하세요.', { sfx: 'message', tone: 'tense' });
        else if (index === 0) responseFrame = frame('work', '부장', '지난달 자료 기준으로 맞추면 돼요.\n기준표 보내 줄게요.', { sfx: 'paper' });
        else responseFrame = frame('work', '나', '괜히 물어봤다 한 소리 들을라.\n이 정도는 그냥 해도 되겠지.', { sfx: 'paper' });
        moved('result', 'after-question', responseFrame, storyState.clock, '첫 업무');
      } else {
        moved('result', 'after-help', index === 0
          ? frame('coworker', '지수', '아, 여기 빠졌구나.\n덕분에 살았다. 고마워!', { sfx: 'paper' })
          : frame('coworker', '지수', '응, 알겠어.\n내가 좀 더 볼게.', { sfx: 'paper' }), '11:25', '동료의 부탁');
      }
      return accepted(['choose', index]);
    }
    function startMini() {
      if (storyState.paused || storyState.screen !== 'mini-ready' || !storyState.mini) return false;
      moved('mini', 'mini-' + storyState.mini.kind, storyState.frame, storyState.clock, storyState.chapter);
      return accepted(['startMini']);
    }
    function finishMini(success) {
      if (storyState.paused || storyState.screen !== 'mini' || typeof success !== 'boolean' || !storyState.mini) return false;
      const kind = storyState.mini.kind;
      if (storyState.miniResults[kind] !== null) return false;
      const resultClocks = { alarm: success ? '07:32' : '07:50', train: '08:50', typing: '11:00', revision: '17:20', escape: '18:00' };
      storyState.clock = resultClocks[kind];
      storyState.miniResults[kind] = success;
      const deltas = { alarm: success ? -5 : 15, train: success ? -5 : 20, typing: success ? -5 : 20, revision: success ? -5 : 20, escape: success ? -20 : 50 };
      const names = { alarm: '잠 깨기', train: '지하철 빈자리', typing: '첫 자료 작성', revision: '수정 요청 처리', escape: '6시 전 퇴근' };
      if (kind === 'escape') storyState.flags.leftOnTime = success;
      event(kind, names[kind], deltas[kind], { success: success }); storyState.mini.success = success;
      if (kind !== 'train' && kind !== 'alarm' && reachedLimit()) return accepted(['finishMini', success]);
      if (kind === 'escape') {
        finishEnding('safe');
        return accepted(['finishMini', success]);
      }
      const texts = {
        alarm: success ? '일어났다…\n씻고 출근 준비하자.'
          : '5분만 더 잔다는 게…\n이제 진짜 일어나자.',
        train: success ? '회사 앞 역이다.\n앉아서 왔더니 좀 낫네.' : '회사 앞 역이다.\n서서 왔더니 다리가 다 아프네.',
        typing: success ? '보냈다.\n일단 하나 끝.' : '아, 오타… 시간도 넘겼네.\n고쳐서 다시 보내자.',
        revision: success
          ? (storyState.flags.asked ? '기준을 물어보길 잘했네.\n수정해서 보냈으니 이제 끝이겠지.' : '처음부터 물어볼걸…\n겨우 다 고쳐서 보냈다.')
          : (storyState.flags.asked ? '아직 남았다고? 분명 다 봤는데.\n파일 다시 열자…' : '괜히 아는 척했네.\n이걸 언제 처음부터 다 보냐.')
      };
      if (kind === 'alarm') {
        moved('mini-result', 'after-alarm', frame('home', '나', texts.alarm, { tone: success ? 'calm' : 'tense' }), storyState.clock, '집', '출근하기');
        return accepted(['finishMini', success]);
      }
      const scene = { train: 'train', typing: 'work', revision: 'revision' }[kind];
      moved('mini-result', 'after-' + kind, frame(scene, '나', texts[kind], { tone: success ? 'calm' : 'tense' }));
      return accepted(['finishMini', success]);
    }
    function pause() {
      if (storyState.paused || storyState.screen === 'title') return false;
      storyState.paused = true; return accepted(['pause']);
    }
    function resume() {
      if (!storyState.paused) return false;
      storyState.paused = false; return accepted(['resume']);
    }
    function restart() {
      if (storyState.paused) return false;
      storyState = initialState(); journal = [];
      if (!fixedSeed) seed = seedNumber();
      emit(); return true;
    }
    function startCase(id) {
      if (storyState.paused || storyState.screen !== 'title' || !CASES.includes(id)) return false;
      storyState = initialState(); journal = []; storyState.caseId = id; storyState.flags.route = 'train';
      if (id === 'alarm') {
        storyState.stress = 60; storyState.flags.route = null; storyState.assumedFlags = [];
        storyState.caseNote = '아, 졸려. 그래도 일어나야지.'; enterMini('alarm');
      } else if (id === 'train') {
        storyState.stress = 50; storyState.assumedFlags = ['route'];
        storyState.caseNote = '회사 도착할 때까지만 앉아서 가자.'; enterMini('train');
      } else if (id === 'typing') {
        storyState.stress = 40; storyState.flags.asked = true; storyState.assumedFlags = ['route', 'asked', 'train'];
        storyState.caseNote = '기준도 확인했으니 이제 쓰기만 하면 된다.'; enterMini('typing');
      } else if (id === 'revision') {
        storyState.stress = 55; storyState.flags.asked = true; storyState.flags.helped = false;
        storyState.assumedFlags = ['route', 'asked', 'helped', 'train', 'typing'];
        storyState.caseNote = storyState.flags.asked ? '오전에 기준을 물어봤다. 바뀐 값만 찾으면 된다.' : '아침에 안 물어봤더니 기준부터 틀렸다. 전부 다시 봐야 한다.';
        enterMini('revision');
      } else if (id === 'elevator' || id === 'question' || id === 'help') {
        storyState.stress = id === 'elevator' ? 55 : 40;
        storyState.flags.asked = id === 'help' ? true : null;
        storyState.assumedFlags = id === 'elevator' ? ['alarm'] : id === 'question' ? ['alarm', 'route', 'train'] : ['alarm', 'route', 'train', 'asked', 'typing'];
        enterChoice(id);
      } else {
        storyState.stress = 60;
        storyState.flags.asked = true; storyState.flags.helped = false;
        storyState.assumedFlags = ['route', 'asked', 'helped', 'train', 'typing', 'revision'];
        storyState.caseNote = '6시까지 20초 남았다. 문만 나가면 칼퇴다.'; enterMini('escape');
      }
      return accepted(['startCase', id]);
    }
    function beginDig() {
      if (storyState.paused || storyState.screen !== 'ending' || !storyState.ending || storyState.ending.id !== 'burial' || storyState.digCompleted) return false;
      moved('dig', 'dig-shovel', frame('burial', '나', '…흙이나 덮자.'), storyState.clock, '오늘의 마지막 삽질');
      return accepted(['beginDig']);
    }
    function finishDig() {
      if (storyState.paused || storyState.screen !== 'dig') return false;
      storyState.digCompleted = true;
      moved('ending', 'ending-burial', null, storyState.clock, '오늘의 결말');
      storyState.ending = makeEnding(storyState, 'burial');
      return accepted(['finishDig']);
    }
    function beginBeer() {
      if (storyState.paused || storyState.screen !== 'ending' || !storyState.ending || storyState.ending.id !== 'safe' || storyState.beerCompleted) return false;
      moved('beer', 'beer-home', frame('beer', '나', '씻었고, 맥주도 꺼냈고.\n이제 좀 쉬자.'), storyState.clock, '집에서 한 캔');
      return accepted(['beginBeer']);
    }
    function finishBeer() {
      if (storyState.paused || storyState.screen !== 'beer') return false;
      storyState.beerCompleted = true;
      moved('ending', 'ending-safe', null, storyState.clock, '오늘의 결말');
      storyState.ending = makeEnding(storyState, 'safe');
      return accepted(['finishBeer']);
    }
    function exportState() { return { version: VERSION, seed: seed, commands: clone(journal) }; }
    function restore(snapshot) {
      if (storyState.paused) return false;
      try {
        if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
        const savedStory = clone(snapshot);
        if (Object.keys(savedStory).some(key => !['version', 'seed', 'commands'].includes(key)) ||
          ![VERSION, BEFORE_ALARM, BEFORE_RECEIPT_MOVE, BEFORE_FLOW_UPDATE, PRE_BLACKOUT_VERSION, PRE_RECEIPT_VERSION, PRE_WAIT_VERSION].includes(savedStory.version) || !Number.isInteger(savedStory.seed) || savedStory.seed < 0 || savedStory.seed > 4294967295 ||
          !Array.isArray(savedStory.commands) || savedStory.commands.length > 303) return false;
        const replayGame = createGame({ seed: savedStory.seed, skipAlarm: savedStory.version < VERSION });
        const commandArities = { start: 1, next: 1, choose: 2, startMini: 1, finishMini: 2, pause: 1, resume: 1,
          startCase: 2, showReceipt: 1, beginDig: 1, finishDig: 1, beginBeer: 1, finishBeer: 1 };
        for (const storyCommand of savedStory.commands) {
          if (!Array.isArray(storyCommand)) return false;
          const stateBeforeCommand = replayGame.getState();
          if (savedStory.version < VERSION && storyCommand.length === 1 && storyCommand[0] === 'showEnding') {
            if (stateBeforeCommand.screen !== 'ending' && stateBeforeCommand.stage !== 'burial-blackout') return false;
            if (savedStory.version < BEFORE_FLOW_UPDATE && stateBeforeCommand.stage === 'burial-blackout') replayGame.next();
            continue;
          }
          if (!Object.prototype.hasOwnProperty.call(commandArities, storyCommand[0]) || storyCommand.length !== commandArities[storyCommand[0]]) return false;
          if (savedStory.version < PRE_BLACKOUT_VERSION && stateBeforeCommand.stage === 'burial-blackout' &&
              (storyCommand[0] === 'beginDig' || storyCommand[0] === 'next')) {
            if (!replayGame.next()) return false;
            if (storyCommand[0] === 'next') continue;
          }
          if (savedStory.version < PRE_BLACKOUT_VERSION && stateBeforeCommand.screen === 'ending' && storyCommand[0] === 'next') continue;
          if (replayGame[storyCommand[0]](...storyCommand.slice(1)) !== true) return false;
          if (savedStory.version < BEFORE_RECEIPT_MOVE && ['coffee-offer', 'limit-question'].includes(replayGame.getState().stage) && !replayGame.next()) return false;
          if (savedStory.version === PRE_WAIT_VERSION && storyCommand[0] === 'choose' &&
            replayGame.getState().stage === 'wait-elevator' && !replayGame.next()) return false;
        }
        const replayedState = replayGame.getState(), restoredState = initialState();
        Object.keys(restoredState).forEach(key => { restoredState[key] = clone(replayedState[key]); });
        storyState = restoredState; seed = savedStory.seed; journal = replayGame.exportState().commands; emit(); return true;
      } catch (_) { return false; }
    }
    return { getState: getState, subscribe: subscribe, start: start, next: next, choose: choose,
      startMini: startMini, finishMini: finishMini, pause: pause, resume: resume, restart: restart,
      exportState: exportState, restore: restore, startCase: startCase,
      showReceipt: showReceipt, beginDig: beginDig, finishDig: finishDig, beginBeer: beginBeer, finishBeer: finishBeer };
  }
  return { createGame: createGame, version: VERSION, conditions: condition, miniKinds: KINDS.slice(), cases: CASES.slice() };
});
;
;
;
(function (global, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (global) global.BossMinigames = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = 11;
  const PRE_CORRIDOR_VERSION = 10;
  const PRE_CAPTURE_RESET_VERSION = 9;
  const PRE_RANDOM_ALARM_VERSION = 8;
  const PRE_REACTIVE_ALARM_VERSION = 7;
  const CHANGED_CONTENT_VERSION = 6;
  const ORIGINAL_VERSION = 5;
  const PRE_KEYBOARD_VERSION = 4;
  const REVISION_EXTRA_ERRORS = 9;
  const REVISION_ASKED_ERRORS = 6;
  const SENTENCES = [
    '요청하신 자료는 기준에 맞춰 정리하여 메일로 보내겠습니다.',
    '첨부한 문서의 수치를 확인하시고 수정할 부분을 알려주세요.',
    '최종 자료는 확인을 마친 뒤 오늘 중으로 제출하겠습니다.'
  ];
  const PAPER = [
    ['매출 합계', '38,740', '38,470'], ['자료 기준', '11월 말', '11월 초'],
    ['대상 인원', '247명', '274명'], ['처리 건수', '1,284건', '1,248건'],
    ['회신 기한', '오후 3시', '오후 2시'], ['집계 기준', '전 지점', '일부 지점'],
    ['발송 일자', '12월 3일', '12월 2일'], ['예산 합계', '₩864,000', '₩846,000'],
    ['담당 부서', '기획팀', '운영팀'], ['완료 비율', '92.8%', '98.2%'],
    ['접수 번호', 'D-2048', 'D-2084'], ['정산 수량', '318개', '381개'],
    ['회의 장소', '회의실 B', '회의실 D'], ['검토 회차', '최종 3차', '최종 2차'],
    ['연락 대상', '김대리', '이대리'], ['평균 시간', '28.4분', '24.8분'],
    ['계약 기간', '18개월', '16개월'], ['자료 버전', 'v.12', 'v.21'],
    ['추가 비용', '₩72,500', '₩75,200'], ['보관 위치', '공유함 4', '공유함 7']
  ];
  const WALK_SPEED = 172;
  const ALARM_DURATION = 7000;
  const ALARM_BEAT_MS = 650;
  const WAKE_GAIN = 4, WAKE_PENALTY = 20, SNOOZE_PENALTY_MS = 1000;
  const SNOOZE_DURATION = 850;
  const SNOOZE_SPOTS = [[24, 48], [47, 50], [25, 77], [50, 76]];
  const WAKE_LINES = ['눈 좀 떠라…', '조금만 더!', '이제 일어나자.', '거의 다 깼다!'];
  const PENALTY_MS = 2000;       // 지하철·수정 미니게임에서 틀린 곳을 누르면 잃는 시간
  const BOSS_SPOT_RANGE = 190;
  const BOSS_LOSE_RANGE = 330;   // 이 거리 밖으로 멀어지면 놓치는 중
  const BOSS_LOSE_MS = 1600;     // 놓친 채로 이만큼 지나면 다시 평온
  const BOSS_CHASE_SPEED = 128;
  const BOSS_RETURN_SPEED = 140;
  const BOSS_RADIUS = 20;
  const DIRECTIONS = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };
  const MOVE_KEYS = { KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right',
    ArrowUp: 'up', ArrowLeft: 'left', ArrowDown: 'down', ArrowRight: 'right' };
  const BOARD = { width: 800, height: 440, radius: 12,
    start: { x: 62, y: 382 }, goal: { x: 740, y: 22, w: 44, h: 80 },
    // 사무실 미로: 서류장·파티션·책장이 복잡한 복도를 만듭니다.
    obstacles: [
      { x: 150, y: 0, w: 24, h: 285, label: '서류장' },
      { x: 10, y: 292, w: 96, h: 20, label: '파티션' },
      { x: 174, y: 196, w: 80, h: 20, label: '파티션' },
      { x: 230, y: 84, w: 88, h: 20, label: '파티션' },
      { x: 318, y: 140, w: 24, h: 300, label: '서류장' },
      { x: 342, y: 176, w: 26, h: 92, label: '복사기' },
      { x: 486, y: 90, w: 24, h: 210, label: '서류장' },
      { x: 540, y: 230, w: 26, h: 110, label: '책장' },
      { x: 634, y: 260, w: 26, h: 110, label: '책장' },
      { x: 690, y: 150, w: 24, h: 290, label: '책장' },
      { x: 548, y: 0, w: 24, h: 94, label: '서류장' }
    ] };
  // 과장: 감시 원은 작지만 훨씬 빠릅니다. 복도(x=600)를 왕복하며 순찰합니다.
  const MGR_SPOT_RANGE = 92, MGR_LOSE_RANGE = 150, MGR_LOSE_MS = 700;
  const MGR_PATROL_SPEED = 126, MGR_CHASE_SPEED = 168, MGR_RETURN_SPEED = 190;
  const MGR_LEASH = 150, MGR_RADIUS = 17;
  const MGR_LANE = { x: 600, y0: 40, y1: 380 };
  function managerAt(elapsedMs) {
    const length = MGR_LANE.y1 - MGR_LANE.y0, d = (elapsedMs / 1000 * MGR_PATROL_SPEED + length * .55) % (2 * length);
    return { x: MGR_LANE.x, y: MGR_LANE.y0 + (d <= length ? d : 2 * length - d), r: MGR_RADIUS };
  }
  const clone = value => JSON.parse(JSON.stringify(value));
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  function rng(seed) { let x = seed >>> 0; return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; }
  function shuffled(size, random) {
    const values = Array.from({ length: size }, (_, i) => i);
    for (let i = size - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [values[i], values[j]] = [values[j], values[i]]; }
    return values;
  }
  function makeModel(kind, asked, seed, extraErrors = REVISION_EXTRA_ERRORS) {
    const random = rng(seed);
    const model = { version: VERSION, kind, seed, asked, status: 'ready', elapsedMs: 0,
      durationMs: kind === 'typing' ? 30000 : kind === 'escape' ? 20000 : kind === 'alarm' ? ALARM_DURATION : 15000,
      completed: 0, total: kind === 'alarm' ? 100 : kind === 'typing' ? 3 : kind === 'revision' ? (asked ? REVISION_ASKED_ERRORS : extraErrors) : 1,
      wrongClicks: 0, message: '' };
    if (kind === 'alarm') {
      model.wake = 0; model.wakeClicks = 0;
      model.pointer = { x: 34, y: 62, width: 24, height: 14 }; model.popup = null;
      model.dismissedSnoozes = [];
      model.snoozes = [1300, 3200, 5100].map(time => {
        const [x, y] = SNOOZE_SPOTS[Math.floor(random() * SNOOZE_SPOTS.length)];
        return { x, y, fromMs: time + Math.floor(random() * 361) - 180 };
      });
    } else if (kind === 'train') {
      let last = -1;
      model.schedule = [1450, 3550, 5800, 8050, 10450, 12800].map(time => {
        let slot = Math.floor(random() * 8); if (slot === last) slot = (slot + 1) % 8; last = slot;
        return { slot, fromMs: time + Math.floor(random() * 251) - 125, durationMs: Math.round((250 + Math.floor(random() * 101)) * .9) };
      });
    } else if (kind === 'typing') {
      model.value = ''; model.submissions = 0;
    } else if (kind === 'revision') {
      const errors = shuffled(PAPER.length, random).slice(0, model.total);
      model.cells = shuffled(PAPER.length, random).map(rowIndex => {
        const [label, expected, wrongValue] = PAPER[rowIndex];
        return { label, expected, value: errors.includes(rowIndex) ? wrongValue : expected };
      });
      model.correctedSlots = []; model.wrongSlots = [];
    } else {
      model.player = clone(BOARD.start); model.collisions = 0; model.graceUntilMs = 0;
      model.boss = { x: bossAt(0).x, y: bossAt(0).y, alert: false, returning: false, lostMs: 0, spotted: 0 };
      model.manager = { x: managerAt(0).x, y: managerAt(0).y, alert: false, returning: false, lostMs: 0, spotted: 0 };
    }
    return model;
  }
  function bossAt(elapsedMs) {
    // 왼쪽 순찰 끝점이 복사기 충돌 영역에 들어가지 않게 한다.
    return { x: Math.max(382, 414 + Math.sin(elapsedMs / 950) * 36), y: 230, r: 20 };
  }
  function circleRect(point, radius, rect) {
    const x = clamp(point.x, rect.x, rect.x + rect.w), y = clamp(point.y, rect.y, rect.y + rect.h);
    return Math.hypot(point.x - x, point.y - y) < radius;
  }
  function blocked(point) {
    const r = BOARD.radius;
    return point.x < r || point.y < r || point.x > BOARD.width - r || point.y > BOARD.height - r || BOARD.obstacles.some(rect => circleRect(point, r, rect));
  }
  /* 추격 길찾기: 벽에 막히면 20px 격자에서 돌아가는 길을 찾아 따라갑니다. */
  const NAV = { size: 20, cols: 40, rows: 22, open: null };
  function navOpen() {
    if (!NAV.open) {
      NAV.open = [];
      for (let r = 0; r < NAV.rows; r++) for (let c = 0; c < NAV.cols; c++) {
        const p = { x: c * NAV.size + NAV.size / 2, y: r * NAV.size + NAV.size / 2 };
        NAV.open.push(!BOARD.obstacles.some(rect => circleRect(p, 15, rect)));
      }
    }
    return NAV.open;
  }
  function clearLine(a, b) {
    const dist = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.max(1, Math.ceil(dist / 6));
    for (let i = 1; i <= steps; i++) {
      const p = { x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps };
      if (BOARD.obstacles.some(rect => circleRect(p, 14, rect))) return false;
    }
    return true;
  }
  function sightDistance(origin, angle, range) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let visible = range;
    for (const obstacle of BOARD.obstacles) {
      let enter = 0, leave = visible;
      for (const [position, direction, low, high] of [[origin.x, dx, obstacle.x, obstacle.x + obstacle.w], [origin.y, dy, obstacle.y, obstacle.y + obstacle.h]]) {
        if (Math.abs(direction) < 1e-9) {
          if (position < low || position > high) { enter = Infinity; break; }
        } else {
          const first = (low - position) / direction, second = (high - position) / direction;
          enter = Math.max(enter, Math.min(first, second));
          leave = Math.min(leave, Math.max(first, second));
        }
      }
      if (enter < leave - 1e-8 && leave > 0) visible = Math.min(visible, Math.max(0, enter));
    }
    return visible;
  }
  function inSight(observer, target, range) {
    const distance = Math.hypot(target.x - observer.x, target.y - observer.y);
    if (distance > range) return false;
    return sightDistance(observer, Math.atan2(target.y - observer.y, target.x - observer.x), range) + 1e-5 >= distance;
  }
  function sightPolygon(observer, range) {
    const angles = Array.from({ length: 90 }, (_, index) => index * Math.PI / 45);
    for (const obstacle of BOARD.obstacles) for (const x of [obstacle.x, obstacle.x + obstacle.w]) for (const y of [obstacle.y, obstacle.y + obstacle.h]) {
      const corner = Math.atan2(y - observer.y, x - observer.x);
      angles.push(corner - .00001, corner, corner + .00001);
    }
    return angles.map(angle => (angle + Math.PI * 2) % (Math.PI * 2)).sort((a, b) => a - b).map(angle => {
      const distance = sightDistance(observer, angle, range);
      return [50 + Math.cos(angle) * distance / range * 50, 50 + Math.sin(angle) * distance / range * 50];
    });
  }
  function chaseWaypoint(from, to) {
    if (clearLine(from, to)) return to;
    const open = navOpen(), size = NAV.size, cols = NAV.cols, rows = NAV.rows;
    const cell = p => clamp(Math.floor(p.y / size), 0, rows - 1) * cols + clamp(Math.floor(p.x / size), 0, cols - 1);
    const start = cell(from), goal = cell(to);
    const prev = new Int16Array(cols * rows).fill(-2); prev[start] = -1;
    const queue = [start];
    for (let head = 0; head < queue.length && prev[goal] === -2; head++) {
      const cur = queue[head], cx = cur % cols, cy = (cur - cx) / cols;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const next = ny * cols + nx; if (prev[next] !== -2) continue;
        if (!open[next] && next !== goal) continue;
        if (dx && dy && (!open[cy * cols + nx] || !open[ny * cols + cx])) continue;   // 모서리 끼임 방지
        prev[next] = cur; queue.push(next);
      }
    }
    if (prev[goal] === -2) return to;
    const path = []; for (let c = goal; c !== -1; c = prev[c]) path.push(c);
    path.reverse();   // start … goal
    const point = c => ({ x: (c % cols) * size + size / 2, y: Math.floor(c / cols) * size + size / 2 });
    for (let i = path.length - 1; i >= 1; i--) { const p = point(path[i]); if (clearLine(from, p)) return p; }
    return point(path[Math.min(1, path.length - 1)]);
  }
  function create(options) {
    options = options || {};
    const kind = ['alarm', 'train', 'typing', 'revision', 'escape'].includes(options.kind) ? options.kind : 'train';
    const asked = options.asked === true;
    const isActive = typeof options.isActive === 'function' ? options.isActive : () => true;
    const onComplete = typeof options.onComplete === 'function' ? options.onComplete : () => {};
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
    const onFeedback = typeof options.onFeedback === 'function' ? options.onFeedback : () => {};
    const onLayout = typeof options.onLayout === 'function' ? options.onLayout : () => {};
    let model = makeModel(kind, asked, Number.isInteger(options.seed) ? options.seed >>> 0 : Math.floor(Math.random() * 4294967296));
    let root = null, started = false, destroyed = false, completedCallback = false;
    let composing = false, compositionJustEnded = false, compositionTimer = null;
    const movement = new Map();
    const escapeControls = kind === 'escape' ? new AbortController() : null;
    let inputNode = null, lastTypingTarget = -1, lastBeat = -1, snoozeFeedbackTimer = null;
    let seatButtons = [], cellButtons = [];
    let revisionLayoutMedia = null, updateRevisionColumns = null;
    const active = () => started && !destroyed && model.status === 'playing' && isActive();
    const query = selector => root && root.querySelector(selector);
    function text(node, value) { if (node && node.textContent !== String(value)) node.textContent = String(value); }
    function vacantAt() { return model.schedule && model.schedule.find(item => model.elapsedMs >= item.fromMs && model.elapsedMs < item.fromMs + item.durationMs); }
    function nextVacancy() { return model.schedule && model.schedule.find(item => model.elapsedMs < item.fromMs); }
    function snoozeAt() {
      return model.popup && model.elapsedMs < model.popup.untilMs ? model.popup : null;
    }
    function alarmPointer(point) {
      const fallback = model.pointer;
      const width = Number.isFinite(point?.width) ? clamp(point.width, 8, 70) : fallback.width;
      const height = Number.isFinite(point?.height) ? clamp(point.height, 8, 45) : fallback.height;
      return { x: Number.isFinite(point?.x) ? clamp(point.x, 0, 100) : fallback.x,
        y: Number.isFinite(point?.y) ? clamp(point.y, 0, 100) : fallback.y, width, height };
    }
    function hitSnooze(point) {
      const popup = snoozeAt();
      return popup && Math.abs(point.x - popup.x) <= popup.width / 2 && Math.abs(point.y - popup.y) <= popup.height / 2;
    }
    function stepSnooze() {
      const index = model.snoozes.findIndex((popup, i) => model.elapsedMs >= popup.fromMs && model.elapsedMs < popup.fromMs + SNOOZE_DURATION && !model.dismissedSnoozes.includes(i));
      if (index < 0) { model.popup = null; return; }
      if (model.popup?.index === index) return;
      const scheduled = model.snoozes[index];
      let { width, height } = model.pointer;
      const room = query('.alarm-room');
      if (room?.ownerDocument.defaultView.matchMedia('(max-width:1000px) and (hover:none) and (pointer:coarse)').matches) {
        const bounds = room.getBoundingClientRect();
        if (bounds.width && bounds.height) {
          width = clamp(bounds.width * .2, 84, 144) / bounds.width * 100;
          height = clamp(bounds.width * .075, 32, 48) / bounds.height * 100;
        }
      }
      model.popup = { index, x: clamp(scheduled.x, width / 2, 100 - width / 2),
        y: clamp(scheduled.y, height / 2, 100 - height / 2), width, height, untilMs: scheduled.fromMs + SNOOZE_DURATION };
    }
    function ringBeat() {
      if (model.status !== 'playing') return;
      const beat = Math.floor(model.elapsedMs / ALARM_BEAT_MS);
      if (beat === lastBeat) return;
      lastBeat = beat; onFeedback('ring', { level: Math.min(1, model.elapsedMs / model.durationMs) });
    }
    function wakeStage() { return model.wake >= 75 ? 3 : model.wake >= 50 ? 2 : model.wake >= 25 ? 1 : 0; }
    function alarmWin() {
      if (model.wake >= 100) { setMessage('깼다!'); return finish(true); }
      return false;
    }
    function gameClock() {
      const seconds = Math.min(64800, 64780 + Math.floor(model.elapsedMs / 1000));
      return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(x => String(x).padStart(2, '0')).join(':');
    }
    function progress() {
      return { kind, remainingMs: Math.max(0, model.durationMs - model.elapsedMs), durationMs: model.durationMs,
        completed: model.completed, total: model.total, status: model.status, wake: model.wake,
        gameClock: kind === 'escape' ? gameClock() : null, collisions: model.collisions || 0,
        sentenceIndex: kind === 'typing' ? Math.min(model.completed, 2) : null };
    }
    function publish() { if (!destroyed) onProgress(progress()); }
    function setMessage(value) { model.message = value; text(query('.mini-live'), value); }
    function showSnoozeMistake(popup) {
      const room = query('.alarm-room'), mark = query('.alarm-mistake');
      if (!room || !mark) return;
      mark.style.left = popup.x + '%'; mark.style.top = popup.y + '%';
      room.classList.remove('is-mistake'); void room.offsetWidth;
      room.classList.add('is-mistake');
      clearTimeout(snoozeFeedbackTimer);
      snoozeFeedbackTimer = setTimeout(() => { room.classList.remove('is-mistake'); snoozeFeedbackTimer = null; }, 650);
    }
    function flashRevisionCorrected(index) {
      const sheet = query('.revision-sheet'), correctedRow = cellButtons[index];
      if (!sheet || !correctedRow) return;
      sheet.classList.remove('is-correct-flash'); void sheet.offsetWidth;
      sheet.classList.add('is-correct-flash');
      correctedRow.classList.add('is-fresh-correction');
    }
    function finish(success) {
      if (model.status !== 'playing' || completedCallback || destroyed) return false;
      model.status = success ? 'won' : 'lost'; releaseControls();
      if (success && (kind === 'train' || kind === 'escape')) model.completed = 1;
      completedCallback = true;
      const report = { ...progress(), success, elapsedMs: model.elapsedMs, wrongClicks: model.wrongClicks,
        collisions: model.collisions || 0, corrected: model.completed, completedSentences: kind === 'typing' ? model.completed : undefined,
        summary: kind === 'train' ? success ? '빈자리에 앉았다' : '서서 회사까지 갔다'
          : kind === 'typing' ? '완성한 문장 ' + model.completed + ' / 3'
          : kind === 'revision' ? '수정한 부분 ' + model.completed + ' / ' + model.total
          : kind === 'alarm' ? (success ? '기상 성공' : '다시 잠들었다')
          : success ? '제시간에 출구에 도착했다' : '6시가 지나 버렸다' };
      render(); publish(); onFeedback(success ? 'success' : 'failure');
      onComplete(success, clone(report));
      return true;
    }
    function addTime(ms) {
      model.elapsedMs = Math.min(model.durationMs, model.elapsedMs + ms);
      if (model.elapsedMs >= model.durationMs) finish(false);
    }
    function collision(caughtBy) {
      model.collisions += 1; model.player = clone(BOARD.start); model.graceUntilMs = model.elapsedMs + (caughtBy ? 900 : 550);
      for (const observer of [model.boss, model.manager]) {
        if (!observer) continue;
        observer.alert = false; observer.returning = true; observer.lostMs = 0;
      }
      movement.clear(); onFeedback('wrong');
      setMessage(caughtBy ? `${caughtBy}한테 들켰다… 일단 자리로 돌아가자.` : '쿵! 내 자리로 돌아왔다.');
    }
    function tick(dtMs) {
      if (!active() || !Number.isFinite(dtMs) || dtMs <= 0) return false;
      let remaining = Math.min(dtMs, 60000);
      while (remaining > 0 && active()) {
        const dt = Math.min(remaining, 20); remaining -= dt;
        model.elapsedMs = Math.min(model.durationMs, model.elapsedMs + dt);
        if (model.elapsedMs >= model.durationMs) finish(false);
        else if (kind === 'escape') { stepBoss(dt); stepManager(dt); stepEscape(dt); }
        else if (kind === 'alarm') {
          stepSnooze(); ringBeat();
        }
      }
      render(); publish(); return true;
    }
    function click(index, point) {
      if (!active() || !Number.isInteger(index)) return false;
      if (kind === 'train') {
        if (index < 0 || index > 7) return false;
        const seat = vacantAt();
        if (seat && seat.slot === index) { setMessage('앉았다. 살겠다.'); return finish(true); }
        model.wrongClicks += 1; onFeedback('penalty', { ms: PENALTY_MS }); setMessage('앗, 아직 사람 있잖아!'); addTime(PENALTY_MS);
      } else if (kind === 'alarm') {
        if (index !== 1 && index !== 2) return false;
        const pointer = alarmPointer(point);
        if (index === 1 || hitSnooze(pointer)) {
          const popup = snoozeAt();
          if (!popup) return false;
          showSnoozeMistake(popup);
          model.dismissedSnoozes.push(popup.index); model.popup = null; model.wrongClicks += 1; model.wake = Math.max(0, model.wake - WAKE_PENALTY);
          model.completed = model.wake;
          onFeedback('penalty', { ms: SNOOZE_PENALTY_MS });
          setMessage('아, 잘못 눌렀다!'); addTime(SNOOZE_PENALTY_MS);
        } else {
          const before = wakeStage();
          model.pointer = pointer; model.wakeClicks += 1;
          model.wake = Math.min(100, model.wake + WAKE_GAIN); model.completed = model.wake;
          onFeedback('wake', { level: model.wake / 100 });
          if (model.wake >= 100) setMessage('일어나자!');
          else if (wakeStage() !== before) setMessage(WAKE_LINES[wakeStage()]);
          if (alarmWin()) return true;
        }
      } else if (kind === 'revision') {
        if (index < 0 || index >= model.cells.length || model.correctedSlots.includes(index)) return false;
        const cell = model.cells[index];
        if (cell.expected !== cell.value) {
          model.correctedSlots.push(index); model.completed = model.correctedSlots.length;
          flashRevisionCorrected(index);
          onFeedback('correct'); setMessage(`수정 완료 (${model.completed}/${model.total})`);
          if (model.completed === model.total) { setMessage('수정본 보냈다.'); return finish(true); }
        } else {
          if (model.wrongSlots.includes(index)) return false;
          model.wrongSlots.push(index); model.wrongClicks += 1; onFeedback('penalty', { ms: PENALTY_MS });
          setMessage('아, 여긴 고칠 필요 없는데!'); addTime(PENALTY_MS);
        }
      } else return false;
      render(); publish(); return true;
    }
    function input(value) {
      if (!active() || kind !== 'typing' || typeof value !== 'string') return false;
      model.value = value.slice(0, 1000); model.message = '';
      render(); return true;
    }
    function setComposing(value) { composing = !!value; }
    function submit() {
      if (!active() || kind !== 'typing' || composing || compositionJustEnded) return false;
      model.submissions += 1;
      if (model.value.normalize('NFC').trim() !== SENTENCES[model.completed].normalize('NFC')) {
        model.wrongClicks += 1; onFeedback('wrong'); setMessage('어디가 틀렸지? 띄어쓰기랑 마침표도 다시 보자.'); render(); return false;
      }
      model.completed += 1; model.value = ''; onFeedback('correct');
      if (model.completed === 3) return finish(true);
      setMessage('전송 완료. 다음 문장!'); render(); publish();
      if (inputNode) inputNode.focus({ preventScroll: true });
      return true;
    }
    function handleKey(key, eventOptions) {
      if (kind !== 'typing' || key !== 'Enter') return false;
      const event = eventOptions || {};
      if (composing || compositionJustEnded || event.isComposing || event.keyCode === 229 || event.repeat) return false;
      return submit();
    }
    function setDirection(source, direction, pressed) {
      if (kind !== 'escape' || !Object.prototype.hasOwnProperty.call(DIRECTIONS, direction)) return false;
      if (pressed) {
        if (!active() || model.elapsedMs < model.graceUntilMs) return false;
        movement.set(source, direction);
      } else {
        movement.delete(source);
      }
      return true;
    }
    function bossBlocked(point) {
      return BOARD.obstacles.some(rect => circleRect(point, 14, rect));
    }
    function stepBoss(dt) {
      const boss = model.boss, player = model.player;
      if (!boss) return;
      const home = bossAt(model.elapsedMs);
      const toPlayer = Math.hypot(player.x - boss.x, player.y - boss.y);
      if (!boss.alert) {
        // 자리로 돌려보낸 직후(grace)에는 바로 다시 보지 않습니다.
        if (!boss.returning && model.elapsedMs >= model.graceUntilMs && inSight(boss, player, BOSS_SPOT_RANGE)) {
          boss.alert = true; boss.lostMs = 0; boss.spotted = (boss.spotted || 0) + 1;
          onFeedback('alert'); setMessage('들켰다! 부장이 온다!');
        }
      } else {
        boss.lostMs = toPlayer > BOSS_LOSE_RANGE ? boss.lostMs + dt : 0;
        if (boss.lostMs >= BOSS_LOSE_MS) { boss.alert = false; boss.lostMs = 0; setMessage('휴, 따돌렸다.'); }
      }
      const target = chaseWaypoint(boss, boss.alert ? player : home);
      const speed = boss.alert ? BOSS_CHASE_SPEED : BOSS_RETURN_SPEED;
      const dx = target.x - boss.x, dy = target.y - boss.y, gap = Math.hypot(dx, dy);
      if (!boss.alert && Math.hypot(home.x - boss.x, home.y - boss.y) <= speed * dt / 1000 + .5) {
        boss.x = home.x; boss.y = home.y; boss.returning = false; return;
      }
      if (gap < .01) return;
      const step = Math.min(gap, speed * dt / 1000);
      const nx = boss.x + dx / gap * step, ny = boss.y + dy / gap * step;
      if (!bossBlocked({ x: nx, y: ny })) { boss.x = nx; boss.y = ny; }
      else if (!bossBlocked({ x: nx, y: boss.y })) boss.x = nx;
      else if (!bossBlocked({ x: boss.x, y: ny })) boss.y = ny;
    }
    function stepManager(dt) {
      const m = model.manager, player = model.player;
      if (!m) return;
      const home = managerAt(model.elapsedMs);
      const toPlayer = Math.hypot(player.x - m.x, player.y - m.y);
      if (!m.alert) {
        if (!m.returning && model.elapsedMs >= model.graceUntilMs && inSight(m, player, MGR_SPOT_RANGE)) {
          m.alert = true; m.lostMs = 0; m.spotted = (m.spotted || 0) + 1;
          onFeedback('alert'); setMessage('과장한테 들켰다!');
        }
      } else {
        m.lostMs = toPlayer > MGR_LOSE_RANGE ? m.lostMs + dt : 0;
        if (m.lostMs >= MGR_LOSE_MS) { m.alert = false; m.lostMs = 0; setMessage('과장도 돌아갔다.'); }
      }
      const target = chaseWaypoint(m, m.alert ? player : home);
      const speed = m.alert ? MGR_CHASE_SPEED : MGR_RETURN_SPEED;
      const dx = target.x - m.x, dy = target.y - m.y, gap = Math.hypot(dx, dy);
      if (!m.alert && Math.hypot(home.x - m.x, home.y - m.y) <= speed * dt / 1000 + .5) {
        m.x = home.x; m.y = home.y; m.returning = false; return;
      }
      if (gap < .01) return;
      const step = Math.min(gap, speed * dt / 1000);
      let nx = m.x + dx / gap * step, ny = m.y + dy / gap * step;
      if (m.alert) {
        const away = Math.hypot(nx - home.x, ny - home.y);
        if (away > MGR_LEASH) { nx = home.x + (nx - home.x) / away * MGR_LEASH; ny = home.y + (ny - home.y) / away * MGR_LEASH; }
      }
      if (!bossBlocked({ x: nx, y: ny })) { m.x = nx; m.y = ny; }
      else if (!bossBlocked({ x: nx, y: m.y })) m.x = nx;
      else if (!bossBlocked({ x: m.x, y: ny })) m.y = ny;
    }
    function stepEscape(dt) {
      if (model.elapsedMs < model.graceUntilMs) return;
      let dx = 0, dy = 0;
      for (const direction of new Set(movement.values())) {
        const [x, y] = DIRECTIONS[direction];
        dx += x; dy += y;
      }
      const length = Math.hypot(dx, dy);
      const stride = length ? WALK_SPEED * dt / (1000 * length) : 0;
      const point = { x: model.player.x + dx * stride, y: model.player.y + dy * stride };
      const boss = model.boss || bossAt(model.elapsedMs);
      if (Math.hypot(point.x - boss.x, point.y - boss.y) < BOARD.radius + BOSS_RADIUS) {
        collision('부장');
        return;
      }
      const mgr = model.manager;
      if (mgr && Math.hypot(point.x - mgr.x, point.y - mgr.y) < BOARD.radius + MGR_RADIUS) {
        collision('과장');
        return;
      }
      if (blocked(point)) {
        collision();
        return;
      }
      model.player = point;
      const goal = BOARD.goal;
      if (point.x >= goal.x && point.x <= goal.x + goal.w && point.y >= goal.y && point.y <= goal.y + goal.h) {
        setMessage('나왔다. 칼퇴다!');
        finish(true);
      }
    }
    function releaseControls() {
      movement.clear(); composing = false; compositionJustEnded = false;
      if (compositionTimer !== null) { clearTimeout(compositionTimer); compositionTimer = null; }
    }
    function mount() {
      if (root || !options.container || destroyed) return;
      const doc = options.container.ownerDocument;
      if (!doc) return;
      root = doc.createElement('div'); root.className = 'mini-root mini-v4 mini-' + kind;
      if (kind === 'train') {
        root.innerHTML = `
          <div class="carriage">
            <canvas class="carriage-art" width="840" height="416" aria-hidden="true"></canvas>
            <div class="mini-seat-grid" aria-label="객차 좌석"></div>
          </div>
          <footer class="mini-feedback">
            <p class="mini-live" role="status" aria-live="polite"></p>
            <p class="mini-instruction"><span class="mini-control-line">빈자리가 나면 클릭하세요.</span><span class="mini-rule-line">사람이 앉은 자리를 잘못 누르면 남은 시간 2초를 잃습니다.</span></p>
          </footer>`;
        const grid = query('.mini-seat-grid');
        seatButtons = window.BossArtwork.seats.map(({ x, y, w, h }, i) => {
          const button = doc.createElement('button');
          button.type = 'button';
          button.className = 'mini-seat';
          button.setAttribute('aria-label', (i + 1) + '번 좌석');
          Object.assign(button.style, {
            left: ((x - w / 2) / 420 * 100) + '%',
            top: ((y - h / 2) / 208 * 100) + '%',
            width: (w / 420 * 100) + '%',
            height: (h / 208 * 100) + '%'
          });
          button.innerHTML = '<span class="mini-seat-copy" aria-hidden="true"></span>';
          button.addEventListener('click', () => click(i));
          grid.append(button);
          return button;
        });
      } else if (kind === 'alarm') {
        root.innerHTML = `
          <div class="alarm-room" aria-label="침대 위, 월요일 아침">
            <div class="alarm-shaker">
              <div class="alarm-scene" aria-hidden="true">
                <canvas class="alarm-art" width="1600" height="880"></canvas>
              </div>
              <button type="button" class="wake-hit" aria-label="잠 깨기. 클릭하거나 Enter, 스페이스를 반복해서 누르세요."><span class="wake-hint">클릭해서 잠 깨기</span></button>
              <span class="alarm-clock" aria-hidden="true">
                <span class="alarm-waves" aria-hidden="true"><i></i><i></i></span>
              </span>
              <button type="button" class="alarm-snooze" tabindex="-1" aria-label="5분만 더. 누르면 잠 깨기 20퍼센트와 1초를 잃습니다." hidden>5분만 더…</button>
              <span class="wake-words" aria-hidden="true"></span>
            </div>
            <span class="alarm-mistake" aria-hidden="true"><b>×</b><span>잘못 눌렀다!</span></span>
            <div class="alarm-hud">
              <div class="wake-panel">
                <div class="wake-meter" role="meter" aria-label="잠 깨기" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><em>잠 깨기</em><span class="wake-track"><i></i></span><b class="wake-percent"></b></div>
              </div>
            </div>
          </div>
          <footer class="mini-feedback">
            <p class="mini-live" role="status" aria-live="polite"></p>
            <p class="mini-instruction"><span class="mini-control-line">노란 테두리 안을 계속 클릭하세요.</span><span class="mini-rule-line alarm-penalty-note">‘5분만 더’를 누르면 게이지 20%와 시간 1초를 잃습니다.</span></p>
          </footer>`;
        const hit = query('.wake-hit'), room = query('.alarm-room'), words = query('.wake-words');
        const WORDS = ['으…', '눈 떠!', '일어나!', '벌써 아침?', '출근…', '정신 차려!', '으차!'];
        let wordCount = 0;
        hit.addEventListener('click', event => {
          const box = room.getBoundingClientRect(), hitBox = hit.getBoundingClientRect();
          if (!box.width || !box.height) return;
          const keyboard = !event.detail;
          const x = keyboard ? hitBox.left + hitBox.width / 2 : event.clientX;
          const y = keyboard ? hitBox.top + hitBox.height / 2 : event.clientY;
          const pointer = { x: clamp((x - box.left) / box.width * 100, 0, 100),
            y: clamp((y - box.top) / box.height * 100, 0, 100),
            width: clamp(box.width * .24, 104, 180) / box.width * 100,
            height: clamp(box.width * .09, 38, 58) / box.height * 100 };
          const previousWake = model.wake;
          if (!click(2, pointer) || model.wake <= previousWake) return;
          const word = doc.createElement('span'); word.textContent = WORDS[wordCount++ % WORDS.length];
          word.style.left = pointer.x + '%'; word.style.top = pointer.y + '%';
          words.append(word); setTimeout(() => word.remove(), 900);
        });
        hit.addEventListener('keydown', event => { if (event.repeat && ['Enter', ' '].includes(event.key)) event.preventDefault(); });
        query('.alarm-snooze').addEventListener('click', () => click(1));
      } else if (kind === 'typing') {
        root.innerHTML = `
          <section class="mail-console" aria-label="사내 메일 작성">
            <header class="mail-appbar">
              <span class="mail-appname"><i aria-hidden="true"></i> 사내 메일</span>
              <div class="mail-progress"><strong class="mini-typing-count"></strong><span class="mail-steps" aria-hidden="true"><i></i><i></i><i></i></span></div>
            </header>
            <div class="mail-envelope"><span>받는 사람 <b>부장님</b></span><span>제목 <b>요청 자료 회신</b></span></div>
            <div class="mail-workspace">
              <section class="mini-mail-paper">
                <p class="mini-label">보낼 문장</p>
                <p class="mini-typing-target" aria-label="입력할 문장"></p>
              </section>
              <section class="mail-draft">
                <label class="mini-label" for="mini-typing-input">메일 본문</label>
                <textarea id="mini-typing-input" class="mini-typing-input" rows="4" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" aria-describedby="typing-instructions" placeholder="여기에 입력"></textarea>
                <div class="mini-mail-actions"><span class="mini-typing-match"></span><button type="button" class="mini-submit">전송 <span aria-hidden="true">↵</span></button></div>
              </section>
            </div>
          </section>
          <footer class="mini-feedback">
            <p class="mini-live" role="status" aria-live="polite"></p>
            <p class="mini-instruction" id="typing-instructions"><span class="mini-control-line">입력을 마치면 <kbd>Enter</kbd>로 전송하세요.</span><span class="mini-rule-line">띄어쓰기와 마침표도 확인하세요.</span></p>
          </footer>`;
        inputNode = query('.mini-typing-input');
        inputNode.addEventListener('compositionstart', () => { if (active()) composing = true; });
        inputNode.addEventListener('compositionend', () => {
          composing = false; compositionJustEnded = true;
          if (active()) input(inputNode.value);
          if (compositionTimer !== null) clearTimeout(compositionTimer);
          compositionTimer = setTimeout(() => { compositionJustEnded = false; compositionTimer = null; }, 0);
        });
        inputNode.addEventListener('input', () => {
          if (!input(inputNode.value)) inputNode.value = model.value;
        });
        inputNode.addEventListener('keydown', event => {
          if (event.key !== 'Enter') return;
          if (event.isComposing || event.keyCode === 229 || composing || compositionJustEnded) return;
          event.preventDefault(); event.stopPropagation();
          if (!event.repeat) submit();
        });
        ['paste', 'drop'].forEach(name => inputNode.addEventListener(name, event => {
          event.preventDefault(); if (active()) setMessage('복사 말고 직접 치자.');
        }));
        inputNode.addEventListener('beforeinput', event => {
          if (event.inputType === 'insertFromPaste' || event.inputType === 'insertFromDrop') event.preventDefault();
        });
        query('.mini-submit').addEventListener('click', () => { if (active()) { submit(); inputNode && inputNode.focus({ preventScroll: true }); } });
      } else if (kind === 'revision') {
        root.innerHTML = `
          <section class="revision-sheet" data-review="${asked ? 'confirmed' : 'unchecked'}" aria-label="자료 수정">
            <header class="revision-sheet-head"><h3>자료 수정</h3><b class="mini-revision-count"></b></header>
            <p class="revision-branch"><strong>${asked ? '미리 물어봤다' : '안 물어봤더니…'}</strong><span>${asked ? '여섯 곳만 고치면 된다.' : '아홉 곳이나 고쳐야 하네.'}</span></p>
            <div class="mini-compare-grid">
              <div class="revision-column"><div class="revision-labels"><span>항목</span><span>기준</span><span>내 자료</span></div><div class="revision-rows"></div></div>
              <div class="revision-column"><div class="revision-labels"><span>항목</span><span>기준</span><span>내 자료</span></div><div class="revision-rows"></div></div>
            </div>
          </section>
          <footer class="mini-feedback">
            <p class="mini-live" role="status" aria-live="polite"></p>
            <p class="mini-instruction"><span class="mini-control-line">기준표와 다른 값만 눌러 고치세요.</span><span class="mini-rule-line">고칠 필요 없는 곳을 잘못 누르면 남은 시간 2초를 잃습니다.</span></p>
          </footer>`;
        const revisionSheet = query('.revision-sheet');
        revisionSheet.addEventListener('animationend', event => {
          if (event.animationName === 'revision-sheet-correct' && event.target === revisionSheet) revisionSheet.classList.remove('is-correct-flash');
          if (event.animationName === 'revision-row-correct') event.target.classList.remove('is-fresh-correction');
        });
        const columns = root.querySelectorAll('.revision-rows');
        cellButtons = model.cells.map((cell, i) => {
          const button = doc.createElement('button'); button.type = 'button'; button.className = 'mini-compare-cell';
          const label = doc.createElement('span'); label.className = 'mini-compare-label'; label.textContent = cell.label;
          const expected = doc.createElement('span'); expected.className = 'mini-compare-expected';
          const expectedValue = doc.createElement('b'); expectedValue.textContent = cell.expected;
          expected.append(expectedValue);
          const actual = doc.createElement('span'); actual.className = 'mini-compare-actual';
          const actualValue = doc.createElement('b'); actualValue.textContent = cell.value;
          actual.append(actualValue); button.append(label, expected, actual);
          button.addEventListener('click', () => click(i)); columns[i < Math.ceil(model.cells.length / 2) ? 0 : 1].append(button); return button;
        });
        const revisionGrid = query('.mini-compare-grid');
        revisionLayoutMedia = doc.defaultView.matchMedia('(max-width:1000px) and (hover:none) and (pointer:coarse) and (orientation:landscape) and (max-height:500px)');
        updateRevisionColumns = () => {
          const columnCount = revisionLayoutMedia.matches ? 4 : 2;
          if (revisionGrid.children.length === columnCount) return;
          const rowsPerColumn = Math.ceil(cellButtons.length / columnCount);
          const revisionColumns = doc.createDocumentFragment();
          revisionSheet.classList.remove('is-correct-flash');
          cellButtons.forEach(button => button.classList.remove('is-fresh-correction'));
          for (let column = 0; column < columnCount; column++) {
            const revisionColumn = doc.createElement('div');
            revisionColumn.className = 'revision-column';
            revisionColumn.innerHTML = '<div class="revision-labels"><span>항목</span><span>기준</span><span>내 자료</span></div><div class="revision-rows"></div>';
            revisionColumn.querySelector('.revision-rows').append(...cellButtons.slice(column * rowsPerColumn, (column + 1) * rowsPerColumn));
            revisionColumns.append(revisionColumn);
          }
          revisionGrid.replaceChildren(revisionColumns);
          onLayout();
        };
        revisionLayoutMedia.addEventListener('change', updateRevisionColumns);
        updateRevisionColumns();
      } else {
        root.innerHTML = `
          <header class="escape-map-sign"><span>사무실</span><span class="escape-sight-key"><i aria-hidden="true"></i>감시 범위</span></header>
          <div class="mini-office-board" role="application" aria-label="방향키 또는 WASD로 부장과 가구를 피해 출구로 이동">
            <canvas class="escape-map-art" aria-hidden="true"></canvas>
            <div class="mini-office-start"><span>내 자리</span></div>
            <div class="mini-office-exit"><span>출구</span></div>
            <div class="mini-office-sight is-boss" aria-hidden="true"></div>
            <div class="mini-office-sight is-manager" aria-hidden="true"></div>
            <div class="mini-office-boss mini-office-manager"><i class="boss-alert-mark" aria-hidden="true">!</i><b>과장</b></div>
            <div class="mini-office-boss"><i class="boss-alert-mark" aria-hidden="true">!</i><b>부장</b></div>
            <div class="mini-office-player"><b class="mini-player-name">나</b></div>
          </div>
          <div class="escape-pad" role="group" aria-label="방향 버튼">
            <button type="button" data-move="up" aria-label="위로">↑</button>
            <button type="button" data-move="left" aria-label="왼쪽으로">←</button>
            <button type="button" data-move="down" aria-label="아래로">↓</button>
            <button type="button" data-move="right" aria-label="오른쪽으로">→</button>
          </div>
          <footer class="mini-feedback">
            <p class="mini-live" role="status" aria-live="polite"></p>
            <p class="mini-instruction"><span class="mini-control-line"><kbd>방향키</kbd> 또는 <kbd>WASD</kbd>로 이동<span class="escape-touch-hint"> · 방향 버튼을 길게 눌러도 됩니다.</span></span><span class="mini-rule-line">상사에게 잡히거나 가구에 부딪히면 내 자리로 돌아갑니다.</span></p>
          </footer>`;
        const board = query('.mini-office-board');
        window.BossArtwork.paintOfficeMap(query('.escape-map-art'), BOARD);
        query('.mini-office-player').style.setProperty('--actor-sprite', 'url(' + window.BossArtwork.sprite('player') + ')');
        query('.mini-player-name').textContent = window.__playerName || '나';
        const bossEl = query('.mini-office-boss:not(.mini-office-manager)'), managerEl = query('.mini-office-manager');
        bossEl.style.setProperty('--actor-sprite', 'url(' + window.BossArtwork.sprite('boss') + ')');
        bossEl.style.setProperty('--actor-sprite-alert', 'url(' + window.BossArtwork.sprite('boss', false, 'angry') + ')');
        managerEl.style.setProperty('--actor-sprite', 'url(' + window.BossArtwork.sprite('commuterH') + ')');
        managerEl.style.setProperty('--actor-sprite-alert', 'url(' + window.BossArtwork.sprite('commuterH') + ')');
        BOARD.obstacles.forEach(rect => {
          const obstacle = doc.createElement('div');
          obstacle.className = 'mini-office-obstacle' + (rect.w > rect.h ? ' is-wide' : '');
          Object.assign(obstacle.style, { left: rect.x / 8 + '%', top: rect.y / 4.4 + '%', width: rect.w / 8 + '%', height: rect.h / 4.4 + '%' });
          board.append(obstacle);
        });
        const keyboard = doc.defaultView || window;
        const options = { signal: escapeControls.signal };
        function playerKey(event, pressed) {
          const key = event.key || '';
          const code = event.code || (key.startsWith('Arrow') ? key : 'Key' + key.toUpperCase());
          const direction = MOVE_KEYS[code];
          if (!direction || (pressed && (event.repeat || event.ctrlKey || event.altKey || event.metaKey))) return;
          if (setDirection('key:' + code, direction, pressed) && active()) event.preventDefault();
        }
        keyboard.addEventListener('keydown', event => playerKey(event, true), options);
        keyboard.addEventListener('keyup', event => playerKey(event, false), options);
        const pad = query('.escape-pad');
        pad.addEventListener('touchstart', event => event.preventDefault(), { passive:false });
        for (const type of ['contextmenu', 'selectstart']) pad.addEventListener(type, event => event.preventDefault());
        root.querySelectorAll('[data-move]').forEach(button => {
          const direction = button.dataset.move;
          button.addEventListener('pointerdown', event => {
            if (event.button !== 0 || !setDirection('pad:' + event.pointerId, direction, true)) return;
            event.preventDefault();
            try { button.setPointerCapture(event.pointerId); } catch (_) { /* Pointer capture is optional. */ }
          });
          for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            button.addEventListener(type, event => setDirection('pad:' + event.pointerId, direction, false));
          }
          button.addEventListener('click', event => {
            if (event.detail !== 0 || !setDirection('pad-tap', direction, true)) return;
            stepEscape(20);
            setDirection('pad-tap', direction, false);
            render();
          });
        });
      }
      options.container.replaceChildren(root);
      render();
    }
    function renderTyping() {
      text(query('.mini-typing-count'), model.completed + ' / 3 전송');
      root.querySelectorAll('.mail-steps i').forEach((step, index) => {
        step.classList.toggle('is-done', index < model.completed);
        step.classList.toggle('is-current', index === model.completed);
      });
      const targetNode = query('.mini-typing-target'), sentence = SENTENCES[Math.min(model.completed, 2)];
      if (targetNode && (lastTypingTarget !== model.completed || targetNode.dataset.value !== model.value || targetNode.dataset.composing !== String(composing))) {
        targetNode.replaceChildren();
        const typed = model.value.normalize('NFC').trimStart();
        Array.from(sentence).forEach((letter, index) => {
          const span = root.ownerDocument.createElement('span'); span.textContent = letter;
          if (index < typed.length) span.className = typed[index] === letter ? 'is-correct' : composing ? 'is-composing' : 'is-incorrect';
          targetNode.append(span);
        });
        targetNode.dataset.value = model.value; targetNode.dataset.composing = String(composing); lastTypingTarget = model.completed;
      }
      if (inputNode && inputNode.value !== model.value && !composing) inputNode.value = model.value;
      if (inputNode) inputNode.disabled = model.status !== 'playing';
      const normalized = model.value.normalize('NFC').trim();
      let count = 0; while (count < normalized.length && normalized[count] === sentence[count]) count++;
      text(query('.mini-typing-match'), model.status === 'won' ? '세 문장 전송 완료' : composing ? '한글 입력 중' : count + ' / ' + sentence.length + '자 일치');
      const submitButton = query('.mini-submit'); if (submitButton) submitButton.disabled = model.status !== 'playing';
    }
    function render() {
      if (!root || destroyed) return;
      root.dataset.status = model.status;
      if (kind === 'train') {
        const vacancy = vacantAt(), upcoming = nextVacancy();
        const leavingSlot = upcoming && upcoming.fromMs - model.elapsedMs <= 420 ? upcoming.slot : -1;
        window.BossArtwork.paintCarriage(query('.carriage-art'), model.elapsedMs, vacancy?.slot ?? -1, leavingSlot);
        seatButtons.forEach((button, i) => {
          const empty = !!vacancy && vacancy.slot === i;
          const leaving = leavingSlot === i;
          button.classList.toggle('is-empty', empty); button.classList.toggle('is-leaving', leaving);
          button.disabled = model.status !== 'playing';
          text(button.querySelector('.mini-seat-copy'), empty ? '빈자리' : leaving ? '일어나는 중' : '');
          button.setAttribute('aria-label', (i + 1) + '번 좌석, ' + (empty ? '빈자리' : leaving ? '승객이 일어나는 중' : '승객이 앉아 있음'));
        });
      } else if (kind === 'alarm') {
        const clockEl = query('.alarm-clock'), snoozeEl = query('.alarm-snooze'), hitEl = query('.wake-hit');
        const level = clamp(model.elapsedMs / model.durationMs, 0, 1);
        const playing = model.status === 'playing';
        root.style.setProperty('--rage', level.toFixed(3)); root.style.setProperty('--wake', (model.wake / 100).toFixed(3));
        window.BossArtwork.paintAlarm(query('.alarm-art'), model.wake / 100, model.elapsedMs, playing);
        root.dataset.stage = String(wakeStage());
        root.classList.toggle('is-loud', level > .45); root.classList.toggle('is-deafening', level > .75);
        root.classList.toggle('is-silenced', !playing);
        clockEl?.classList.toggle('is-silent', !playing);
        if (hitEl) hitEl.disabled = !playing;
        const hint = query('.wake-hint'); if (hint) hint.hidden = model.wakeClicks > 0;
        root.classList.toggle('has-wake-input', model.wakeClicks > 0);
        const decoy = playing ? snoozeAt() : null;
        if (snoozeEl) {
          snoozeEl.hidden = !decoy;
          if (decoy) {
            snoozeEl.style.left = decoy.x + '%'; snoozeEl.style.top = decoy.y + '%';
            snoozeEl.style.width = decoy.width + '%'; snoozeEl.style.height = decoy.height + '%';
          }
        }
        text(query('.wake-percent'), Math.floor(model.wake) + '%');
        const fill = query('.wake-track i'); if (fill) fill.style.width = model.wake + '%';
        query('.wake-meter')?.setAttribute('aria-valuenow', String(model.wake));
      } else if (kind === 'typing') renderTyping();
      else if (kind === 'revision') {
        const revisionCount = query('.mini-revision-count');
        const justCorrected = revisionCount.dataset.completed !== undefined && model.completed > Number(revisionCount.dataset.completed);
        text(revisionCount, '수정 ' + model.completed + ' / ' + model.total);
        if (justCorrected) {
          revisionCount.classList.remove('is-updated'); void revisionCount.offsetWidth;
          revisionCount.classList.add('is-updated');
        }
        revisionCount.dataset.completed = model.completed;
        cellButtons.forEach((button, i) => {
          const fixed = model.correctedSlots.includes(i), wrong = model.wrongSlots.includes(i);
          button.classList.toggle('is-fixed', fixed); button.classList.toggle('is-checked', wrong);
          button.disabled = model.status !== 'playing' || fixed || wrong;
          text(button.querySelector('.mini-compare-actual b'), fixed ? model.cells[i].expected : model.cells[i].value);
          button.setAttribute('aria-label', model.cells[i].label + ', 기준 ' + model.cells[i].expected + ', 내 자료 ' + (fixed ? '수정 완료' : model.cells[i].value));
        });
      } else {
        const player = query('.mini-office-player'), boss = query('.mini-office-boss:not(.mini-office-manager)'), manager = query('.mini-office-manager');
        const bossSight = query('.mini-office-sight.is-boss'), managerSight = query('.mini-office-sight.is-manager');
        const point = model.boss || bossAt(model.elapsedMs), mpoint = model.manager || managerAt(model.elapsedMs);
        if (player) { player.style.left = model.player.x / 8 + '%'; player.style.top = model.player.y / 4.4 + '%'; player.classList.toggle('is-moving', movement.size > 0); player.classList.toggle('is-recovering', model.elapsedMs < model.graceUntilMs); }
        if (boss) {
          boss.style.left = point.x / 8 + '%'; boss.style.top = point.y / 4.4 + '%';
          boss.classList.toggle('is-alert', !!point.alert);
          text(boss.querySelector('b'), point.alert ? '부장!!' : '부장');
        }
        if (manager) {
          manager.style.left = mpoint.x / 8 + '%'; manager.style.top = mpoint.y / 4.4 + '%';
          manager.classList.toggle('is-alert', !!mpoint.alert);
          text(manager.querySelector('b'), mpoint.alert ? '과장!!' : '과장');
        }
        for (const [sight, observer, range] of [[bossSight, point, BOSS_SPOT_RANGE], [managerSight, mpoint, MGR_SPOT_RANGE]]) {
          if (!sight) continue;
          sight.style.width = range * 2 / 8 + '%'; sight.style.left = observer.x / 8 + '%'; sight.style.top = observer.y / 4.4 + '%';
          sight.style.clipPath = 'polygon(' + sightPolygon(observer, range).map(([x, y]) => `${x.toFixed(3)}% ${y.toFixed(3)}%`).join(',') + ')';
          sight.classList.toggle('is-alert', !!observer.alert);
          sight.classList.toggle('is-recovering', model.elapsedMs < model.graceUntilMs);
        }
      }
      text(query('.mini-live'), model.message || (kind === 'alarm' ? '눈 떠. 출근해야지!' : kind === 'train' ? '저 사람, 내리려나?' : kind === 'typing' ? '세 문장만 보내면 된다.' : kind === 'revision' ? asked ? '물어보길 잘했네. 여기만 고치자.' : '아침에 물어볼걸… 전부 다시 봐야겠네.' : '조용히… 문까지만 가자.'));
    }
    function start() {
      if (destroyed || started || !['ready', 'playing'].includes(model.status)) return false;
      started = true; model.status = 'playing'; mount();
      if (kind === 'revision' && model.completed === model.total) return finish(true);
      render(); publish();
      if (inputNode) inputNode.focus({ preventScroll: true });
      if (kind === 'alarm') query('.wake-hit')?.focus({ preventScroll: true });
      return true;
    }
    function getSnapshot() { return clone(model); }
    function restore(snapshot) {
      if (destroyed || started) return false;
      try {
        const s = clone(snapshot);
        if (!s || ![VERSION, PRE_CORRIDOR_VERSION, PRE_CAPTURE_RESET_VERSION, PRE_RANDOM_ALARM_VERSION, PRE_REACTIVE_ALARM_VERSION, CHANGED_CONTENT_VERSION, ORIGINAL_VERSION, PRE_KEYBOARD_VERSION].includes(s.version) || s.kind !== kind || s.asked !== asked || !Number.isInteger(s.seed) || s.seed < 0 || s.seed > 4294967295 || !['ready', 'playing'].includes(s.status)) return false;
        if (kind === 'alarm' && s.version < PRE_CORRIDOR_VERSION || kind === 'escape' && s.version !== VERSION) return false;
        if (s.version === CHANGED_CONTENT_VERSION && ['typing', 'revision'].includes(kind)) return false;
        if (Number.isInteger(options.seed) && s.seed !== (options.seed >>> 0)) return false;
        const base = makeModel(kind, asked, s.seed);
        if (s.durationMs !== base.durationMs || s.total !== base.total || !Number.isFinite(s.elapsedMs) || s.elapsedMs < 0 || s.elapsedMs >= s.durationMs || !Number.isInteger(s.completed) || s.completed < 0 || s.completed >= s.total || !Number.isInteger(s.wrongClicks) || s.wrongClicks < 0 || s.wrongClicks > 10000 || typeof s.message !== 'string' || s.message.length > 300) return false;
        if (s.status === 'ready' && (s.elapsedMs !== 0 || s.completed !== 0)) return false;
        if (kind === 'alarm') {
          if (!Number.isInteger(s.wake) || s.wake < 0 || s.wake >= 100 || s.wake % WAKE_GAIN || s.wake !== s.completed) return false;
          if (!Number.isInteger(s.wakeClicks) || s.wakeClicks < s.wake / WAKE_GAIN || s.wakeClicks > 10000 || JSON.stringify(s.snoozes) !== JSON.stringify(base.snoozes)) return false;
          if (!Array.isArray(s.dismissedSnoozes) || new Set(s.dismissedSnoozes).size !== s.dismissedSnoozes.length || s.dismissedSnoozes.some(index => !Number.isInteger(index) || index < 0 || index >= s.snoozes.length)) return false;
          const validPointer = pointer => pointer && Number.isFinite(pointer.x) && pointer.x >= 0 && pointer.x <= 100 && Number.isFinite(pointer.y) && pointer.y >= 0 && pointer.y <= 100 && Number.isFinite(pointer.width) && pointer.width >= 8 && pointer.width <= 70 && Number.isFinite(pointer.height) && pointer.height >= 8 && pointer.height <= 45;
          if (!validPointer(s.pointer) || s.popup && (!validPointer(s.popup) || !Number.isInteger(s.popup.index) || s.popup.index < 0 || s.popup.index >= s.snoozes.length || s.dismissedSnoozes.includes(s.popup.index) || s.popup.untilMs !== s.snoozes[s.popup.index].fromMs + SNOOZE_DURATION || s.popup.untilMs <= s.elapsedMs || s.popup.untilMs > s.elapsedMs + SNOOZE_DURATION)) return false;
        }
        if (kind === 'train' && JSON.stringify(s.schedule) !== JSON.stringify(base.schedule)) return false;
        if (kind === 'typing' && (typeof s.value !== 'string' || s.value.length > 1000 || !Number.isInteger(s.submissions) || s.submissions < 0 || s.submissions > 10000)) return false;
        if (kind === 'revision') {
          if (JSON.stringify(s.cells) !== JSON.stringify(base.cells)) return false;
          const slots = value => Array.isArray(value) && new Set(value).size === value.length && value.every(i => Number.isInteger(i) && i >= 0 && i < s.cells.length);
          if (!slots(s.correctedSlots) || !slots(s.wrongSlots) || s.correctedSlots.length !== s.completed || s.correctedSlots.some(i => s.cells[i].expected === s.cells[i].value) || s.wrongSlots.some(i => s.cells[i].expected !== s.cells[i].value)) return false;
        }
        if (kind === 'escape' && (!s.player || !Number.isFinite(s.player.x) || !Number.isFinite(s.player.y) || blocked(s.player) || !Number.isInteger(s.collisions) || s.collisions < 0 || s.collisions > 10000 || !Number.isFinite(s.graceUntilMs) || s.graceUntilMs < 0 || s.graceUntilMs > s.elapsedMs + 900)) return false;
        if (kind === 'escape') {
          const b = s.boss;
          if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y)) s.boss = { x: bossAt(s.elapsedMs).x, y: bossAt(s.elapsedMs).y, alert: false, returning: false, lostMs: 0, spotted: 0 };
          else {
            const position = bossBlocked(b) ? bossAt(s.elapsedMs) : b;
            s.boss = { x: position.x, y: position.y, alert: !!b.alert, returning: !!b.returning, lostMs: Number.isFinite(b.lostMs) ? b.lostMs : 0, spotted: Number.isInteger(b.spotted) ? b.spotted : 0 };
          }
          const g = s.manager;
          if (!g || !Number.isFinite(g.x) || !Number.isFinite(g.y)) s.manager = { x: managerAt(s.elapsedMs).x, y: managerAt(s.elapsedMs).y, alert: false, returning: false, lostMs: 0, spotted: 0 };
          else s.manager = { x: g.x, y: g.y, alert: !!g.alert, returning: !!g.returning, lostMs: Number.isFinite(g.lostMs) ? g.lostMs : 0, spotted: Number.isInteger(g.spotted) ? g.spotted : 0 };
        }
        s.version = VERSION;
        model = s; completedCallback = false; releaseControls(); return true;
      } catch (_) { return false; }
    }
    function destroy() {
      if (destroyed) return;
      clearTimeout(snoozeFeedbackTimer);
      revisionLayoutMedia?.removeEventListener('change', updateRevisionColumns);
      releaseControls(); escapeControls?.abort(); destroyed = true; started = false;
      if (root) root.remove(); root = null; inputNode = null; seatButtons = []; cellButtons = [];
    }
    return { start, tick, getSnapshot, restore, destroy, releaseControls, click, input, submit, handleKey, setDirection, setComposing };
  }
  return { create, version: VERSION, sentences: SENTENCES.slice(), board: clone(BOARD), bossAt };
});
;
;
;
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const SAVE_KEY = 'boss-p5-save-v6';
  const RECORD_KEY = 'boss-p5-endings-v6';
  const SOUND_KEY = 'boss-p5-sound-v6';
  const MUSIC_KEY = 'boss-p5-music-v6';
  const NAME_KEY = 'boss-p5-name-v1';
  const DIG_CLICKS = 10;
  const BEER_CLICKS = 10;
  const AUTO_RESET_MS = 180000;
  const activeScreens = ['choice', 'result', 'mini-ready', 'mini', 'mini-result', 'ending', 'dig', 'beer'];
  const storyScreens = ['choice', 'result', 'mini-ready', 'mini-result'];
  const kinds = ['alarm', 'train', 'typing', 'revision', 'escape'];
  const miniCopy = {
    alarm: { title: '잠 깨기', context: '월요일 아침', controls: '7초', input: '마우스 클릭', guide: '노란 테두리 안을 계속 눌러 잠에서 깨자.', note: '‘5분만 더’를 누르면 게이지 20%와 시간 1초를 잃습니다.', start: '일어나기', timer: '남은 시간' },
    train: { title: '빈자리 사수', context: '출근길', controls: '15초', input: '마우스 클릭', guide: '회사까지는 앉아서 가자.', note: '빈자리가 나면 클릭하세요. 사람이 앉은 자리를 잘못 누르면 남은 시간 2초를 잃습니다.', start: '자리 잡기', timer: '도착까지' },
    typing: { title: '자료 작성', context: '오전 업무', controls: '30초', input: '키보드 입력', guide: '예시대로 써서 부장님께 보내자.', note: '세 문장을 입력하고 Enter로 전송하세요. 띄어쓰기와 마침표도 맞춰 주세요.', start: '작성 시작', timer: '제출까지' },
    revision: { title: '자료 수정', context: '오후 업무', controls: '15초', input: '마우스 클릭', guide: '기준표랑 다른 곳만 고쳐서 보내자.', note: '고칠 필요 없는 곳을 잘못 누르면 남은 시간 2초를 잃습니다.', start: '수정 시작', timer: '마감까지' },
    escape: { title: '칼퇴 작전', context: '퇴근 직전', controls: '20초', input: '방향키 또는 WASD', guide: '6시 전에 저 문만 나가면 된다.', note: '상사 눈에 띄면 쫓아옵니다. 잡히거나 가구에 부딪히면 내 자리로 돌아갑니다.', start: '퇴근하기', timer: '6시까지' }
  };
  const els = {
    stage: $('stage'), title: $('title-screen'), dialogue: $('dialogue'), receipt: $('receipt-screen'), ending: $('ending-screen'), world: $('world-view'),
    mini: $('mini-screen'), dig: $('dig-screen'), beer: $('beer-screen'), heading: $('scene-heading'), choices: $('choices'),
    choiceHeading: $('choice-heading'), prop: $('scene-prop'), pause: $('pause-overlay'),
    confirm: $('confirm-dialog'), cases: $('case-dialog'), name: $('name-dialog'), intro: $('intro-dialog'), worldFrame: document.querySelector('.world-frame'), dayTrack: $('day-track')
  };
  const mobileDayMedia = window.matchMedia('(max-width:1000px) and (hover:none) and (pointer:coarse)');
  const desktopDayMedia = window.matchMedia('(min-width:1001px)');
  let game, state, art, mini = null, miniKey = '', screenKey = '';
  let saved = null, savedAt = 0, pendingMini = null, reports = {};
  let callKey = '', digCount = 0, beerCount = 0, previousClock = performance.now();
  let windowFocused = true, ready = false, confirmAction = null, wasPaused = false;
  const music = $('music-track');
  let soundEnabled = false, musicEnabled = false, audio = null, effectsOutput = null;
  let musicUnlocked = false;
  let noiseBuffer = null, musicTarget = { vol: .42, rate: 1 };
  let ringLevel = 0, wakeLevel = 0, lastHistoryLen = 0, suppressFx = false, shownStress = null, stressAnim = 0, fogTimer = 0, muddyUntil = 0;
  try { music.preservesPitch = false; music.webkitPreservesPitch = false; } catch (_) { /* 오래된 브라우저는 음정이 그대로여도 괜찮습니다. */ }

  function read(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function write(key, value) { try { localStorage.setItem(key, value); } catch (_) { /* 저장 없이도 플레이할 수 있습니다. */ } }
  function remove(key) { try { localStorage.removeItem(key); } catch (_) {} }
  let playerName = (read(NAME_KEY) || '').trim().slice(0, 8);
  window.__playerName = playerName;
  const nm = () => playerName || '나';
  const who = speaker => speaker === '나' ? nm() : speaker;
  function say(text) {
    let out = String(text == null ? '' : text);
    out = playerName ? out.replace(/\{이름\}/g, playerName) : out.replace(/\{이름\}( 씨)?,? ?/g, '');
    if (playerName) out = out.replace(/^나 “/gm, playerName + ' “');
    return out;
  }
  function error(message) {
    $('error-message').textContent = typeof message === 'string' ? message : '장면을 불러오지 못했습니다. 다시 시도해 주세요.';
    ready = false; els.dayTrack.hidden = true; $('error-overlay').hidden = false; $('loading-note').hidden = true;
  }
  $('reload-button').addEventListener('click', () => location.reload());
  if (!window.BossStory || !window.BossMinigames || !window.BossArtwork || !window.BossOutcome) { error('게임 파일을 불러오지 못했습니다. 페이지를 새로고침해 주세요.'); return; }
  game = window.BossStory.createGame(); state = game.getState();
  soundEnabled = read(SOUND_KEY) !== 'off';
  musicEnabled = read(MUSIC_KEY) !== 'off';

  function musicMood() {
    const burialScene = state.screen === 'dig' || (state.screen === 'ending' && state.ending && state.ending.id === 'burial');
    if (state.stage === 'burial-blackout') return { vol: .12, rate: .8 };
    if (burialScene) return { vol: .07, rate: .82 };          // 달콤한 배경 음악이 느리고 어둡게 가라앉습니다.
    const base = state.screen === 'mini' ? .32 : .42;
    if (performance.now() < muddyUntil) return { vol: base * .4, rate: .84 };  // 스트레스가 오른 직후: 테이프가 늘어진 듯
    return { vol: base, rate: 1 };
  }
  function syncMusic() {
    if (!musicEnabled || !musicUnlocked || !windowFocused || document.hidden || state.paused) {
      music.pause();
      return;
    }
    musicTarget = musicMood();
    if (music.paused) { music.volume = musicTarget.vol; music.playbackRate = musicTarget.rate; music.play().catch(() => {}); }
  }
  setInterval(() => {
    if (music.paused) return;
    const dv = musicTarget.vol - music.volume, dr = musicTarget.rate - music.playbackRate;
    music.volume = Math.abs(dv) < .004 ? musicTarget.vol : Math.max(0, Math.min(1, music.volume + dv * .22));
    music.playbackRate = Math.abs(dr) < .004 ? musicTarget.rate : music.playbackRate + dr * .22;
    if (muddyUntil && performance.now() >= muddyUntil) { muddyUntil = 0; musicTarget = musicMood(); }
  }, 50);

  const soundCues = {
    click: { notes: [440], wave: 'triangle', gain: .045, length: .065, bend: .66 },
    correct: { notes: [660, 880], wave: 'sine', gain: .050, length: .16, step: .055 },
    success: { notes: [523, 659, 784, 1047], wave: 'sine', gain: .054, length: .29, step: .085 },
    relief: { notes: [587, 740, 880], wave: 'sine', gain: .038, length: .32, step: .085 },
    alert: { notes: [932, 659], wave: 'square', gain: .030, length: .13, step: .08, bend: .8 },
    penalty: { notes: [196, 139, 104], wave: 'sawtooth', gain: .036, length: .15, step: .07 },
    wrong: { notes: [252, 168], wave: 'triangle', gain: .041, length: .095, step: .06 },
    paper: { notes: [830, 650], wave: 'triangle', gain: .028, length: .06, step: .03, bend: .55 },
    door: { notes: [178, 120], wave: 'triangle', gain: .044, length: .13, step: .065, bend: .64 },
    train: { notes: [392, 523], wave: 'sine', gain: .043, length: .21, step: .11 },
    message: { notes: [587, 784], wave: 'sine', gain: .039, length: .14, step: .075 },
    coffee: { notes: [523, 659, 880], wave: 'sine', gain: .036, length: .24, step: .085 },
    phone: { notes: [988, 784, 988, 784, 988, 784], wave: 'sine', gain: .04, length: .1, step: .13 },
    blackout: { notes: [196, 123], wave: 'triangle', gain: .066, length: .32, step: .14, bend: .71 }
  };

  function ensureAudio() {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      const bus = audio.createGain();
      const limiter = audio.createDynamicsCompressor();
      bus.gain.value = 2.6;
      limiter.threshold.value = -13;
      limiter.knee.value = 9;
      limiter.ratio.value = 4;
      limiter.attack.value = .003;
      limiter.release.value = .14;
      bus.connect(limiter);
      limiter.connect(audio.destination);
      effectsOutput = bus;
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    return audio;
  }
  function voice(o) {
    const at = audio.currentTime + (o.at || 0), len = o.len || .3;
    const osc = audio.createOscillator(), amp = audio.createGain();
    let tail = osc;
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), at + len);
    if (o.filter) {
      const f = audio.createBiquadFilter();
      f.type = o.filter.type || 'lowpass'; f.Q.value = o.filter.q || 1;
      f.frequency.setValueAtTime(o.filter.from, at);
      if (o.filter.peak) { f.frequency.linearRampToValueAtTime(o.filter.peak, at + len * .4); f.frequency.linearRampToValueAtTime(o.filter.from, at + len); }
      osc.connect(f); tail = f;
    }
    let lfo = null, lfoGain = null;
    if (o.vibrato) {
      lfo = audio.createOscillator(); lfoGain = audio.createGain();
      lfo.frequency.value = o.vibrato[0]; lfoGain.gain.value = o.vibrato[1];
      lfo.connect(lfoGain); lfoGain.connect(osc.frequency); lfo.start(at); lfo.stop(at + len + .05);
    }
    amp.gain.setValueAtTime(.0005, at);
    amp.gain.linearRampToValueAtTime(o.gain, at + (o.attack || .01));
    amp.gain.exponentialRampToValueAtTime(.0005, at + len);
    tail.connect(amp); amp.connect(effectsOutput);
    osc.onended = () => { osc.disconnect(); amp.disconnect(); if (lfo) { lfo.disconnect(); lfoGain.disconnect(); } };
    osc.start(at); osc.stop(at + len + .02);
  }
  function noise(o) {
    if (!noiseBuffer) {
      noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const at = audio.currentTime + (o.at || 0), len = o.len || .2;
    const src = audio.createBufferSource(), f = audio.createBiquadFilter(), amp = audio.createGain();
    src.buffer = noiseBuffer; src.loop = true;
    f.type = o.type || 'lowpass'; f.Q.value = o.q || .7;
    f.frequency.setValueAtTime(o.from, at);
    if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), at + len);
    amp.gain.setValueAtTime(.0005, at);
    amp.gain.linearRampToValueAtTime(o.gain, at + (o.attack || .012));
    amp.gain.exponentialRampToValueAtTime(.0005, at + len);
    src.connect(f); f.connect(amp); amp.connect(effectsOutput);
    src.onended = () => { src.disconnect(); f.disconnect(); amp.disconnect(); };
    src.start(at, Math.random() * .5); src.stop(at + len + .02);
  }
  const darkCues = {
    stressUp() {
      [[311, 0, .26], [293, .29, .26], [277, .58, .26]].forEach(([freq, at, len]) =>
        voice({ type: 'sawtooth', freq, to: freq * .96, at, len, gain: .05, attack: .03,
          filter: { from: 380, peak: 1250, q: 5 } }));
      voice({ type: 'sawtooth', freq: 262, to: 190, at: .88, len: 1.05, gain: .055, attack: .05,
        vibrato: [5.5, 7], filter: { from: 420, peak: 900, q: 4 } });
      voice({ type: 'triangle', freq: 98, at: 0, len: 1.7, gain: .05, attack: .08 });
      voice({ type: 'triangle', freq: 104, at: 0, len: 1.7, gain: .05, attack: .08 });
      voice({ type: 'triangle', freq: 139, at: .05, len: 1.5, gain: .03, attack: .08 });
      voice({ type: 'sine', freq: 95, to: 38, at: 0, len: .28, gain: .12, attack: .004 });
    },
    burialEnd() {
      voice({ type: 'sawtooth', freq: 55, at: 0, len: 3.2, gain: .06, attack: .5, filter: { from: 150, q: 1 } });
      voice({ type: 'sawtooth', freq: 58.3, at: 0, len: 3.2, gain: .06, attack: .5, filter: { from: 150, q: 1 } });
      [0, 1.3].forEach(at => {
        voice({ type: 'sine', freq: 196, at, len: 2.1, gain: .055, attack: .006 });
        voice({ type: 'sine', freq: 207.6, at, len: 2.1, gain: .05, attack: .006 });
        voice({ type: 'sine', freq: 98, to: 90, at, len: 2.3, gain: .07, attack: .006 });
      });
      noise({ type: 'bandpass', from: 420, to: 180, q: 1.2, len: 3, gain: .028, attack: .6 });
    },
    dig() {
      const low = 1 - Math.min(digCount, 9) * .035;
      noise({ type: 'lowpass', from: 1100 * low, to: 260, q: .8, len: .24, gain: .16, attack: .006 });
      noise({ type: 'bandpass', from: 2400, to: 900, q: .9, len: .1, gain: .035, attack: .003, at: .02 });
      voice({ type: 'sine', freq: 118 * low, to: 46, len: .2, gain: .16, attack: .004 });
    },
    ring() {
      const g = .026 + ringLevel * .05;
      for (let i = 0; i < 4; i++) voice({ type: 'square', freq: 1760, len: .06, gain: g, at: i * .1, attack: .002 });
      if (ringLevel > .45) for (let i = 0; i < 4; i++) voice({ type: 'square', freq: 1865, len: .06, gain: g * .8, at: i * .1 + .02, attack: .002 });
    },
    wake() {
      noise({ type: 'bandpass', from: 1800, to: 700, q: .9, len: .12, gain: .05, attack: .004 });
      voice({ type: 'triangle', freq: 200 + wakeLevel * 280, to: 260 + wakeLevel * 360, len: .11, gain: .1, attack: .004 });
    },
    hit() {
      noise({ type: 'lowpass', from: 1500, to: 300, q: .8, len: .12, gain: .14, attack: .003 });
      voice({ type: 'triangle', freq: 330, to: 110, len: .14, gain: .14, attack: .003 });
    },
    tick() { voice({ type: 'square', freq: 880, len: .05, gain: .05, attack: .002 }); },
    tickUrgent() { voice({ type: 'square', freq: 1180, len: .06, gain: .08, attack: .002 }); voice({ type: 'square', freq: 740, len: .07, gain: .06, at: .1, attack: .002 }); },
    canOpen() {
      noise({ type: 'highpass', from: 5200, to: 2600, q: .7, len: .09, gain: .09, attack: .002 });
      voice({ type: 'square', freq: 1500, to: 900, len: .05, gain: .05, attack: .002, at: .02 });
      noise({ type: 'highpass', from: 3800, to: 6200, q: .6, len: .55, gain: .05, attack: .02, at: .12 });
    },
    gulp() {
      const base = 150 + Math.random() * 40;
      voice({ type: 'sine', freq: base * 2.1, to: base * .9, len: .1, gain: .2, attack: .004 });
      voice({ type: 'sine', freq: base * 1.7, to: base * .7, at: .12, len: .14, gain: .22, attack: .004 });
      noise({ type: 'bandpass', from: 700, to: 260, q: 3.5, len: .26, gain: .05, attack: .004 });
      voice({ type: 'triangle', freq: base * .55, to: base * .4, at: .06, len: .2, gain: .08, attack: .01 });
    },
    gulpFinal() {
      darkCues.gulp();
      voice({ type: 'sine', freq: 330, to: 150, at: .3, len: .16, gain: .2, attack: .004 });
      voice({ type: 'sine', freq: 260, to: 120, at: .5, len: .2, gain: .2, attack: .004 });
      voice({ type: 'sawtooth', freq: 110, to: 72, at: .8, len: .55, gain: .06, attack: .05, filter: { from: 500, q: 1 } });
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => voice({ type: 'triangle', freq, at: 1.15 + i * .1, len: .5, gain: .08, attack: .005 }));
    },
    'dig-final'() {
      noise({ type: 'lowpass', from: 900, to: 150, q: .8, len: .6, gain: .2, attack: .008 });
      voice({ type: 'sine', freq: 84, to: 30, len: .55, gain: .22, attack: .004 });
      voice({ type: 'sawtooth', freq: 49, at: .12, len: 1.8, gain: .045, attack: .25, filter: { from: 120, q: 1 } });
      noise({ type: 'bandpass', from: 360, to: 160, q: 1.2, at: .15, len: 1.6, gain: .02, attack: .35 });
    }
  };

  function sound(kind) {
    if (!soundEnabled || document.hidden || !windowFocused) return;
    if (kind === 'failure') kind = 'stressUp';     // 미니게임 실패도 같은 '나쁜 소리'
    try {
      ensureAudio();
      if (darkCues[kind]) { darkCues[kind](); return; }
      const now = audio.currentTime;
      const cue = soundCues[kind] || soundCues.wrong;
      cue.notes.forEach((note, index) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const at = now + index * (cue.step || 0);
        oscillator.type = cue.wave;
        oscillator.frequency.setValueAtTime(note, at);
        if (cue.bend) oscillator.frequency.exponentialRampToValueAtTime(Math.max(28, note * cue.bend), at + cue.length);
        gain.gain.setValueAtTime(.0005, at);
        gain.gain.linearRampToValueAtTime(cue.gain, at + .008);
        gain.gain.exponentialRampToValueAtTime(.0005, at + cue.length);
        oscillator.connect(gain);
        gain.connect(effectsOutput);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        oscillator.start(at);
        oscillator.stop(at + cue.length + .012);
      });
    } catch (_) { /* 소리 없이도 모양과 문구로 결과를 알립니다. */ }
  }
  function records() {
    try { const value = JSON.parse(read(RECORD_KEY) || '[]'); return Array.isArray(value) ? value.filter(x => ['safe', 'burial'].includes(x)) : []; }
    catch (_) { return []; }
  }
  function rememberEnding(id) { const old = records(); if (!old.includes(id)) { old.push(id); write(RECORD_KEY, JSON.stringify(old)); } }
  function hasFocus() { return ready && windowFocused && !document.hidden; }
  function canPlay() { return hasFocus() && !state.paused && !els.confirm.open && !els.cases.open && !els.name.open && !els.intro.open; }
  function menuStatus() {
    const homeButton = $('home-button');
    homeButton.textContent = state.screen === 'title' ? '어느 평범한 월요일' : '시작 화면';
    homeButton.disabled = state.screen === 'title';
    homeButton.setAttribute('aria-label', homeButton.disabled ? '어느 평범한 월요일' : '처음으로 · 진행을 저장하고 시작 화면으로');
    $('continue-button').hidden = !saved; $('continue-button').disabled = !ready;
    $('start-button').disabled = !ready; $('case-button').disabled = !ready;
    $('save-hint').textContent = saved ? '이전 플레이 기록이 있습니다.' : '';
    $('sound-button').setAttribute('aria-pressed', String(soundEnabled));
    $('sound-button').title = soundEnabled ? '효과음 켜짐' : '효과음 꺼짐';
    $('music-button').setAttribute('aria-pressed', String(musicEnabled));
    $('music-button').title = musicEnabled ? '배경 음악 켜짐' : '배경 음악 꺼짐';
  }
  function miniOptions(s) {
    const c = s.mini || {};
    return { kind: c.kind, asked: !!c.asked, seed: c.seed, durationMs: c.durationMs, total: c.total, difficulty: c.difficulty };
  }
  function validateSaved(candidate) {
    if (!candidate || candidate.uiVersion !== 6 || !candidate.story) return false;
    const probe = window.BossStory.createGame();
    if (!probe.restore(candidate.story)) return false;
    const s = probe.getState();
    if (!activeScreens.includes(s.screen)) return false;
    if (s.screen === 'mini') {
      if (!candidate.mini || candidate.mini.kind !== s.mini.kind || candidate.mini.status !== 'playing' || candidate.mini.seed !== s.mini.seed) return false;
      const trial = window.BossMinigames.create(miniOptions(s));
      let valid = false;
      try { valid = trial.restore(candidate.mini); } finally { trial.destroy(); }
      if (!valid) return false;
    }
    if (candidate.digCount != null && (!Number.isInteger(candidate.digCount) || candidate.digCount < 0 || candidate.digCount > DIG_CLICKS)) return false;
    return true;
  }
  try {
    const raw = read(SAVE_KEY);
    if (raw) { const candidate = JSON.parse(raw); if (validateSaved(candidate)) saved = candidate; else remove(SAVE_KEY); }
  } catch (_) { remove(SAVE_KEY); }
  function persist(force) {
    if (!activeScreens.includes(state.screen)) return;
    const now = performance.now(); if (!force && now - savedAt < 350) return; savedAt = now;
    saved = { uiVersion: 6, story: game.exportState(), mini: state.screen === 'mini' && mini ? mini.getSnapshot() : null,
      digCount, beerCount, reports };
    write(SAVE_KEY, JSON.stringify(saved));
  }
  function destroyMini() { if (mini) mini.destroy(); mini = null; miniKey = ''; clearPenalty(); els.mini.classList.remove('is-urgent-screen', 'is-warn-screen'); miniProgress.lastSec = null; }
  els.world.addEventListener('animationend', event => {
    if (event.animationName === 'revision-clear-flash' && event.target === els.worldFrame) els.world.classList.remove('is-revision-complete');
  });
  function miniProgress(progress) {
    const c = miniCopy[progress.kind || (state.mini && state.mini.kind)] || miniCopy.train;
    const remaining = Math.max(0, Number(progress.remainingMs) || 0);
    $('mini-time').textContent = (remaining / 1000).toFixed(1);
    const timer = $('mini-time').closest('.timer');
    const urgent = remaining < 3000 && remaining > 0, warn = remaining >= 3000 && remaining < 6000;
    timer.classList.toggle('is-urgent', urgent); timer.classList.toggle('is-warn', warn);
    els.mini.classList.toggle('is-urgent-screen', urgent); els.mini.classList.toggle('is-warn-screen', warn);
    const sec = Math.ceil(remaining / 1000);
    if ((urgent || warn) && sec !== miniProgress.lastSec && state.screen === 'mini') sound(urgent ? 'tickUrgent' : 'tick');
    miniProgress.lastSec = sec;
    timer.style.setProperty('--timer-left', (remaining / (progress.durationMs || 15000) * 100) + '%');
    $('timer-label').textContent = c.timer;
    const isEscape = state.mini && state.mini.kind === 'escape';
    els.mini.dataset.game = progress.kind;
    $('mini-game-clock').hidden = !isEscape;
    if (isEscape) $('mini-game-clock').textContent = progress.gameClock || '17:59:' + String(40 + Math.min(19, Math.floor((20000 - remaining) / 1000))).padStart(2, '0');
  }
  function createMini() {
    const key = String(state.sequenceId); if (mini && miniKey === key) return;
    destroyMini(); const config = miniOptions(state);
    const runtime = window.BossMinigames.create(Object.assign({}, config, {
      container: $('mini-container'), isActive: () => state.screen === 'mini' && canPlay(),
      onProgress: miniProgress, onLayout: fitLayout, onFeedback: (kind, info) => { if (kind === 'penalty') showPenalty(info && info.ms); if (kind === 'ring') ringLevel = (info && info.level) || 0; if (kind === 'wake') wakeLevel = (info && info.level) || 0; sound(kind); },
      onComplete: (success, report) => {
        if (report && typeof report === 'object') reports[config.kind] = report;
        if (state.screen === 'mini' && canPlay()) {
          game.finishMini(success);
          if (success && config.kind === 'revision' && state.stage === 'after-revision') {
            els.world.classList.remove('is-revision-complete'); void els.worldFrame.offsetWidth;
            els.world.classList.add('is-revision-complete');
          }
        }
      }
    }));
    mini = runtime; miniKey = key;
    if (pendingMini) {
      const candidate = pendingMini; pendingMini = null;
      if (!runtime.restore(candidate)) { error('저장 기록을 불러오지 못했습니다. 새로 시작해 주세요.'); return; }
    }
    runtime.start();
  }
  function sceneFor(s) {
    if (s.screen === 'title' || s.screen === 'receipt') return s.screen;
    if (s.screen === 'dig') return 'burial';
    if (s.screen === 'beer') return 'beer';
    if (s.screen === 'ending') return s.ending.id === 'burial' ? 'burial' : s.beerCompleted ? 'beer' : 'safe';
    if (s.screen === 'choice') return { elevator: 'elevator', question: 'work', help: 'coworker' }[s.choice.id];
    if (['mini-ready', 'mini', 'mini-result'].includes(s.screen)) return { alarm: 'home', train: 'train', typing: 'work', revision: 'revision', escape: 'last' }[s.mini.kind];
    const storyScenes = { home: 'home', 'wait-elevator': 'elevator', 'after-elevator': s.flags.route === 'taxi' ? 'taxi' : 'elevator',
      'after-question': 'work', 'limit-question': 'work', 'after-help': 'coworker', 'coffee-offer': 'coffee', 'after-coffee': 'coffee' };
    return storyScenes[s.stage] || s.frame?.scene || 'work';
  }
  function renderProp(frame) {
    els.prop.replaceChildren(); els.prop.hidden = true;
    if (!frame) return;
    if (!frame.message) return;
    const box = document.createElement('div'); box.className = 'message-prop';
    const from = document.createElement('p'); from.className = 'prop-from'; from.textContent = frame.message.from || '메시지';
    const line = document.createElement('p'); line.textContent = say(frame.message.text || '');
    box.append(from, line); els.prop.append(box); els.prop.hidden = false;
  }
  function renderChoices(choice) {
    els.choices.replaceChildren();
    const worldOptions = $('world-options');
    worldOptions.replaceChildren();
    if (!choice) return;
    const targets = window.BossArtwork.choiceTargets?.[choice.id];
    let previewIndex = -1;
    const showPreview = index => {
      previewIndex = index;
      for (const [position, hotspot] of [...worldOptions.children].entries()) hotspot.classList.toggle('is-preview', position === index);
      art?.setPreview(index);
    };
    choice.options.forEach((option, index) => {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'choice-button';
      const marker = document.createElement('span'); marker.className = 'choice-mark'; marker.textContent = index === 0 ? 'A' : 'B'; marker.setAttribute('aria-hidden', 'true');
      const copy = document.createElement('span'), label = document.createElement('span'); label.className = 'choice-label'; label.textContent = option.label; copy.append(label);
      button.append(marker, copy);
      const preview = () => { if (canPlay()) showPreview(index); };
      const clearPreview = () => { if (previewIndex === index) showPreview(-1); };
      const bindChoice = element => {
        element.addEventListener('pointerenter', preview);
        element.addEventListener('pointerleave', clearPreview);
        element.addEventListener('focus', preview);
        element.addEventListener('blur', clearPreview);
        element.addEventListener('click', () => { if (canPlay()) game.choose(index); });
      };
      bindChoice(button);
      els.choices.append(button);
      if (targets?.[index]) {
        const hotspot = document.createElement('button');
        const [x, y, width, height] = targets[index].bounds;
        hotspot.type = 'button';
        hotspot.className = 'world-choice';
        hotspot.tabIndex = -1;
        hotspot.setAttribute('aria-label', option.label);
        Object.assign(hotspot.style, { left: x + '%', top: y + '%', width: width + '%', height: height + '%' });
        const badge = document.createElement('span');
        badge.textContent = index === 0 ? 'A' : 'B';
        badge.setAttribute('aria-hidden', 'true');
        hotspot.append(badge);
        bindChoice(hotspot);
        worldOptions.append(hotspot);
      }
    });
  }
  function clearPenalty() {
    clearTimeout(showPenalty.timer); showPenalty.timer = 0;
    const chip = $('timer-penalty'); chip.textContent = ''; chip.classList.remove('is-shown');
    chip.closest('.timer').classList.remove('is-hit');
  }
  $('timer-penalty').addEventListener('animationend', event => {
    if (event.animationName === 'penalty-pop') clearPenalty();
  });
  function showPenalty(ms = 2000) {
    if (state.screen !== 'mini') return;
    const chip = $('timer-penalty'), box = chip.closest('.timer');
    chip.textContent = `${ms / 1000}초 감소`;
    chip.classList.remove('is-shown'); box.classList.remove('is-hit'); void chip.offsetWidth;
    chip.classList.add('is-shown'); box.classList.add('is-hit');
    clearTimeout(showPenalty.timer); showPenalty.timer = setTimeout(() => box.classList.remove('is-hit'), 600);
  }
  function updatePortraits() {
    const mood = state.condition ? state.condition.level : 'calm';
    const speaker = state.choice?.speaker || state.frame?.speaker || '나';  // 얼굴 종류는 원래 화자 기준
    const kind = speaker === '부장' ? 'boss' : speaker === '지수' ? 'jisoo' : 'player';
    const faces = [['self-portrait', kind], ['mini-portrait', 'player'], ['status-portrait', 'player']];
    for (const [id, variant] of faces) {
      const portrait = $(id);
      const faceMood = variant === 'player' ? mood : '';
      portrait.dataset.mood = faceMood;
      if (id !== 'self-portrait') portrait.setAttribute('aria-label', '주인공 상태 · ' + state.condition.line);
      portrait.firstElementChild.style.backgroundImage = 'url(' + window.BossArtwork.sprite(variant, true, faceMood) + ')';
    }
  }
  function renderReceipt(s) {
    const first = s.history[0];
    const initial = first ? first.stressBefore : s.stress;
    const list = $('receipt-history');
    list.replaceChildren();
    function addRow(label, value) {
      const row = document.createElement('li');
      const name = document.createElement('span');
      const points = document.createElement('b');
      name.textContent = label;
      points.textContent = value;
      row.append(name, points);
      list.append(row);
    }
    addRow(s.caseId ? '장면 시작' : '오늘 아침', initial + '점');
    const choiceLabels = {
      elevator: ['엘리베이터 대기', '계단으로 출근'],
      question: ['업무 기준 질문', '바로 업무 시작'],
      help: ['지수 도와주기', '내 업무 먼저']
    };
    const activityLabels = { alarm: '잠 깨기', train: '지하철 자리', typing: '자료 작성', revision: '자료 수정', coffee: '지수의 커피', escape: '퇴근 시도' };
    s.history.forEach(entry => {
      let label = entry.type === 'choice' ? choiceLabels[entry.id][entry.index] : activityLabels[entry.id] || entry.title;
      if (typeof entry.success === 'boolean') label += entry.success ? ' 성공' : ' 실패';
      const delta = entry.actualDelta;
      addRow(label, (delta > 0 ? '+' : '') + delta);
    });
    $('receipt-ending').textContent = window.BossOutcome.receiptLabel(s.ending.id, s.flags.leftOnTime === false);
    $('receipt-relationship').hidden = !window.BossOutcome.relationship(s.flags.helped === true, s.ending.id);
    window.EndingCard?.prepare({
      name: playerName || '나', ending: s.ending.id, stress: s.stress, clock: s.clock,
      helped: s.flags.helped === true, late: s.flags.leftOnTime === false,
      choices: [s.flags.route, s.flags.asked, s.flags.helped],
      minis: kinds.map(kind => s.miniResults[kind]), playedAt: Date.now(), mode: s.caseId ? 'case' : 'story'
    });
    receiptFx(s.stress, s.ending.id);
    $('receipt-title').focus({ preventScroll: true });
    saved = null; remove(SAVE_KEY);
  }
  let receiptRaf = 0;
  function receiptFx(score, endingId) {
    const tier = window.BossOutcome.rating(score, endingId);
    els.receipt.dataset.tier = tier.id; els.stage.dataset.tier = tier.id;
    $('receipt-stamp').textContent = tier.stamp; $('receipt-verdict').textContent = tier.verdict;
    const stamp = $('receipt-stamp'); stamp.classList.remove('is-stamped'); void stamp.offsetWidth; stamp.classList.add('is-stamped');
    const scoreEl = $('receipt-score'), meter = $('receipt-level');
    cancelAnimationFrame(receiptRaf);
    meter.style.width = '0%';
    if (reducedMotion) { scoreEl.textContent = score; meter.style.width = score + '%'; }
    else {
      scoreEl.textContent = '0';
      requestAnimationFrame(() => requestAnimationFrame(() => { meter.style.width = score + '%'; }));
      const t0 = performance.now(), dur = 1300;
      const tick = now => {
        const k = Math.min(1, (now - t0) / dur), ease = 1 - Math.pow(1 - k, 3);
        scoreEl.textContent = Math.round(score * ease);
        if (k < 1) receiptRaf = requestAnimationFrame(tick); else scoreEl.textContent = score;
      };
      receiptRaf = requestAnimationFrame(tick);
    }
    const box = $('receipt-fx'); box.replaceChildren();
    const extreme = tier.id === 'great' || tier.id === 'worst';
    if (!reducedMotion && extreme) {
      const good = tier.id === 'great', count = good ? 54 : 46;
      const palette = good ? ['#ffd45a', '#8fe2c2', '#ff9fb4', '#fff3b0', '#9fd2ff'] : ['#d8344a', '#4a2a33', '#8a8a96', '#2c1c24'];
      for (let i = 0; i < count; i++) {
        const piece = document.createElement('i');
        piece.className = good ? 'confetti' : 'ash';
        piece.style.cssText = '--x:' + (Math.random() * 100).toFixed(1) + '%;--d:' + (Math.random() * 2.4).toFixed(2) + 's;--t:' + (2.2 + Math.random() * 2.6).toFixed(2) + 's;--r:' + Math.round(Math.random() * 720 - 360) + 'deg;--c:' + palette[i % palette.length] + ';--s:' + (5 + Math.random() * 8).toFixed(1) + 'px;';
        box.append(piece);
      }
    } else if (!reducedMotion) {
      const particles = {
        good: { className: 'receipt-ribbon', count: 40, colors: ['#f5cf83', '#dec1d4', '#c6e6db', '#fff4c9'], seconds: 2.6 },
        mid: { className: 'receipt-spark', count: 36, colors: ['#a67ba3', '#dcb7d3', '#fff0ba'], seconds: 1.9 },
        edge: { className: 'tension-mote', count: 32, colors: ['#795c78', '#ad8198', '#d6bac7'], seconds: 1.5 }
      }[tier.id];
      for (let index = 0; index < particles.count; index++) {
        const piece = document.createElement('i'); piece.className = particles.className;
        piece.style.cssText = `--x:${(Math.random() * 100).toFixed(1)}%;--y:${(10 + Math.random() * 78).toFixed(1)}%;--d:${(index % 6 * .12).toFixed(2)}s;--t:${(particles.seconds + Math.random() * 1.4).toFixed(2)}s;--r:${Math.round(Math.random() * 120 - 60)}deg;--c:${particles.colors[index % particles.colors.length]};--s:${(6 + Math.random() * 6).toFixed(1)}px;`;
        box.append(piece);
      }
    }
    sound({ great: 'relief', good: 'relief', mid: 'paper', edge: 'alert', worst: 'stressUp' }[tier.id]);
  }
  function renderEnding(s) {
    const e = s.ending;
    els.stage.dataset.ending = e.id;
    els.stage.dataset.endingMood = e.id === 'burial' ? 'burial' : window.BossOutcome.rating(s.stress, e.id).id;
    $('ending-clock').textContent = s.clock;
    $('ending-clock-label').textContent = e.id === 'burial' ? '마지막 시각' : '퇴근 시각';
    $('ending-title').textContent = e.title;
    $('ending-subtitle').textContent = e.subtitle;
    $('ending-subtitle').hidden = !e.subtitle;
    $('ending-line').textContent = say(e.text);
    const call = $('ending-call');
    call.hidden = !e.call;
    if (e.call) {
      $('ending-call-name').textContent = e.call.name; $('ending-call-line').textContent = e.call.line;
      if (callKey !== s.sequenceId) { callKey = s.sequenceId; if (!suppressFx) sound('phone'); }
    }
    const needsDig = e.id === 'burial' && !s.digCompleted;
    const needsBeer = e.id === 'safe' && !s.beerCompleted;
    $('dig-button').hidden = !needsDig;
    $('beer-button').hidden = !needsBeer;
    $('view-receipt').hidden = needsDig || needsBeer;
    rememberEnding(e.id);
    $('ending-title').focus({ preventScroll: true });
  }
  function renderBeer(fresh) {
    art?.setBeer(beerCount);
    if (fresh) { beerCount = Math.min(beerCount, BEER_CLICKS); }
    const done = beerCount >= BEER_CLICKS;
    $('beer-count').textContent = beerCount + ' / ' + BEER_CLICKS;
    $('beer-meter').value = beerCount;
    $('beer-ground').disabled = state.paused || done;
    $('beer-hint').textContent = done ? '크으… 다 마셨다.' : beerCount ? '한 모금 더' : '한 모금 마시기';
    $('beer-skip-button').textContent = done ? '잔을 내려놓는다' : '넘기기';
    $('beer-skip-button').disabled = done && Boolean(art?.isInteracting?.());
    $('beer-tool-label').textContent = done ? '오늘은 이걸로 끝.' : '캐릭터를 클릭하면 맥주를 한 모금 마십니다.';
  }
  const gulpWords = ['꼴깍!', '꿀꺽', '꼴깍꼴깍', '캬~', '꼴깍!', '꿀꺽꿀꺽', '크으~', '꼴깍!', '쭈욱', '꼴깍꼴깍'];
  function gulpPop(done) {
    const layer = $('gulp-layer'), pop = document.createElement('span');
    pop.className = 'gulp-pop' + (done ? ' is-final' : '');
    pop.textContent = done ? '크으— 이거지!' : gulpWords[(beerCount - 1) % gulpWords.length];
    pop.style.setProperty('--dx', Math.round(Math.random() * 120 - 60) + 'px');
    pop.style.setProperty('--rot', Math.round(Math.random() * 24 - 12) + 'deg');
    layer.append(pop); setTimeout(() => pop.remove(), 1100);
  }
  function renderDig() {
    art?.setDig(digCount);
    $('dig-count').textContent = digCount + ' / ' + DIG_CLICKS;
    $('dig-meter').value = digCount;
    $('dig-ground').disabled = state.paused || digCount >= DIG_CLICKS;
    $('dig-hint').textContent = digCount >= DIG_CLICKS ? '끝났다.' : '흙을 덮는다';
    $('dig-skip-button').textContent = digCount >= DIG_CLICKS ? '삽을 내려놓는다' : '넘기기';
    $('dig-skip-button').disabled = digCount >= DIG_CLICKS && Boolean(art?.isInteracting?.());
    $('dig-tool-label').textContent = digCount >= DIG_CLICKS ? '이제 가자.' : '화단을 눌러 흙 덮기';
  }
  const stressLevel = v => v >= 81 ? 'edge' : v >= 61 ? 'tired' : 'calm';
  function paintStress(value) {
    const shown = Math.round(value), level = stressLevel(value);
    $('stress-value').textContent = shown; $('mini-stress-value').textContent = shown;
    $('stress-fill').style.width = value + '%'; $('mini-stress-fill').style.width = value + '%';
    $('stress-readout').dataset.level = level; $('mini-stress').dataset.level = level;
    $('stress-readout').setAttribute('aria-valuenow', String(shown));
  }
  function clearStressDelta() {
    for (const id of ['stress-delta', 'mini-stress-delta']) {
      const chip = $(id); chip.classList.remove('is-shown'); chip.textContent = '';
    }
  }
  function flashDelta(delta) {
    clearStressDelta();
    const chip = $(state.screen === 'mini' ? 'mini-stress-delta' : 'stress-delta');
    chip.textContent = delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
    chip.className = 'stress-delta ' + (delta > 0 ? 'is-up' : 'is-down');
    void chip.offsetWidth; chip.classList.add('is-shown');
  }
  function syncStress(value, instant, change) {
    if (shownStress === null || instant) {
      cancelAnimationFrame(stressAnim); shownStress = value; paintStress(value); return;
    }
    const from = shownStress, delta = value - from, began = performance.now();
    if (change) flashDelta(change);
    cancelAnimationFrame(stressAnim);
    if (reducedMotion || delta === 0) { shownStress = value; paintStress(value); return; }
    const step = now => {
      const t = Math.min(1, (now - began) / 900), eased = 1 - Math.pow(1 - t, 3);
      shownStress = from + delta * eased; paintStress(shownStress);
      if (t < 1) stressAnim = requestAnimationFrame(step); else { shownStress = value; paintStress(value); }
    };
    stressAnim = requestAnimationFrame(step);
  }
  function stressFog(delta) {
    const fog = $('stress-fog');
    fog.style.setProperty('--fog', String(Math.max(.55, Math.min(1, .5 + delta / 40))));
    fog.classList.remove('is-on'); void fog.offsetWidth; fog.classList.add('is-on');
    clearTimeout(fogTimer); fogTimer = setTimeout(() => fog.classList.remove('is-on'), 2800);
    els.stage.classList.remove('is-heavy'); void els.stage.offsetWidth; els.stage.classList.add('is-heavy');
    muddyUntil = performance.now() + 2200; syncMusic();
  }
  function reportLine(s) {
    if (!s.mini || !reports[s.mini.kind]) return '';
    const r = reports[s.mini.kind];
    if (s.mini.kind === 'typing') return '완성한 문장 ' + (r.completed || 0) + ' / 3';
    if (s.mini.kind === 'revision') return '수정한 부분 ' + (r.completed || 0) + ' / ' + (r.total || s.mini.total || 0);
    if (s.mini.kind === 'alarm') return s.miniResults.alarm ? '기상 성공' : '기상 실패';
    if (s.mini.kind === 'train') return s.miniResults.train ? '자리 확보' : '입석 당첨';
    return '';
  }
  function render(nextState) {
    if (state.screen !== nextState.screen) clearStressDelta();
    state = nextState;
    if (state.screen !== 'mini') ringLevel = 0;
    const key = state.screen + ':' + state.sequenceId;
    const changed = key !== screenKey;
    if (changed) { screenKey = key; els.world.classList.remove('is-revision-complete'); }
    let stressEntry = null;
    if (state.screen === 'title') lastHistoryLen = 0;
    else {
      if (!suppressFx && state.history.length === lastHistoryLen + 1) stressEntry = state.history[state.history.length - 1];
      lastHistoryLen = state.history.length;
    }
    syncStress(state.stress, suppressFx || !stressEntry, stressEntry?.actualDelta);
    const inStory = storyScreens.includes(state.screen);
    els.stage.className = 'stage is-' + state.screen;
    document.body.dataset.phase = window.BossArtwork && window.BossArtwork.isMorning(sceneFor(state), state.flags.leftOnTime === false) ? 'morning' : 'evening';
    els.stage.classList.toggle('is-paused', state.paused);
    els.stage.dataset.condition = state.condition ? state.condition.level : 'calm';
    els.world.dataset.scene = sceneFor(state);
    els.world.toggleAttribute('data-alarm-bedroom', state.stage === 'ready-alarm' || state.stage === 'after-alarm');
    els.stage.dataset.late = String(state.screen === 'ending' && state.flags.leftOnTime === false);
    if (stressEntry && stressEntry.actualDelta > 0) stressFog(stressEntry.actualDelta);
    els.title.hidden = state.screen !== 'title'; els.dialogue.hidden = !inStory; els.ending.hidden = state.screen !== 'ending';
    els.receipt.hidden = state.screen !== 'receipt';
    els.mini.hidden = state.screen !== 'mini';
    els.world.hidden = state.screen === 'mini';
    els.dig.hidden = $('dig-ground').hidden = state.screen !== 'dig';
    els.beer.hidden = $('beer-ground').hidden = state.screen !== 'beer';
    els.heading.hidden = !inStory;
    $('pause-button').hidden = !activeScreens.includes(state.screen);
    $('pause-button').textContent = state.paused ? '계속하기' : '일시정지'; els.pause.hidden = !state.paused || els.confirm.open;
    if (state.paused && mini) mini.releaseControls();
    $('story-clock').textContent = state.clock || '07:30';
    const hasChoices = state.screen === 'choice';
    els.choices.hidden = $('world-options').hidden = !hasChoices; els.choiceHeading.hidden = true;
    $('story-actions').hidden = !inStory || hasChoices || state.screen === 'mini-ready';
    $('mini-ready-actions').hidden = state.screen !== 'mini-ready';
    if (ready) updatePortraits();
    if (inStory) {
      const f = state.frame || {}, choice = state.choice;
      $('chapter-label').textContent = state.chapter || '어느 평범한 월요일';
      $('speaker').textContent = who(hasChoices ? choice.speaker || '나' : f.speaker || '나');
      const fullText = say(hasChoices ? choice.prompt : f.text || '');
      if (changed) {
        const ms = revealText($('dialogue-text'), fullText, true);
        $('dialogue-text').classList.remove('is-skipped');
        els.dialogue.style.setProperty('--reveal-ms', ms + 'ms');
      } else if ($('dialogue-text').dataset.full !== fullText) { revealText($('dialogue-text'), fullText, true); }
      $('choice-heading').textContent = hasChoices ? choice.title || '' : '';
      $('condition-line').textContent = '';
      $('self-portrait').hidden = false;
      if (changed) {
        if (hasChoices) renderChoices(choice);
        renderProp(f);
        if (stressEntry && stressEntry.type === 'choice' && stressEntry.actualDelta > 0) sound('stressUp');      // 스트레스가 오르는 선택: 나쁜 소리
        else if (stressEntry && stressEntry.type === 'choice' && stressEntry.actualDelta < 0) sound('relief');   // 내려가는 선택: 안도의 소리
        else if (f.sfx && !(stressEntry && stressEntry.actualDelta > 0 && f.sfx !== 'blackout')) sound(f.sfx);
        els.dialogue.classList.remove('is-fresh'); void els.dialogue.offsetWidth; els.dialogue.classList.add('is-fresh');
        els.world.classList.remove('is-focus-cue'); void els.world.offsetWidth; els.world.classList.add('is-focus-cue');
      }
      const report = state.screen === 'mini-result' ? reportLine(state) : '';
      $('mini-report').hidden = !report; $('mini-report').textContent = report;
      delete $('mini-report').dataset.tone;
      $('mini-guide').hidden = state.screen !== 'mini-ready';
      if (state.screen === 'mini-ready') {
        const c = miniCopy[state.mini.kind];
        const isRevision = state.mini.kind === 'revision';
        $('mini-guide').dataset.game = state.mini.kind;
        $('mini-ready-note').dataset.route = isRevision ? (state.mini.asked ? 'confirmed' : 'unchecked') : '';
        $('mini-guide-title').textContent = c.title;
        $('mini-guide-controls').textContent = c.controls;
        $('mini-guide-input').textContent = c.input;
        $('mini-guide-goal').textContent = c.guide;
        $('mini-guide-warning').textContent = c.note;
        $('mini-ready-note').hidden = !isRevision;
        $('mini-ready-note').textContent = isRevision
          ? (state.mini.asked ? '아침에 물어보길 잘했다. 여섯 곳만 고치자.' : '안 물어봤더니… 아홉 곳이나 고쳐야 하네.') : '';
        $('mini-start-button').textContent = c.start;
        $('action-note').textContent = '';
      }
      const isCaseResult = !!state.caseId && state.stage !== 'burial-blackout' && ['result', 'mini-result'].includes(state.screen);
      $('case-exit-button').hidden = !isCaseResult;
      $('action-note').textContent = '';
      $('next-button').textContent = isCaseResult && state.actionLabel === '계속' ? '이어서 진행' : state.actionLabel === '계속' ? '다음' : state.actionLabel || '다음';
    } else els.prop.hidden = true;
    if (state.screen === 'mini') {
      const c = miniCopy[state.mini.kind]; $('mini-context').textContent = c.context; $('mini-title').textContent = c.title;
      createMini();
    } else destroyMini();
    if (changed && state.screen === 'receipt') renderReceipt(state);
    if (changed && state.screen === 'ending') { renderEnding(state); 
      if (state.ending.id === 'burial') sound('burialEnd');
      else if (state.flags.leftOnTime !== false) sound('success'); }   // 지각 퇴근은 방금 나쁜 소리가 났으므로 축하음을 얹지 않음
    if (art) {
      art.setScene(sceneFor(state), state);
      art.setPaused(state.screen === 'mini' || state.paused || document.hidden || !windowFocused);
    }
    if (state.screen === 'dig') renderDig();
    if (state.screen === 'beer') renderBeer(changed);
    if (changed && state.screen === 'mini' && typeof els.mini.scrollIntoView === 'function') requestAnimationFrame(() => els.mini.scrollIntoView({ block: 'start', behavior: 'auto' }));
    if (activeScreens.includes(state.screen)) persist(true);
    menuStatus();
    syncMusic();
    fitLayout();
  }
  function fitLayout() {
    const screen = els.mini, content = $('mini-inner');
    if (!screen || !content || screen.hidden) { updateDayTrack(); return; }
    const padding = getComputedStyle(screen);
    const availableHeight = screen.clientHeight - parseFloat(padding.paddingTop) - parseFloat(padding.paddingBottom);
    const availableWidth = screen.clientWidth - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight);
    if (availableHeight < 100 || availableWidth < 1) { updateDayTrack(); return; }
    let contentWidth = Math.min(availableWidth, 1180);
    let bestWidth = contentWidth, shortestHeight = Infinity;
    for (let attempt = 0; attempt < 6; attempt++) {
      content.style.setProperty('--mini-w', `${Math.round(contentWidth)}px`);
      const contentHeight = content.getBoundingClientRect().height;
      if (contentHeight < shortestHeight) { shortestHeight = contentHeight; bestWidth = contentWidth; }
      if (contentHeight <= availableHeight || contentWidth <= 340) break;
      contentWidth = Math.max(340, contentWidth * availableHeight / contentHeight * .985);
    }
    content.style.setProperty('--mini-w', `${Math.round(bestWidth)}px`);
    updateDayTrack();
  }
  function updateDayTrack() {
    const track = els.dayTrack;
    track.hidden = true;
    if (!ready || (!mobileDayMedia.matches && !desktopDayMedia.matches) || state.paused || document.querySelector('dialog[open]') || !['choice', 'result', 'mini-ready', 'mini', 'mini-result'].includes(state.screen)) return;
    const stages = { home:0, 'after-alarm':0, elevator:1, 'wait-elevator':1, 'after-elevator':1,
      question:2, 'after-question':2, help:2, 'after-help':2, 'coffee-offer':3, 'after-coffee':3 };
    const step = ['mini-ready', 'mini', 'mini-result'].includes(state.screen) && state.mini ? kinds.indexOf(state.mini.kind) : stages[state.stage];
    if (!Number.isInteger(step) || step < 0 || state.ending) return;
    const occupied = state.screen === 'mini' ? [$('mini-inner')] : [els.worldFrame, els.dialogue.querySelector('.dialogue-content'), $('self-portrait')];
    const contentBottom = Math.max(...occupied.filter(element => element && element.getClientRects().length).map(element => element.getBoundingClientRect().bottom));
    for (const [index, stop] of [...track.querySelectorAll('li')].entries()) {
      stop.classList.toggle('is-current', index === step);
      stop.classList.toggle('is-done', index < step);
      if (index === step) stop.setAttribute('aria-current', 'step'); else stop.removeAttribute('aria-current');
    }
    track.style.setProperty('--day-step', step);
    const player = $('day-track-player');
    if (!player.getAttribute('src')) player.src = window.BossArtwork.sprite('player');
    track.hidden = false;
    const bounds = track.getBoundingClientRect();
    if (desktopDayMedia.matches) {
      const home = $('home-button').getBoundingClientRect();
      const controls = document.querySelector('.top-controls').getBoundingClientRect();
      const topbar = document.querySelector('.topbar').getBoundingClientRect();
      if (bounds.left < home.right + 24 || bounds.right > controls.left - 24 || bounds.top < topbar.top || bounds.bottom > topbar.bottom) track.hidden = true;
      return;
    }
    const viewportBottom = window.visualViewport ? window.visualViewport.height + window.visualViewport.offsetTop : window.innerHeight;
    if (bounds.top < contentBottom + 16 || bounds.bottom > viewportBottom) track.hidden = true;
  }
  window.addEventListener('resize', () => fitLayout());
  window.visualViewport?.addEventListener('resize', () => fitLayout());
  mobileDayMedia.addEventListener('change', () => fitLayout());
  desktopDayMedia.addEventListener('change', () => fitLayout());
  if (window.ResizeObserver) {
    const dayTrackObserver = new ResizeObserver(updateDayTrack);
    dayTrackObserver.observe($('mini-inner'));
    dayTrackObserver.observe(els.dialogue.querySelector('.dialogue-content'));
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitLayout());
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function revealText(el, text, force) {
    if (!force && el.dataset.full === text) return 0;
    el.dataset.full = text; el.replaceChildren();
    if (reducedMotion || !text) { el.textContent = text; el.classList.remove('is-revealing'); return 0; }
    const chars = Array.from(text), step = Math.max(6, Math.min(20, 900 / Math.max(1, chars.length)));
    const frag = document.createDocumentFragment(); let n = 0;
    for (const ch of chars) {
      if (ch === '\n' || ch === ' ') { frag.append(document.createTextNode(ch)); continue; }
      const span = document.createElement('span'); span.className = 'rv'; span.textContent = ch;
      span.style.animationDelay = Math.round(n * step) + 'ms'; frag.append(span); n += 1;
    }
    el.append(frag); el.classList.remove('is-revealing'); void el.offsetWidth; el.classList.add('is-revealing');
    const total = Math.round(n * step + 320);
    clearTimeout(revealText.timer); revealText.timer = setTimeout(() => el.classList.remove('is-revealing'), total + 60);
    return total;
  }
  function finishReveal() {
    const el = $('dialogue-text'); if (!el || !el.classList.contains('is-revealing')) return;
    el.classList.remove('is-revealing'); el.classList.add('is-skipped');
    for (const span of el.querySelectorAll('.rv')) span.style.animation = 'none';
    els.dialogue.style.setProperty('--reveal-ms', '0ms');
  }
  function resumeBefore(action) { if (state.paused) game.resume(); action(); }
  function beginNew() {
    pendingMini = null; digCount = 0; beerCount = 0; reports = {}; saved = null; remove(SAVE_KEY);
    resumeBefore(() => { game.restart(); game.start(); });
  }
  function home() { persist(true); resumeBefore(() => game.restart()); }
  function openDialog(el) { els.dayTrack.hidden = true; if (typeof el.showModal === 'function') el.showModal(); else el.setAttribute('open', ''); }
  function closeDialog(el) { if (typeof el.close === 'function') el.close(); else el.removeAttribute('open'); updateDayTrack(); }
  function ask(action) {
    confirmAction = action; wasPaused = state.paused;
    if (activeScreens.includes(state.screen) && !state.paused) game.pause();
    openDialog(els.confirm); els.pause.hidden = true;
  }
  function closeConfirm(accepted) {
    const action = confirmAction; confirmAction = null; closeDialog(els.confirm);
    if (accepted && action) { resumeBefore(action); return; }
    if (!wasPaused && state.paused) game.resume(); else render(game.getState());
  }
  function askName() {
    const input = $('name-input'); input.value = playerName;
    openDialog(els.name); setTimeout(() => { try { input.focus(); input.select(); } catch (_) {} }, 30);
  }
  function chooseName(value) {
    value = String(value || '').trim(); if (!value) { $('name-input').focus(); return; }
    playerName = String(value || '').trim().slice(0, 8);
    window.__playerName = playerName;
    if (playerName) write(NAME_KEY, playerName); else remove(NAME_KEY);
    closeDialog(els.name);
    openIntro();
  }
  function openIntro() {
    $('intro-step').textContent = '게임 안내';
    $('intro-title').textContent = '오늘의 목표: 무사 퇴근';
    $('intro-body').innerHTML = '<div class="intro-gauge" aria-hidden="true"><span>스트레스</span><b>60<small> / 100</small></b><i><em></em></i></div><p>선택과 미니게임 결과에 따라 스트레스가 바뀝니다.</p><p><b>스트레스가 100이 되기 전에 무사히 퇴근하세요.</b></p>';
    $('intro-next').textContent = '시작하기';
    openDialog(els.intro);
    $('intro-next').focus({ preventScroll: true });
  }
  $('intro-next').addEventListener('click', () => {
    closeDialog(els.intro); beginNew();
  });
  function closeIntro() { closeDialog(els.intro); $('start-button').focus(); }
  $('intro-close').addEventListener('click', closeIntro);
  els.intro.addEventListener('cancel', event => { event.preventDefault(); closeIntro(); });
  $('name-form').addEventListener('submit', event => { event.preventDefault(); chooseName($('name-input').value); });
  els.name.addEventListener('cancel', event => { event.preventDefault(); closeDialog(els.name); });
  $('name-close').addEventListener('click', () => { closeDialog(els.name); $('start-button').focus(); });
  $('start-button').addEventListener('click', () => { if (canPlay() && state.screen === 'title') saved ? ask(askName) : askName(); });
  $('continue-button').addEventListener('click', () => {
    if (!canPlay() || state.screen !== 'title') return;
    if (!saved || !validateSaved(saved)) { saved = null; remove(SAVE_KEY); menuStatus(); return; }
    const candidate = saved;
    pendingMini = candidate.mini || null;
    digCount = candidate.digCount || 0; beerCount = Math.max(0, Math.min(BEER_CLICKS, candidate.beerCount | 0)); reports = candidate.reports && typeof candidate.reports === 'object' ? candidate.reports : {};
    suppressFx = true;
    try { game.restore(candidate.story); } finally { suppressFx = false; }
  });
  $('home-button').addEventListener('click', () => { if (hasFocus() && state.screen !== 'title' && !els.confirm.open && !els.cases.open) home(); });
  $('replay-button').addEventListener('click', () => { if (canPlay()) beginNew(); });
  $('ending-home-button').addEventListener('click', () => { if (canPlay()) home(); });
  $('case-button').addEventListener('click', () => { if (canPlay() && state.screen === 'title') openDialog(els.cases); });
  $('case-close-button').addEventListener('click', () => closeDialog(els.cases));
  const caseTabs = [...document.querySelectorAll('[data-case-tab]')];
  function selectCaseTab(section) {
    for (const tab of caseTabs) {
      const selected = tab.dataset.caseTab === section;
      tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1;
    }
    for (const group of document.querySelectorAll('[data-case-group]')) group.hidden = group.dataset.caseGroup !== section;
  }
  caseTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectCaseTab(tab.dataset.caseTab));
    tab.addEventListener('keydown', event => {
      const next = event.key === 'ArrowRight' ? (index + 1) % caseTabs.length
        : event.key === 'ArrowLeft' ? (index + caseTabs.length - 1) % caseTabs.length
        : event.key === 'Home' ? 0 : event.key === 'End' ? caseTabs.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault(); selectCaseTab(caseTabs[next].dataset.caseTab); caseTabs[next].focus();
    });
  });

  document.querySelectorAll('[data-case]').forEach(button => button.addEventListener('click', () => {
    if (!hasFocus() || !els.cases.open || els.confirm.open) return; const id = button.dataset.case; closeDialog(els.cases);
    const action = () => { pendingMini = null; digCount = 0; beerCount = 0; reports = {}; saved = null; remove(SAVE_KEY); game.restart(); game.startCase(id); };
    saved ? ask(action) : action();
  }));
  $('confirm-cancel').addEventListener('click', () => closeConfirm(false));
  $('confirm-accept').addEventListener('click', () => closeConfirm(true));
  els.confirm.addEventListener('cancel', event => { event.preventDefault(); closeConfirm(false); });
  $('sound-button').addEventListener('click', () => {
    if (!hasFocus()) return;
    soundEnabled = !soundEnabled;
    write(SOUND_KEY, soundEnabled ? 'on' : 'off');
    menuStatus();
    if (soundEnabled) sound('click');
  });
  $('music-button').addEventListener('click', () => {
    if (!hasFocus()) return;
    musicUnlocked = true;
    musicEnabled = !musicEnabled;
    write(MUSIC_KEY, musicEnabled ? 'on' : 'off');
    menuStatus();
    syncMusic();
    sound('click');
  });
  $('pause-button').addEventListener('click', () => { if (ready && windowFocused && !document.hidden) state.paused ? game.resume() : game.pause(); });
  $('resume-button').addEventListener('click', () => { if (ready && windowFocused && !document.hidden) game.resume(); });
  $('dialogue-text').addEventListener('click', finishReveal);
  $('next-button').addEventListener('click', () => {
    if (!canPlay()) return;
    if ($('dialogue-text').classList.contains('is-revealing')) { finishReveal(); return; }   // 첫 클릭은 글자를 한 번에 펼칩니다
    game.next();
  });
  $('case-exit-button').addEventListener('click', () => { if (canPlay()) home(); });
  $('mini-start-button').addEventListener('click', () => { if (canPlay()) game.startMini(); });
  $('view-receipt').addEventListener('click', () => { if (canPlay()) game.showReceipt(); });
  $('dig-button').addEventListener('click', () => { if (canPlay()) { digCount = 0; game.beginDig(); } });
  $('dig-skip-button').addEventListener('click', () => { if (canPlay()) game.finishDig(); });
  $('beer-button').addEventListener('click', () => { if (canPlay()) { beerCount = 0; game.beginBeer(); sound('canOpen'); } });
  $('beer-skip-button').addEventListener('click', () => { if (canPlay()) game.finishBeer(); });
  $('beer-ground').addEventListener('click', () => {
    if (!canPlay() || state.screen !== 'beer' || beerCount >= BEER_CLICKS) return;
    beerCount += 1;
    const done = beerCount >= BEER_CLICKS;
    sound(done ? 'gulpFinal' : 'gulp');
    gulpPop(done);
    renderBeer(false);
    persist(true);
  });
  $('dig-ground').addEventListener('click', () => {
    if (!canPlay() || state.screen !== 'dig' || digCount >= DIG_CLICKS) return;
    digCount += 1;
    sound(digCount >= DIG_CLICKS ? 'dig-final' : 'dig');
    renderDig();
    persist(true);
  });

  let lastActivityAt = Date.now(), lastMouse = '';
  function markActivity() { lastActivityAt = Date.now(); }
  for (const type of ['pointerdown', 'keydown', 'input', 'touchstart', 'wheel']) {
    document.addEventListener(type, markActivity, { passive: true, capture: true });
  }
  document.addEventListener('pointermove', event => {
    const spot = Math.round(event.clientX) + ',' + Math.round(event.clientY);
    if (spot !== lastMouse) { lastMouse = spot; markActivity(); }
  }, { passive: true, capture: true });
  function autoReset() {
    lastActivityAt = Date.now();
    ready = false;
    for (const dialog of document.querySelectorAll('dialog')) if (dialog.open) closeDialog(dialog);
    if (location.hash?.startsWith('#ending=')) history.replaceState(null, '', location.pathname + location.search);
    confirmAction = null; wasPaused = false;
    pendingMini = null; digCount = 0; beerCount = 0; reports = {};
    resumeBefore(() => game.restart());
    saved = null;
    try {
      for (let index = localStorage.length - 1; index >= 0; index--) {
        const key = localStorage.key(index);
        if (key && key.startsWith('boss-p5-')) localStorage.removeItem(key);
      }
    } catch (_) {}
    menuStatus();
    location.reload();
  }
  setInterval(() => {
    if (!ready) return;
    if (Date.now() - lastActivityAt >= AUTO_RESET_MS) autoReset();
  }, 1000);
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || !hasFocus() || button.id === 'music-button') return;
    if (!musicUnlocked && event.isTrusted) {
      musicUnlocked = true;
      syncMusic();
    }
    if (!button.closest('#mini-container') && !['sound-button', 'dig-ground', 'beer-ground'].includes(button.id)) sound('click');
  }, true);
  window.addEventListener('blur', () => {
    windowFocused = false; if (mini) mini.releaseControls(); persist(true); if (art) art.setPaused(true);
    syncMusic();
  });
  window.addEventListener('focus', () => {
    windowFocused = true; previousClock = performance.now();
    if (art) art.setPaused(state.screen === 'mini' || document.hidden || state.paused);
    syncMusic();
  });
  document.addEventListener('visibilitychange', () => {
    previousClock = performance.now(); if (mini) mini.releaseControls(); persist(true); if (art) art.setPaused(state.screen === 'mini' || document.hidden || state.paused || !windowFocused);
    syncMusic();
  });
  window.addEventListener('pagehide', () => persist(true));
  function clock(now) {
    const dt = Math.max(0, now - previousClock); previousClock = now;
    if (canPlay()) {
      if (state.screen === 'mini' && mini) mini.tick(dt);
      persist(false);
    }
    if (state.screen === 'beer' && beerCount >= BEER_CLICKS) $('beer-skip-button').disabled = state.paused || Boolean(art?.isInteracting?.());
    if (state.screen === 'dig' && digCount >= DIG_CLICKS) $('dig-skip-button').disabled = state.paused || Boolean(art?.isInteracting?.());
    requestAnimationFrame(clock);
  }
  game.subscribe(render);
  art = window.BossArtwork.create($('canvas-host'), () => { ready = true; $('loading-note').hidden = true; updatePortraits(); menuStatus(); }, error);
  render(state); requestAnimationFrame(clock);
  window.bossPrototype = Object.freeze({ getState: () => game.getState() });
}());
