/*
나는 오늘 상사를 묻었다 — p5 웹 에디터용
index.html, style.css와 이미지·글꼴을 함께 넣어 실행합니다.
Ctrl+F 또는 Cmd+F로 아래 구역 제목을 검색하면 해당 부분을 찾을 수 있습니다.
1. 이야기·스트레스·엔딩
2. 미니게임·타자 문장·난이도
3. 공간과 캐릭터는 world.js에서 그립니다.
4. 화면·버튼·저장
*/


/* 1. 이야기·스트레스·엔딩 */
;
/* 선택과 스트레스만 계산합니다. 화면·타이머·실제 입력은 화면 모듈이 맡습니다. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BossStory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var VERSION = 12;
  var BEFORE_ALARM = 11;
  var BEFORE_RECEIPT_MOVE = 10;
  var BEFORE_FLOW_UPDATE = 9;
  var PRE_BLACKOUT_VERSION = 8;
  var PRE_RECEIPT_VERSION = 7;
  var PRE_WAIT_VERSION = 6;
  var CASES = ['alarm', 'train', 'typing', 'revision', 'revision-extreme', 'escape'];
  var REVISION_EXTRA_ERRORS = 8;
  var REVISION_ASKED_ERRORS = 8;
  var KINDS = ['alarm', 'train', 'typing', 'revision', 'escape'];
  var clone = function (v) { return JSON.parse(JSON.stringify(v)); };
  var clamp = function (v) { return Math.max(0, Math.min(100, v)); };
  function seedNumber(value) {
    if (Number.isInteger(value)) return value >>> 0;
    var word = String(value === undefined ? Date.now() + ':' + Math.random() : value), hash = 2166136261;
    for (var i = 0; i < word.length; i++) hash = Math.imul(hash ^ word.charCodeAt(i), 16777619);
    return hash >>> 0;
  }
  function frame(scene, speaker, text, extra) {
    return Object.assign({ scene: scene, speaker: speaker, text: text, motion: 'still', effect: 'none', tone: 'calm' }, extra || {});
  }
  function initialState() {
    return { screen: 'title', stage: 'title', paused: false, act: 0, stress: 60,
      sequenceId: 'v' + VERSION + '-0-title', sequenceCounter: 0, frameIndex: 0, frame: null,
      clock: '08:42', chapter: '어느 평범한 월요일', actionLabel: '계속', mini: null, history: [],
      flags: { route: null, asked: null, helped: null, leftOnTime: null },
      miniResults: { alarm: null, train: null, typing: null, revision: null, escape: null },
      caseId: null, caseNote: '', assumedFlags: [], ending: null, digCompleted: false, beerCompleted: false };
  }
  function condition(stress) {
    if (stress >= 81) return { level: 'edge', line: '한마디만 더 하면 진짜…' };
    if (stress >= 61) return { level: 'tired', line: '어깨가 굳었다. 아직 할 일은 남았는데.' };
    return { level: 'calm', line: '이 정도면 아직 괜찮지.' };
  }
  function getChoice(s) {
    if (s.stage === 'elevator') return {
      id: 'elevator', title: '아직도 1층', scene: 'elevator', speaker: '나',
      prompt: '분명 아까도 1층이었는데.\n이대로 기다릴까, 그냥 뛰어 내려갈까?',
      options: [
        { label: '조금만 더 기다린다.', detail: '엘리베이터 앞에 그대로 선다.' },
        { label: '계단으로 뛰어 내려간다.', detail: '비상문을 밀고 계단으로 향한다.' }
      ]
    };
    if (s.stage === 'question') return {
      id: 'question', title: s.flags.route === 'taxi' ? '늦게 앉은 자리' : '자리에 앉자마자', scene: 'work', speaker: '부장',
      prompt: (s.flags.route === 'taxi' ? '부장이 시계를 한 번 보고 나를 본다.\n' : '') +
        '“{이름} 씨, 이 자료 오늘 안에 정리해서 보내 줘요.”\n그런데 이 부분은 무슨 기준으로 맞추라는 거지?',
      options: [
        { label: '이 부분은 어떤 기준으로 정리하면 될까요?', detail: '헷갈리는 부분을 짚어 물어본다.' },
        { label: '네. 정리해서 보내겠습니다.', detail: '일단 파일부터 연다.' }
      ]
    };
    return {
      id: 'help', title: '옆자리에서 부르는 소리', scene: 'coworker', speaker: '지수',
      prompt: '메일을 보내려던 참에 지수가 말을 건다.\n“{이름}, 이 자료 잠깐만 같이 봐줄래? 합계가 자꾸 안 맞아.”',
      options: [
        { label: '응, 같이 보자.', detail: '의자를 끌어 지수의 화면을 본다.' },
        { label: '알겠어. 내 것만 마무리하고 볼게.', detail: '대답을 해 두고 하던 업무를 먼저 마무리한다.' }
      ]
    };
  }
  function makeEnding(s, id) {
    if (id === 'burial') return {
      id: 'burial', title: '상사를 묻었다', subtitle: '인내심이 먼저 퇴근했습니다.',
      scene: 'burial', stress: s.stress,
      text: s.digCompleted ? '삽에 묻은 흙을 툭툭 털었다.\n오늘 처음으로, 부장은 아무 말도 하지 않았다.'
        : '정신을 차렸을 땐 옥상 화단 앞이었다. 부장은 흙 위에 누운 채 움직이지 않았다.\n그제야 기억났다. 내가 부장을 죽였다.'
    };
    var late = s.flags.leftOnTime === false;
    var helped = s.history.some(function (e) { return e.type === 'choice' && e.id === 'help' && e.index === 0; });
    var text = late ? '마지막 메일을 보냈을 땐 사무실이 조용해져 있었다.\n또 늦었네. 그래도 오늘 일은 끝났다.'
      : '회사 문을 밀고 나왔다. 아직 밖이 밝다.\n오늘은 진짜 제시간에 나왔다.';
    if (helped) text += late ? '\n지수가 메시지를 보냈다. “고생했어. 조심히 들어가.”' : '\n지수가 손을 흔든다. “내일 보자!”';
    if (s.beerCompleted) text += '\n집에 와서 마신 맥주 한 캔. 오늘은, 그걸로 충분했다.';
    var ending = { id: 'safe', title: '무사 퇴근',
      subtitle: helped ? '오늘 할 일은 끝냈다. 그리고 내일이 조금 기대된다.' : '오늘 할 일은 끝냈다. 내일의 일은 내일 하자.',
      scene: 'safe', stress: s.stress, text: text };
    if (helped && s.beerCompleted) {
      ending.text += '\n그때, 탁자 위 휴대폰이 갑자기 울렸다. 화면에 뜬 이름은 ‘지수’.\n받기도 전에 심장이 먼저 두근거린다.';
      ending.call = { name: '지수', line: '“저기, 아까 정말 고마웠어. 내일 점심… 같이 먹을래?”' };
    }
    return ending;
  }

  function createGame(options) {
    options = options || {};
    var fixedSeed = options.seed !== undefined, seed = seedNumber(options.seed);
    var s = initialState(), journal = [], listeners = [];
    function getState() {
      return clone(Object.assign({}, s, {
        choice: s.screen === 'choice' ? getChoice(s) : null, condition: condition(s.stress),
        completedDecisions: s.history.filter(function (e) { return e.type === 'choice'; }).length
      }));
    }
    function emit() { listeners.slice().forEach(function (fn) { fn(getState()); }); }
    function subscribe(fn) {
      if (typeof fn !== 'function') throw new TypeError('상태를 받을 함수를 넣어 주세요.');
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (item) { return item !== fn; }); };
    }
    function moved(screen, stage, currentFrame, clock, chapter, label) {
      s.screen = screen; s.stage = stage; s.frameIndex = 0; s.frame = currentFrame || null;
      if (clock) s.clock = clock;
      if (chapter) s.chapter = chapter;
      s.actionLabel = label || '계속';
      s.sequenceCounter += 1; s.sequenceId = 'v' + VERSION + '-' + s.sequenceCounter + '-' + stage;
    }
    function event(id, title, delta, extra) {
      var before = s.stress; s.stress = clamp(before + delta);
      s.history.push(Object.assign({ type: 'event', id: id, title: title, delta: delta,
        actualDelta: s.stress - before, stressBefore: before, stressAfter: s.stress }, extra || {}));
    }
    function accepted(command) { journal.push(command); emit(); return true; }
    function finishEnding(id) {
      s.mini = null;
      s.ending = makeEnding(s, id);
      if (id === 'safe') s.clock = s.flags.leftOnTime === false ? '21:10' : '18:00';
      if (s.ending.id === 'burial') {
        var last = s.history[s.history.length - 1];
        var line = last && last.id === 'question' ? '그것도 질문이라고 해요?'
          : last && last.id === 'escape' ? '지금 퇴근하려고요?' : '이거 오늘 안에 다시 해 와요.';
        var scene = last && last.id === 'escape' ? 'last' : last && last.id === 'revision' ? 'revision' : 'work';
        moved('result', 'burial-blackout',
          frame(scene, '나', (last && last.id === 'question' ? '' : '“' + line + '”\n') + '대답하려고 입을 열었는데 말이 나오지 않았다. 머릿속에서 뭔가 툭 끊겼다.\n그다음은 캄캄하다.',
            { sfx: 'blackout', tone: 'tense' }), s.clock, '암전', '눈을 뜬다');
      } else {
        moved('ending', 'ending-' + s.ending.id, null, s.clock, '오늘의 결말');
      }
    }
    function showReceipt() {
      if (s.paused || s.screen !== 'ending' || !s.ending) return false;
      if (s.ending.id === 'burial' && !s.digCompleted) return false;
      if (s.ending.id === 'safe' && !s.beerCompleted) return false;
      moved('receipt', 'stress-receipt', null, s.clock, '오늘의 영수증');
      return accepted(['showReceipt']);
    }
    function reachedLimit() {
      if (s.stress < 100) return false;
      finishEnding('burial'); return true;
    }
    function enterChoice(id) {
      s.mini = null; s.act = id === 'elevator' ? 1 : id === 'question' ? 2 : 3;
      moved('choice', id, null,
        id === 'elevator' ? '08:44' : id === 'question' ? (s.flags.route === 'taxi' ? '09:16' : '08:58') : '11:20',
        id === 'elevator' ? '출근길' : id === 'question' ? '첫 업무' : '동료의 부탁');
    }
    function enterMini(kind) {
      var asked = s.flags.asked === true;
      var config = {
        alarm: { durationMs: 7000, total: 3, difficulty: 'normal' },
        train: { durationMs: 15000, total: 1, opportunities: 6, difficulty: 'hard' },
        typing: { durationMs: 30000, total: 3, difficulty: 'hard' },
        revision: { durationMs: 20000, total: asked ? REVISION_ASKED_ERRORS : REVISION_EXTRA_ERRORS, difficulty: asked ? 'hard' : 'extreme' },
        escape: { durationMs: 20000, total: 1, difficulty: 'hard' }
      }[kind];
      s.mini = Object.assign({ kind: kind, asked: asked, seed: seedNumber(seed + ':' + kind) }, config);
      var frames = {
        alarm: frame('home', '나', '삐삐삐삐— 알람이 울린다.\n이불 속에서 눈이 떠지질 않는다. 일어나야 하는데, 몸이 안 움직인다.', { sfx: 'ring', tone: 'tense' }),
        train: frame('train', '나', '출발 직전 열차에 몸을 실었다.\n저쪽에 한 자리 비는 것 같은데.', { sfx: 'train' }),
        typing: frame('work', '나', '자료는 열었고, 보낼 문장도 정해졌다.\n손아, 지금만 좀 빨리 움직여 줘.', { sfx: 'paper' }),
        revision: frame('revision', '부장', asked
          ? '“아까 이야기한 기준대로, 달라진 부분만 다시 맞춰 주세요.”\n물어보길 잘했네. 어디를 고칠지는 알겠다.'
          : '“기준표를 보냈어요. 내 자료에서 값이 다른 곳을 찾아 고쳐 주세요.”', { sfx: 'message', tone: 'tense',
            message: { from: '부장', text: '표에서 ‘기준’ 열의 값이 맞는 값이에요.' } }),
        escape: frame('last', '나', '가방은 챙겼다. 출구도 보인다.\n6시 되기 전에 저 문만 나가면 돼.', { sfx: 'door', tone: 'tense' })
      };
      var clocks = { alarm: '08:30', train: '08:50', typing: '09:30', revision: '16:50', escape: '17:59:40' };
      var chapters = { alarm: '아침 알람', train: '출근길 지하철', typing: '첫 자료 작성', revision: '수정 요청', escape: '칼퇴 작전' };
      moved('mini-ready', 'ready-' + kind, frames[kind], clocks[kind], chapters[kind]);
    }
    function start() {
      if (s.paused || s.screen !== 'title') return false;
      // 새 하루는 알람 끄기 미니게임으로 시작합니다. (예전 저장본은 skipAlarm으로 옛 흐름을 그대로 다시 재생)
      if (options.skipAlarm) moved('result', 'home', frame('home', '나', '아직 출근도 안 했는데 퇴근하고 싶다.\n어제도 늦었으니까. 오늘은 꼭 제시간에 나가자.'), '08:42', '집', '출근하기');
      else enterMini('alarm');
      return accepted(['start']);
    }
    function next() {
      if (s.paused) return false;
      if (s.screen === 'result') {
        if (s.stage === 'home') enterChoice('elevator');
        else if (s.stage === 'wait-elevator') {
          moved('result', 'after-elevator',
            frame('taxi', '나', '이제야 왔네.\n역에 도착했을 땐 열차가 떠난 뒤였다. 택시까지 탔지만 결국 늦었다.', { sfx: 'door', tone: 'tense' }),
            '09:16', '출근길', '회사로 들어간다');
        } else if (s.stage === 'after-elevator') {
          if (s.flags.route === 'taxi') enterChoice('question'); else enterMini('train');
        } else if (s.stage === 'limit-question') finishEnding('burial');
        else if (s.stage === 'after-question') enterMini('typing');
        else if (s.stage === 'after-help') enterMini('revision');
        else if (s.stage === 'coffee-offer') {
          event('coffee', '지수가 사 온 커피', -30);
          moved('result', 'after-coffee', frame('coffee', '나', '따뜻한 컵을 받았다. 지수와 손끝이 살짝 스쳤다.\n한 모금 마시니 숨이 돌아온다. 심장은 오히려 조금 빨라졌다.', { sfx: 'coffee' }), '17:30', '동료의 커피');
        }
        else if (s.stage === 'after-coffee') enterMini('escape');
        else if (s.stage === 'burial-blackout') moved('ending', 'ending-burial', null, s.clock, '오늘의 결말');
        else return false;
      } else if (s.screen === 'mini-result') {
        if (s.stage === 'after-alarm') enterChoice('elevator');
        else if (s.stage === 'after-train') enterChoice('question');
        else if (s.stage === 'after-typing') enterChoice('help');
        else if (s.stage === 'after-revision') {
          if (s.flags.helped) {
            s.mini = null;
            moved('result', 'coffee-offer', frame('coffee', '지수', '“아까 내 거 봐줘서 정말 고마웠어.\n그래서 네 것도 사 왔어.”'), '17:30', '동료의 커피', '커피 마시기');
          } else enterMini('escape');
        } else return false;
      } else return false;
      return accepted(['next']);
    }
    function choose(index) {
      if (s.paused || s.screen !== 'choice' || (index !== 0 && index !== 1)) return false;
      var choice = getChoice(s), id = choice.id, before = s.stress, delta = 0;
      // 선택지: 스트레스가 오르는 쪽은 작게(+5~+10), 오르지 않는 쪽은 가볍게 −10
      if (id === 'elevator') { s.flags.route = index === 0 ? 'taxi' : 'train'; delta = index === 0 ? 10 : -10; }
      else if (id === 'question') { s.flags.asked = index === 0; delta = s.flags.route === 'taxi' && s.flags.asked ? 10 : -10; }
      else { s.flags.helped = index === 0; delta = s.flags.helped ? 5 : -10; }
      s.stress = clamp(before + delta);
      s.history.push({ type: 'choice', id: id, title: s.chapter, index: index, label: choice.options[index].label,
        delta: delta, actualDelta: s.stress - before, stressBefore: before, stressAfter: s.stress });
      if (id === 'question' && s.stress === 100) {
        s.ending = makeEnding(s, 'burial');
        moved('result', 'limit-question', frame('work', '부장', '“그것도 질문이라고 해요? 지난달 자료 기준으로 맞추면 되잖아요.”', { sfx: 'message', tone: 'tense' }), s.clock, '첫 업무', '계속');
        return accepted(['choose', index]);
      }
      if (id !== 'elevator' && reachedLimit()) return accepted(['choose', index]);
      if (id === 'elevator') {
        if (index === 0) {
          moved('result', 'wait-elevator',
            frame('elevator', '나', '버튼에 불은 켜져 있다. 문 앞에 서서 조금 더 기다렸다.\n한참 뒤에야 문이 열렸다.', { tone: 'tense' }),
            '08:44', '출근길', '택시를 타러 나간다');
        } else {
          moved('result', 'after-elevator',
            frame('elevator', '나', '뛰면 아직 탈 수 있어.\n비상계단을 내려가 역까지 달렸다. 열차가 막 들어오고 있다.', { sfx: 'door' }),
            '08:49', '출근길', '열차에 오른다');
        }
      } else if (id === 'question') {
        var result;
        if (index === 0 && s.flags.route === 'taxi') result = frame('work', '부장', '“그것도 질문이라고 해요? 지난달 자료 기준으로 맞추면 되잖아요.”\n잔소리는 잔소리고. 일단 기준은 알아냈다.', { sfx: 'message', tone: 'tense' });
        else if (index === 0) result = frame('work', '부장', '“지난달 자료 기준으로 맞추면 돼요.”\n알겠다. 지난달 파일을 옆에 띄우고 작업을 시작했다.', { sfx: 'paper' });
        else result = frame('work', '나', '답장을 보내고 파일을 열었다.\n이 부분은… 일단 내가 생각한 대로 해 보자.', { sfx: 'paper' });
        moved('result', 'after-question', result, s.clock, '첫 업무');
      } else {
        moved('result', 'after-help', index === 0
          ? frame('coworker', '지수', '“아, 이 칸이 빠졌네. 고마워!”\n지수가 환하게 웃는다. 내 일은 밀렸는데, 이상하게 기분은 좋다.', { sfx: 'paper' })
          : frame('coworker', '지수', '“응, 고마워. 그럼 나도 이것부터 보고 있을게.”\n알겠다고 답해 놓고, 일단 내 자료부터 마무리했다.', { sfx: 'paper' }), '11:25', '동료의 부탁');
      }
      return accepted(['choose', index]);
    }
    function startMini() {
      if (s.paused || s.screen !== 'mini-ready' || !s.mini) return false;
      moved('mini', 'mini-' + s.mini.kind, s.frame, s.clock, s.chapter);
      return accepted(['startMini']);
    }
    function finishMini(success) {
      if (s.paused || s.screen !== 'mini' || typeof success !== 'boolean' || !s.mini) return false;
      var kind = s.mini.kind;
      if (s.miniResults[kind] !== null) return false;
      s.miniResults[kind] = success;
      var deltas = { alarm: success ? -5 : 15, train: success ? -5 : 20, typing: success ? -5 : 20, revision: success ? -5 : 20, escape: success ? -20 : 50 };   // 게임 실패가 스트레스를 크게 올립니다
      var names = { alarm: '알람 끄기', train: '지하철 빈자리', typing: '첫 자료 작성', revision: '수정 요청 처리', escape: '6시 전 퇴근' };
      if (kind === 'escape') s.flags.leftOnTime = success;
      event(kind, names[kind], deltas[kind], { success: success }); s.mini.success = success;
      if (kind !== 'train' && kind !== 'alarm' && reachedLimit()) return accepted(['finishMini', success]);
      if (kind === 'escape') {
        finishEnding('safe');
        return accepted(['finishMini', success]);
      }
      var texts = {
        alarm: success ? '알람을 끄고 겨우 몸을 일으켰다. 시계를 보니 벌써 08:42.\n아직 출근도 안 했는데 퇴근하고 싶다.\n어제도 늦었으니까. 오늘은 꼭 제시간에 나가자.'
          
          : '다시 눈을 떴을 땐 알람이 한참 울다 멈춘 뒤였다. 머리가 지끈거린다. 시계는 벌써 08:42.\n아직 출근도 안 했는데 퇴근하고 싶다.\n어제도 늦었으니까. 오늘은 꼭 제시간에 나가자.',
        train: success ? '드디어 앉았다.\n가방을 내려놓으니 출근길이 조금은 살 만하다.' : '또 놓쳤다. 오늘도 문 옆이다.\n그래도 회사에는 제시간에 도착했다.',
        typing: success ? '세 문장을 다 썼다. 전송도 끝.\n세 문장인데 왜 이렇게 진이 빠지지.' : '시간 안에 다 쓰지 못했다.\n방금까지 분명 맞았는데. 남은 부분을 마저 정리해 보냈다.',
        revision: success ? '마지막으로 한 번 더 확인하고 파일을 보냈다.\n이번에는 정말 끝났겠지.' : '“여기 아직 안 바뀌었는데요.” 알림이 다시 떴다.\n아까 닫은 파일을 또 열었다.'
      };
      if (kind === 'alarm') {
        moved('mini-result', 'after-alarm', frame('home', '나', texts.alarm, { tone: success ? 'calm' : 'tense' }), '08:42', '집', '출근하기');
        return accepted(['finishMini', success]);
      }
      var scene = { train: 'train', typing: 'work', revision: 'revision' }[kind];
      moved('mini-result', 'after-' + kind, frame(scene, '나', texts[kind], { tone: success ? 'calm' : 'tense' }));
      return accepted(['finishMini', success]);
    }
    function pause() {
      if (s.paused || s.screen === 'title') return false;
      s.paused = true; return accepted(['pause']);
    }
    function resume() {
      if (!s.paused) return false;
      s.paused = false; return accepted(['resume']);
    }
    function restart() {
      if (s.paused) return false;
      s = initialState(); journal = [];
      if (!fixedSeed) seed = seedNumber();
      emit(); return true;
    }
    function startCase(id) {
      if (s.paused || s.screen !== 'title' || !CASES.includes(id)) return false;
      s = initialState(); journal = []; s.caseId = id; s.flags.route = 'train';
      if (id === 'alarm') {
        s.stress = 60; s.flags.route = null; s.assumedFlags = [];
        s.caseNote = '알람이 울린다. 이불 속에서 일단 일어나 보자.'; enterMini('alarm');
      } else if (id === 'train') {
        s.stress = 50; s.assumedFlags = ['route'];
        s.caseNote = '출발 직전 열차에 탔다. 회사에는 제시간에 도착한다.'; enterMini('train');
      } else if (id === 'typing') {
        s.stress = 40; s.flags.asked = true; s.assumedFlags = ['route', 'asked', 'train'];
        s.caseNote = '제때 출근해 부장에게 정리 기준을 확인했다.'; enterMini('typing');
      } else if (id === 'revision' || id === 'revision-extreme') {
        s.stress = 55; s.flags.asked = id === 'revision'; s.flags.helped = false;
        s.assumedFlags = ['route', 'asked', 'helped', 'train', 'typing'];
        s.caseNote = s.flags.asked ? '오전에 정리 기준을 물어봤다.' : '오전에는 기준을 물어보지 못했다.';
        enterMini('revision');
      } else {
        s.stress = 60; s.flags.asked = true; s.flags.helped = false;
        s.assumedFlags = ['route', 'asked', 'helped', 'train', 'typing', 'revision'];
        s.caseNote = '할 일은 보냈고 가방도 챙겼다. 상사가 돌아오기 전에 나가자.'; enterMini('escape');
      }
      return accepted(['startCase', id]);
    }
    function beginDig() {
      if (s.paused || s.screen !== 'ending' || !s.ending || s.ending.id !== 'burial' || s.digCompleted) return false;
      moved('dig', 'dig-shovel', frame('burial', '나', '삽을 쥐었다.\n오늘의 마지막 삽질이다.'), s.clock, '오늘의 마지막 삽질');
      return accepted(['beginDig']);
    }
    function finishDig() {
      if (s.paused || s.screen !== 'dig') return false;
      s.digCompleted = true;
      moved('ending', 'ending-burial', null, s.clock, '오늘의 결말');
      s.ending = makeEnding(s, 'burial');
      return accepted(['finishDig']);
    }
    function beginBeer() {
      if (s.paused || s.screen !== 'ending' || !s.ending || s.ending.id !== 'safe' || s.beerCompleted) return false;
      moved('beer', 'beer-home', frame('beer', '나', '집에 도착했다. 냉장고에서 차가운 맥주 한 캔을 꺼냈다.\n오늘 하루, 이걸 위해 버텼다.'), s.clock, '집에서 한 캔');
      return accepted(['beginBeer']);
    }
    function finishBeer() {
      if (s.paused || s.screen !== 'beer') return false;
      s.beerCompleted = true;
      moved('ending', 'ending-safe', null, s.clock, '오늘의 결말');
      s.ending = makeEnding(s, 'safe');
      return accepted(['finishBeer']);
    }
    function exportState() { return { version: VERSION, seed: seed, commands: clone(journal) }; }
    function restore(snapshot) {
      if (s.paused) return false;
      try {
        if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
        var data = clone(snapshot);
        if (Object.keys(data).some(function (key) { return !['version', 'seed', 'commands'].includes(key); }) ||
          ![VERSION, BEFORE_ALARM, BEFORE_RECEIPT_MOVE, BEFORE_FLOW_UPDATE, PRE_BLACKOUT_VERSION, PRE_RECEIPT_VERSION, PRE_WAIT_VERSION].includes(data.version) || !Number.isInteger(data.seed) || data.seed < 0 || data.seed > 4294967295 ||
          !Array.isArray(data.commands) || data.commands.length > 303) return false;
        var trial = createGame({ seed: data.seed, skipAlarm: data.version < VERSION });
        var arity = { start: 1, next: 1, choose: 2, startMini: 1, finishMini: 2, pause: 1, resume: 1,
          startCase: 2, showReceipt: 1, beginDig: 1, finishDig: 1, beginBeer: 1, finishBeer: 1 };
        for (var i = 0; i < data.commands.length; i++) {
          var command = data.commands[i];
          if (!Array.isArray(command)) return false;
          var previous = trial.getState();
          if (data.version < VERSION && command.length === 1 && command[0] === 'showEnding') {
            if (previous.screen !== 'ending' && previous.stage !== 'burial-blackout') return false;
            if (data.version < BEFORE_FLOW_UPDATE && previous.stage === 'burial-blackout') trial.next();
            continue;
          }
          if (!Object.prototype.hasOwnProperty.call(arity, command[0]) || command.length !== arity[command[0]]) return false;
          if (data.version < PRE_BLACKOUT_VERSION && previous.stage === 'burial-blackout' &&
              (command[0] === 'beginDig' || command[0] === 'next')) {
            if (!trial.next()) return false;
            if (command[0] === 'next') continue;
          }
          if (data.version < PRE_BLACKOUT_VERSION && previous.screen === 'ending' && command[0] === 'next') continue;
          if (trial[command[0]].apply(null, command.slice(1)) !== true) return false;
          if (data.version < BEFORE_RECEIPT_MOVE && ['coffee-offer', 'limit-question'].includes(trial.getState().stage) && !trial.next()) return false;
          if (data.version === PRE_WAIT_VERSION && command[0] === 'choose' &&
            trial.getState().stage === 'wait-elevator' && !trial.next()) return false;
        }
        var rebuilt = trial.getState(), nextState = initialState();
        Object.keys(nextState).forEach(function (key) { nextState[key] = clone(rebuilt[key]); });
        s = nextState; seed = data.seed; journal = trial.exportState().commands; emit(); return true;
      } catch (_) { return false; }
    }
    return { getState: getState, subscribe: subscribe, start: start, next: next, choose: choose,
      startMini: startMini, finishMini: finishMini, pause: pause, resume: resume, restart: restart,
      exportState: exportState, restore: restore, startCase: startCase,
      showReceipt: showReceipt, beginDig: beginDig, finishDig: finishDig, beginBeer: beginBeer, finishBeer: finishBeer };
  }
  return { createGame: createGame, version: VERSION, conditions: condition, miniKinds: KINDS.slice(), cases: CASES.slice() };
});



/* 2. 미니게임·타자 문장·난이도 */
;
/* 미니게임과 입력 처리. 시간은 tick()을 기준으로 계산합니다. */
(function (global, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (global) global.BossMinigames = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = 5;
  const PRE_KEYBOARD_VERSION = 4;
  const REVISION_EXTRA_ERRORS = 8;
  const REVISION_ASKED_ERRORS = 8;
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
  // 알람 끄기 = 침대에서 일어나는 순간: 이불 속의 나를 눌러 몸을 일으키고(잠 깨기 게이지), 울리는 알람은 3번 눌러 끕니다.
  const ALARM_PRESSES = 3;
  const ALARM_DURATION = 7000;
  const ALARM_BEAT_MS = 650;
  const ALARM_QUIET_MS = 900;       // 한 번 끄면 잠깐 조용했다가 다시 울립니다(스누즈)
  const WAKE_START = 8, WAKE_GAIN = 12, WAKE_DRAIN = 7, WAKE_PENALTY = 20;   // 졸음이 초당 7씩 게이지를 끌어내립니다
  const DECOY_SPOTS = [[40, 62], [50, 75], [31, 77], [56, 65]];
  const WAKE_LINES = ['으… 눈꺼풀이 천근만근이다.', '눈이 반쯤 떠졌다.', '상체가 올라온다!', '거의 앉았다!'];
  const PRESS_LINES = ['탁! …조용해졌나 했는데 또 울린다!', '탁! 한 번만 더 끄면 된다.'];
  const PENALTY_MS = 2000;       // 지하철·수정 미니게임에서 틀린 곳을 누르면 잃는 시간
  // 부장 추격: 시야에 들어오면 화난 얼굴로 바뀌고, 자기 자리 근처(LEASH)까지만 천천히 따라옵니다.
  const BOSS_SPOT_RANGE = 190;   // 이 거리 안에서, 사이에 가구가 없으면 발견
  const BOSS_LOSE_RANGE = 330;   // 이 거리 밖으로 멀어지면 놓치는 중
  const BOSS_LOSE_MS = 1600;     // 놓친 채로 이만큼 지나면 다시 평온
  const BOSS_CHASE_SPEED = 122;  // 플레이어(172)보다는 느리지만 길을 돌아서 끝까지 따라옵니다
  const BOSS_RETURN_SPEED = 140;
  const BOSS_LEASH = 250;        // 순찰 중심에서 이 이상 멀리 따라오지 않음
  const BOSS_HOME = { x: 414, y: 230 };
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
      { x: 690, y: 150, w: 24, h: 290, label: '책장' }
    ] };
  // 과장: 감시 원은 작지만 훨씬 빠릅니다. 복도(x=600)를 왕복하며 순찰합니다.
  const MGR_SPOT_RANGE = 92, MGR_LOSE_RANGE = 150, MGR_LOSE_MS = 700;
  const MGR_PATROL_SPEED = 118, MGR_CHASE_SPEED = 168, MGR_RETURN_SPEED = 190;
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
      durationMs: kind === 'typing' ? 30000 : kind === 'escape' || kind === 'revision' ? 20000 : kind === 'alarm' ? ALARM_DURATION : 15000,
      completed: 0, total: kind === 'alarm' ? ALARM_PRESSES : kind === 'typing' ? 3 : kind === 'revision' ? (asked ? REVISION_ASKED_ERRORS : extraErrors) : 1,
      wrongClicks: 0, message: '' };
    if (kind === 'alarm') {
      model.wake = WAKE_START; model.quietUntilMs = 0; model.wrongSlots = [];
      // '5분만 더…' 이불 유혹: 잠깐 나타났다 사라지고, 누르면 잠이 쏟아져 게이지와 시간이 줄어듭니다.
      model.snooze = [1700, 3500, 5300].map(time => ({ fromMs: time + Math.floor(random() * 301) - 150, durationMs: 1400, slot: Math.floor(random() * DECOY_SPOTS.length) }));
    } else if (kind === 'train') {
      let last = -1;
      model.schedule = [1450, 3550, 5800, 8050, 10450, 12800].map(time => {
        let slot = Math.floor(random() * 8); if (slot === last) slot = (slot + 1) % 8; last = slot;
        return { slot, fromMs: time + Math.floor(random() * 251) - 125, durationMs: 250 + Math.floor(random() * 101) };
      });
    } else if (kind === 'typing') {
      model.value = ''; model.submissions = 0;
    } else if (kind === 'revision') {
      const errors = shuffled(PAPER.length, random).slice(0, model.total);
      model.cells = shuffled(PAPER.length, random).map(i => ({ label: PAPER[i][0], expected: PAPER[i][1], value: errors.includes(i) ? PAPER[i][2] : PAPER[i][1] }));
      model.correctedSlots = []; model.wrongSlots = [];
    } else {
      model.player = clone(BOARD.start); model.collisions = 0; model.graceUntilMs = 0;
      model.boss = { x: bossAt(0).x, y: bossAt(0).y, alert: false, lostMs: 0, spotted: 0 };
      model.manager = { x: managerAt(0).x, y: managerAt(0).y, alert: false, lostMs: 0, spotted: 0 };
    }
    return model;
  }
  function bossAt(elapsedMs) {
    return { x: 414 + Math.sin(elapsedMs / 950) * 36, y: 230, r: 20 };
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
    let model = makeModel(kind, asked, Number.isInteger(options.seed) ? options.seed >>> 0 : Math.floor(Math.random() * 4294967296));
    let root = null, started = false, destroyed = false, completedCallback = false;
    let composing = false, compositionJustEnded = false, compositionTimer = null;
    const movement = new Map();
    const escapeControls = kind === 'escape' ? new AbortController() : null;
    let inputNode = null, lastTypingTarget = -1, lastBeat = -1;
    let seatButtons = [], cellButtons = [];
    const active = () => started && !destroyed && model.status === 'playing' && isActive();
    const query = selector => root && root.querySelector(selector);
    function text(node, value) { if (node && node.textContent !== String(value)) node.textContent = String(value); }
    function vacantAt() { return model.schedule && model.schedule.find(item => model.elapsedMs >= item.fromMs && model.elapsedMs < item.fromMs + item.durationMs); }
    function nextVacancy() { return model.schedule && model.schedule.find(item => model.elapsedMs < item.fromMs); }
    function snoozeAt() {
      if (!model.snooze) return null;
      const index = model.snooze.findIndex((item, i) => model.elapsedMs >= item.fromMs && model.elapsedMs < item.fromMs + item.durationMs && !model.wrongSlots.includes(i));
      return index < 0 ? null : { index, slot: model.snooze[index].slot };
    }
    function alarmRinging() { return kind === 'alarm' && model.completed < model.total && model.elapsedMs >= model.quietUntilMs; }
    function ringBeat() {
      if (!alarmRinging()) return;
      const beat = Math.floor(model.elapsedMs / ALARM_BEAT_MS);
      if (beat === lastBeat) return;
      lastBeat = beat; onFeedback('ring', { level: Math.min(1, model.elapsedMs / model.durationMs) });
    }
    function stepAlarm(dt) {
      if (model.wake < 100) model.wake = Math.max(0, model.wake - WAKE_DRAIN * dt / 1000);   // 졸음이 다시 끌어내립니다
      ringBeat();
    }
    function wakeStage() { return model.wake >= 75 ? 3 : model.wake >= 50 ? 2 : model.wake >= 25 ? 1 : 0; }
    function alarmWin() {
      if (model.wake >= 100 && model.completed >= model.total) { setMessage('눈을 떴다. 월요일이다. 일어났다!'); return finish(true); }
      return false;
    }
    function gameClock() {
      const seconds = Math.min(64800, 64780 + Math.floor(model.elapsedMs / 1000));
      return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(x => String(x).padStart(2, '0')).join(':');
    }
    function progress() {
      return { kind, remainingMs: Math.max(0, model.durationMs - model.elapsedMs), durationMs: model.durationMs,
        completed: model.completed, total: model.total, status: model.status,
        gameClock: kind === 'escape' ? gameClock() : null, collisions: model.collisions || 0,
        sentenceIndex: kind === 'typing' ? Math.min(model.completed, 2) : null };
    }
    function publish() { if (!destroyed) onProgress(progress()); }
    function setMessage(value) { model.message = value; text(query('.mini-live'), value); }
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
          : kind === 'alarm' ? (success ? '알람을 끄고 일어났다' : '다시 잠들어 버렸다')
          : success ? '제시간에 출구에 도착했다' : '결국 붙잡혔다' };
      render(); publish(); onFeedback(success ? 'success' : 'failure');
      onComplete(success, clone(report));
      return true;
    }
    function addTime(ms) {
      model.elapsedMs = Math.min(model.durationMs, model.elapsedMs + ms);
      if (model.elapsedMs >= model.durationMs) finish(false);
    }
    function collision() {
      model.collisions += 1; model.player = clone(BOARD.start); model.graceUntilMs = model.elapsedMs + 550;
      if (model.boss) { model.boss.alert = false; model.boss.lostMs = 0; }
      if (model.manager) { model.manager.alert = false; model.manager.lostMs = 0; }
      movement.clear(); onFeedback('wrong');
      setMessage('부딪혔어. 내 자리에서 다시 출발하자.');
    }
    function tick(dtMs) {
      if (!active() || !Number.isFinite(dtMs) || dtMs <= 0) return false;
      let remaining = Math.min(dtMs, 60000);
      while (remaining > 0 && active()) {
        const dt = Math.min(remaining, 20); remaining -= dt;
        model.elapsedMs = Math.min(model.durationMs, model.elapsedMs + dt);
        if (model.elapsedMs >= model.durationMs) finish(false);
        else if (kind === 'escape') { stepBoss(dt); stepManager(dt); stepEscape(dt); }
        else if (kind === 'alarm') stepAlarm(dt);
      }
      render(); publish(); return true;
    }
    function click(index) {
      if (!active() || !Number.isInteger(index)) return false;
      if (kind === 'train') {
        if (index < 0 || index > 7) return false;
        const seat = vacantAt();
        if (seat && seat.slot === index) { setMessage('앉았다! 가방 좀 내려놓자.'); return finish(true); }
        model.wrongClicks += 1; onFeedback('penalty', { ms: PENALTY_MS }); setMessage('아직 사람이 앉아 있다! 시간 −' + PENALTY_MS / 1000 + '초. 일어나는 쪽을 보자.'); addTime(PENALTY_MS);
      } else if (kind === 'alarm') {
        if (index === 0) {              // 알람 시계
          if (!alarmRinging()) return false;
          model.completed += 1; onFeedback('hit');
          if (model.completed >= model.total) {
            setMessage(model.wake >= 100 ? '알람이 꺼졌다. 고요하다.' : '알람이 꺼졌다. 이제 이불이 나를 부른다…');
            if (alarmWin()) return true;
          } else {
            model.quietUntilMs = model.elapsedMs + ALARM_QUIET_MS; setMessage(PRESS_LINES[Math.min(model.completed - 1, PRESS_LINES.length - 1)]);
          }
        } else if (index === 1) {       // '5분만 더…' 이불의 유혹
          const decoy = snoozeAt();
          if (!decoy) return false;
          model.wrongSlots.push(decoy.index); model.wrongClicks += 1; model.wake = Math.max(0, model.wake - WAKE_PENALTY);
          onFeedback('penalty', { ms: PENALTY_MS });
          setMessage('이불의 유혹에 빠졌다! 시간 −' + PENALTY_MS / 1000 + '초, 잠이 쏟아진다.'); addTime(PENALTY_MS);
        } else if (index === 2) {       // 이불 속의 나: 몸을 일으킨다
          const before = wakeStage();
          model.wake = Math.min(100, model.wake + WAKE_GAIN); onFeedback('wake', { level: model.wake / 100 });
          if (model.wake >= 100) setMessage(model.completed >= model.total ? '다 일어났다!' : '몸은 일어났다! 알람 소리부터 꺼야 해.');
          else if (wakeStage() !== before) setMessage(WAKE_LINES[wakeStage()]);
          if (alarmWin()) return true;
        } else return false;
      } else if (kind === 'revision') {
        if (index < 0 || index >= model.cells.length || model.correctedSlots.includes(index)) return false;
        const cell = model.cells[index];
        if (cell.expected !== cell.value) {
          model.correctedSlots.push(index); model.completed = model.correctedSlots.length;
          onFeedback('correct'); setMessage('수정했다. 아직 남은 부분이 있다.');
          if (model.completed === model.total) { setMessage('이번 수정은 여기까지. 전송 완료.'); return finish(true); }
        } else {
          if (model.wrongSlots.includes(index)) return false;
          model.wrongSlots.push(index); model.wrongClicks += 1; onFeedback('penalty', { ms: PENALTY_MS });
          setMessage('여긴 같은 내용이다! 시간 −' + PENALTY_MS / 1000 + '초.'); addTime(PENALTY_MS);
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
        model.wrongClicks += 1; onFeedback('wrong'); setMessage('띄어쓰기와 마침표까지 확인해 보자. 고쳐서 다시 보내면 된다.'); render(); return false;
      }
      model.completed += 1; model.value = ''; onFeedback('correct');
      if (model.completed === 3) return finish(true);
      setMessage('전송했다. 다음 문장도 그대로 입력하자.'); render(); publish();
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
        if (toPlayer < BOSS_SPOT_RANGE && model.elapsedMs >= model.graceUntilMs && clearLine(boss, player)) {
          boss.alert = true; boss.lostMs = 0; boss.spotted = (boss.spotted || 0) + 1;
          onFeedback('alert'); setMessage('부장이 나를 봤다! 얼굴이 심상치 않다. 따라온다…');
        }
      } else {
        boss.lostMs = toPlayer > BOSS_LOSE_RANGE ? boss.lostMs + dt : 0;
        if (boss.lostMs >= BOSS_LOSE_MS) { boss.alert = false; boss.lostMs = 0; setMessage('부장이 놓쳤다. 다시 자리로 돌아간다.'); }
      }
      const target = boss.alert ? chaseWaypoint(boss, player) : home;
      const speed = boss.alert ? BOSS_CHASE_SPEED : BOSS_RETURN_SPEED;
      const dx = target.x - boss.x, dy = target.y - boss.y, gap = Math.hypot(dx, dy);
      if (!boss.alert && gap <= speed * dt / 1000 + .5) { boss.x = home.x; boss.y = home.y; return; }
      if (gap < .01) return;
      const step = Math.min(gap, speed * dt / 1000);
      let nx = boss.x + dx / gap * step, ny = boss.y + dy / gap * step;
      if (boss.alert) {
        // 줄에 묶인 것처럼 순찰 중심에서 일정 거리까지만 따라옵니다.
        const away = Math.hypot(nx - BOSS_HOME.x, ny - BOSS_HOME.y);
        if (away > BOSS_LEASH) { nx = BOSS_HOME.x + (nx - BOSS_HOME.x) / away * BOSS_LEASH; ny = BOSS_HOME.y + (ny - BOSS_HOME.y) / away * BOSS_LEASH; }
      }
      if (!bossBlocked({ x: nx, y: ny })) { boss.x = nx; boss.y = ny; }
      else if (!bossBlocked({ x: nx, y: boss.y })) boss.x = nx;
      else if (!bossBlocked({ x: boss.x, y: ny })) boss.y = ny;
      else if (!boss.alert) { boss.x = home.x; boss.y = home.y; }
    }
    function stepManager(dt) {
      const m = model.manager, player = model.player;
      if (!m) return;
      const home = managerAt(model.elapsedMs);
      const toPlayer = Math.hypot(player.x - m.x, player.y - m.y);
      if (!m.alert) {
        if (toPlayer < MGR_SPOT_RANGE && model.elapsedMs >= model.graceUntilMs && clearLine(m, player)) {
          m.alert = true; m.lostMs = 0; m.spotted = (m.spotted || 0) + 1;
          onFeedback('alert'); setMessage('과장이다! 작은 시야에 들어왔다. 엄청 빠르게 뛰어온다!');
        }
      } else {
        m.lostMs = toPlayer > MGR_LOSE_RANGE ? m.lostMs + dt : 0;
        if (m.lostMs >= MGR_LOSE_MS) { m.alert = false; m.lostMs = 0; setMessage('과장이 놓쳤다. 다시 복도를 순찰한다.'); }
      }
      const target = m.alert ? chaseWaypoint(m, player) : home;
      const speed = m.alert ? MGR_CHASE_SPEED : MGR_RETURN_SPEED;
      const dx = target.x - m.x, dy = target.y - m.y, gap = Math.hypot(dx, dy);
      if (!m.alert && gap <= speed * dt / 1000 + .5) { m.x = home.x; m.y = home.y; return; }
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
      else if (!m.alert) { m.x = home.x; m.y = home.y; }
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
        // 부장에게 붙잡히면 되돌아가지 않고 그대로 실패입니다.
        model.collisions += 1; movement.clear();
        setMessage('부장에게 붙잡혔다! 오늘의 퇴근은 여기까지다.');
        finish(false);
        return;
      }
      const mgr = model.manager;
      if (mgr && Math.hypot(point.x - mgr.x, point.y - mgr.y) < BOARD.radius + MGR_RADIUS) {
        model.collisions += 1; movement.clear();
        setMessage('과장에게 붙잡혔다! 너무 빨랐다…');
        finish(false);
        return;
      }
      if (blocked(point)) {
        collision();
        return;
      }
      model.player = point;
      const goal = BOARD.goal;
      if (point.x >= goal.x && point.x <= goal.x + goal.w && point.y >= goal.y && point.y <= goal.y + goal.h) {
        setMessage('문 밖이다. 오늘은 제시간에 간다.');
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
            <p class="mini-instruction">빈자리가 나면 바로 누르세요. 사람이 앉은 자리를 누르면 시간이 2초 줄어요.</p>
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
                <i class="al-window"><b></b></i><i class="al-shelf"><b></b><b></b><b></b><b></b><b></b></i>
                <i class="al-bed"></i><i class="al-pillow"></i><i class="wake-torso"></i>
                <span class="wake-sleeper"><canvas class="wake-face is-tired" width="104" height="104"></canvas><canvas class="wake-face is-calm" width="104" height="104"></canvas></span>
                <i class="al-blanket"></i><i class="al-stand"><b></b></i><i class="al-rug"></i>
                <span class="wake-z"><b>Z</b><b>z</b><b>z</b></span>
                <i class="wake-dim"></i>
              </div>
              <button type="button" class="wake-hit" aria-label="몸을 일으킨다 (연타)"><span class="wake-hint">▶ 눌러서 몸 일으키기</span></button>
              <button type="button" class="alarm-clock" aria-label="울리는 알람 시계">
                <span class="alarm-waves" aria-hidden="true"><i></i><i></i></span>
                <svg viewBox="0 0 64 64" aria-hidden="true" shape-rendering="crispEdges">
                  <rect x="10" y="4" width="14" height="10" fill="#e9c35b"/><rect x="40" y="4" width="14" height="10" fill="#e9c35b"/>
                  <rect x="12" y="2" width="10" height="4" fill="#ffe28a"/><rect x="42" y="2" width="10" height="4" fill="#ffe28a"/>
                  <rect x="28" y="2" width="8" height="6" fill="#8a8a96"/>
                  <rect x="12" y="10" width="40" height="46" fill="#d8434f"/><rect x="8" y="16" width="48" height="34" fill="#d8434f"/>
                  <rect x="16" y="14" width="32" height="38" fill="#fff0d2"/><rect x="12" y="20" width="40" height="26" fill="#fff0d2"/>
                  <rect x="30" y="20" width="4" height="14" fill="#3b2f48"/><rect x="30" y="31" width="12" height="4" fill="#3b2f48"/>
                  <rect x="30" y="31" width="4" height="4" fill="#d8434f"/>
                  <rect x="14" y="54" width="8" height="8" fill="#8a2f3b"/><rect x="42" y="54" width="8" height="8" fill="#8a2f3b"/>
                </svg>
                <span class="alarm-tag">▶ 알람 끄기</span>
              </button>
              <button type="button" class="alarm-snooze" hidden>zZ 5분만 더…</button>
              <span class="wake-words" aria-hidden="true"></span>
            </div>
            <div class="alarm-hud">
              <div class="wake-panel">
                <div class="wake-meter"><em>잠 깨기</em><span class="wake-track"><i></i></span><b class="wake-percent"></b></div>
                <b class="alarm-count"></b>
              </div>
              <span class="alarm-volume"><em>알람 볼륨</em><i></i><i></i><i></i><i></i><i></i></span>
            </div>
          </div>
          <footer class="mini-feedback">
            <p class="mini-live" role="status" aria-live="polite"></p>
            <p class="mini-instruction">이불 속의 나를 연타해 잠을 깨고, 울리는 알람은 3번 눌러 끄세요. 잠은 계속 쏟아지고, ‘5분만 더’를 누르면 시간이 2초 줄어요.</p>
          </footer>`;
        // 스프라이트의 단색 배경을 지워서, 침대에 누운 주인공 얼굴로 씁니다.
        [['.wake-face.is-tired', 'tired'], ['.wake-face.is-calm', 'calm']].forEach(([selector, mood]) => {
          const target = query(selector), image = new Image();
          image.onload = () => {
            if (destroyed || !target) return;
            const g = target.getContext('2d'); g.drawImage(image, 0, 0);
            const data = g.getImageData(0, 0, target.width, target.height), px = data.data, W = target.width, H = target.height;
            const at = (x, y) => [px[(y * W + x) * 4], px[(y * W + x) * 4 + 1], px[(y * W + x) * 4 + 2]];
            const refs = [at(5, 52), at(10, 10)], seen = new Uint8Array(W * H), stack = [], FRAME = 4;
            const near = p => refs.some(r => Math.abs(px[p * 4] - r[0]) + Math.abs(px[p * 4 + 1] - r[1]) + Math.abs(px[p * 4 + 2] - r[2]) < 40);
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < FRAME || y < FRAME || x >= W - FRAME || y >= H - FRAME) { px[(y * W + x) * 4 + 3] = 0; seen[y * W + x] = 1; }
            for (let x = FRAME; x < W - FRAME; x++) stack.push(FRAME * W + x, (H - FRAME - 1) * W + x);
            for (let y = FRAME; y < H - FRAME; y++) stack.push(y * W + FRAME, y * W + W - FRAME - 1);
            while (stack.length) {
              const p = stack.pop(); if (seen[p] || !near(p)) continue;
              seen[p] = 1; px[p * 4 + 3] = 0;
              const x = p % W, y = (p - x) / W;
              if (x > 0) stack.push(p - 1); if (x < W - 1) stack.push(p + 1); if (y > 0) stack.push(p - W); if (y < H - 1) stack.push(p + W);
            }
            g.putImageData(data, 0, 0);
          };
          image.src = window.BossArtwork.sprite('player', true, mood);
        });
        const hit = query('.wake-hit'), room = query('.alarm-room'), words = query('.wake-words');
        const WORDS = ['으…', '일어나야 해', '눈 떠…', '월요일…', '출근…', '조금만 더…', '하나, 둘…', '으차!'];
        let wordCount = 0;
        hit.addEventListener('click', event => {
          if (!click(2)) return;
          const box = room.getBoundingClientRect(), centered = !event.detail && !event.clientX;
          const px = centered ? 30 : clamp((event.clientX - box.left) / box.width * 100, 6, 80), py = centered ? 55 : clamp((event.clientY - box.top) / box.height * 100, 20, 90);
          const word = doc.createElement('span'); word.textContent = WORDS[wordCount++ % WORDS.length];
          word.style.left = px + '%'; word.style.top = py + '%';
          words.append(word); setTimeout(() => word.remove(), 900);
        });
        query('.alarm-clock').addEventListener('click', () => click(0));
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
            <p class="mini-instruction" id="typing-instructions">띄어쓰기와 마침표까지 맞춰 입력한 뒤 Enter로 전송하세요.</p>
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
          event.preventDefault(); if (active()) setMessage('이 메일은 직접 입력해야 한다.');
        }));
        inputNode.addEventListener('beforeinput', event => {
          if (event.inputType === 'insertFromPaste' || event.inputType === 'insertFromDrop') event.preventDefault();
        });
        query('.mini-submit').addEventListener('click', () => { if (active()) { submit(); inputNode && inputNode.focus({ preventScroll: true }); } });
      } else if (kind === 'revision') {
        root.innerHTML = `
          <section class="revision-sheet" aria-label="회의 자료 대조">
            <header class="revision-sheet-head"><h3>회의 자료 대조표</h3><b class="mini-revision-count"></b></header>
            <div class="mini-compare-grid">
              <div class="revision-column"><div class="revision-labels"><span>항목</span><span>기준</span><span>내 자료</span></div><div class="revision-rows"></div></div>
              <div class="revision-column"><div class="revision-labels"><span>항목</span><span>기준</span><span>내 자료</span></div><div class="revision-rows"></div></div>
            </div>
          </section>
          <footer class="mini-feedback">
            <p class="mini-live" role="status" aria-live="polite"></p>
            <p class="mini-instruction">같은 줄의 ‘기준’과 ‘내 자료’가 다르면 누르세요. 값이 같은 줄을 누르면 시간이 2초 줄어요.</p>
          </footer>`;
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
          button.addEventListener('click', () => click(i)); columns[i < 10 ? 0 : 1].append(button); return button;
        });
      } else {
        root.innerHTML = `
          <header class="escape-map-sign"><span>사무실 · 복도</span><b class="mini-collision-count"></b></header>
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
            <p class="mini-instruction">부장은 느리지만 멀리서도 보고, 과장은 작은 시야에 들어오면 엄청 빨라요. 복도를 돌아 오른쪽 위 출구로 가세요. <span class="escape-touch-hint">방향 버튼을 길게 누르면 움직여요.</span></p>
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
        const silenced = model.completed >= model.total, quiet = model.elapsedMs < model.quietUntilMs, playing = model.status === 'playing';
        root.style.setProperty('--rage', level.toFixed(3)); root.style.setProperty('--wake', (model.wake / 100).toFixed(3));
        root.dataset.stage = String(wakeStage());
        root.classList.toggle('is-loud', level > .45); root.classList.toggle('is-deafening', level > .75);
        root.classList.toggle('is-silenced', silenced || quiet || !playing);
        if (clockEl) {
          clockEl.disabled = !playing || silenced || quiet;
          clockEl.classList.toggle('is-silent', silenced); clockEl.classList.toggle('is-quiet', quiet && !silenced);
        }
        if (hitEl) hitEl.disabled = !playing;
        const decoy = playing ? snoozeAt() : null;
        if (snoozeEl) {
          snoozeEl.hidden = !decoy;
          if (decoy) { snoozeEl.style.left = DECOY_SPOTS[decoy.slot][0] + '%'; snoozeEl.style.top = DECOY_SPOTS[decoy.slot][1] + '%'; }
        }
        text(query('.alarm-count'), '알람 끄기 ' + model.completed + ' / ' + model.total);
        text(query('.wake-percent'), Math.floor(model.wake) + '%');
        const fill = query('.wake-track i'); if (fill) fill.style.width = model.wake + '%';
        root.querySelectorAll('.alarm-volume i').forEach((bar, i) => bar.classList.toggle('is-on', !silenced && level >= i / 5 + .04));
      } else if (kind === 'typing') renderTyping();
      else if (kind === 'revision') {
        text(query('.mini-revision-count'), '수정 ' + model.completed + ' / ' + model.total);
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
        if (bossSight) { bossSight.style.width = BOSS_SPOT_RANGE * 2 / 8 + '%'; bossSight.style.left = point.x / 8 + '%'; bossSight.style.top = point.y / 4.4 + '%'; bossSight.classList.toggle('is-alert', !!point.alert); }
        if (managerSight) { managerSight.style.width = MGR_SPOT_RANGE * 2 / 8 + '%'; managerSight.style.left = mpoint.x / 8 + '%'; managerSight.style.top = mpoint.y / 4.4 + '%'; managerSight.classList.toggle('is-alert', !!mpoint.alert); }
        text(query('.mini-collision-count'), '붙잡힌 횟수 ' + model.collisions);
      }
      text(query('.mini-live'), model.message || (kind === 'alarm' ? '이불 속의 나를 눌러 일으키고, 알람은 3번 눌러 꺼요.' : kind === 'train' ? '일어나려는 승객을 먼저 발견해 보세요.' : kind === 'typing' ? '부장님에게 보낼 문장 세 개. 하나씩 정확하게.' : kind === 'revision' ? '두 값이 다른 줄만 누르면 돼요.' : '방향키 또는 WASD로 움직여요.'));
    }
    function start() {
      if (destroyed || started || !['ready', 'playing'].includes(model.status)) return false;
      started = true; model.status = 'playing'; mount();
      if (kind === 'revision' && model.completed === model.total) return finish(true);
      render(); publish();
      if (inputNode) inputNode.focus({ preventScroll: true });
      return true;
    }
    function getSnapshot() { return clone(model); }
    function restore(snapshot) {
      if (destroyed || started) return false;
      try {
        const s = clone(snapshot);
        if (!s || ![VERSION, PRE_KEYBOARD_VERSION].includes(s.version) || s.kind !== kind || s.asked !== asked || !Number.isInteger(s.seed) || s.seed < 0 || s.seed > 4294967295 || !['ready', 'playing'].includes(s.status)) return false;
        if (Number.isInteger(options.seed) && s.seed !== (options.seed >>> 0)) return false;
        const oldRevision = s.version === PRE_KEYBOARD_VERSION && kind === 'revision' && !asked;
        const base = makeModel(kind, asked, s.seed, oldRevision ? 12 : REVISION_EXTRA_ERRORS);
        if (s.durationMs !== base.durationMs || s.total !== base.total || !Number.isFinite(s.elapsedMs) || s.elapsedMs < 0 || s.elapsedMs >= s.durationMs || !Number.isInteger(s.completed) || s.completed < 0 || s.completed >= s.total || !Number.isInteger(s.wrongClicks) || s.wrongClicks < 0 || s.wrongClicks > 10000 || typeof s.message !== 'string' || s.message.length > 300) return false;
        if (s.status === 'ready' && (s.elapsedMs !== 0 || s.completed !== 0)) return false;
        if (kind === 'alarm') {
          if (JSON.stringify(s.snooze) !== JSON.stringify(base.snooze) || !Number.isFinite(s.wake) || s.wake < 0 || s.wake > 100 || !Number.isFinite(s.quietUntilMs) || s.quietUntilMs < 0 || s.quietUntilMs > s.elapsedMs + ALARM_QUIET_MS + 1) return false;
          if (!Array.isArray(s.wrongSlots) || new Set(s.wrongSlots).size !== s.wrongSlots.length || s.wrongSlots.some(i => !Number.isInteger(i) || i < 0 || i >= base.snooze.length)) return false;
        }
        if (kind === 'train' && JSON.stringify(s.schedule) !== JSON.stringify(base.schedule)) return false;
        if (kind === 'typing' && (typeof s.value !== 'string' || s.value.length > 1000 || !Number.isInteger(s.submissions) || s.submissions < 0 || s.submissions > 10000)) return false;
        if (kind === 'revision') {
          if (JSON.stringify(s.cells) !== JSON.stringify(base.cells)) return false;
          const slots = value => Array.isArray(value) && new Set(value).size === value.length && value.every(i => Number.isInteger(i) && i >= 0 && i < PAPER.length);
          if (!slots(s.correctedSlots) || !slots(s.wrongSlots) || s.correctedSlots.length !== s.completed || s.correctedSlots.some(i => s.cells[i].expected === s.cells[i].value) || s.wrongSlots.some(i => s.cells[i].expected !== s.cells[i].value)) return false;
        }
        if (kind === 'escape' && (!s.player || !Number.isFinite(s.player.x) || !Number.isFinite(s.player.y) || blocked(s.player) || !Number.isInteger(s.collisions) || s.collisions < 0 || s.collisions > 10000 || !Number.isFinite(s.graceUntilMs) || s.graceUntilMs < 0 || s.graceUntilMs > s.elapsedMs + 550)) return false;
        if (oldRevision) {
          const current = makeModel(kind, asked, s.seed);
          s.cells = current.cells;
          s.total = current.total;
          s.correctedSlots = s.correctedSlots.filter(i => s.cells[i].expected !== s.cells[i].value);
          s.completed = s.correctedSlots.length;
          s.message = '';
        }
        if (kind === 'escape') {
          const b = s.boss;
          if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y)) s.boss = { x: bossAt(s.elapsedMs).x, y: bossAt(s.elapsedMs).y, alert: false, lostMs: 0, spotted: 0 };
          else s.boss = { x: b.x, y: b.y, alert: !!b.alert, lostMs: Number.isFinite(b.lostMs) ? b.lostMs : 0, spotted: Number.isInteger(b.spotted) ? b.spotted : 0 };
          const g = s.manager;
          if (!g || !Number.isFinite(g.x) || !Number.isFinite(g.y)) s.manager = { x: managerAt(s.elapsedMs).x, y: managerAt(s.elapsedMs).y, alert: false, lostMs: 0, spotted: 0 };
          else s.manager = { x: g.x, y: g.y, alert: !!g.alert, lostMs: Number.isFinite(g.lostMs) ? g.lostMs : 0, spotted: Number.isInteger(g.spotted) ? g.spotted : 0 };
        }
        s.version = VERSION;
        model = s; completedCallback = false; releaseControls(); return true;
      } catch (_) { return false; }
    }
    function destroy() {
      if (destroyed) return;
      releaseControls(); escapeControls?.abort(); destroyed = true; started = false;
      if (root) root.remove(); root = null; inputNode = null; seatButtons = []; cellButtons = [];
    }
    return { start, tick, getSnapshot, restore, destroy, releaseControls, click, input, submit, handleKey, setDirection, setComposing };
  }
  return { create, version: VERSION, sentences: SENTENCES.slice(), board: clone(BOARD), bossAt };
});



