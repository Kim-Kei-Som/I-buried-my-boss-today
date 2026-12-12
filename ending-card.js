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
  const miniLabels = ['잠 깨기', '빈자리', '자료 작성', '자료 수정', '칼퇴 작전'];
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
      document.fonts.load('700 84px "Galmuri11"'), document.fonts.load('400 30px "Galmuri14"'),
      document.fonts.load('400 30px "SUIT"'), document.fonts.load('500 30px "SUIT"'), document.fonts.load('700 88px "SUIT"')
    ]);
    return new Promise((resolve, reject) => {
      const actor = new Image();
      actor.onload = () => resolve(actor); actor.onerror = reject;
      actor.src = window.BossArtwork.sprite('player');
    });
  }

  function drawCard(result, actor, matrix) {
    const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1440;
    const paint = canvas.getContext('2d');
    const darkEnding = result.ending === 'burial';
    const accent = darkEnding ? '#e49ba9' : result.helped ? '#efb2c7' : '#c7d99c';
    const ink = '#22263b', paper = '#fff0d9', muted = '#6b5c6d';
    const date = new Date(result.playedAt + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, '.');
    const title = darkEnding ? '상사를 묻었다' : result.late ? '퇴근 완료' : '무사 퇴근';
    const text = (line, x, y, font, color = ink) => { paint.font = font; paint.fillStyle = color; paint.fillText(line, x, y); };
    const rule = (y, color = '#a88984') => { paint.fillStyle = color; paint.fillRect(104, y, 872, 2); };
    paint.imageSmoothingEnabled = false;
    paint.fillStyle = '#171c30'; paint.fillRect(0, 0, 1080, 1440);
    paint.strokeStyle = '#a88a8a'; paint.lineWidth = 2; paint.strokeRect(32, 32, 1016, 1376);
    paint.fillStyle = accent; paint.fillRect(72, 65, 46, 7);
    text(result.mode === 'case' ? '한 장면 플레이 기록' : '나는 오늘 상사를 묻었다', 72, 116, '400 30px "Galmuri14"', '#dcc5bd');
    text(title, 72, 204, '700 84px "Galmuri11"', paper);
    text(darkEnding ? '오늘은 여기까지.' : result.helped ? '내일은 좀 괜찮을지도.' : '오늘도 끝.', 76, 246, '400 30px "Galmuri14"', accent);

    const scene = window.BossArtwork.backdrop(darkEnding ? 'burial' : 'safe', result.late);
    paint.drawImage(scene, 72, 274, 936, 468);
    paint.fillStyle = '#111a2a38'; paint.fillRect(72, 274, 936, 468);
    paint.drawImage(actor, 698, 382, 240, 330);
    paint.strokeStyle = accent; paint.lineWidth = 4; paint.strokeRect(72, 274, 936, 468);
    paint.fillStyle = '#1c243be8'; paint.fillRect(96, 660, 492, 54);
    text(`${date}  ·  ${result.clock}`, 116, 697, '500 28px "SUIT"', '#fff0dc');

    paint.fillStyle = paper; paint.fillRect(72, 770, 936, 466);
    for (let tooth = 0; tooth < 52; tooth++) {
      paint.fillRect(72 + tooth * 18, 1236, 10, 7);
    }
    text(`${result.name}의 월요일`, 104, 824, '700 36px "SUIT"');
    text('최종 스트레스', 104, 873, '400 26px "SUIT"', muted);
    text(String(result.stress), 100, 960, '700 88px "SUIT"', darkEnding ? '#9c4357' : '#4b6153');
    const scoreWidth = paint.measureText(String(result.stress)).width;
    text('/ 100', 118 + scoreWidth, 955, '400 30px "SUIT"', muted);
    paint.fillStyle = '#d6c7bd'; paint.fillRect(104, 985, 418, 12);
    paint.fillStyle = darkEnding ? '#b85b6e' : '#789679'; paint.fillRect(104, 985, Math.max(4, 418 * result.stress / 100), 12);
    text('마지막 시각', 650, 873, '400 26px "SUIT"', muted);
    text(result.clock, 648, 929, '700 44px "SUIT"');
    text(darkEnding ? '인내심 한계' : result.late ? '야근 후 퇴근' : '정시 퇴근', 650, 981, '500 28px "SUIT"', muted);
    rule(1020);

    const choiceLabels = ['출근길', '업무 기준', '동료의 부탁'];
    const choiceValues = [result.choices[0] === 'taxi' ? '엘리베이터 · 택시' : result.choices[0] === 'train' ? '계단 · 지하철' : '미진행',
      result.choices[1] === true ? '기준 확인' : result.choices[1] === false ? '바로 시작' : '미진행',
      result.choices[2] === true ? '지수 도움' : result.choices[2] === false ? '내 업무 먼저' : '미진행'];
    choiceLabels.forEach((label, index) => {
      const x = 104 + index * 294;
      text(label, x, 1065, '400 24px "SUIT"', muted);
      text(choiceValues[index], x, 1110, '500 28px "SUIT"');
    });
    rule(1138);
    result.minis.forEach((passed, index) => {
      const center = 184 + index * 178;
      paint.fillStyle = passed === true ? '#688d74' : passed === false ? '#ae6473' : '#afa39f';
      paint.beginPath(); paint.arc(center, 1176, 12, 0, Math.PI * 2); paint.fill();
      paint.fillStyle = '#fff7e9';
      if (passed === true) {
        paint.lineWidth = 3; paint.strokeStyle = '#fff7e9'; paint.beginPath();
        paint.moveTo(center - 6, 1176); paint.lineTo(center - 1, 1181); paint.lineTo(center + 7, 1171); paint.stroke();
      } else if (passed === false) {
        paint.fillRect(center - 5, 1174, 10, 3);
      } else paint.fillRect(center - 3, 1174, 6, 3);
      paint.textAlign = 'center'; text(miniLabels[index], center, 1216, '400 23px "SUIT"'); paint.textAlign = 'left';
    });

    text('나의 월요일 기록', 72, 1312, '400 30px "Galmuri14"', paper);
    text(result.mode === 'case' ? '엔딩 인증 카드 · 한 장면 플레이' : '엔딩 인증 카드 · 전체 플레이', 74, 1357, '400 24px "SUIT"', '#c8b6bc');
    if (matrix) {
      const stamp = document.createElement('canvas'); drawQr(stamp, matrix);
      paint.drawImage(stamp, 828, 1248, 156, 156);
    } else {
      paint.fillStyle = accent;
      for (let tile = 0; tile < 7; tile++) paint.fillRect(866 + tile % 3 * 26, 1300 + Math.floor(tile / 3) * 26, 16, 16);
    }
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
    const actor = await readyArtwork();
    const { canvas, date } = drawCard(profile, actor, matrix);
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
