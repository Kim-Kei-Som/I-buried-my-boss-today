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

  function drawCard(result) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1080;
    const paint = canvas.getContext('2d');
    const buried = result.ending === 'burial';
    const called = !buried && result.helped;
    const exhausted = !buried && result.stress >= 85;
    const accent = buried ? '#e0b496' : called ? '#efb9cf' : exhausted ? '#edbc78' : '#b9d3b0';
    const background = buried ? '#26212d' : called ? '#28253e' : exhausted ? '#30283a' : '#242b3d';
    const paper = '#fff4e4', muted = '#c3bac4';
    const date = new Date(result.playedAt + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, '.');
    const title = buried ? '상사를 묻었다' : result.late ? '퇴근 완료' : '무사 퇴근';
    const caption = buried ? '오늘은 여기까지.' : called ? '내일은 좀 괜찮을지도.' : exhausted ? '퇴근은 퇴근이다.' : '오늘도 끝.';
    const text = (line, x, y, font, color = paper) => {
      paint.font = font; paint.fillStyle = color; paint.fillText(line, x, y);
    };
    paint.imageSmoothingEnabled = false;
    paint.fillStyle = background; paint.fillRect(0, 0, 1080, 1080);
    text('나는 오늘 상사를 묻었다', 64, 69, '500 25px "SUIT"', muted);
    paint.textAlign = 'right'; text(date, 1016, 69, '400 25px "SUIT"', muted); paint.textAlign = 'left';
    text(title, 60, 176, '700 78px "Galmuri11"');
    text(caption, 65, 230, '500 32px "SUIT"', accent);

    const sceneKind = buried ? 'burial' : called ? 'jisoo' : 'safe';
    const scene = window.BossArtwork.endingScene(sceneKind, { stress: result.stress, late: result.late });
    paint.save();
    paint.beginPath(); paint.rect(0, 282, 1080, 594); paint.clip();
    paint.drawImage(scene, -54, 282, 1188, 594);
    paint.restore();
    paint.fillStyle = accent; paint.fillRect(64, 874, 70, 4);

    text(`${result.name}의 월요일`, 64, 956, '700 36px "SUIT"');
    text(result.mode === 'case' ? '한 장면 플레이' : result.clock, 66, 1006, '400 28px "SUIT"', muted);
    paint.textAlign = 'right';
    text('최종 스트레스', 1016, 938, '400 25px "SUIT"', muted);
    text(`${result.stress} / 100`, 1016, 1006, '700 48px "SUIT"', accent);
    paint.textAlign = 'left';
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
    await readyArtwork();
    const { canvas, date } = drawCard(profile);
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
