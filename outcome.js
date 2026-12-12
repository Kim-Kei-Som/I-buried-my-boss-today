(function () {
  'use strict';
  const ratings = [
    { max: 25, id: 'great', stamp: '여유로운 퇴근', verdict: '오늘은 좀 살 만했다.' },
    { max: 45, id: 'good', stamp: '무난한 하루', verdict: '이 정도면 무난했지.' },
    { max: 65, id: 'mid', stamp: '오늘도 버텼다', verdict: '오늘은 일찍 자야겠다.' },
    { max: 85, id: 'bad', stamp: '진이 빠진 하루', verdict: '집에 가서 아무것도 안 해야지.' },
    { max: 101, id: 'edge', stamp: '간신히 퇴근', verdict: '아슬아슬했지만, 오늘은 넘겼다.' }
  ];
  window.BossOutcome = {
    rating(score, endingId) {
      if (endingId === 'burial') return { id: 'worst', stamp: '상사를 묻었다', verdict: '선을 넘어 버렸다.' };
      return ratings.find(rating => score < rating.max) || ratings[ratings.length - 1];
    },
    relationship(helped, endingId) {
      return helped && endingId !== 'burial' ? { icon: '♥', label: '직장 동료와 썸 시작' } : null;
    }
  };
}());
