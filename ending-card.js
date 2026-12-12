(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const qrCanvas = $('ending-qr');
  const qrNote = $('ending-qr-note');
  const openButton = $('save-ending-card');
  const dialog = $('ending-card-dialog');
  const preview = $('ending-card-preview');
  const downloadButton = $('download-ending-card');
  const shareButton = $('share-ending-card');
  const closeButton = $('close-ending-card');
  const status = $('ending-card-status');
  let currentCard = null, cardRequest = 0;
  openButton.disabled = downloadButton.disabled = true;
  shareButton.hidden = preview.hidden = qrCanvas.hidden = true;

  function cleanName(name) {
    return Array.from(String(name || '나').replace(/[\u0000-\u001f\u007f]/g, '').trim()).slice(0, 8).join('') || '나';
  }

  function normalizeResult(result) {
    if (!result || !['safe', 'burial'].includes(result.ending) || !Number.isInteger(result.stress) || result.stress < 0 || result.stress > 100) throw new Error('Invalid ending');
    if (typeof result.clock !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(result.clock)) throw new Error('Invalid clock');
    if (!Number.isFinite(result.playedAt) || result.playedAt < 946684800000 || result.playedAt > 7258118400000) throw new Error('Invalid date');
    const choices = Array.isArray(result.choices) ? result.choices : [];
    const minis = Array.isArray(result.minis) ? result.minis : [];
    return {
      name: cleanName(result.name), ending: result.ending, stress: result.stress,
      clock: result.clock, helped: result.helped === true, late: result.late === true,
      choices: [choices[0] === 'taxi' ? 'taxi' : choices[0] === 'train' ? 'train' : null,
        choices[1] === true ? true : choices[1] === false ? false : null,
        choices[2] === true ? true : choices[2] === false ? false : null],
      minis: Array.from({ length: 5 }, (_, index) => minis[index] === true ? true : minis[index] === false ? false : null),
      playedAt: Math.floor(result.playedAt), mode: result.mode === 'case' ? 'case' : 'story'
    };
  }

  function encodeResult(result) {
    const won = result.minis.reduce((mask, passed, index) => passed === true ? mask | 1 << index : mask, 0);
    const attempted = result.minis.reduce((mask, passed, index) => passed !== null ? mask | 1 << index : mask, 0);
    const payload = [1, result.name, result.ending === 'burial' ? 1 : 0, result.stress, result.clock,
      Number(result.helped), Number(result.late), result.choices[0] === 'taxi' ? 1 : result.choices[0] === 'train' ? 2 : 0,
      result.choices[1] === null ? -1 : Number(result.choices[1]), result.choices[2] === null ? -1 : Number(result.choices[2]),
      won, attempted, result.playedAt.toString(36), Number(result.mode === 'case')];
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeResult(fragment) {
    if (!/^[A-Za-z0-9_-]{20,1200}$/.test(fragment)) throw new Error('Invalid shared ending');
    const decoded = atob(fragment.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(decoded, letter => letter.charCodeAt(0))));
    if (!Array.isArray(payload) || payload.length !== 14 || payload[0] !== 1 || typeof payload[1] !== 'string' || Array.from(payload[1]).length > 8) throw new Error('Invalid shared ending');
    if (![0, 1].includes(payload[2]) || ![0, 1].includes(payload[5]) || ![0, 1].includes(payload[6]) || ![0, 1, 2].includes(payload[7]) || ![-1, 0, 1].includes(payload[8]) || ![-1, 0, 1].includes(payload[9]) || ![0, 1].includes(payload[13])) throw new Error('Invalid shared ending');
    if (![payload[10], payload[11]].every(mask => Number.isInteger(mask) && mask >= 0 && mask <= 31) || (payload[10] & payload[11]) !== payload[10]) throw new Error('Invalid shared ending');
    if (typeof payload[12] !== 'string' || !/^[0-9a-z]{6,10}$/.test(payload[12])) throw new Error('Invalid shared ending');
    return normalizeResult({
      name: payload[1], ending: payload[2] ? 'burial' : 'safe', stress: payload[3], clock: payload[4],
      helped: !!payload[5], late: !!payload[6], choices: [payload[7] === 1 ? 'taxi' : payload[7] === 2 ? 'train' : null,
        payload[8] === -1 ? null : !!payload[8], payload[9] === -1 ? null : !!payload[9]],
      minis: Array.from({ length: 5 }, (_, index) => payload[11] & 1 << index ? !!(payload[10] & 1 << index) : null),
      playedAt: parseInt(payload[12], 36), mode: payload[13] ? 'case' : 'story'
    });
  }

  function shareAddress(result) {
    const address = new URL(location.href);
    if (!['https:', 'http:'].includes(address.protocol) || /^(localhost|127(?:\.\d+){3}|\[::1\])$/.test(address.hostname)) return null;
    address.hash = `ending=${encodeResult(result)}`;
    return address.href;
  }

  function drawQr(canvas, matrix, scale = 4) {
    canvas.width = canvas.height = (matrix.length + 8) * scale;
    const paint = canvas.getContext('2d');
    paint.fillStyle = '#fff'; paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.fillStyle = '#171b2c';
    matrix.forEach((row, y) => row.forEach((dark, x) => {
      if (dark) paint.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
    }));
  }

  async function readyArtwork() {
    const atlas = $('actor-atlas');
    if (!atlas) throw new Error('Missing artwork');
    if (!atlas.complete) await new Promise((resolve, reject) => {
      atlas.addEventListener('load', resolve, { once: true });
      atlas.addEventListener('error', reject, { once: true });
    });
    if (!atlas.naturalWidth) throw new Error('Missing artwork');
    if (document.fonts) await Promise.all([
      document.fonts.load('700 78px "Galmuri11"'),
      document.fonts.load('400 30px "SUIT"'), document.fonts.load('500 30px "SUIT"'), document.fonts.load('700 88px "SUIT"')
    ]);

  }

  function drawCard(result, gameMatrix) {
    const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1500;
    const paint = canvas.getContext('2d');
    const buried = result.ending === 'burial';
    const called = !buried && result.helped;
    const rating = window.BossOutcome.rating(result.stress, result.ending);
    const relationship = window.BossOutcome.relationship(result.helped, result.ending);
    const exhausted = rating.id === 'edge';
    const ink = '#49384f', muted = '#89737d', paper = '#fff5df';
    const accent = ({ great: '#5c876c', good: '#5c876c', mid: '#79617e', bad: '#9a6c4e', edge: '#a67a36', worst: '#9f514f' })[rating.id];
    const tint = ({ great: '#e6ead3', good: '#e6ead3', mid: '#e9e0e9', bad: '#f2e2d2', edge: '#f6e7bf', worst: '#f2dcd1' })[rating.id];
    const date = new Date(result.playedAt + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, '.');
    const ending = buried ? '상사를 묻었다' : result.late ? '퇴근 완료' : '무사 퇴근';
    const caption = buried ? '오늘은 여기까지.' : called ? '내일은 좀 괜찮을지도.' : exhausted ? '퇴근은 퇴근이다.' : '씻고 맥주 한 캔. 오늘도 끝.';
    const stamp = rating.stamp;
    const text = (line, x, y, font, color = ink) => {
      paint.font = font; paint.fillStyle = color; paint.fillText(line, x, y);
    };
    const rule = (y, from = 112, to = 968) => {
      paint.fillStyle = '#b7a090';
      for (let x = from; x < to; x += 20) paint.fillRect(x, y, Math.min(10, to - x), 2);
    };
    const row = (label, value, x, y, width, color = ink) => {
      text(label, x, y, '400 30px "SUIT"', muted);
      paint.textAlign = 'right'; text(value, x + width, y, '500 30px "SUIT"', color); paint.textAlign = 'left';
    };
    paint.imageSmoothingEnabled = false;
    paint.fillStyle = '#e5d7d9'; paint.fillRect(0, 0, 1080, 1500);
    paint.fillStyle = '#d7c4ca';
    for (let y = 32; y < 1500; y += 32) for (let x = 24; x < 1080; x += 32) paint.fillRect(x, y, 2, 2);
    paint.fillStyle = '#bda7b1'; paint.fillRect(80, 66, 940, 1392);
    paint.fillStyle = paper; paint.fillRect(62, 42, 956, 1392);
    paint.beginPath(); paint.moveTo(62, 1432);
    for (let x = 62; x < 1018; x += 24) { paint.lineTo(x + 12, 1446); paint.lineTo(Math.min(x + 24, 1018), 1432); }
    paint.closePath(); paint.fill();

    text('나는 오늘 상사를 묻었다', 112, 100, '500 27px "SUIT"', muted);
    paint.textAlign = 'right'; text(date, 968, 100, '400 27px "SUIT"', muted); paint.textAlign = 'left';
    text('오늘의 영수증', 108, 185, '700 58px "Galmuri11"');
    text(ending, 112, 242, '700 37px "SUIT"', accent);
    paint.save(); paint.translate(gameMatrix ? 660 : 830, 192); paint.rotate(-.1);
    paint.strokeStyle = accent; paint.lineWidth = 3; paint.strokeRect(-126, -30, 252, 64); paint.strokeRect(-121, -25, 242, 54);
    paint.textAlign = 'center'; text(stamp, 0, 12, '700 30px "SUIT"', accent); paint.restore();
    if (gameMatrix) {
      const code = document.createElement('canvas'); drawQr(code, gameMatrix);
      paint.drawImage(code, 840, 115, 128, 128);
      paint.textAlign = 'center'; text('게임하러 가기', 904, 265, '500 18px "SUIT"', muted); paint.textAlign = 'left';
    }
    rule(273);

    const sceneKind = buried ? 'burial' : called ? 'jisoo' : 'safe';
    const scene = window.BossArtwork.endingScene(sceneKind, { stress: result.stress, late: result.late });
    paint.drawImage(scene, 112, 301, 856, 428);
    paint.fillStyle = tint; paint.fillRect(112, 729, 856, 65);
    text(caption, 136, 772, '500 31px "SUIT"', accent);
    if (relationship) {
      const label = `${relationship.icon} ${relationship.label}`;
      paint.font = '500 24px "SUIT"';
      const width = paint.measureText(label).width + 24;
      paint.fillStyle = '#fff0f4'; paint.fillRect(956 - width, 745, width, 37);
      paint.textAlign = 'right'; text(label, 944, 771, '500 24px "SUIT"', '#a95877'); paint.textAlign = 'left';
    }
    text(`${result.name}의 월요일`, 112, 855, '700 36px "SUIT"');
    paint.textAlign = 'right'; text(result.mode === 'case' ? '한 장면 플레이' : '하루 정산', 968, 855, '400 28px "SUIT"', muted); paint.textAlign = 'left';

    text('최종 스트레스', 112, 913, '500 29px "SUIT"', muted);
    text(String(result.stress), 107, 1014, '700 104px "SUIT"', accent);
    const scoreWidth = paint.measureText(String(result.stress)).width;
    text('/ 100', 125 + scoreWidth, 1008, '500 32px "SUIT"', muted);
    paint.textAlign = 'right'; text(buried ? '마지막 시각' : '퇴근 시각', 968, 929, '400 28px "SUIT"', muted);
    text(result.clock, 968, 992, '700 46px "SUIT"'); paint.textAlign = 'left';
    paint.fillStyle = '#e6d7c8'; paint.fillRect(112, 1041, 856, 12);
    paint.fillStyle = accent; paint.fillRect(112, 1041, Math.max(4, 856 * result.stress / 100), 12);
    rule(1083);

    text('오늘의 선택', 112, 1134, '700 31px "SUIT"');
    text('미니게임 기록', 578, 1134, '700 31px "SUIT"');
    const [route, asked, helped] = result.choices;
    const choices = [
      ['출근길', route === 'taxi' ? '택시' : route === 'train' ? '지하철' : '—'],
      ['업무 기준', asked === true ? '질문했다' : asked === false ? '바로 시작' : '—'],
      ['지수의 부탁', helped === true ? '도와줬다' : helped === false ? '내 업무 먼저' : '—']
    ];
    choices.forEach(([label, value], index) => row(label, value, 112, 1192 + index * 49, 374));
    const activities = ['잠 깨기', '빈자리 사수', '자료 작성', '자료 수정', '칼퇴 작전'];
    result.minis.forEach((passed, index) => row(activities[index], passed === true ? '성공' : passed === false ? '실패' : '—', 578, 1192 + index * 39, 390, passed === true ? '#5d806b' : passed === false ? '#a46762' : muted));
    text(rating.verdict, 112, 1390, '400 27px "SUIT"', muted);
    return { canvas, date };
  }

  function showPreview() {
    if (!currentCard) return;
    status.textContent = '휴대폰에서는 이미지를 길게 눌러 저장할 수도 있습니다.';
    if (!dialog.open) dialog.showModal();
  }

  async function build(result, request) {
    const profile = normalizeResult(result);
    const address = shareAddress(profile);
    const matrix = address ? window.EndingQr.encode(address) : null;
    const gameAddress = address ? new URL(address) : null;
    if (gameAddress) gameAddress.hash = '';
    const gameMatrix = gameAddress ? window.EndingQr.encode(gameAddress.href) : null;
    await readyArtwork();
    const { canvas, date } = drawCard(profile, gameMatrix);
    const blob = await new Promise((resolve, reject) => canvas.toBlob(image => image ? resolve(image) : reject(new Error('Image export failed')), 'image/png'));
    if (request !== cardRequest) return null;
    if (currentCard) URL.revokeObjectURL(currentCard.imageUrl);
    const imageUrl = URL.createObjectURL(blob);
    const filename = `monday-ending-${date.replace(/\./g, '')}.png`;
    currentCard = { blob, imageUrl, filename, profile, address };
    preview.src = imageUrl; preview.alt = `${profile.name}의 ${profile.ending === 'safe' ? '퇴근' : '엔딩'} 인증 카드`;
    preview.hidden = false; openButton.disabled = downloadButton.disabled = false;
    qrCanvas.hidden = !matrix;
    if (matrix) drawQr(qrCanvas, matrix);
    qrNote.textContent = matrix ? '휴대폰으로 저장' : '이 기기에 이미지 저장';
    status.textContent = '';
    shareButton.hidden = true;
    if (typeof navigator.canShare === 'function' && typeof File === 'function') {
      try { shareButton.hidden = !navigator.canShare({ files: [new File([blob], filename, { type: 'image/png' })] }); } catch (_) {}
    }
    return { result: profile, address };
  }

  function prepare(result) {
    const request = ++cardRequest;
    openButton.disabled = downloadButton.disabled = true;
    qrCanvas.hidden = true; qrNote.textContent = '이미지 만드는 중…';
    return build(result, request).catch(() => {
      if (request !== cardRequest) return null;
      if (currentCard) URL.revokeObjectURL(currentCard.imageUrl);
      currentCard = null; preview.hidden = true;
      shareButton.hidden = true;
      status.textContent = '이미지를 만들지 못했습니다. 페이지를 새로고침해 다시 시도해 주세요.';
      qrNote.textContent = '이미지를 만들지 못했습니다.';
      return null;
    });
  }

  openButton.addEventListener('click', showPreview);
  closeButton.addEventListener('click', () => {
    dialog.close();
    if (location.hash.startsWith('#ending=')) history.replaceState(null, '', location.pathname + location.search);
  });
  downloadButton.addEventListener('click', () => {
    if (!currentCard) return;
    const download = document.createElement('a');
    download.href = currentCard.imageUrl; download.download = currentCard.filename;
    document.body.append(download); download.click(); download.remove();
    status.textContent = '저장이 안 되면 이미지를 길게 눌러 저장하세요.';
  });
  shareButton.addEventListener('click', async () => {
    if (!currentCard) return;
    try {
      await navigator.share({ files: [new File([currentCard.blob], currentCard.filename, { type: 'image/png' })], title: '나의 월요일 엔딩' });
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = '공유가 안 되면 이미지 저장 버튼을 눌러 주세요.';
    }
  });
  window.EndingCard = Object.freeze({ prepare });
  if (location.hash.startsWith('#ending=')) {
    try { prepare(decodeResult(location.hash.slice(8))).then(card => { if (card) showPreview(); else if (!dialog.open) dialog.showModal(); }); }
    catch (_) { status.textContent = '공유된 기록을 읽지 못했습니다. 새로 플레이해 주세요.'; dialog.showModal(); }
  }
}());