/* 3. 공간과 캐릭터는 world.js에서 그립니다. */

/* 4. 화면·버튼·저장 */
;
/* 화면, 입력, 저장을 연결합니다. */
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
  const AUTO_RESET_MS = 180000;      // 3분 동안 아무 반응이 없으면 처음으로 (저장도 지움)
  const activeScreens = ['choice', 'result', 'mini-ready', 'mini', 'mini-result', 'ending', 'dig', 'beer'];
  const storyScreens = ['choice', 'result', 'mini-ready', 'mini-result'];
  const kinds = ['alarm', 'train', 'typing', 'revision', 'escape'];
  const miniCopy = {
    alarm: { title: '5분만… 아니, 일어나자.', context: '침대 위 월요일 아침', guide: '이불 속의 나를 연타해서 잠을 깨고, 울리는 알람은 3번 눌러 끄세요. 잠이 계속 쏟아져서 게이지가 줄어요.', note: '‘5분만 더’ 이불을 누르면 시간이 2초 줄고 잠이 쏟아져요. 알람 소리는 갈수록 커져요.', start: '눈을 뜬다', timer: '지각까지' },
    train: { title: '저 자리, 내가 앉는다.', context: '출근길 지하철', guide: '잠깐 비는 자리를 먼저 누르세요. 한 번만 앉으면 성공입니다.', note: '좌석 위치는 그대로예요. 사람 있는 자리를 누르면 시간이 2초 줄어요.', start: '빈자리를 노린다', timer: '내릴 때까지' },
    typing: { title: '오타 없이, 마감 전에.', context: '첫 자료 작성', guide: '30초 안에 예시 문장 세 개를 키보드로 그대로 입력하세요.', note: '띄어쓰기·마침표까지 맞추고 Enter 또는 제출을 누르세요.', start: '자료를 작성한다', timer: '제출 마감' },
    revision: { title: '최종의 최종의 최종본.', context: '수정 요청', guide: '한 줄씩 비교하세요. 기준이 247명인데 내 자료가 274명이면, 그 줄을 눌러 고치세요.', note: '같은 줄을 누르면 시간이 2초 줄어요.', start: '수정본을 연다', timer: '수정 마감' },
    escape: { title: '6시 전에, 문 밖으로.', context: '퇴근 직전', guide: '방향키 또는 WASD로 움직이세요. 부장이 쫓아오니 붙잡히지 말고 오른쪽 위 출구로 가세요.', note: '가구에 부딪히면 내 자리부터 다시, 부장에게 붙잡히면 그대로 실패예요.', start: '가방을 든다', timer: '6시까지' }
  };
  const els = {
    stage: $('stage'), title: $('title-screen'), dialogue: $('dialogue'), receipt: $('receipt-screen'), ending: $('ending-screen'), world: $('world-view'),
    mini: $('mini-screen'), dig: $('dig-screen'), beer: $('beer-screen'), heading: $('scene-heading'), choices: $('choices'),
    choiceHeading: $('choice-heading'), prop: $('scene-prop'), pause: $('pause-overlay'),
    confirm: $('confirm-dialog'), cases: $('case-dialog'), name: $('name-dialog'), intro: $('intro-dialog')
  };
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
  /* 플레이어 이름: '나' 대신 입력한 이름으로 부릅니다. */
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
    $('error-message').textContent = typeof message === 'string' ? message : '장면을 불러오지 못했어요. 다시 불러와 주세요.';
    ready = false; $('error-overlay').hidden = false; $('loading-note').hidden = true;
  }
  $('reload-button').addEventListener('click', () => location.reload());
  if (!window.BossStory || !window.BossMinigames || !window.BossArtwork) { error('게임 파일을 준비하지 못했어요. 다시 불러와 주세요.'); return; }
  game = window.BossStory.createGame(); state = game.getState();
  soundEnabled = read(SOUND_KEY) !== 'off';
  musicEnabled = read(MUSIC_KEY) !== 'off';

  // 배경 음악의 목표 음량·속도를 정합니다. 실제 값은 아래 타이머가 부드럽게 따라갑니다.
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

  // 낮은 클릭음, 짧은 반응음, 장면 전환음을 각각 합성합니다.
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
  // 한 개의 소리 재료: 파형 + (선택) 필터 · 음정 변화 · 떨림(비브라토)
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
  // 흙·바람 같은 잡음 재료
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
    // 스트레스가 오른 선택: 슬픈 트롬본 "와~ 와~ 와~ 와아…" + 서로 부딪히는 낮은 불협화음 + 쿵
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
    // 상사 매장 결말: 조종(弔鐘) + 낮은 드론 + 차가운 바람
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
    // 흙 한 삽: 퍽 — 흙이 쏟아지는 잡음 + 둔한 쿵
    dig() {
      const low = 1 - Math.min(digCount, 9) * .035;
      noise({ type: 'lowpass', from: 1100 * low, to: 260, q: .8, len: .24, gain: .16, attack: .006 });
      noise({ type: 'bandpass', from: 2400, to: 900, q: .9, len: .1, gain: .035, attack: .003, at: .02 });
      voice({ type: 'sine', freq: 118 * low, to: 46, len: .2, gain: .16, attack: .004 });
    },
    // 맥주: 캔 따는 소리, 꼴깍(두 번 삼키는 소리), 마지막의 '크으~'
    // 알람: 삐삐삐삐. 시간이 지날수록 커지고 불협화음이 섞입니다. 누르면 '탁' 하고 눌러 끄는 소리.
    ring() {
      const g = .026 + ringLevel * .05;
      for (let i = 0; i < 4; i++) voice({ type: 'square', freq: 1760, len: .06, gain: g, at: i * .1, attack: .002 });
      if (ringLevel > .45) for (let i = 0; i < 4; i++) voice({ type: 'square', freq: 1865, len: .06, gain: g * .8, at: i * .1 + .02, attack: .002 });
    },
    // 이불을 걷고 몸을 일으키는 소리: 천 스치는 소리 + 올라가는 '으쌰' 음
    wake() {
      noise({ type: 'bandpass', from: 1800, to: 700, q: .9, len: .12, gain: .05, attack: .004 });
      voice({ type: 'triangle', freq: 200 + wakeLevel * 280, to: 260 + wakeLevel * 360, len: .11, gain: .1, attack: .004 });
    },
    hit() {
      noise({ type: 'lowpass', from: 1500, to: 300, q: .8, len: .12, gain: .14, attack: .003 });
      voice({ type: 'triangle', freq: 330, to: 110, len: .14, gain: .14, attack: .003 });
    },
    // 시간이 얼마 남지 않았을 때: 째깍 소리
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
    homeButton.textContent = state.screen === 'title' ? '어느 평범한 월요일' : '처음으로';
    homeButton.disabled = state.screen === 'title';
    homeButton.setAttribute('aria-label', homeButton.disabled ? '어느 평범한 월요일' : '처음으로 · 진행을 저장하고 시작 화면으로');
    $('continue-button').hidden = !saved; $('continue-button').disabled = !ready;
    $('start-button').disabled = !ready; $('case-button').disabled = !ready;
    $('collection-status').textContent = '발견한 결말 ' + new Set(records()).size + ' / 2';
    $('save-hint').textContent = saved ? '지난번 멈춘 곳부터 이어갈 수 있어요.' : '';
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
  function destroyMini() { if (mini) mini.destroy(); mini = null; miniKey = ''; els.mini.classList.remove('is-urgent-screen', 'is-warn-screen'); miniProgress.lastSec = null; }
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
      onProgress: miniProgress, onFeedback: (kind, info) => { if (kind === 'penalty') showPenalty(info && info.ms); if (kind === 'ring') ringLevel = (info && info.level) || 0; if (kind === 'wake') wakeLevel = (info && info.level) || 0; sound(kind); },
      onComplete: (success, report) => {
        if (report && typeof report === 'object') reports[config.kind] = report;
        if (state.screen === 'mini' && canPlay()) game.finishMini(success);
      }
    }));
    mini = runtime; miniKey = key;
    if (pendingMini) {
      const candidate = pendingMini; pendingMini = null;
      if (!runtime.restore(candidate)) { error('저장한 미니게임을 이어오지 못했어요. 제목에서 새 하루를 시작해 주세요.'); return; }
    }
    runtime.start();
  }
  function sceneFor(s) {
    if (s.screen === 'title' || s.screen === 'receipt') return s.screen;
    if (s.screen === 'ending') return s.ending.scene || s.ending.id;
    if (s.screen === 'dig') return 'burial';
    if (s.screen === 'beer') return 'beer';
    if (s.screen === 'mini') return ({ alarm: 'home', train: 'train', typing: 'work', revision: 'revision', escape: 'last' })[s.mini.kind];
    return (s.choice && s.choice.scene) || (s.frame && s.frame.scene) || 'work';
  }
  function renderProp(frame) {
    els.prop.replaceChildren(); els.prop.hidden = true;
    if (!frame) return;
    if (frame.scene === 'taxi') {
      const prop = document.createElement('div'); prop.className = 'taxi-receipt';
      const top = document.createElement('span'); top.textContent = 'TAXI';
      const main = document.createElement('strong'); main.textContent = '출근 시간 초과';
      const bottom = document.createElement('span'); bottom.textContent = '택시비는 나갔고, 지각은 남았다.';
      prop.append(top, main, bottom); els.prop.append(prop); els.prop.hidden = false; return;
    }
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
    // 같은 선택을 대화창과 공간 속 클릭 위치에서 실행합니다.
    const anchors = {
      elevator: [[30, 14, 28, 44], [72, 14, 19, 44]],
      question: [[65, 24, 13, 28], [30, 42, 14, 27]],
      help: [[50, 37, 14, 32], [30, 44, 14, 30]]
    }[choice.id];
    choice.options.forEach((option, index) => {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'choice-button';
      const marker = document.createElement('span'); marker.className = 'choice-mark'; marker.textContent = index === 0 ? 'A' : 'B'; marker.setAttribute('aria-hidden', 'true');
      const copy = document.createElement('span'), label = document.createElement('span'); label.className = 'choice-label'; label.textContent = option.label; copy.append(label);
      if (option.detail) { const detail = document.createElement('span'); detail.className = 'choice-detail'; detail.textContent = option.detail; copy.append(detail); }
      button.append(marker, copy);
      const preview = () => { if (canPlay()) art?.setPreview(index); };
      const clearPreview = () => art?.setPreview(-1);
      const bindChoice = element => {
        element.addEventListener('pointerenter', preview);
        element.addEventListener('pointerleave', clearPreview);
        element.addEventListener('focus', preview);
        element.addEventListener('blur', clearPreview);
        element.addEventListener('click', () => { if (canPlay()) game.choose(index); });
      };
      bindChoice(button);
      els.choices.append(button);
      if (anchors?.[index]) {
        const hotspot = document.createElement('button');
        const [x, y, width, height] = anchors[index];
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
  // 틀린 곳을 눌러 시간이 줄어든 순간: 남은 시간 칸이 붉게 흔들리고 "−2초"가 뜹니다.
  function showPenalty(ms) {
    const chip = $('timer-penalty'), box = chip.closest('.timer');
    chip.textContent = '−' + ((ms || PENALTY_MS) / 1000) + '초';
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
    addRow(s.caseId ? '한 장면 플레이 시작' : '집에서 출발', initial + '점');
    s.history.forEach(item => {
      let label = item.type === 'choice' ? item.label : item.title;
      if (typeof item.success === 'boolean') label += item.success ? ' · 성공' : ' · 실패';
      const delta = item.actualDelta;
      addRow(label, (delta > 0 ? '+' : '') + delta);
    });
    $('receipt-ending').textContent = s.ending.title;
    receiptFx(s.stress);
    $('receipt-title').focus({ preventScroll: true });
    saved = null; remove(SAVE_KEY);
  }
  /* 영수증 연출: 스트레스가 낮으면 반짝이는 칭찬, 높으면 흔들리고 붉게 무너지는 경고 */
  const receiptTiers = [
    { max: 25, id: 'great', stamp: '여유 만점', verdict: '오늘은 정말 잘 버텼어요. 마음에 여유가 남아 있어요.' },
    { max: 45, id: 'good', stamp: '무난한 하루', verdict: '꽤 괜찮은 하루였어요. 숨 쉴 틈이 있었네요.' },
    { max: 65, id: 'mid', stamp: '조금 지침', verdict: '평범하게 피곤한 월요일. 오늘은 일찍 쉬어요.' },
    { max: 85, id: 'bad', stamp: '위험한 하루', verdict: '꽤 많이 쌓였어요. 어딘가에서 터질 수도 있었어요.' },
    { max: 101, id: 'worst', stamp: '번아웃 직전', verdict: '한계치에 가까웠어요. 오늘 밤은 아무것도 하지 말아요.' }
  ];
  let receiptRaf = 0;
  function receiptFx(score) {
    const tier = receiptTiers.find(x => score < x.max) || receiptTiers[receiptTiers.length - 1];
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
    if (!reducedMotion && (tier.id === 'great' || tier.id === 'good' || tier.id === 'bad' || tier.id === 'worst')) {
      const good = tier.id === 'great' || tier.id === 'good', count = tier.id === 'great' ? 54 : tier.id === 'worst' ? 46 : 28;
      const palette = good ? ['#ffd45a', '#8fe2c2', '#ff9fb4', '#fff3b0', '#9fd2ff'] : ['#d8344a', '#4a2a33', '#8a8a96', '#2c1c24'];
      for (let i = 0; i < count; i++) {
        const piece = document.createElement('i');
        piece.className = good ? 'confetti' : 'ash';
        piece.style.cssText = '--x:' + (Math.random() * 100).toFixed(1) + '%;--d:' + (Math.random() * 2.4).toFixed(2) + 's;--t:' + (2.2 + Math.random() * 2.6).toFixed(2) + 's;--r:' + Math.round(Math.random() * 720 - 360) + 'deg;--c:' + palette[i % palette.length] + ';--s:' + (5 + Math.random() * 8).toFixed(1) + 'px;';
        box.append(piece);
      }
    }
    if (score < 45) sound('relief'); else if (score >= 65) sound('stressUp');
  }
  function renderEnding(s) {
    const e = s.ending;
    els.stage.dataset.ending = e.id;
    $('ending-clock').textContent = s.clock;
    $('ending-title').textContent = e.title;
    $('ending-subtitle').textContent = e.subtitle;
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
  /* 집에서 한 캔: 누를 때마다 맥주가 점점 커지고 '꼴깍' 소리가 납니다 */
  function renderBeer(fresh) {
    if (fresh) { beerCount = Math.min(beerCount, BEER_CLICKS); }
    const done = beerCount >= BEER_CLICKS;
    $('beer-count').textContent = beerCount + ' / ' + BEER_CLICKS;
    $('beer-meter').value = beerCount;
    $('beer-ground').disabled = state.paused || done;
    $('beer-hint').textContent = done ? '크으— 이거지.' : beerCount ? '꼴깍, 한 모금 더' : '맥주를 누르세요';
    $('beer-skip-button').textContent = done ? '캔을 내려놓는다' : '넘기기';
    $('beer-tool-label').textContent = done ? '오늘 하루가 이 한 모금에 다 녹았다.' : '맥주를 누를 때마다 한 모금씩, 꼴깍.';
    $('beer-glass').style.setProperty('--grow', (1 + beerCount * .1).toFixed(2));
    $('beer-glass').classList.toggle('is-full', done);
  }
  const gulpWords = ['꼴깍!', '꿀꺽', '꼴깍꼴깍', '캬~', '꼴깍!', '꿀꺽꿀꺽', '크으~', '꼴깍!', '쭈욱', '꼴깍꼴깍'];
  function gulpPop(done) {
    const layer = $('gulp-layer'), pop = document.createElement('span');
    pop.className = 'gulp-pop' + (done ? ' is-final' : '');
    pop.textContent = done ? '크으— 이거지!' : gulpWords[(beerCount - 1) % gulpWords.length];
    pop.style.setProperty('--dx', Math.round(Math.random() * 120 - 60) + 'px');
    pop.style.setProperty('--rot', Math.round(Math.random() * 24 - 12) + 'deg');
    layer.append(pop); setTimeout(() => pop.remove(), 1100);
    const glass = $('beer-glass'); glass.classList.remove('is-gulp'); void glass.offsetWidth; glass.classList.add('is-gulp');
  }
  function renderDig() {
    $('dig-count').textContent = digCount + ' / ' + DIG_CLICKS;
    $('dig-meter').value = digCount;
    $('dig-ground').disabled = state.paused || digCount >= DIG_CLICKS;
    $('dig-hint').textContent = digCount >= DIG_CLICKS ? '오늘 일은 정말 끝났다.' : '흙을 덮는다';
    $('dig-skip-button').textContent = digCount >= DIG_CLICKS ? '삽을 내려놓는다' : '넘기기';
    $('dig-tool-label').textContent = digCount >= DIG_CLICKS ? '이제, 진짜 집에 가자.' : '누를 때마다 한 삽씩 흙이 덮입니다.';
    art?.setDig(digCount);
  }
  /* 스트레스 지수: '내 상태' 칸과 미니게임 머리말에 실시간으로 보여 줍니다. */
  const stressLevel = v => v >= 81 ? 'edge' : v >= 61 ? 'tired' : 'calm';
  function paintStress(value) {
    const shown = Math.round(value), level = stressLevel(value);
    $('stress-value').textContent = shown; $('mini-stress-value').textContent = shown;
    $('stress-fill').style.width = value + '%'; $('mini-stress-fill').style.width = value + '%';
    $('stress-readout').dataset.level = level; $('mini-stress').dataset.level = level;
    $('stress-readout').setAttribute('aria-valuenow', String(shown));
  }
  function flashDelta(delta) {
    ['stress-delta', 'mini-stress-delta'].forEach(id => {
      const chip = $(id);
      chip.textContent = (delta > 0 ? '▲ +' : '▼ ') + delta;
      chip.className = 'stress-delta ' + (delta > 0 ? 'is-up' : 'is-down');
      void chip.offsetWidth; chip.classList.add('is-shown');
    });
  }
  function syncStress(value, instant) {
    if (shownStress === null || instant) {
      cancelAnimationFrame(stressAnim); shownStress = value; paintStress(value); return;
    }
    if (value === shownStress) return;
    const from = shownStress, delta = value - from, began = performance.now();
    flashDelta(delta);
    cancelAnimationFrame(stressAnim);
    const step = now => {
      const t = Math.min(1, (now - began) / 900), eased = 1 - Math.pow(1 - t, 3);
      shownStress = from + delta * eased; paintStress(shownStress);
      if (t < 1) stressAnim = requestAnimationFrame(step); else { shownStress = value; paintStress(value); }
    };
    stressAnim = requestAnimationFrame(step);
  }
  // 스트레스가 오른 순간: 화면 전체가 회색 안개로 가라앉았다가 천천히 걷힙니다.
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
    if (s.mini.kind === 'alarm') return s.miniResults.alarm ? '알람을 끄고 일어났다. 아직 졸리다.' : '다시 잠들어 버렸다. 귀가 아프다.';
    if (s.mini.kind === 'train') return s.miniResults.train ? '빈자리를 먼저 잡았다.' : '자리는 결국 내 것이 아니었다.';
    return '';
  }
  function render(nextState) {
    state = nextState;
    if (state.screen !== 'mini') ringLevel = 0;
    const key = state.screen + ':' + state.sequenceId;
    const changed = key !== screenKey;
    if (changed) { screenKey = key; }
    // 이번 화면 전환에서 스트레스가 바뀌었는지 확인합니다(이어하기·처음으로 갈 때는 연출 없음).
    let stressEntry = null;
    if (state.screen === 'title') lastHistoryLen = 0;
    else {
      if (!suppressFx && state.history.length === lastHistoryLen + 1) stressEntry = state.history[state.history.length - 1];
      lastHistoryLen = state.history.length;
    }
    syncStress(state.stress, suppressFx || !stressEntry);
    const inStory = storyScreens.includes(state.screen);
    els.stage.className = 'stage is-' + state.screen;
    document.body.dataset.phase = window.BossArtwork && window.BossArtwork.isMorning(sceneFor(state), state.flags.leftOnTime === false) ? 'morning' : 'evening';
    els.stage.classList.toggle('is-paused', state.paused);
    els.stage.dataset.condition = state.condition ? state.condition.level : 'calm';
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
    $('story-clock').textContent = state.clock || '08:42';
    const hasChoices = state.screen === 'choice';
    els.choices.hidden = $('world-options').hidden = !hasChoices; els.choiceHeading.hidden = !hasChoices;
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
      $('condition-line').textContent = hasChoices && state.condition ? state.condition.line : '';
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
      $('mini-guide').hidden = state.screen !== 'mini-ready';
      if (state.screen === 'mini-ready') {
        const c = miniCopy[state.mini.kind];
        $('mini-guide').textContent = c.guide; $('mini-guide').dataset.game = state.mini.kind; $('mini-ready-note').dataset.game = state.mini.kind; $('mini-ready-note').textContent = c.note; $('mini-start-button').textContent = c.start;
        $('action-note').textContent = '';
        if (state.caseNote && state.caseId && state.mini.kind === (state.caseId === 'revision-extreme' ? 'revision' : state.caseId)) $('condition-line').textContent = state.caseNote;
        if (state.mini.kind === 'revision') $('mini-ready-note').textContent =
          (state.mini.durationMs / 1000) + '초 안에 다른 줄 ' + state.mini.total + '개를 찾으세요.';
      }
      const isCaseResult = !!state.caseId && state.stage !== 'burial-blackout' && ['result', 'mini-result'].includes(state.screen);
      $('case-exit-button').hidden = !isCaseResult;
      $('action-note').textContent = isCaseResult ? '여기서 마치거나 다음 장면으로 이어갈 수 있어요.' : '';
      $('next-button').textContent = isCaseResult && state.actionLabel === '계속' ? '이어서 진행' : state.actionLabel || '계속';
    } else els.prop.hidden = true;
    if (state.screen === 'mini') {
      const c = miniCopy[state.mini.kind]; $('mini-context').textContent = c.context; $('mini-title').textContent = c.title;
      createMini();
    } else destroyMini();
    if (changed && state.screen === 'receipt') renderReceipt(state);
    if (changed && state.screen === 'ending') { renderEnding(state); 
      if (state.ending.id === 'burial') sound('burialEnd');
      else if (state.flags.leftOnTime !== false) sound('success'); }   // 지각 퇴근은 방금 나쁜 소리가 났으므로 축하음을 얹지 않음
    if (state.screen === 'dig') renderDig();
    if (state.screen === 'beer') renderBeer(changed);
    if (art) {
      art.setScene(sceneFor(state), state);
      art.setPaused(state.screen === 'mini' || state.paused || document.hidden || !windowFocused);
    }
    if (changed && state.screen === 'mini' && typeof els.mini.scrollIntoView === 'function') requestAnimationFrame(() => els.mini.scrollIntoView({ block: 'start', behavior: 'auto' }));
    if (activeScreens.includes(state.screen)) persist(true);
    menuStatus();
    syncMusic();
    fitLayout();
  }
  /* 한 화면에 맞추기: 스크롤 없이 모든 장면이 화면 안에 들어오도록 크기를 조절합니다. */
  function fitLayout() {
    const stage = els.stage; if (!stage) return;
    const H = stage.clientHeight; if (!H) return;
    const tight = H < 330;
    for (const [el, frac] of [[els.dialogue, tight ? .5 : .62], [els.ending, tight ? .6 : .66], [els.dig, .5], [els.beer, .5]]) {
      if (!el) continue;
      el.style.zoom = '';
      if (el.hidden) continue;
      const h = el.getBoundingClientRect().height, max = H * frac;
      if (h > max && max > 80) el.style.zoom = String(Math.max(.5, max / h));
    }
    const rec = els.receipt.querySelector('.stress-receipt'), acts = els.receipt.querySelector('.receipt-actions');
    if (rec && acts) {
      rec.style.zoom = acts.style.zoom = '';
      if (!els.receipt.hidden) {
        const cs = getComputedStyle(els.receipt), avail = els.receipt.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 14;
        const total = rec.getBoundingClientRect().height + acts.getBoundingClientRect().height;
        if (total > avail && avail > 120) rec.style.zoom = acts.style.zoom = String(Math.max(.45, avail / total));
      }
    }
    fitMini();
  }
  function fitMini() {
    const el = els.mini, inner = $('mini-inner'); if (!el || !inner) return;
    inner.style.zoom = '';
    if (el.hidden) return;
    const cs = getComputedStyle(el);
    const availH = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const availW = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (availH < 100) return;
    let w = Math.min(availW, 1180), bestW = w, bestH = Infinity;
    for (let i = 0; i < 6; i++) {
      inner.style.setProperty('--mini-w', Math.round(w) + 'px');
      const h = inner.getBoundingClientRect().height;
      if (h < bestH - .5) { bestH = h; bestW = w; }
      if (h <= availH || w <= 340) break;
      w = Math.max(340, w * availH / h * .985);
    }
    inner.style.setProperty('--mini-w', Math.round(bestW) + 'px');
    if (bestH > availH) inner.style.zoom = String(Math.max(.4, availH / bestH));
  }
  window.addEventListener('resize', () => fitLayout());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitLayout());
  /* 글자가 '쫘라락' 쏟아지듯 나타나는 효과. 글자 자리는 처음부터 잡혀 있어 화면이 흔들리지 않습니다. */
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
  function openDialog(el) { if (typeof el.showModal === 'function') el.showModal(); else el.setAttribute('open', ''); }
  function closeDialog(el) { if (typeof el.close === 'function') el.close(); else el.removeAttribute('open'); }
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
  /* 처음 시작할 때 한 번: 게임 방법 안내 (4쪽) */
  const introPages = [
    { title: () => '오늘의 목표는 ‘무사 퇴근’', items: [
      '월요일 아침부터 저녁까지 이어지는 <b>이야기 게임</b>이에요.',
      '<b>스트레스를 줄이고, 무사히 퇴근하는 것</b>이 목표예요.',
      '스트레스가 <b>100</b>까지 차오르면… 큰일이 벌어져요.' ] },
    { title: () => '내 스트레스를 확인하세요', gauge: true, items: [
      '화면 <b>오른쪽 위 ‘내 상태’</b>에서 내 스트레스 수치를 볼 수 있어요.',
      '숫자는 <b>낮을수록 좋아요.</b> 올라가거나 내려갈 때마다 바로 바뀌어요.' ] }
  ];
  let introPage = 0;
  function renderIntro() {
    const page = introPages[introPage], last = introPage === introPages.length - 1;
    $('intro-step').textContent = '게임 방법 ' + (introPage + 1) + ' / ' + introPages.length;
    $('intro-title').textContent = page.title();
    const gauge = page.gauge ? '<div class="intro-gauge" aria-hidden="true"><span>내 상태 · 스트레스</span><b>50<small> / 100</small></b><i><em></em></i></div>' : '';
    $('intro-body').innerHTML = gauge + page.items.map(item => '<p>' + item + '</p>').join('');
    $('intro-dots').innerHTML = introPages.map((_, i) => '<i' + (i === introPage ? ' class="on"' : '') + '></i>').join('');
    $('intro-prev').style.visibility = introPage ? 'visible' : 'hidden';
    $('intro-next').textContent = last ? '출근하러 가기 →' : '다음 →';
    $('intro-next').focus({ preventScroll: true });
  }
  function openIntro() { introPage = 0; openDialog(els.intro); renderIntro(); }
  $('intro-prev').addEventListener('click', () => { if (introPage > 0) { introPage -= 1; renderIntro(); } });
  $('intro-next').addEventListener('click', () => {
    if (introPage < introPages.length - 1) { introPage += 1; renderIntro(); return; }
    closeDialog(els.intro); beginNew();
  });
  els.intro.addEventListener('cancel', event => event.preventDefault());
  $('name-form').addEventListener('submit', event => { event.preventDefault(); chooseName($('name-input').value); });
  els.name.addEventListener('cancel', event => { event.preventDefault(); closeDialog(els.name); });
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
  document.querySelectorAll('[data-case]').forEach(button => button.addEventListener('click', () => {
    if (!hasFocus() || !els.cases.open || els.confirm.open) return; const id = button.dataset.case; closeDialog(els.cases);
    const action = () => { pendingMini = null; digCount = 0; reports = {}; game.restart(); game.startCase(id); };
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

  // 어느 장면이든 3분 동안 아무 입력(클릭·키보드·터치·마우스 이동)이 없으면 처음 화면으로 돌아갑니다.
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
    closeDialog(els.confirm); closeDialog(els.cases); closeDialog(els.name); closeDialog(els.intro);
    confirmAction = null; wasPaused = false;
    if (state.screen === 'title' && !state.paused) { render(game.getState()); return; }
    pendingMini = null; digCount = 0; beerCount = 0; reports = {}; saved = null; remove(SAVE_KEY);
    resumeBefore(() => game.restart());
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
    requestAnimationFrame(clock);
  }
  game.subscribe(render);
  art = window.BossArtwork.create($('canvas-host'), () => { ready = true; $('loading-note').hidden = true; updatePortraits(); menuStatus(); }, error);
  render(state); requestAnimationFrame(clock);
  window.bossPrototype = Object.freeze({ getState: () => game.getState() });
}());

