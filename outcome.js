(function () {
  'use strict';
  const ratings = [
    { max: 1, id: 'great', stamp: '완벽한 퇴근', verdict: '이런 날도 있네.' },
    { max: 40, id: 'good', stamp: '여유로운 퇴근', verdict: '오늘은 좀 살 만했다.' },
    { max: 70, id: 'mid', stamp: '오늘도 버텼다', verdict: '이 정도면 잘 버텼지.' },
    { max: 101, id: 'edge', stamp: '간신히 퇴근', verdict: '아슬아슬했지만, 오늘은 넘겼다.' }
  ];
  window.BossOutcome = {
    rating(score, endingId) {
      if (endingId === 'burial') return { id: 'worst', stamp: '상사를 묻었다', verdict: '선을 넘어 버렸다.' };
      return ratings.find(rating => score < rating.max) || ratings[ratings.length - 1];
    },
    receiptLabel(endingId, late = false) {
      return endingId === 'burial' ? '참다 참다 터졌다' : late ? '퇴근 완료' : '무사 퇴근';
    },
    relationship(helped, endingId) {
      return helped && endingId !== 'burial' ? { icon: '♥', label: '직장 동료와 썸 시작' } : null;
    }
  };
}());
