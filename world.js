/* 월요일의 공간과 캐릭터. p5 캔버스의 좌표는 416 × 208 픽셀입니다. */
(function () {
  'use strict';
  const W = 416, H = 208;
  const ink = '#181e34', outline = '#222c45', trim = '#7790aa', gold = '#f0c998';
  const actorSheet=document.getElementById('actor-atlas');
  const actorWidth=32, actorHeight=44, textureDensity=3;
  const restingBoss={width:88,height:34,x:204,y:144};
  const renderDensity=2;
  const snap=value=>Math.round(value*renderDensity)/renderDensity;
  const actorSlots={
    player:0,boss:1,jisoo:2,passenger:3,commuterA:4,commuterB:5,
    commuterC:6,commuterD:7,commuterE:8,commuterF:9,commuterG:10,commuterH:11
  };
  const walkCycles={player:[12,13,14,15],passenger:[16,17,18,19]};
  const rearSteps=[21,22,23,22];
  const scoopTime=.86, burialScoops=10;
  const beerSips=10;
  const unit=value=>Math.max(0,Math.min(1,value));
  const windows = [
    ['#293655','#645d87','#a984a2','#494c70','#283953'],
    ['#385173','#737da3','#9fa7c3','#525e82','#30455f'],
    ['#323657','#62577d','#a783a0','#4e4c70','#2d3a56'],
    ['#182641','#354264','#656280','#323f61','#23334f'],
    // 출근 시간 하늘: 맑은 낮 (이른 아침(4) → 한낮(7)), 푸른 하늘과 밝은 건물
    ['#7db5ea','#a8d3f4','#fbe9c6','#9bb6d8','#7592ba'],
    ['#6cb0ee','#9fd2f6','#ecf2f4','#94b2d8','#6f8db8'],
    ['#5aa6ee','#90cff8','#dcf0fb','#8caed6','#6a88b3'],
    ['#4c9eea','#86ccf8','#d2edfb','#86a9d2','#6483ae']
  ];
  // 출근길 진행도(0=이른 아침, 1=한낮).
  const morningProgress = { title:0, home:.08, elevator:.25, taxi:.38, train:.5, work:.68, coworker:.84, revision:1 };
  let skyOverride = null;
  const officeRooms = ['work', 'coworker', 'revision', 'coffee', 'last', 'leave'];
  const scenes = ['title','home','elevator','taxi','train', ...officeRooms, 'safe','burial','meditation','receipt','beer'];
  const choiceTargets = {
    elevator: [
      { bounds:[30,13.5,28.5,44.5], marker:[184,34] },
      { bounds:[72.5,14,18.5,44], marker:[340,35] }
    ],
    question: [
      { bounds:[65,19,13,31], marker:[296,41] },
      { bounds:[30,32,14,36], marker:[154,69] }
    ],
    help: [
      { bounds:[49,26,14,38], marker:[232,75] },
      { bounds:[32,35,14,36], marker:[161,73] }
    ]
  };
  const sceneCache = new Map();
  let trainWindowCanvas=null;
  const spriteCache = new Map();
  let actorPixels=null;
  const shovelSprites=[];
  const rnd = n => ((Math.imul(n ^ 9283, 2654435761) >>> 9) % 1009) / 1009;

  function rect(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function poly(ctx, points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(Math.round(x), Math.round(y)) : ctx.moveTo(Math.round(x), Math.round(y)));
    ctx.closePath();
    ctx.fill();
  }
  function bevel(ctx, x, y, w, h, front, light, dark = outline) {
    rect(ctx, x + 3, y + 4, w, h, '#201b2e65');
    rect(ctx, x, y, w, h, dark);
    rect(ctx, x + 1, y + 1, w - 2, h - 2, front);
    rect(ctx, x + 2, y + 2, w - 4, 2, light);
    rect(ctx, x + 1, y + 3, 2, h - 6, light);
    rect(ctx, x + 2, y + h - 4, w - 4, 3, '#27213735');
  }
  function pixels(ctx, x, y, map, colors, scale) {
    map.forEach((row, j) => Array.from(row).forEach((key, i) => {
      if (!colors[key]) return;
      const left = Math.round(x + i * scale);
      const top = Math.round(y + j * scale);
      const right = Math.round(x + (i + 1) * scale);
      const bottom = Math.round(y + (j + 1) * scale);
      rect(ctx, left, top, right - left, bottom - top, colors[key]);
    }));
  }
  function light(ctx, x, y, rx, ry, color, strength) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(rx, ry);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color); gradient.addColorStop(1, '#00000000');
    ctx.globalAlpha = strength;
    ctx.fillStyle = gradient; ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  function shadow(ctx, x, y, w = 22) {
    rect(ctx, x - w / 2, y - 2, w, 5, '#201a3270');
    rect(ctx, x - w / 2 + 4, y - 3, w - 8, 7, '#291d3c55');
  }
  function drawActorCell(ctx,slot,start,rows,x,y,width,height,inset=0) {
    const sx=((slot%8)*actorWidth+inset)*textureDensity;
    const sy=(Math.floor(slot/8)*actorHeight+start)*textureDensity;
    ctx.drawImage(actorSheet,sx,sy,(actorWidth-2*inset)*textureDensity,rows*textureDensity,x,y,width,height);
  }
  function character(ctx,x,y,variant,opts={}) {
    const cycle=walkCycles[variant];
    const walking=cycle && !reducedMotion && opts.distance!=null;
    const front=actorSlots[variant]??actorSlots.player;
    const size=(opts.scale||2)*.79;
    const width=snap(actorWidth*size);
    const height=snap(actorHeight*size);
    const left=snap(-width/2);
    const px=snap(x), py=snap(y);
    if(opts.shadow!==false) shadow(ctx,px,py,15*size);
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.translate(px,py);
    if(walking) {
      if(opts.facing==='left') ctx.scale(-1,1);
      const phase=Math.floor(opts.distance/(5.2*size))%cycle.length;
      const upperRows=23;
      const split=snap(upperRows*size);
      // One head and neck share the same anchor through every stride.
      drawActorCell(ctx,cycle[phase],upperRows,actorHeight-upperRows,left,-height+split,width,height-split);
      drawActorCell(ctx,cycle[0],0,upperRows,left,-height,width,split);
    } else if(opts.seated) {
      const legRows=12;
      const feetHeight=snap(legRows*size*.52);
      const upperHeight=snap((actorHeight-legRows)*size);
      drawActorCell(ctx,front,0,actorHeight-legRows,left,-upperHeight-feetHeight,width,upperHeight);
      drawActorCell(ctx,front,actorHeight-legRows,legRows,left,-feetHeight,width,feetHeight);
    } else {
      drawActorCell(ctx,front,0,actorHeight,left,-height,width,height);
    }
    ctx.restore();
  }
  function rearPlayer(ctx,x,y,scale,distance=null) {
    const size=scale*.79;
    const width=snap(actorWidth*size), height=snap(actorHeight*size);
    const left=snap(x-width/2), foot=snap(y);
    const split=snap(23*size);
    const pose=distance===null||reducedMotion?20:rearSteps[Math.floor(distance/5)%rearSteps.length];
    shadow(ctx,x,foot,14*size);
    drawActorCell(ctx,pose,23,actorHeight-23,left,foot-height+split,width,height-split);
    drawActorCell(ctx,20,0,23,left,foot-height,width,split);
  }
  function actorRaster(sx,sy,sourceWidth,sourceHeight,width,height) {
    if(!actorPixels) {
      const atlas=document.createElement('canvas');
      atlas.width=actorSheet.naturalWidth; atlas.height=actorSheet.naturalHeight;
      const original=atlas.getContext('2d');
      original.drawImage(actorSheet,0,0);
      actorPixels=original.getImageData(0,0,atlas.width,atlas.height);
    }
    const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height;
    const art=canvas.getContext('2d'), raster=art.createImageData(width,height);
    for(let row=0;row<height;row++) for(let column=0;column<width;column++) {
      const sourceX=sx+Math.floor((column+.5)*sourceWidth/width);
      const sourceY=sy+Math.floor((row+.5)*sourceHeight/height);
      const source=(sourceY*actorPixels.width+sourceX)*4, target=(row*width+column)*4;
      raster.data.set(actorPixels.data.subarray(source,source+4),target);
    }
    art.putImageData(raster,0,0);
    return canvas;
  }
  function shovelPlayer(ctx,pose,x,y) {
    const size=1.49;
    const left=snap(x-17*size), top=snap(y-actorHeight*size);
    const width=snap(64*size), height=snap(actorHeight*size);
    if(!shovelSprites[pose]) shovelSprites[pose]=actorRaster(pose*64*textureDensity,actorHeight*3*textureDensity,
      64*textureDensity,actorHeight*textureDensity,width*renderDensity,height*renderDensity);
    shadow(ctx,x,y,20);
    ctx.drawImage(shovelSprites[pose],left,top,width,height);
  }
  // 화난 부장: 원본 스프라이트 위에 붉은 얼굴, 치켜 올린 눈썹, 벌어진 입, 이마 핏줄을 덧그립니다.
  // 한 칸이 3×3 텍스처 픽셀이므로, 아래 좌표도 3의 배수에 맞춰 두었습니다.
  let angryBossCanvas=null;
  function angryBoss() {
    if(angryBossCanvas) return angryBossCanvas;
    const c=document.createElement('canvas');
    c.width=actorWidth*textureDensity; c.height=actorHeight*textureDensity;
    const g=c.getContext('2d');
    g.imageSmoothingEnabled=false;
    const slot=actorSlots.boss;
    g.drawImage(actorSheet,(slot%8)*actorWidth*textureDensity,Math.floor(slot/8)*actorHeight*textureDensity,c.width,c.height,0,0,c.width,c.height);
    // 이미 그려진 픽셀 위에만 칠합니다(투명한 배경은 그대로).
    g.globalCompositeOperation='source-atop';
    g.fillStyle='#e8806f'; g.fillRect(36,36,30,3);          // 이마
    g.fillStyle='#ee7766'; g.fillRect(39,36,9,6); g.fillRect(54,36,9,6);   // 원래 눈썹 자리
    g.fillStyle='#ee6f63'; g.fillRect(46,54,13,7);          // 원래 입 자리
    g.fillStyle='#e0524e66'; g.fillRect(36,42,30,2); g.fillRect(36,47,30,13);   // 눈은 살리고 얼굴에 열기
    g.globalCompositeOperation='source-over';
    const brow='#1a1226';
    // 눈썹: 바깥쪽은 높고 안쪽은 낮게 — 찡그린 ᐯ 모양 (얼굴 가운데 x=51.5 기준으로 좌우 대칭)
    [[39,36],[42,38],[45,40],[48,41]].forEach(([x,y])=>{
      g.fillStyle=brow; g.fillRect(x,y,3,4); g.fillRect(100-x,y,3,4);
    });
    // 입: 소리 지르는 모양
    g.fillStyle='#2b0f1c'; g.fillRect(48,55,9,6);
    g.fillStyle='#fff0e2'; g.fillRect(48,55,9,2);
    g.fillStyle='#b83a4a'; g.fillRect(51,59,3,2);
    // 이마의 핏줄(💢)
    g.fillStyle='#ff3b4d';
    [[60,29],[66,29],[63,32],[60,35],[66,35]].forEach(([x,y])=>g.fillRect(x,y,3,3));
    angryBossCanvas=c;
    return c;
  }
  // 주인공 표정: 스트레스 구간(61~80 힘든 표정 / 81~ 미치기 직전)에 맞춰 원본 얼굴 위에 눈·눈썹·입을 덧그립니다.
  // 좌표는 주인공 한 칸(96×132 텍스처 픽셀) 안의 얼굴 위치 기준입니다. 눈 높이는 y≈50~54, 입은 y≈57~59.
  const playerFaceCache={};
  function playerFace(mood) {
    if(playerFaceCache[mood]) return playerFaceCache[mood];
    const c=document.createElement('canvas');
    c.width=actorWidth*textureDensity; c.height=actorHeight*textureDensity;
    const g=c.getContext('2d');
    g.imageSmoothingEnabled=false;
    const slot=actorSlots.player;
    g.drawImage(actorSheet,(slot%8)*actorWidth*textureDensity,Math.floor(slot/8)*actorHeight*textureDensity,c.width,c.height,0,0,c.width,c.height);
    const R=(color,x,y,w,h)=>{ g.fillStyle=color; g.fillRect(x,y,w,h); };
    // 두께 th인 선(왼→오른쪽, 계단식으로) — 눈썹용
    const line=(color,x0,y0,x1,y1,th)=>{
      const n=Math.abs(x1-x0);
      for(let i=0;i<=n;i++) R(color,x0+(x1>x0?i:-i),Math.round(y0+(y1-y0)*i/n),1,th);
    };
    const SKIN='#fcc8a2', INK='#1a1530';
    const clearMouth=()=>R(SKIN,43,56,13,5);
    g.globalCompositeOperation='source-atop';
    if(mood==='tired') {
      // 'darken'은 밝은 살색만 어둡게 하고 어두운 머리카락은 그대로 둡니다 → 핏기 없는 얼굴
      g.globalCompositeOperation='darken'; g.fillStyle='#c9c8b4'; g.fillRect(36,44,28,19);
      g.globalCompositeOperation='source-atop';
      R(SKIN,39,50,6,2); R(SKIN,54,50,6,2);                           // 무거운 눈꺼풀
    } else {
      // 'multiply'로 살색만 붉게(머리카락은 그대로) → 달아오른 얼굴
      g.globalCompositeOperation='multiply'; g.fillStyle='#ffb8b4'; g.fillRect(36,46,28,16);
      g.globalCompositeOperation='source-atop';
      R('#fff6ea',38,49,7,6); R('#fff6ea',53,49,8,6);                 // 커진 눈
    }
    g.globalCompositeOperation='source-over';
    if(mood==='tired') {
      R(INK,39,52,6,1); R(INK,54,52,6,1);                             // 처진 눈꺼풀 선
      R('#a86f86',38,55,7,1); R('#a86f86',39,56,5,1);                 // 다크서클
      R('#a86f86',54,55,7,1); R('#a86f86',55,56,5,1);
      line(INK,37,49,45,45,2); line(INK,62,49,54,45,2);              // 팔(八)자 눈썹
      clearMouth();
      R('#7a4852',47,58,5,1); R('#7a4852',45,59,2,1); R('#7a4852',52,59,2,1); // 일자 입에서 처진 입꼬리
      R('#9fd3f7',64,46,2,3); R('#cfeaff',64,46,1,1); R('#9fd3f7',63,49,1,1); // 식은땀
    } else {
      R(INK,38,48,7,1); R(INK,53,48,8,1); R(INK,37,49,1,6); R(INK,61,49,1,6); // 눈 테두리
      R('#e0484e',38,50,2,1); R('#e0484e',43,53,2,1); R('#e0484e',54,51,1,2); R('#e0484e',59,50,2,1); R('#e0484e',57,54,2,1); // 핏발
      R(INK,40,51,2,2); R(INK,57,52,2,2);                             // 서로 다른 곳을 보는 작은 눈동자
      line(INK,37,45,45,49,2); line(INK,62,44,54,48,2);              // 찌푸린 눈썹 (오른쪽은 살짝 더 높게)
      clearMouth();
      R('#3a1a2a',43,57,13,4); R('#fff3e6',44,57,11,2);               // 이를 악문 웃음
      [47,50,53].forEach(x=>R('#c9a89a',x,57,1,2)); R('#3a1a2a',44,59,11,1);
      R(INK,42,56,1,1); R(INK,56,56,1,1);                             // 올라간 입꼬리
      R('#9fd3f7',36,47,2,3); R('#9fd3f7',63,50,2,3); R('#9fd3f7',65,45,1,2);  // 식은땀
    }
    playerFaceCache[mood]=c;
    return c;
  }
  function sprite(kind,portrait=false,mood='') {
    const key=kind+':'+portrait+':'+mood;
    if(spriteCache.has(key)) return spriteCache.get(key);
    const canvas=document.createElement('canvas');
    canvas.width=portrait?104:actorWidth*textureDensity;
    canvas.height=portrait?104:actorHeight*textureDensity;
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    const slot=actorSlots[kind]??actorSlots.player;
    if(kind==='boss' && mood==='angry') {
      const face=angryBoss();
      if(portrait) {
        rect(ctx,0,0,104,104,'#24324b');
        rect(ctx,4,4,96,96,'#8a3f52');
        ctx.drawImage(face,3*textureDensity,3*textureDensity,26*textureDensity,26*textureDensity,4,4,96,96);
      } else ctx.drawImage(face,0,0);
      const angryUrl=canvas.toDataURL();
      spriteCache.set(key,angryUrl);
      return angryUrl;
    }
    if(portrait) {
      let background=kind==='jisoo'?'#4b777e':kind==='boss'?'#625775':'#4b6380';
      if(kind==='player' && mood==='tired') background='#977649';
      if(kind==='player' && mood==='edge') background='#9c4c64';
      rect(ctx,0,0,104,104,'#24324b');
      rect(ctx,4,4,96,96,background);
      rect(ctx,8,8,88,32,'#b5c4dd20');
      if(kind==='player' && (mood==='tired'||mood==='edge')) {
        ctx.drawImage(playerFace(mood),3*textureDensity,3*textureDensity,(actorWidth-6)*textureDensity,26*textureDensity,4,4,96,96);
      } else drawActorCell(ctx,slot,3,26,4,4,96,96,3);
    } else {
      drawActorCell(ctx,slot,0,actorHeight,0,0,canvas.width,canvas.height);
    }
    const url=canvas.toDataURL();
    spriteCache.set(key,url);
    return url;
  }
  function wall(ctx,color,base,y=91,view={x:0,y:0,width:W,height:H}) {
    const left=Math.floor(view.x)-1, right=Math.ceil(view.x+view.width)+1, ceiling=Math.floor(view.y);
    rect(ctx,left,ceiling-1,right-left,y-ceiling+1,color);
    rect(ctx,left,ceiling,right-left,5,'#172239');
    rect(ctx,left,ceiling+5,right-left,2,'#90a9c453');
    rect(ctx,left,ceiling+7,right-left,6,'#222c4648');
    for(let x=9+Math.floor((view.x-9)/19)*19;x<view.x+view.width;x+=19) {
      rect(ctx,x,ceiling+13,1,y-ceiling-19,'#1f2d4932');
      rect(ctx,x+1,ceiling+13,1,y-ceiling-19,'#a2bbd817');
      for(let row=19+Math.floor(ceiling/14)*14;row<y-9;row+=14) {
        const sx=x+(row%3)*3+5;
        rect(ctx,sx,row,1,3,'#afc0d329');
        rect(ctx,sx-1,row+1,3,1,'#afc0d329');
      }
    }
    rect(ctx,left,y-8,right-left,7,base);
    rect(ctx,left,y-8,right-left,1,trim);
    rect(ctx,left,y-3,right-left,1,'#8fa9bb44');
    rect(ctx,left,y-1,right-left,4,outline);
  }
  function floor(ctx,choices,y=94,size=24,stone=false,view={x:0,y:0,width:W,height:H}) {
    const left=Math.floor(view.x)-1, right=Math.ceil(view.x+view.width)+1, bottom=Math.ceil(view.y+view.height)+1;
    rect(ctx,left,y-1,right-left,bottom-y+1,choices[0]);
    const h=stone?13:8;
    for(let row=0;y+row*h<bottom;row++) {
      const yy=y+row*h;
      for(let x=Math.floor(view.x/size)*size-size;x<view.x+view.width;x+=size) {
        const xx=x+(row%3)*Math.floor(size/3);
        rect(ctx,xx,yy,size-1,h-1,choices[1+Math.floor(rnd(row*61+x+233)*(choices.length-1))]);
        rect(ctx,xx+1,yy+1,size-3,1,'#adbfda24');
        rect(ctx,xx+size-2,yy+2,1,h-3,'#111c3437');
        for(let i=0;i<4;i++) {
          const grain=xx+3+rnd(xx+row*11+i)*(size-9);
          rect(ctx,grain,yy+3+rnd(yy+i+xx)*(h-5),stone?2:3+i*2,1,i%2?'#18254535':'#b3c3cf25');
        }
      }
    }
    rect(ctx,left,y,right-left,5,'#131c3b56');
  }
  function skyline(ctx,x,y,w,h,tone,view=null,travel=0) {
    if(skyOverride!==null) tone=skyOverride;
    const dawn=tone>=4;
    const [zenith,middle,horizon,far,near]=windows[tone];
    ctx.save();
    const left=view?Math.floor(view.x)-1:x, top=view?Math.min(y,Math.floor(view.y))-1:y;
    const right=view?Math.ceil(view.x+view.width)+1:x+w;
    ctx.beginPath(); ctx.rect(left,top,right-left,y+h-top); ctx.clip();
    const sky=ctx.createLinearGradient(x,y,x,y+h);
    sky.addColorStop(0,zenith); sky.addColorStop(.45,middle); sky.addColorStop(1,horizon);
    ctx.fillStyle=sky; ctx.fillRect(left,top,right-left,y+h-top);
    for(let j=0;!dawn&&j<25;j++){
      const sx=x+Math.floor(rnd(j+49)*w), sy=y+Math.floor(rnd(j+807)*h*.7);
      rect(ctx,sx,sy,2+(j%3)*2,1,j%4?'#c1cce42c':'#e2c6db49');
    }
    for(let j=0;!dawn&&j<12;j++){
      const sx=x+rnd(j+109)*w, sy=y+3+rnd(j+991)*h*.38;
      rect(ctx,sx,sy,1,1,tone===1?'#cfdbd969':'#ded6e0a9');
    }
    if(view&&!dawn) for(let column=Math.floor(left/24);column<Math.ceil(right/24);column++) {
      const starX=column*24+Math.floor(rnd(column+719)*18);
      if(starX>=x&&starX<x+w) continue;
      const starY=y+5+Math.floor(rnd(column+431)*h*.4);
      rect(ctx,starX,starY,1,1,'#d8e0ed7a');
    }
    const moonX=Math.round(x+w*.69), moonY=Math.round(y+h*.24);
    if(dawn){
      // 달 대신 떠오르는 해
      const r=Math.max(3,Math.round(h*.09)), sunY=Math.round(y+h*(.52-.2*((tone-4)/3)));
      rect(ctx,moonX-r-1,sunY-r-1,r*2+2,r*2+2,'#ffe9a022');
      ctx.fillStyle=tone>=6?'#fff2b0':'#ffd890';
      ctx.beginPath(); ctx.arc(moonX,sunY,r,0,Math.PI*2); ctx.fill();
    } else if(tone!==1){
      pixels(ctx,moonX,moonY,[
        '...mmm..','..mm....','.mm.....','mm......','mm......',
        '.mm....m','..mm..m.','...mmm..'
      ],{m:'#d9dbea'},w>220?1.5:1);
    }
    for(let row=0;row<2;row++) {
      const count=row?Math.max(6,Math.floor(w/22)):Math.max(8,Math.floor(w/16));
      const shift=travel*(row?.7:.35);
      const first=view||travel?Math.floor((left-x+shift)/(w/count))-1:0;
      const last=view||travel?Math.ceil((right-x+shift)/(w/count))+1:count;
      for(let i=first;i<last;i++) {
        const grain=i+row*127;
        const xx=Math.round(x+i*w/count-shift);
        const ww=Math.round(w/count)+1;
        const hh=Math.round(h*((row?.18:.27)+rnd(grain+13)*(row?.23:.25)));
        const yy=y+h-hh-(row?0:h*.08);
        rect(ctx,xx,yy,ww-1,hh+4,row?near:far);
        rect(ctx,xx+1,yy-2,Math.max(2,ww-4),2,row?near:far);
        if(i%4===2) rect(ctx,xx+ww*.5,yy-7,1,5,row?near:far);
        rect(ctx,xx+ww-3,yy+2,2,hh,'#17274432');
        for(let ry=3;ry<hh-2;ry+=5) for(let rx=2;rx<ww-2;rx+=5){
          const lightness=rnd(ry*31+rx*17+grain*5);
          if(lightness>.49) rect(ctx,xx+rx,yy+ry,2,1,
            lightness>.83?'#e9bf9cb7':lightness>.65?'#a6c3d696':'#839ec78b');
        }
      }
    }
    ctx.restore();
  }
  function windowFrame(ctx,x,y,w,h,tone=0,sky=null) {
    bevel(ctx,x,y,w,h,'#475a78','#8699af');
    if(sky) {
      ctx.save(); ctx.beginPath(); ctx.rect(x+4,y+4,w-8,h-8); ctx.clip();
      skyline(ctx,sky.x,sky.y,sky.width,sky.height,tone);
      ctx.restore();
    } else skyline(ctx,x+4,y+4,w-8,h-8,tone);
    for(const dx of [Math.round(w/3),Math.round(w*2/3)]) {
      rect(ctx,x+dx,y+3,2,h-6,'#576d8f');
      rect(ctx,x+dx,y+3,1,h-6,'#a3b6ca');
    }
    rect(ctx,x+4,y+h*.55,w-8,2,'#6f87a7');
    rect(ctx,x-2,y+h-1,w+4,3,'#354766');
    rect(ctx,x-2,y+h-1,w+4,1,'#a5b6c9');
    rect(ctx,x+8,y+6,3,h-9,'#afc8ec25');
    rect(ctx,x+12,y+6,1,h-11,'#afc8ec20');
  }
  function plant(ctx,x,y,scale=1) {
    ctx.save();ctx.translate(x,y);
    shadow(ctx,0,0,21*scale);
    pixels(ctx,-12*scale,-27*scale,[
      '.......o......','.....orlo.....','..oo..orr..o..','.orlr..rg.orl.',
      'orllrr.rhrolro','.orghggghroro','..ohrgglgggro.','....oorghroo..',
      '.....oogh.....','...oooooooo...','...ottttpto...','....otttpo....',
      '....oppppo....','.....oooo.....'
    ],{o:'#1f3546',r:'#60898b',g:'#416e73',h:'#437f77',l:'#a2b79f',t:'#85758f',p:'#564e73'},2*scale);
    ctx.restore();
  }
  function door(ctx,x,y,w,h,style='office') {
    const office=style==='office';
    const front=office?'#4d627d':'#5c5576';
    const edge=office?'#7895a7':'#8d88a3';
    bevel(ctx,x,y,w,h,front,edge);
    rect(ctx,x+5,y+5,w-10,h-8,'#253149');
    rect(ctx,x+7,y+6,w-14,h-9,front);
    for (const [dy,depth] of [[10,.42],[Math.round(h*.51),.34]]) {
      rect(ctx,x+10,y+dy,w-20,h*depth,'#34445f');
      rect(ctx,x+11,y+dy+1,w-22,h*depth-2,office?'#58708c':'#696181');
      rect(ctx,x+12,y+dy+2,w-24,1,edge);
      rect(ctx,x+11,y+dy+h*depth-2,w-22,1,'#2a324e');
    }
    rect(ctx,x+w-11,y+h*.58,4,4,'#32324d');
    rect(ctx,x+w-11,y+h*.58,4,2,office?'#b6d4cf':gold);
    rect(ctx,x+2,y+h-2,w-4,3,'#344058');
  }
  function shelf(ctx,x,y,w,h) {
    bevel(ctx,x,y,w,h,'#585671','#9694a5');
    const book=['#b98092','#6ca7a0','#d0b493','#847ca8','#9aadc2'];
    const cell=Math.floor((h-10)/3);
    for(let j=0;j<3;j++) {
      const yy=y+5+j*cell;
      rect(ctx,x+4,yy,w-8,cell-2,'#292a43');
      rect(ctx,x+4,yy+cell-2,w-8,1,'#8b879d');
      for(let i=0;i<Math.floor((w-10)/5);i++) {
        const c=book[Math.floor(rnd(i+j*53)*book.length)];
        const ht=5+Math.floor(rnd(i+j*6+23)*Math.max(1,cell-10));
        const xx=x+5+i*5, base=yy+cell-2;
        rect(ctx,xx,base-ht,3+(i%3===1),ht,c);
        rect(ctx,xx,base-ht+2,3,1,'#e5d4d46a');
        rect(ctx,xx+2,base-ht+1,1,ht-1,'#34405a60');
      }
    }
  }
  function mug(ctx,x,y,color='#ccdedc') {
    rect(ctx,x,y,8,7,outline);
    rect(ctx,x+1,y+1,5,5,color);
    rect(ctx,x+1,y+1,5,1,'#9b777e');
    rect(ctx,x+7,y+2,2,3,color);
  }
  function rug(ctx,x,y,w,h,base,edge) {
    shadow(ctx,x+w/2,y+h,w);
    rect(ctx,x+2,y,w-4,h,outline); rect(ctx,x,y+2,w,h-4,outline);
    rect(ctx,x+2,y+2,w-4,h-4,edge);
    rect(ctx,x+4,y+4,w-8,h-8,base);
    for(let dx=7;dx<w-7;dx+=5){
      rect(ctx,x+dx,y+3,2,1,'#d5b7c89c');
      rect(ctx,x+dx,y+h-4,2,1,'#d5b7c89c');
    }
    for(let yy=10;yy<h-9;yy+=9) for(let xx=10;xx<w-9;xx+=12){
      if(xx===10||yy===10||xx>w-26||yy>h-22) {
        rect(ctx,x+xx,y+yy+1,5,1,'#b8b5ca3f');
        rect(ctx,x+xx+2,y+yy,1,3,'#b8b5ca3f');
      }
    }
  }
  function lamp(ctx,x,y) {
    rect(ctx,x-6,y-2,13,3,outline);
    rect(ctx,x,y-21,2,20,'#c0aabd');
    pixels(ctx,x-9,y-29,['....oooooooo....','...ohhhhhhhho...','..ohhhhllhhhho..','.ohhhhllllhhhho.','ohhhhhllllhhhhho','oooooooooooooooo'],
      {o:'#3e405b',h:'#c5aabd',l:'#efc4ba'},1.15);
    light(ctx,x+1,y-20,33,30,'#edbcb7b8',.56);
  }
  function framedPrint(ctx,x,y,tone) {
    bevel(ctx,x,y,22,17,'#817e9a','#b1a9b3');
    rect(ctx,x+3,y+3,16,10,tone);
    pixels(ctx,x+5,y+6,['.......a..','..a...aaa.','.aaa.aaaaa','aaaaaaaaaa'],{a:'#a6bcc3'},1);
    rect(ctx,x+4,y+14,14,1,'#aca7b1');
  }
  function home(ctx,view={x:0,y:0,width:W,height:H}) {
    wall(ctx,'#4f5876','#384863',79,view);
    floor(ctx,['#2f394f','#48536b','#49566f','#515a72','#52637a'],82,29,false,view);
    const bedroomLeft=Math.min(0,view.x), roomBottom=view.y+view.height;
    rect(ctx,bedroomLeft,7,169-bedroomLeft,64,'#7c70872b');
    rect(ctx,226,8,124,66,'#4072784f');
    for(let yy=18;yy<78;yy+=8) for(let xx=231-(yy%3)*3;xx<350;xx+=12){
      rect(ctx,xx,yy,11,7,'#94a7b324');
    }
    const beam=[[29,81],[108,81],[186,165],[100,165]];
    poly(ctx,beam,'#829fe136');
    windowFrame(ctx,19,14,123,56);
    rect(ctx,14,13,135,2,'#a0adc7');
    for(const xx of [17,134]){
      rect(ctx,xx,15,11,40,'#6c6e9b');
      rect(ctx,xx+2,16,2,38,'#a59bb7');
      rect(ctx,xx+8,15,2,39,'#464e76');
      rect(ctx,xx,43,10,2,'#c6a7b9');
    }
    rug(ctx,14,91,115,92,'#5c648b','#8587a7');
    bevel(ctx,36,76,66,69,'#57556e','#918ba7');
    rect(ctx,40,80,58,13,'#737595'); rect(ctx,42,82,54,2,'#b3b0c1');
    for(const x of [42,70]){
      rect(ctx,x,92,25,13,'#7b8dab'); rect(ctx,x+1,92,23,10,'#c3cbd7');
      rect(ctx,x+4,94,15,2,'#dbe1e5');
    }
    rect(ctx,40,105,59,35,'#6a78a2');
    rect(ctx,41,107,57,5,'#b098ba'); rect(ctx,42,112,55,1,'#d2bbc8');
    for(let y=115;y<138;y+=7) for(let x=46+(y%3)*2;x<91;x+=8) {
      rect(ctx,x+1,y,1,3,'#a1b1cd'); rect(ctx,x,y+1,3,1,'#a1b1cd');
    }
    rect(ctx,39,139,61,3,'#444d71'); rect(ctx,37,144,64,2,'#242c46');

    bevel(ctx,40,155,59,17,'#5a5877','#9997b0');
    rect(ctx,44,166,51,2,'#413d5e'); rect(ctx,66,163,7,2,'#c4a8a7');
    rect(ctx,49,158,18,4,'#8899bc'); rect(ctx,48,160,19,2,'#b5b6c7');
    rect(ctx,79,158,12,5,'#789a9c'); rect(ctx,80,158,9,1,'#b7c4c5');
    bevel(ctx,109,78,33,23,'#625f80','#9f97ad');
    rect(ctx,113,92,24,6,'#484d69'); rect(ctx,121,94,7,1,'#bab5c3');
    lamp(ctx,118,87);
    rect(ctx,128,83,9,5,'#283551'); rect(ctx,129,84,7,2,'#a9b4d4');
    rect(ctx,130,84,1,1,gold);
    shelf(ctx,148,25,28,54);
    framedPrint(ctx,190,28,'#627e99');
    plant(ctx,157,126,.85);
    rug(ctx,177,95,44,26,'#506979','#79939f');

    rect(ctx,177,6,6,77,outline); rect(ctx,177,6,2,72,'#8192ac');
    rect(ctx,221,6,6,117,outline); rect(ctx,221,6,2,113,'#798da8');
    rect(ctx,223,79,3,43,'#52617f'); rect(ctx,225,120,5,3,'#1b283f');
    rect(ctx,221,6,6,5,'#acb7cb');

    bevel(ctx,232,45,110,41,'#56727e','#9bafb3');
    rect(ctx,237,48,98,16,'#8194a8');
    rect(ctx,240,51,25,11,'#374b67'); rect(ctx,242,53,21,7,'#657d97');
    rect(ctx,250,48,2,6,'#c6d9df'); rect(ctx,250,48,6,1,'#c6d9df');
    rect(ctx,267,49,20,13,'#4b6378'); mug(ctx,270,53,'#b5c6a8');
    rect(ctx,298,50,32,13,'#35405b');
    for(const x of [302,316]){
      rect(ctx,x,52,9,8,'#798298'); rect(ctx,x+2,54,5,4,'#525c77');
    }
    for(const x of [238,263,288,313]){
      rect(ctx,x,67,21,14,'#455e72'); rect(ctx,x+1,68,19,1,'#9aaeac');
      rect(ctx,x+7,72,7,2,'#a6beb9');
    }
    bevel(ctx,285,16,53,21,'#637783','#a0b2b7');
    rect(ctx,289,26,43,3,'#475d73'); rect(ctx,308,20,2,12,'#8aa6b0');
    bevel(ctx,343,35,21,50,'#818da5','#bac6d1');
    rect(ctx,347,54,13,2,'#495c78'); rect(ctx,347,42,2,10,'#c8d7df');
    rect(ctx,347,61,2,8,'#c8d7df'); rect(ctx,352,41,6,7,'#b5abc6');
    door(ctx,370,21,36,64,'home');
    rug(ctx,366,90,39,15,'#4b6177','#8b91aa');
    plant(ctx,396,123,.66);

    rug(ctx,252,114,129,72,'#485d81','#758ca6');
    bevel(ctx,269,103,82,31,'#4b7882','#91aeb0');
    rect(ctx,274,106,72,9,'#7da1a6'); rect(ctx,277,108,22,6,'#88acaf');
    rect(ctx,322,107,18,7,'#9e91a8');
    for(const x of [275,309]){
      rect(ctx,x,116,32,11,'#659197'); rect(ctx,x,116,31,1,'#adbec4');
      rect(ctx,x,125,31,2,'#456b7e');
    }
    rect(ctx,268,112,5,15,'#7a9fa7'); rect(ctx,343,112,7,15,'#7a9fa7');
    rect(ctx,274,134,4,4,'#262c45'); rect(ctx,343,134,4,4,'#262c45');
    bevel(ctx,293,149,44,20,'#666882','#a49ab2');
    rect(ctx,298,165,34,2,'#4e5571');
    mug(ctx,317,153,'#b9d3c9');
    rect(ctx,300,153,12,7,'#9c88ae'); rect(ctx,301,153,10,1,'#c2abc9');
    rect(ctx,301,159,9,1,'#c5cad9');
    lamp(ctx,365,128);
    plant(ctx,379,174,.9);
    bevel(ctx,199,12,13,13,'#64738f','#a6a8bf');
    rect(ctx,202,15,7,7,'#b0b3c8');
    rect(ctx,205,16,1,4,'#515b77'); rect(ctx,205,19,3,1,'#515b77');
    rect(ctx,193,68,15,3,'#9ca6bd');
    pixels(ctx,195,71,['...hh...','..hssh..','.hsssshh','hssssssh','hssssssh','..ssss..','..sdds..','..dddd..'],
      {h:'#2c3b59',s:'#677e9e',d:'#465b7d'},1.6);
    bevel(ctx,16,75,14,11,'#69657d','#a19cb3');
    rect(ctx,19,78,8,4,'#4d5979');
    rect(ctx,20,79,6,1,'#d3a5ac');
    rect(ctx,view.x+4,roomBottom-5,view.width-8,2,'#19243e');
    rect(ctx,view.x+8,roomBottom-7,view.width-16,1,'#9ca9c629');
  }
  function elevator(ctx,view={x:0,y:0,width:W,height:H}) {
    wall(ctx,'#60718a','#40556f',118,view);
    floor(ctx,['#3c4862','#505d78','#5a6680','#566883','#61718a'],121,29,true,view);
    for(let y=16;y<117;y+=16) rect(ctx,view.x,y,view.width,1,'#3e526b80');
    for(let x=8+Math.floor((view.x-8)/24)*24;x<view.x+view.width;x+=24) rect(ctx,x,9,1,103,'#d0d5e026');
    windowFrame(ctx,12,25,68,48,0);
    bevel(ctx,124,28,119,92,'#4b5b77','#8d9db6');
    rect(ctx,130,35,107,82,'#26324b');
    bevel(ctx,163,10,43,17,'#455a76','#879cb2'); rect(ctx,171,14,27,9,'#1d2a42');
    for(const x of [125,239]) rect(ctx,x,33,2,82,'#a9b7c8');
    rect(ctx,128,117,111,3,'#91a2b9'); rect(ctx,135,119,100,1,'#465774');
    bevel(ctx,249,67,15,27,'#5b708a','#9daec2');
    rect(ctx,255,85,3,3,'#3a536e');
    bevel(ctx,302,29,77,91,'#415575','#91a1b5');
    rect(ctx,309,36,63,82,'#283650');
    poly(ctx,[[310,116],[371,116],[357,60],[324,60]],'#202c45');
    const treads=['#596e89','#526781','#495d78','#435773','#3b4d68','#354560','#30405b','#2a3751'];
    for(const [i,color] of treads.entries()) {
      const x=312+i*2, y=111-i*6, width=55-i*4;
      rect(ctx,x,y,width,4,color);
      rect(ctx,x,y+4,width,1,'#27354e');
      rect(ctx,x+1,y,width-2,1,i<4?'#8599ac':'#617893');
    }
    poly(ctx,[[312,99],[315,100],[328,63],[326,62]],'#7791a9');
    poly(ctx,[[368,99],[365,100],[352,63],[354,62]],'#687f99');
    rect(ctx,313,99,2,12,'#7388a0'); rect(ctx,365,99,2,12,'#7388a0');
    rect(ctx,311,115,59,2,'#7388a0');
    bevel(ctx,325,13,30,12,'#335867','#7baca9');
    pixels(ctx,330,17,['..g..','..g..','g.g.g','.ggg.','..g..'],{g:'#abddd1'},1);
    rect(ctx,338,18,11,1,'#9edaca'); rect(ctx,339,20,9,1,'#7fb2b3');
    light(ctx,340,20,23,12,'#a1e5de8a',.38);
    framedPrint(ctx,276,49,'#586e8a');
    plant(ctx,84,133,.97); plant(ctx,391,121,.80);
    rug(ctx,151,139,67,29,'#535c85','#8392ab');
    bevel(ctx,15,123,33,14,'#6b718d','#969eb2');
    rect(ctx,19,136,3,6,'#394760'); rect(ctx,42,136,3,6,'#394760');
  }
  function layoutBench({x,y,width,height,inset},count) {
    const pitch=(width-inset*2)/count;
    const seats=Array.from({length:count},(_,i)=>({
      x:x+inset+(i+.5)*pitch, y:y+14, w:pitch-4, h:49
    }));
    return {x,y,width,height,seats};
  }
  const storyBench=layoutBench({x:11,y:84,width:316,height:40,inset:8},6);
  const storyRiders=['commuterE','commuterF','passenger','commuterD','commuterH','commuterG'];

  function seatCushion(ctx,{x,y,w},empty=false) {
    const left=x-w/2;
    rect(ctx,left,y-7,w,17,empty?'#81aaa7':'#567f8d');
    rect(ctx,left+2,y-5,w-4,1,empty?'#bad8cd':'#85a5b4');
    rect(ctx,left,y+12,w,9,empty?'#a0c6b6':'#6d95a0');
    rect(ctx,left+2,y+19,w-4,1,empty?'#709894':'#405f7d');
    for(const dx of [.18,.39,.61,.82]) rect(ctx,left+w*dx,y+2,1,1,'#a2bec7');
  }
  function drawBench(ctx,{x,y,width,height,seats}) {
    bevel(ctx,x,y,width,height,'#426978','#8bacb2','#394d5f');
    rect(ctx,x+3,y+21,width-6,height-25,'#426978');
    for(const seat of seats) seatCushion(ctx,seat);
  }
  function train(ctx,view={x:0,y:0,width:W,height:H}) {
    wall(ctx,'#687e94','#415977',116,view);
    floor(ctx,['#37465f','#4c627c','#536580','#596d86'],119,25,true,view);
    const windowLefts=[13,94,175,256];
    for(const x of windowLefts) bevel(ctx,x,26,68,52,'#8e9caf','#becad1');
    ctx.save(); ctx.beginPath();
    for(const x of windowLefts) ctx.rect(x+4,30,60,44);
    ctx.clip(); skyline(ctx,17,30,303,44,0); ctx.restore();
    for(const x of windowLefts) rect(ctx,x+35,30,2,44,'#7990a8');
    drawBench(ctx,storyBench);
    bevel(ctx,346,25,58,96,'#7d8fa7','#aab8cb');
    rect(ctx,352,32,45,53,'#455678'); rect(ctx,354,34,41,20,'#596e92');
    rect(ctx,374,29,2,86,'#bac4d1'); rect(ctx,350,118,51,3,'#bac5a5');
    for(const x of [355,383]){
      rect(ctx,x,91,10,4,'#5d728e'); rect(ctx,x+2,92,6,1,'#c9d5d4');
    }
    for(const x of [3,335]){
      rect(ctx,x,18,4,138,'#6f8ba3'); rect(ctx,x+1,18,1,137,'#c3d2d5');
      rect(ctx,x-2,154,8,2,'#314663');
    }
    for(let x=28+Math.floor((view.x-28)/27)*27;x<view.x+view.width-26;x+=27) rect(ctx,x,175,10,2,'#8699b4aa');
    rect(ctx,view.x,13,view.width,3,'#bfcbda'); rect(ctx,view.x,16,view.width,2,'#47607b');
    for(let x=25+Math.floor((view.x-25)/35)*35;x<view.x+view.width-10;x+=35){
      rect(ctx,x,16,2,9,'#647992');
      pixels(ctx,x-4,24,['.ooooo.','ol...lo','ol...lo','.olllo.'],{o:'#3f5874',l:'#b9d3d7'},1.5);
    }
  }
  function desk(ctx,x,y,w,screen=false) {
    shadow(ctx,x+w/2,y+29,w+8);
    bevel(ctx,x,y,w,27,'#66748d','#a3a9bb');
    rect(ctx,x+2,y+18,w-4,5,'#505977');
    rect(ctx,x+8,y+23,5,16,'#414867'); rect(ctx,x+w-12,y+23,6,16,'#414867');
    rect(ctx,x+9,y+25,1,12,'#728099'); rect(ctx,x+w-12,y+34,6,2,'#8c93a7');
    if(screen){
      bevel(ctx,x+9,y-14,32,20,'#6d7d98','#b0becd');
      rect(ctx,x+12,y-11,25,12,'#25364f');
      rect(ctx,x+14,y-9,18,2,'#85c2bd');
      rect(ctx,x+14,y-6,12,1,'#78a2b5');
      rect(ctx,x+14,y-3,16,1,'#b096b8');
      rect(ctx,x+24,y+4,3,4,'#3c4d68');
      rect(ctx,x+19,y+8,13,2,'#404e6a');
      rect(ctx,x+10,y+12,29,5,'#a7abb8');
      for(let i=0;i<8;i++) rect(ctx,x+12+i*3,y+13,1,2,'#5b6982');
      rect(ctx,x+44,y+12,5,5,'#abb6c5');
    }
    rect(ctx,x+w-21,y+6,14,10,'#4d5674');
    rect(ctx,x+w-23,y+4,14,10,'#baaebe');
    rect(ctx,x+w-21,y+7,9,1,'#536783'); rect(ctx,x+w-21,y+10,7,1,'#8a758c');
  }
  function chair(ctx,x,y) {
    shadow(ctx,x,y+11,21);
    rect(ctx,x-2,y+3,4,8,'#28364f'); rect(ctx,x-6,y+9,12,2,'#242e49');
    bevel(ctx,x-8,y-8,16,13,'#485975','#788da6');
    rect(ctx,x-6,y-5,12,5,'#657e98');
    rect(ctx,x-6,y+1,12,2,'#9a9fba');
  }
  function counter(ctx,x,y) {
    bevel(ctx,x,y,106,37,'#547386','#92a8b3');
    rect(ctx,x+4,y+5,98,15,'#899bad'); rect(ctx,x+4,y+23,98,2,'#42566f');
    for(let i=0;i<4;i++) {
      rect(ctx,x+6+i*24,y+27,20,5,'#3e5871'); rect(ctx,x+13+i*24,y+28,6,1,'#a5b8c3');
    }
    bevel(ctx,x+48,y-13,19,29,'#465674','#9eaebc');
    rect(ctx,x+51,y-10,13,3,'#698f9e'); rect(ctx,x+51,y-4,13,9,'#283851');
    mug(ctx,x+55,y,'#b8cccf');
    rect(ctx,x+73,y+6,18,8,'#394d6a'); rect(ctx,x+75,y+7,14,5,'#5d748c');
    rect(ctx,x+81,y+4,2,6,'#c5c9d5');
  }
  function office(ctx,scene,night,view={x:0,y:0,width:W,height:H}) {
    const eve=scene==='last'||scene==='leave'||scene==='coffee';
    const coffee=scene==='coffee';
    const windowSky={x:26,y:16,width:252,height:49};
    wall(ctx,night?'#3d4b68':eve?'#565973':'#546782','#3b4a69',79,view);
    floor(ctx,night?['#30394f','#404d68','#43536d','#485574']:['#3a435e','#4d5e7a','#53617d','#596984'],82,28,true,view);
    windowFrame(ctx,22,12,128,57,night?3:eve?2:1,windowSky);
    windowFrame(ctx,161,12,121,57,night?3:eve?2:1,windowSky);
    framedPrint(ctx,302,20,'#697e9b');
    door(ctx,358,12,40,69);
    rect(ctx,367,18,21,3,'#6b9c9c'); rect(ctx,370,19,14,1,'#c6e1d0');
    rug(ctx,355,85,45,14,'#596884','#8295a9');
    rect(ctx,90,84,226,2,'#a3b8cb39');
    poly(ctx,[[24,80],[148,80],[256,171],[166,171]],'#a7c8e323');
    if(eve) poly(ctx,[[164,80],[280,80],[347,156],[288,156]],'#bd92c030');
    plant(ctx,14,102,.77); plant(ctx,343,103,.66);
    desk(ctx,35,99,91,true); chair(ctx,77,132);
    desk(ctx,37,159,98,true); chair(ctx,87,198);
    shelf(ctx,140,50,24,39);
    shelf(ctx,382,106,28,51);
    if(coffee){
      counter(ctx,184,81);
      rug(ctx,207,145,137,48,'#506d83','#829bab');
      bevel(ctx,262,156,65,20,'#6b6a86','#a8a3b7');
      rect(ctx,268,169,52,2,'#4d5775');
      mug(ctx,271,161,'#dbb6c5'); mug(ctx,302,161,'#aecfc7');
      chair(ctx,257,174); chair(ctx,336,172);
    } else {
      desk(ctx,175,87,82,true);
      chair(ctx,205,118);
      desk(ctx,271,139,98,true);
      chair(ctx,321,175);
      if(scene==='revision') {
        rect(ctx,321,141,15,11,'#c5b6c3');
        for(let i=0;i<3;i++) rect(ctx,323,144+i*2,9-i,1,'#7d7694');
        rect(ctx,329,146,2,1,'#b46e8c');
      }
    }
    bevel(ctx,8,137,22,20,'#6f8095','#9baabb');
    rect(ctx,12,141,15,5,'#374d69'); rect(ctx,13,147,13,2,'#b3bdce');
    rect(ctx,14,152,3,2,'#acd0c6');
    plant(ctx,392,193,.85);
    rect(ctx,view.x,view.y+view.height-4,view.width,4,'#202e47');
  }
  function paving(ctx,y,walkwayEnd,view={x:0,y:0,width:W,height:H}) {
    const left=Math.floor(view.x)-1, right=Math.ceil(view.x+view.width)+1, bottom=Math.ceil(view.y+view.height)+1;
    const walkwayColors=['#343c56','#465572','#4a5975','#515b78','#56617e'];
    rect(ctx,left,y,right-left,bottom-y,walkwayColors[0]);
    for(let row=0;y+row*13<walkwayEnd+5;row++) for(let x=Math.floor((left-24)/24)*24;x<right+24;x+=24) {
      const tileX=x+(row%3)*8, tileY=y+row*13;
      rect(ctx,tileX,tileY,23,12,walkwayColors[1+Math.floor(rnd(row*61+x+233)*4)]);
      rect(ctx,tileX+1,tileY+1,21,1,'#adbfda24'); rect(ctx,tileX+22,tileY+2,1,10,'#111c3437');
      for(let grain=0;grain<4;grain++) {
        rect(ctx,tileX+3+rnd(tileX+row*11+grain)*15,tileY+3+rnd(tileY+grain+tileX)*8,2,1,grain%2?'#18254535':'#b3c3cf25');
      }
    }
    rect(ctx,left,y,right-left,5,'#131c3b56');
    rect(ctx,left,walkwayEnd,right-left,2,'#94a3b8');
    rect(ctx,left,walkwayEnd+2,right-left,3,'#525d7a');
    rect(ctx,left,walkwayEnd+5,right-left,bottom-walkwayEnd-5,'#242e49');
    rect(ctx,left,walkwayEnd+7,right-left,1,'#607295');
    for(let x=16+Math.floor((left-16)/64)*64;x<right;x+=64) rect(ctx,x,walkwayEnd+25,32,2,'#a3afc480');
  }
  function facade(ctx,x,y,w,base,front,style=0) {
    rect(ctx,x-2,y+2,w+5,base-y+1,'#22314e');
    rect(ctx,x,y,w,base-y,front);
    rect(ctx,x+w-8,y+3,8,base-y-3,'#273753');
    for(let yy=y+9;yy<base;yy+=6){
      rect(ctx,x+1,yy,w-9,1,'#24355259');
      for(let xx=x+4+(yy%4)*2;xx<x+w-8;xx+=10) rect(ctx,xx,yy+1,1,5,'#2739523c');
    }
    rect(ctx,x-3,y-2,w+5,4,'#262f4d');
    rect(ctx,x-2,y-2,w+3,1,'#9a95b5');
    rect(ctx,x+10,y-7,w-23,5,'#323d59');
    rect(ctx,x+10,y-7,w-23,1,'#6d7796');
    const ground=base-18, windowBottom=ground-5;
    const paneWidth=style===1?10:6, windowPitch=style===1?17:13;
    for(let xx=x+5;xx<x+w-paneWidth-8;xx+=windowPitch) for(let yy=y+7;yy+9<=windowBottom;yy+=14){
      const lit=rnd(xx*9+yy+3)>.62;
      rect(ctx,xx-1,yy-1,paneWidth+3,10,'#27324d');
      rect(ctx,xx,yy,paneWidth,7,lit?'#c59eaa':'#7183a1');
      rect(ctx,xx+1,yy+1,paneWidth-2,4,lit?'#e2c4b0':'#536384');
      rect(ctx,xx+3,yy,1,7,'#3e506b');
      rect(ctx,xx-1,yy+7,paneWidth+2,1,'#8792ac');
    }
    rect(ctx,x+3,ground,w-11,17,'#3b4b63');
    const entryX=x+w-22;
    for(let windowX=x+6;windowX<entryX-4;windowX+=20) {
      const windowWidth=Math.min(14,entryX-5-windowX);
      if(windowWidth<5) continue;
      rect(ctx,windowX-1,ground+2,windowWidth+2,12,'#2b3b55');
      rect(ctx,windowX,ground+3,windowWidth,9,'#718b9e');
      rect(ctx,windowX+1,ground+4,2,7,'#c4d4db5c');
      rect(ctx,windowX-1,ground+13,windowWidth+2,1,'#9aabb7');
    }
    rect(ctx,entryX-1,ground+1,12,16,'#27364e');
    rect(ctx,entryX+1,ground+3,8,13,'#5a768d');
    rect(ctx,entryX+6,ground+9,1,3,'#d4dcd7');
    rect(ctx,x+1,ground-3,w-7,4,'#364665');
    rect(ctx,x+1,ground-3,w-7,1,'#8ba0b4');
    if(style===2) { rect(ctx,x+w-17,y-12,2,7,'#354660'); rect(ctx,x+w-22,y-10,12,1,'#76879d'); }
    if(style===3) {
      rect(ctx,x+4,ground-3,w-14,3,'#8f7c94');
      for(let stripe=x+8;stripe<x+w-14;stripe+=10) rect(ctx,stripe,ground-3,4,3,'#c2a5b0');
    }
  }
  function streetLamp(ctx,x,y,height,withLight=true) {
    rect(ctx,x-2,y+height-3,6,4,'#29324d');
    rect(ctx,x,y,3,height,'#283953'); rect(ctx,x,y,1,height,'#60728c');
    rect(ctx,x,y,14,2,'#2d405b');
    rect(ctx,x+8,y+1,8,3,'#435c76'); rect(ctx,x+9,y+3,6,1,'#e6cdc3');
    if(withLight) light(ctx,x+12,y+6,23,34,'#c2b4d487',.63);
    rect(ctx,x-6,y+height+1,12,1,'#a2a1bd60');
  }
  function planter(ctx,x,y,width) {
    bevel(ctx,x,y,width,19,'#5d637f','#94a0b1');
    rect(ctx,x+4,y+4,width-8,9,'#3c485f');
    for(let i=0;i<Math.floor(width/12);i++) plant(ctx,x+8+i*12,y+10,.42+(i%3)*.06);
  }
  function companyEntrance(ctx) {
    rect(ctx,138,15,144,119,'#2b3b55');
    rect(ctx,142,18,136,113,'#64758d'); rect(ctx,270,18,8,113,'#465a74');
    rect(ctx,137,12,146,6,'#35465f'); rect(ctx,139,12,142,2,'#a4b3c4');
    for(const y of [26,48]) for(const x of [151,181,211,241]) {
      bevel(ctx,x,y,23,15,'#89a8bc','#bacbd4','#3e5470');
      rect(ctx,x+11,y+1,1,13,'#58718a'); rect(ctx,x+3,y+3,4,8,'#d5e3eb59');
    }
    rect(ctx,145,66,125,2,'#394e69');
    rect(ctx,174,70,70,14,'#435f72'); rect(ctx,174,70,70,1,'#8199a8');
    rect(ctx,168,84,82,2,'#afbdc8'); rect(ctx,170,86,78,1,'#334a62');
    for(const x of [174,230]) {
      rect(ctx,x,96,15,32,'#405772'); rect(ctx,x+1,97,13,29,'#7598ad');
      rect(ctx,x+3,99,2,24,'#c4d6df66'); rect(ctx,x,128,15,1,'#a7bac8');
    }
    rect(ctx,191,87,36,46,'#354b63'); rect(ctx,193,89,32,42,'#547e96');
    rect(ctx,194,90,30,9,'#88a5b8'); rect(ctx,208,89,2,42,'#afc3cf');
    rect(ctx,203,109,2,8,'#d3e1e1'); rect(ctx,214,109,2,8,'#d3e1e1');
    rect(ctx,190,132,38,2,'#9aa9ba'); rect(ctx,191,134,36,1,'#4d6077');
    rect(ctx,194,144,30,10,'#536b80'); rect(ctx,195,144,28,1,'#788ea0');
  }
  function apartmentEntrance(ctx,night) {
    rect(ctx,211,15,105,119,'#323950');
    rect(ctx,215,18,97,114,night?'#666078':'#858399');
    rect(ctx,215,18,7,114,night?'#4e4c66':'#6c7288');
    rect(ctx,209,12,109,6,'#3b4058'); rect(ctx,212,12,103,2,'#a8a6b8');
    for(const y of [26,49]) for(const x of [228,255,282]) {
      bevel(ctx,x,y,18,16,'#414b68','#9ca9b8');
      rect(ctx,x+3,y+3,12,10,night?'#d4b49b':'#9bb8c9');
      rect(ctx,x+8,y+2,2,12,'#5b657d'); rect(ctx,x+2,y+8,14,1,'#6b738d');
      rect(ctx,x+3,y+13,12,1,night?'#a88c83':'#c3d3db');
    }
    rect(ctx,229,72,70,14,'#58677b'); rect(ctx,229,72,70,1,'#8a98aa');
    rect(ctx,238,86,52,2,'#a1acbb');
    rect(ctx,244,88,40,45,'#3d4c63'); rect(ctx,246,90,36,41,'#8194aa');
    rect(ctx,248,92,32,38,night?'#3c4c67':'#7796aa');
    rect(ctx,263,91,2,40,'#b1c3cf');
    rect(ctx,258,109,2,7,'#d3e0df'); rect(ctx,268,109,2,7,'#d3e0df');
    rect(ctx,249,94,3,28,night?'#82939766':'#c9d9de66');
    rect(ctx,287,104,4,8,'#303f58'); rect(ctx,288,105,2,2,'#b2d1ba');
    for(const x of [232,294]) {
      rect(ctx,x,94,4,6,night?'#e3c1aa':'#b3bdc8');
      if(night) light(ctx,x+2,98,13,18,'#e1c3b67a',.32);
    }
    rect(ctx,243,132,42,2,'#9aa6b5');
    rect(ctx,247,144,34,10,'#596b80'); rect(ctx,248,144,32,1,'#7c8c9e');
  }
  function street(ctx,name,night,view={x:0,y:0,width:W,height:H}) {
    const title=name==='title';
    skyline(ctx,0,0,W,136,night?3:name==='safe'?2:0,view);
    const left=Math.floor(view.x)-1, right=Math.ceil(view.x+view.width)+1;
    for(const [x,y,w] of [[0,66,60],[78,80,40],[336,58,36],[396,45,58]]) {
      facade(ctx,x,y,w,133,name==='safe'?'#4f546d':'#465879');
    }
    const exteriorColors=name==='safe'?['#4c516b','#586078','#424e69']:['#53647d','#495e78','#627087'];
    for(let index=0,edge=-18;edge>left;index++) {
      const width=[76,58,88][index%3], height=[54,76,43][index%3];
      facade(ctx,edge-width,height,width,133,exteriorColors[index%3],index%3+1);
      edge-=width+16+index%3*4;
    }
    for(let index=0,edge=474;edge<right;index++) {
      const width=[64,84,56][index%3], height=[65,40,78][index%3];
      facade(ctx,edge,height,width,133,exteriorColors[(index+1)%3],(index+1)%3+1);
      edge+=width+18+index%3*3;
    }
    rect(ctx,23,110,18,5,'#303d5d'); rect(ctx,25,111,14,2,'#ac7fa3');
    light(ctx,32,114,18,10,'#dc91b37f',.30);
    paving(ctx,131,171,view);
    if(name==='taxi') companyEntrance(ctx);
    else if(name==='safe') apartmentEntrance(ctx,night);
    for(const [x,y] of [[6,151],[114,143],[352,156]]){
      rect(ctx,x,y,21,2,'#a6a3bb36'); rect(ctx,x+3,y+2,16,1,'#7d93b750');
    }
    if(title){
      const x=232;
      poly(ctx,[[x-19,129],[x+66,129],[x+78,158],[x-29,158]],'#303b56');
      bevel(ctx,x-13,116,77,40,'#57718a','#879eb2');
      rect(ctx,x-8,121,66,34,'#24263f');
      for(let i=0;i<8;i++){
        rect(ctx,x-8+i*2,154-i*4,66-i*4,3,'#6d7a98');
        rect(ctx,x-8+i*2,154-i*4,66-i*4,1,'#acafc5');
      }
      rect(ctx,x-10,128,3,26,'#8f9fb7'); rect(ctx,x+57,128,3,26,'#8f9fb7');
      bevel(ctx,x-21,106,93,13,'#426d7d','#9fb5bf');
      rect(ctx,x-16,110,11,5,'#92cdc3'); rect(ctx,x-14,112,7,1,'#304c67');
      rect(ctx,x,110,37,2,'#c5dfd9'); rect(ctx,x+43,110,21,2,'#a3c4c3');
      rect(ctx,x,113,27,1,'#82b6b6');
      light(ctx,x+20,117,55,13,'#89dacc86',.45);
      planter(ctx,69,139,36); plant(ctx,397,157,.82);
      bevel(ctx,322,141,23,8,'#6c6b8b','#a2a6ba');
      rect(ctx,325,149,2,6,'#293a58'); rect(ctx,340,149,2,6,'#293a58');
    } else {
      planter(ctx,46,147,38);
      shadow(ctx,389,165,36);
      rect(ctx,372,144,34,13,'#28354b');
      rect(ctx,374,146,30,3,'#9a8b9c'); rect(ctx,374,151,30,3,'#8c7e93');
      rect(ctx,371,156,36,4,'#34425a'); rect(ctx,372,156,34,2,'#aaa0ae');
      rect(ctx,375,160,3,6,'#29384f'); rect(ctx,400,160,3,6,'#29384f');
    }
    const arrival=name==='taxi'||name==='safe', lampsOn=!arrival||name==='safe'&&night;
    streetLamp(ctx,arrival?106:121,96,68,lampsOn);
    streetLamp(ctx,name==='safe'?326:307,91,72,lampsOn);
    rect(ctx,10,161,28,2,'#a6a2b968'); rect(ctx,12,164,20,1,'#8798b961');
  }
  function rooftop(ctx,night,view={x:0,y:0,width:W,height:H}) {
    skyline(ctx,0,0,W,128,night?3:2,view);
    const left=Math.floor(view.x)-1, right=Math.ceil(view.x+view.width)+1;
    rect(ctx,left,115,right-left,Math.ceil(view.y+view.height)+1-115,'#353c56');
    floor(ctx,['#353c56','#495774','#505b7a','#546480'],115,24,true,view);
    rect(ctx,left,98,right-left,3,'#8a94ae'); rect(ctx,left,116,right-left,4,'#293652');
    for(let x=4+Math.floor((left-4)/12)*12;x<right;x+=12){
      rect(ctx,x,101,3,16,'#3e5271'); rect(ctx,x,101,1,15,'#7384a4');
    }
    planter(ctx,12,119,87); planter(ctx,326,119,76);
    bevel(ctx,172,136,144,54,'#605770','#9790a6');
    rect(ctx,177,141,134,40,'#503d58'); rect(ctx,177,180,134,3,'#39374f');
    for(let i=0;i<99;i++) rect(ctx,180+rnd(i+28)*125,143+rnd(i+189)*36,1+(i%3),1,
      ['#856579','#69536b','#45374f','#a07982'][i%4]);
    bevel(ctx,21,159,77,16,'#556881','#919bb2');
    rect(ctx,27,165,62,1,'#a3a6bc'); rect(ctx,28,174,4,6,'#293650'); rect(ctx,88,174,4,6,'#293650');
    streetLamp(ctx,119,103,59); streetLamp(ctx,335,104,69);
    plant(ctx,394,186,.91); plant(ctx,18,193,.73);
  }

  const carriageW=420, carriageH=208;
  const carriageBenches=[60,146].map(y=>layoutBench({x:62,y,width:296,height:37,inset:4},4));
  const seats=carriageBenches.flatMap(bench=>bench.seats);
  let carriageBase=null;
  const passengerStyles=['passenger','commuterA','commuterB','commuterC','commuterD','commuterE','commuterF','commuterG'];
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function carriageStatic() {
    if(carriageBase) return carriageBase;
    carriageBase=document.createElement('canvas');carriageBase.width=carriageW;carriageBase.height=carriageH;
    const ctx=carriageBase.getContext('2d');
    rect(ctx,0,0,carriageW,carriageH,'#293548');
    bevel(ctx,8,7,404,193,'#8b9aa5','#bac7cb','#263448');
    rect(ctx,12,17,396,171,'#aebbc3');
    rect(ctx,12,17,396,80,'#bbc4c8');
    rect(ctx,12,96,396,3,'#657b8a');
    rect(ctx,12,100,396,84,'#7b8d9c');
    for(const y of [118,138,158,178]) rect(ctx,12,y,396,1,'#6d8192');
    for(const x of [62,160,258,356]) rect(ctx,x,101,1,82,'#8fa0ab55');
    rect(ctx,12,100,396,2,'#9babb4');
    for(const x of [14,364]) {
      bevel(ctx,x,18,42,80,'#657887','#d2dadd');
      rect(ctx,x+3,22,17,71,'#acb8bf'); rect(ctx,x+22,22,17,71,'#acb8bf');
      rect(ctx,x+4,23,15,2,'#d4dde0'); rect(ctx,x+23,23,15,2,'#d4dde0');
      for(const offset of [6,24]) {
        bevel(ctx,x+offset,30,12,27,'#41586c','#d1dadd');
        rect(ctx,x+offset+2,33,8,21,'#5f7c91');
        rect(ctx,x+offset+2,34,8,4,'#91aab8');
        rect(ctx,x+offset+2,48,8,1,'#7695a7');
      }
      rect(ctx,x+20,22,2,72,'#526677');
      rect(ctx,x+16,68,2,10,'#e4e9e6'); rect(ctx,x+24,68,2,10,'#e4e9e6');
      rect(ctx,x+17,69,1,8,'#718693'); rect(ctx,x+24,69,1,8,'#718693');
      rect(ctx,x+5,82,13,9,'#9aaab5'); rect(ctx,x+24,82,13,9,'#9aaab5');
      rect(ctx,x+3,94,36,1,'#cbb979');
      rect(ctx,x+2,95,38,3,'#d3dbdc');
      rect(ctx,x+2,97,38,1,'#526879');
      rect(ctx,x+11,11,20,4,'#3c5662'); rect(ctx,x+13,12,16,1,'#afd1bd');
    }
    for(const x of [58,359]) { rect(ctx,x,18,3,80,'#8497a3'); rect(ctx,x,18,1,80,'#d0d8d9'); }
    for(const bench of carriageBenches) drawBench(ctx,bench);
    for(const seat of carriageBenches[0].seats) {
      const x=seat.x-32;
      bevel(ctx,x,16,65,36,'#8f9caa','#bcbdc3');
      rect(ctx,x+3,19,59,28,'#9fd2f6');
      rect(ctx,seat.x,19,2,29,'#9aa1ad');
    }
    for(const y of [53,137]){
      rect(ctx,66,y,292,2,'#d1c1a4');rect(ctx,66,y+2,292,1,'#857f85');
      for(let i=0;i<8;i++){
        const x=80+i*36;
        rect(ctx,x,y+1,1,4,'#8a7180');
        rect(ctx,x-2,y+5,5,1,'#dfc2a3');
      }
    }
    rect(ctx,69,103,284,2,'#829db1');
    for(let x=71;x<351;x+=13) rect(ctx,x,103,3,1,'#bcbbcc');
    rect(ctx,69,131,284,2,'#899db5');
    rect(ctx,12,186,396,2,'#c0cbcf');
    for(let i=0;i<16;i++) rect(ctx,22+i*24,191,11,4,'#738795');
    return carriageBase;
  }
  function paintCarriage(canvas,elapsed,empty,leaving) {
    const ctx=canvas.getContext('2d');
    ctx.setTransform(canvas.width/carriageW,0,0,canvas.height/carriageH,0,0);
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(carriageStatic(),0,0);
    const t=reducedMotion ? 0 : elapsed/1000;
    ctx.save(); ctx.beginPath();
    for(const seat of carriageBenches[0].seats) ctx.rect(seat.x-29,19,59,28);
    ctx.clip();
    const [zenith,middle,horizon,far,near]=windows[5];
    const morning=ctx.createLinearGradient(0,19,0,47);
    morning.addColorStop(0,zenith); morning.addColorStop(.55,middle); morning.addColorStop(1,horizon);
    ctx.fillStyle=morning; ctx.fillRect(70,19,282,28);
    for(let layer=0;layer<2;layer++) {
      const pitch=layer?22:30, distance=t*(layer?59:24);
      const first=Math.floor((70+distance)/pitch)-1, last=Math.ceil((352+distance)/pitch)+1;
      for(let block=first;block<last;block++) {
        const x=block*pitch-distance, width=layer?14+Math.floor(rnd(block+81)*5):22;
        const height=(layer?8:5)+Math.floor(rnd(block+layer*73)*10), roof=47-height;
        rect(ctx,x,roof,width,height,layer?near:far);
        rect(ctx,x+2,roof-1,width-4,1,layer?'#9cb4cc':'#b5c8dc');
        if(layer) for(let y=roof+3;y<45;y+=5) for(let pane=x+3;pane<x+width-2;pane+=5) {
          rect(ctx,pane,y,2,2,'#bfd2e0');
        }
      }
    }
    ctx.restore();
    for(const seat of carriageBenches[0].seats) {
      const x=seat.x-29;
      rect(ctx,x+29,19,2,28,'#91adbf');
      rect(ctx,x,43,59,2,'#9fb8cf77');
    }
    for(const [i,seat] of seats.entries()){
      const {x,y}=seat;
      if(i===empty) {
        seatCushion(ctx,seat,true);
        const innerEdge=seat.w/2-4;
        for(const xx of [x-innerEdge,x+innerEdge]) for(const yy of [y-3,y+17]){
          rect(ctx,xx-1,yy,5,1,'#ddf2dd');rect(ctx,xx,yy-1,1,4,'#ddf2dd');
        }
        continue;
      }
      character(ctx,x,y+21,passengerStyles[i],{scale:1.55,seated:i!==leaving});
      if(i===leaving) star(ctx,x+15,y-20,'#ffdda0');
    }
  }
  function paintOfficeMap(canvas,board) {
    canvas.width=board.width;canvas.height=board.height;
    const ctx=canvas.getContext('2d'), w=board.width, h=board.height;
    rect(ctx,0,0,w,h,'#525c72');
    for(let y=0;y<h;y+=19) for(let x=-22;x<w;x+=47) {
      const a=x+(y%2)*24;
      rect(ctx,a,y,46,18,['#6d788a','#666f83','#677388','#707b8c'][Math.floor(rnd(x+y)*4)]);
      rect(ctx,a+2,y+2,42,1,'#a0a6ab28');
      for(let i=0;i<3;i++) rect(ctx,a+3+rnd(x+i+y)*31,y+4+rnd(y+i+x+32)*11,5,1,'#424b6139');
    }
    rect(ctx,0,0,w,8,'#a0a8bf55'); rect(ctx,0,h-7,w,7,'#353c56');
    for(const x of [25,231,476,687]) {
      rect(ctx,x,8,78,5,'#35445e'); rect(ctx,x+3,8,71,2,'#9eb3c5');
      rect(ctx,x+4,13,70,3,'#6f8ca499');
    }
    for(let y=19;y<h-15;y+=14) {
      rect(ctx,2,y,6,12,'#637492');
      rect(ctx,w-8,y,6,12,'#637492');
    }
    light(ctx,141,39,160,190,'#c6d5ee88',.53); light(ctx,w-100,130,90,130,'#a1d5d399',.30);
    const origin=board.start, exit=board.goal;
    for(let y=origin.y-23;y<origin.y+22;y+=6) rect(ctx,origin.x-26,y,52,5,'#657f7e');
    rect(ctx,origin.x-22,origin.y+17,44,2,'#a8bd9d');
    rect(ctx,exit.x-1,exit.y-1,exit.w+2,exit.h+2,'#263f4b');
    rect(ctx,exit.x+4,exit.y+3,exit.w-8,exit.h-6,'#8ca791');
    rect(ctx,exit.x+6,exit.y+5,exit.w-12,exit.h-10,'#597b76');
    rect(ctx,exit.x+8,exit.y+7,exit.w-16,10,'#a6c3a4');
    for(const item of board.obstacles){
      const {x,y,w,h,label}=item;
      if(label==='파티션') {
        bevel(ctx,x,y,w,h,'#6c7a96','#9fb0c6','#3f3a55');
        const horizontal=w>h;
        if(horizontal) { for(let dx=6;dx<w-8;dx+=14){ rect(ctx,x+dx,y+4,10,h-9,'#7f8fa9'); rect(ctx,x+dx+1,y+5,8,1,'#d1dbe6aa'); } }
        else { for(let dy=6;dy<h-8;dy+=14){ rect(ctx,x+4,y+dy,w-9,10,'#7f8fa9'); rect(ctx,x+5,y+dy+1,w-10,1,'#d1dbe6aa'); } }
      } else if(label==='복사기') {
        bevel(ctx,x,y,w,h,'#b4a9a6','#dcd2bd','#493e5a');
        rect(ctx,x+4,y+8,w-8,h*.38,'#777f90');rect(ctx,x+6,y+12,w-12,5,'#30465e');
        rect(ctx,x+5,y+h*.55,w-10,5,'#776a83');
        rect(ctx,x+8,y+27,w-16,10,'#dedac8');
        rect(ctx,x+8,y+h-13,4,3,'#b1cea1');
      } else {
        const books=label==='책장';
        bevel(ctx,x,y,w,h,books?'#5a617f':'#5f6888',books?'#94a2b7':'#919bb2','#46364e');
        for(let dy=6;dy<h-14;dy+=18){
          rect(ctx,x+4,y+dy,w-8,14,books?'#444e6d':'#77819f');
          rect(ctx,x+5,y+dy+1,w-10,1,'#c0c8d479');
          if(books){
            for(let j=0;j<3;j++) rect(ctx,x+6+j*5,y+dy+2,3,10,['#ab9477','#a194a4','#819d90'][(j+dy)%3]);
          }else rect(ctx,x+w/2-3,y+dy+6,6,2,'#b9b9c4');
        }
      }
    }
  }
  function podium(ctx,view={x:0,y:0,width:W,height:H}) {
    wall(ctx,'#555675','#3e4c6d',105,view);
    floor(ctx,['#343d56','#4c5874','#536180','#576380'],108,28,true,view);
    for(const curtain of [
      {left:view.x<0?view.x:4,right:85,origin:4},
      {left:330,right:view.x+view.width>W?view.x+view.width:411,origin:330}
    ]) {
      rect(ctx,curtain.left,8,curtain.right-curtain.left,83,'#4b4c70');
      const firstStripe=Math.floor((curtain.left-curtain.origin)/5);
      for(let stripe=firstStripe;curtain.origin+stripe*5<curtain.right-4;stripe++) {
        rect(ctx,curtain.origin+stripe*5,8,2,83,stripe%2?'#666789':'#383d5e');
      }
      rect(ctx,curtain.left,8,curtain.right-curtain.left,3,'#9294a9');
    }
    windowFrame(ctx,94,15,226,57,3);
    rug(ctx,111,103,194,61,'#625d87','#8c8eac');
    bevel(ctx,170,116,73,26,'#56587c','#9597b0');
    rect(ctx,175,121,63,14,'#747395'); rect(ctx,178,122,57,1,'#bfb6cb');
    bevel(ctx,141,74,134,20,'#5a6384','#919bb0');
    rect(ctx,152,80,112,7,'#343e60'); rect(ctx,183,82,50,1,'#a991bd');
    light(ctx,209,88,105,57,'#b1a2d0a6',.67);
    plant(ctx,84,114,.84); plant(ctx,326,114,.84);
    for(let i=0;i<6;i++) {
      rug(ctx,17+i*68,165+i%2*6,38,23,'#5c718f','#8898b0');
    }
  }
  function morningGrade(ctx,k,crisp=false,view={x:0,y:0,width:W,height:H}) {
    ctx.save();
    ctx.globalCompositeOperation='screen';
    ctx.globalAlpha=crisp?.025:.08+k*.035;
    ctx.fillStyle='#edf3fa'; ctx.fillRect(view.x,view.y,view.width,view.height);
    ctx.restore();
  }
  const beerTv={x:43,y:81,width:78,height:43};
  const beerCoaster={x:201,y:155};

  function beerRoomWindow(ctx) {
    bevel(ctx,122,18,195,85,'#455472','#7988a7');
    skyline(ctx,126,22,187,77,3);
    rect(ctx,214,22,4,77,'#34415f'); rect(ctx,215,23,1,75,'#788ba8');
    rect(ctx,126,64,187,2,'#576982');
    rect(ctx,133,25,4,66,'#a9c0e423'); rect(ctx,140,25,1,51,'#a9c0e42e');
    rect(ctx,118,100,204,4,'#28344f'); rect(ctx,119,100,202,1,'#838eaa');
    rect(ctx,103,15,233,3,'#222b45'); rect(ctx,106,15,227,1,'#7a7794');
    for(const x of [107,303]) {
      poly(ctx,[[x,18],[x+27,18],[x+26,70],[x+32,96],[x+27,101],[x,101],[x+3,77]],'#393b59');
      poly(ctx,[[x+3,19],[x+25,19],[x+23,70],[x+29,96],[x+25,99],[x+3,99],[x+6,77]],'#66617f');
      poly(ctx,[[x+7,19],[x+11,19],[x+10,72],[x+8,99],[x+5,99],[x+7,75]],'#92839e');
      poly(ctx,[[x+19,19],[x+24,19],[x+22,71],[x+27,97],[x+22,99],[x+16,74]],'#56526f');
      rect(ctx,x+4,75,21,2,'#b59d94'); rect(ctx,x+21,77,2,6,'#b59d94');
    }
  }

  function beerRoomSofa(ctx) {
    shadow(ctx,256,165,130);
    rect(ctx,198,151,8,14,'#262438'); rect(ctx,298,151,8,14,'#262438');
    poly(ctx,[[190,151],[190,114],[194,107],[201,103],[300,103],[308,107],[311,114],[311,151]],'#292941');
    poly(ctx,[[193,148],[193,115],[197,109],[203,106],[298,106],[305,110],[308,116],[308,148]],'#625d7b');
    rect(ctx,203,107,94,2,'#9588a4');
    for(const x of [199,252]) {
      poly(ctx,[[x,136],[x,116],[x+4,111],[x+47,111],[x+50,116],[x+50,136]],'#49445f');
      poly(ctx,[[x+2,135],[x+2,117],[x+5,113],[x+46,113],[x+48,117],[x+48,135]],'#77708e');
      rect(ctx,x+6,114,39,1,'#a095ac'); rect(ctx,x+6,133,39,1,'#645773');
    }
    poly(ctx,[[194,155],[198,137],[206,134],[301,134],[311,140],[312,155],[306,161],[198,161]],'#333049');
    poly(ctx,[[198,153],[202,139],[209,136],[300,136],[307,141],[308,153],[304,158],[201,158]],'#69627e');
    rect(ctx,204,140,99,3,'#8f81a0'); rect(ctx,203,151,101,2,'#514961');
    for(const x of [186,297]) {
      poly(ctx,[[x,156],[x,133],[x+3,127],[x+13,126],[x+18,130],[x+18,158],[x+4,160]],'#343048');
      poly(ctx,[[x+2,155],[x+2,133],[x+5,129],[x+13,128],[x+16,131],[x+16,156],[x+5,158]],'#786b89');
      rect(ctx,x+5,130,8,2,'#a597b0');
    }
    poly(ctx,[[278,119],[281,115],[293,115],[299,119],[297,133],[279,133]],'#5b526e');
    poly(ctx,[[280,119],[282,117],[292,117],[297,119],[295,131],[281,131]],'#b59aa9');
    pixels(ctx,285,121,['..1..','.111.','11111','.111.','..1..'],{1:'#e4c2bb'},1);
    poly(ctx,[[281,141],[295,139],[299,143],[299,163],[293,161],[288,163],[282,160]],'#8895b5');
    for(const y of [145,150,155]) rect(ctx,284,y,13,1,'#c5c8dc');
    for(const x of [284,289,294]) rect(ctx,x,159,2,4,'#a9b6d0');
  }

  function tvRoom(ctx,view={x:0,y:0,width:W,height:H}) {
    wall(ctx,'#39465f','#354054',112,view);
    floor(ctx,['#252e43','#36425a','#3b465c','#414a61'],114,37,false,view);
    light(ctx,216,66,131,97,'#87a9df9c',.47);
    light(ctx,359,109,108,91,'#d9a37e99',.54);
    beerRoomWindow(ctx);
    framedPrint(ctx,47,38,'#576a7f');
    framedPrint(ctx,361,37,'#655c7c');

    poly(ctx,[[79,186],[104,153],[304,151],[340,180],[342,190],[333,195],[86,195]],'#2a3449');
    poly(ctx,[[85,185],[108,156],[302,154],[336,181],[337,188],[330,191],[89,191]],'#657089');
    poly(ctx,[[91,184],[112,158],[299,157],[331,182],[330,187],[92,187]],'#515d78');
    rect(ctx,94,185,234,1,'#8d91ad');
    for(let x=97;x<328;x+=7) rect(ctx,x,190,3,1,'#a4a6ba');

    shadow(ctx,87,155,117);
    rect(ctx,32,141,5,13,'#292437'); rect(ctx,131,141,5,13,'#292437');
    bevel(ctx,26,133,114,16,'#65586e','#9a8197','#2d293e');
    rect(ctx,30,138,106,7,'#51465f');
    rect(ctx,73,140,2,4,'#977e94'); rect(ctx,93,141,7,1,'#bca2ae');
    const {x,y,width,height}=beerTv;
    bevel(ctx,x-5,y-5,width+10,height+12,'#303a53','#60708b');
    rect(ctx,x-2,y-2,width+4,height+4,'#182438');
    rect(ctx,x,y,width,height,'#3e556e');
    rect(ctx,x+width-6,y+height+4,3,1,'#a6c1b9');
    rect(ctx,77,131,12,3,'#252c43');
    plant(ctx,154,151,.77);

    shadow(ctx,359,157,24);
    rect(ctx,351,155,17,3,'#363044');
    rect(ctx,358,92,3,64,'#766479'); rect(ctx,358,101,1,52,'#baa096');
    poly(ctx,[[346,92],[352,78],[368,78],[374,92],[372,95],[347,95]],'#574557');
    poly(ctx,[[348,92],[353,80],[367,80],[372,92]],'#c99a86');
    poly(ctx,[[355,81],[366,81],[370,92],[353,92]],'#e6bda1');
    rect(ctx,348,93,24,2,'#f0c5a5');
    light(ctx,360,95,48,34,'#ffd5adac',.65);
    beerRoomSofa(ctx);

    shadow(ctx,339,163,38);
    rect(ctx,324,145,30,13,'#64536a'); rect(ctx,324,145,4,17,'#3f354c'); rect(ctx,350,145,4,17,'#3f354c');
    bevel(ctx,320,140,39,7,'#8c7083','#baa095');
    rect(ctx,380,153,15,11,'#60536d'); plant(ctx,386,155,.95);

    shadow(ctx,183,178,67);
    rect(ctx,158,159,4,17,'#342b40'); rect(ctx,208,158,4,16,'#342b40');
    poly(ctx,[[152,158],[162,150],[211,150],[221,157],[219,163],[153,163]],'#3c3248');
    poly(ctx,[[155,158],[164,152],[210,152],[218,157],[216,159],[156,159]],'#8a7086');
    rect(ctx,162,153,48,1,'#b495a0');
    rect(ctx,158,160,55,1,'#6f5974');
    rect(ctx,165,155,15,2,'#4c5470'); rect(ctx,169,153,13,2,'#a18faa');
    rect(ctx,beerCoaster.x-9,beerCoaster.y-1,18,2,'#9d8d9e');
    rect(ctx,beerCoaster.x-7,beerCoaster.y-2,14,1,'#cbb5b7');
  }
  let pajamaCanvas=null;
  function pajamaHead() {
    if(pajamaCanvas) return pajamaCanvas;
    const canvas=document.createElement('canvas'), scale=textureDensity;
    canvas.width=actorWidth*scale; canvas.height=17*scale;
    const ctx=canvas.getContext('2d'), slot=walkCycles.player[0];
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(actorSheet,(slot%8)*actorWidth*scale,(Math.floor(slot/8)*actorHeight+5)*scale,
      canvas.width,17*scale,0,0,canvas.width,17*scale);
    pajamaCanvas=canvas;
    return canvas;
  }
  let alarmBedroom=null;
  const alarmPoses=new WeakMap();
  function alarmClock(ctx) {
    pixels(ctx,581,167,[
      '...ooo.........ooo...', '..obllo.......ollbo..', '..obbbo.......obbbo..',
      '...oos..ooo..soo.....', '......ooolooo........', '.....oblllllbo.......',
      '....obllllllsbo......', '...obllfffffssso.....', '...olffffffffffso....',
      '..oblfffffmffffsbo...', '..obfffffffffffsbo...', '..obfffmffhfmffsbo...',
      '..obfffffhhffffsbo...', '..obffffhfhffffsbo...', '...obfffffhfffsbo....',
      '...obllfffhffssbo....', '....obbssssssboo.....', '.....oobbbbooo.......',
      '.....obo...obo.......', '....ooo.....ooo......',
    ],{o:'#2c2942',b:'#ae86ad',l:'#e0b6d2',s:'#886f9c',f:'#ebdfed',m:'#a98da9',h:'#4e415e'},4);
  }

  function alarmRoom(view={x:0,y:0,width:800,height:440}) {
    const {x:left,y:top,width,height}=view, right=left+width, bottom=top+height;
    const key=[left,top,width,height].join(':');
    if(alarmBedroom?.key===key) return alarmBedroom.canvas;
    const canvas=document.createElement('canvas'); canvas.width=Math.ceil(width); canvas.height=Math.ceil(height);
    const g=canvas.getContext('2d');
    g.fillStyle='#4e5879'; g.fillRect(0,0,canvas.width,canvas.height);
    g.save(); g.translate(-left,-top);
    rect(g,left,0,width,8,'#222c45'); rect(g,left,8,width,4,'#879bb7');
    rect(g,left,12,width,10,'#3e4b69');
    for(let x=16+Math.floor((left-16)/38)*38;x<right;x+=38) {
      rect(g,x,26,2,340,'#25335142'); rect(g,x+2,26,2,340,'#a2bbd81d');
      for(let y=38;y<364;y+=28) {
        const motif=x+10+(Math.floor(y/28)%3)*6;
        rect(g,motif+2,y,2,6,'#afc0d342'); rect(g,motif,y+2,6,2,'#afc0d342');
      }
    }
    poly(g,[[62,198],[237,198],[345,373],[128,373]],'#a0ace329');
    rect(g,left,373,width,11,'#384863'); rect(g,left,373,width,2,'#879ab3');
    rect(g,left,381,width,4,'#222c45'); rect(g,left,385,width,Math.max(0,bottom-385),'#30394f');
    for(let row=0;386+row*18<bottom;row++) for(let x=Math.floor((left-(row%3)*18)/58)*58;x<right;x+=58) {
      const left=x+(row%3)*18, y=386+row*18;
      rect(g,left,y,56,16,['#515b73','#5b6079','#48566d'][Math.floor(rnd(row*61+x+233)*3)]);
      rect(g,left+2,y+2,52,2,'#adbfda30');
      rect(g,left+54,y+4,2,10,'#18254540');
      for(let i=0;i<3;i++) {
        const grain=left+6+Math.floor(rnd(x+row*11+i)*34);
        rect(g,grain,y+6+(i%2)*4,6+i*4,2,i%2?'#b3c3cf35':'#1825454a');
      }
    }
    poly(g,[[40,388],[564,388],[588,432],[22,432]],'#414c6b');
    poly(g,[[42,391],[562,391],[582,429],[28,429]],'#a2a3ba');
    const rugField=[[48,395],[557,395],[574,425],[36,425]];
    g.save(); poly(g,rugField,'#66759a'); g.clip();
    for(let row=0;row<2;row++) for(let x=54+row*18;x<572;x+=36) {
      const y=401+row*15;
      poly(g,[[x,y-3],[x+5,y],[x,y+3],[x-5,y]],row?'#8996b4':'#a8b4ca');
      rect(g,x-1,y,2,1,'#536286');
    }
    rect(g,39,422,532,2,'#536184');
    g.restore();
    for(let x=31;x<580;x+=14) rect(g,x,432,5,2,'#a7abc0');
    g.save(); g.scale(2,2);
    const previousSky=skyOverride; skyOverride=4;
    windowFrame(g,31,20,94,78,4);
    skyOverride=previousSky;
    g.restore();
    rect(g,43,28,221,7,'#28364e'); rect(g,45,28,217,2,'#a0adc7');
    for(const x of [48,231]) {
      rect(g,x,34,28,164,'#363e60'); rect(g,x+2,34,24,162,'#6c6e9b');
      rect(g,x+4,36,6,154,'#a59bb7'); rect(g,x+18,38,6,152,'#464e76');
      rect(g,x,190,28,8,'#505779'); rect(g,x+2,190,24,2,'#b7a7bf');
    }
    g.save(); g.translate(0,50);
    rect(g,377,64,151,8,'#222c45'); rect(g,379,64,147,3,'#9997b0');
    rect(g,381,68,143,4,'#585671');
    for(const x of [385,513]) {
      rect(g,x,72,8,13,'#28334f'); rect(g,x+2,72,4,11,'#7c7b97');
    }
    const bookColors=['#6ca7a0','#b98092','#b9a4c1'];
    for(const [i,x,y,h] of [[0,390,32,31],[1,403,38,25],[2,416,29,34]]) {
      rect(g,x,y,12,h,'#28334f'); rect(g,x+2,y+2,8,h-2,bookColors[i]);
      rect(g,x+2,y+7,8,2,'#e5d4d4a8'); rect(g,x+8,y+3,2,h-4,'#34405a60');
    }
    rect(g,451,36,35,27,'#222c45'); rect(g,453,38,31,23,'#9994aa');
    rect(g,455,40,27,19,'#627e99');
    poly(g,[[457,56],[465,47],[471,53],[476,48],[481,57]],'#a6bcc3');
    rect(g,455,59,27,2,'#5c597a');
    rect(g,495,53,17,11,'#353853');
    rect(g,497,54,13,8,'#a18bb1'); rect(g,497,54,13,2,'#cab2cf');
    rect(g,502,46,3,8,'#74a49f'); rect(g,499,45,4,4,'#84b2a7');
    rect(g,505,42,4,5,'#9bbfbc');
    g.restore();
    g.save(); g.translate(695,64); g.scale(2.5,3.5);
    framedPrint(g,0,0,'#688697');
    g.restore();
    rect(g,45,268,18,130,'#222c45'); rect(g,48,270,12,124,'#57556e');
    rect(g,49,271,4,122,'#9992ad'); rect(g,57,273,3,120,'#3d3e59');
    rect(g,48,394,12,2,'#383c58');
    rect(g,43,265,22,9,'#222c45'); rect(g,45,266,18,4,'#b3b0c1');
    rect(g,46,271,16,3,'#73718d');
    rect(g,60,323,493,23,'#394761');
    rect(g,63,324,487,16,'#b4bfd3'); rect(g,66,325,480,4,'#dbe1e5');
    rect(g,66,330,480,2,'#c3cbd7');
    rect(g,67,338,479,4,'#7b8dab'); rect(g,68,336,477,2,'#a1b1cd');
    rect(g,59,346,495,32,'#222c45'); rect(g,63,348,487,6,'#918ba7');
    rect(g,65,355,483,18,'#57556e'); rect(g,72,358,468,2,'#73718d');
    rect(g,65,355,4,18,'#a19ab2'); rect(g,538,355,10,18,'#383c58');
    rect(g,65,373,483,3,'#383c58'); rect(g,63,376,487,2,'#73718d');
    for(let x=84;x<530;x+=62) {
      rect(g,x,362,30,2,'#b8adca35'); rect(g,x+14,366,20,2,'#282e4945');
    }
    poly(g,[[118,317],[126,311],[196,311],[210,316],[212,325],[120,325]],'#596585');
    poly(g,[[122,317],[129,313],[195,313],[206,317],[207,322],[123,322]],'#c3cbd7');
    rect(g,129,315,66,2,'#dbe1e5'); rect(g,126,322,76,3,'#8b9db9');
    rect(g,127,318,6,2,'#a9b6ca'); rect(g,197,317,6,2,'#a9b6ca');
    for(let x=134;x<198;x+=8) rect(g,x,321,3,1,'#f2e4f0');
    rect(g,565,251,106,10,'#222c45'); rect(g,567,252,102,4,'#a49ab4');
    rect(g,568,256,100,5,'#625f80');
    rect(g,574,261,90,108,'#222c45'); rect(g,578,264,82,101,'#514d6c');
    rect(g,578,264,82,41,'#716983'); rect(g,580,266,78,2,'#a79cb7');
    rect(g,579,306,80,3,'#38384f'); rect(g,578,311,82,51,'#625f80');
    rect(g,580,313,78,2,'#918aa5'); rect(g,580,359,78,3,'#484d69');
    rect(g,582,270,72,29,'#665f7b'); rect(g,584,272,68,2,'#8a809d');
    rect(g,582,299,72,3,'#4b4764');
    rect(g,582,317,72,37,'#5b5776'); rect(g,584,319,68,2,'#7c7695');
    rect(g,582,354,72,3,'#45445f');
    rect(g,580,268,2,35,'#918aa55c'); rect(g,656,269,2,35,'#38384f55');
    rect(g,580,315,2,42,'#918aa55c'); rect(g,656,316,2,41,'#38384f55');
    for(const y of [282,332]) {
      rect(g,610,y,19,5,'#30334d'); rect(g,612,y,15,2,'#bab5c3');
    }
    rect(g,579,369,10,33,'#222c45'); rect(g,581,370,4,30,'#918ba7');
    rect(g,649,369,10,33,'#222c45'); rect(g,651,370,4,30,'#918ba7');
    for(const [x,y] of [[606,405],[632,409]]) {
      pixels(g,x,y,['..111...','.12221..','1222221.','1223321.','1223321.','.111111.','..4444..'],
        {'1':'#343751','2':'#b3a2cb','3':'#73638d','4':'#26304d'},2);
    }
    plant(g,726,402,2.9);
    g.restore();
    alarmBedroom={key,canvas};
    return canvas;
  }
  function alarmQuilt(ctx,progress) {
    const rise=progress*progress*(3-2*progress);
    const left=224+18*rise, top=278+15*rise;
    const foldX=245+25*rise, foldY=267-rise;
    const shoulderX=281+10*rise, shoulderY=275+2*rise;
    const contour=()=>{
      ctx.beginPath(); ctx.moveTo(left,top);
      ctx.quadraticCurveTo(foldX,foldY,shoulderX,shoulderY);
      ctx.quadraticCurveTo(325-10*rise,283+6*rise,365,283);
      ctx.quadraticCurveTo(429,281,474,293); ctx.quadraticCurveTo(507,300,548,300);
      ctx.lineTo(548,369); ctx.lineTo(224,369);
      ctx.quadraticCurveTo(227+4*rise,326,left,top); ctx.closePath();
    };
    ctx.save(); contour();
    ctx.fillStyle='#8290bb'; ctx.fill(); ctx.clip();
    ctx.fillStyle='#596c9c';
    ctx.beginPath(); ctx.moveTo(left,top+31);
    ctx.quadraticCurveTo(320,316+5*rise,365,315);
    ctx.quadraticCurveTo(459,320,548,318);
    ctx.lineTo(548,369); ctx.lineTo(224,369); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='#c2a8cd'; ctx.lineWidth=8;
    ctx.beginPath(); ctx.moveTo(left+3,top+5);
    ctx.quadraticCurveTo(foldX,foldY+5,shoulderX,shoulderY+5);
    ctx.quadraticCurveTo(325-10*rise,288+6*rise,365,288);
    ctx.quadraticCurveTo(429,286,474,298); ctx.quadraticCurveTo(507,305,546,305); ctx.stroke();
    rect(ctx,302,292,32,2,'#8997b65c'); rect(ctx,336,294,22,2,'#8997b65c');
    rect(ctx,407,294,26,2,'#8997b65c'); rect(ctx,437,298,20,2,'#8997b65c');
    for(let row=0;row<2;row++) {
      for(let col=0;col<8;col++) {
        const x=252+col*38+row*15+rise*(18-col*2);
        const y=316+row*23+rise*(col<2?5:1);
        if((row+col)%2===0) {
          pixels(ctx,x,y,['.11..','11...','11..1','.111.','..1..'],{'1':'#d7cadf'},2);
        } else {
          rect(ctx,x+4,y,2,10,'#bbcce5'); rect(ctx,x,y+4,10,2,'#bbcce5');
        }
      }
    }
    poly(ctx,[[left+6,top+12],[left+12,top+16],[left+12,top+22],[left+19+7*rise,top+25],
      [left+16+4*rise,top+56],[left+10+4*rise,358],[left+5,354]],'#3e5078');
    poly(ctx,[[left+28,top+12],[left+34,top+16],[left+34,top+20],[left+41+10*rise,top+27],
      [left+38+5*rise,top+34],[left+29,326+4*rise]],'#3e5078');
    ctx.strokeStyle='#8f9fc1'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(left+7,top+12);
    ctx.quadraticCurveTo(left+13,326,left+6,356); ctx.stroke();
    rect(ctx,225,361,322,4,'#3e4c72');
    for(let x=234;x<544;x+=8) rect(ctx,x,360,4,2,'#abaccd');
    ctx.restore(); contour(); ctx.strokeStyle=outline; ctx.lineWidth=4; ctx.stroke();
  }
  let sleepingAlarmHead=null;
  function alarmHead(asleep) {
    if(!asleep) return pajamaHead();
    if(sleepingAlarmHead) return sleepingAlarmHead;
    const canvas=document.createElement('canvas'); canvas.width=96; canvas.height=51;
    const ctx=canvas.getContext('2d'); ctx.imageSmoothingEnabled=false;
    ctx.drawImage(pajamaHead(),0,0);
    rect(ctx,54,32,7,7,'#f5c7a4'); rect(ctx,55,35,6,2,'#363147');
    sleepingAlarmHead=canvas;
    return canvas;
  }
  function paintAlarm(canvas,wake,elapsedMs=0,ringing=false,view={x:0,y:0,width:800,height:440}) {
    const target=unit(wake), previous=alarmPoses.get(canvas);
    const frame=previous?.frame||document.createElement('canvas');
    const width=Math.ceil(view.width/2), height=Math.ceil(view.height/2);
    const backgroundView={...view,width:width*2,height:height*2};
    if(frame.width!==width||frame.height!==height) { frame.width=width; frame.height=height; }
    const ctx=frame.getContext('2d');
    const dt=previous?Math.max(0,elapsedMs-previous.elapsed):0;
    const progress=previous&&dt<250&&target<1?previous.wake+(target-previous.wake)*(1-Math.exp(-dt/65)):target;
    alarmPoses.set(canvas,{wake:progress,elapsed:elapsedMs,frame});
    ctx.save(); ctx.setTransform(.5,0,0,.5,-view.x*.5,-view.y*.5);
    ctx.imageSmoothingEnabled=false;
    ctx.clearRect(view.x,view.y,backgroundView.width,backgroundView.height);
    ctx.drawImage(alarmRoom(backgroundView),view.x,view.y,backgroundView.width,backgroundView.height);
    ctx.save();
    if(ringing&&!reducedMotion) {
      const tilt=Math.sin(elapsedMs*Math.PI/90)*(3+8*unit(elapsedMs/7000))*Math.PI/180;
      ctx.translate(623,240); ctx.rotate(tilt); ctx.translate(-623,-240);
    }
    alarmClock(ctx);
    ctx.restore();
    const angle=(-90+90*progress)*Math.PI/180;
    ctx.save(); ctx.translate(282,288); ctx.rotate(angle);
    // Match the seated pajama figure's broad, short torso and native head scale.
    poly(ctx,[[-24,-57],[6,-57],[26,-43],[24,-3],[10,13],[-24,12],[-33,-4],[-33,-36]],outline);
    poly(ctx,[[-22,-51],[4,-51],[20,-40],[18,-5],[7,7],[-20,6],[-27,-6],[-27,-35]],'#9fbfe7');
    poly(ctx,[[6,-49],[20,-40],[18,-5],[7,7],[0,6],[8,-17]],'#7899c9');
    rect(ctx,-23,-36,4,28,'#c4dbf4');
    rect(ctx,-8,-68+4*progress,20,16-4*progress,'#ffd8b4'); rect(ctx,-6,-60,16,4,'#e9b18f');
    poly(ctx,[[-14,-54],[-5,-61],[4,-55],[13,-60],[20,-52],[5,-42]],'#d8e9fa');
    rect(ctx,2,-42,2,40,'#d6e7f8');
    for(const y of [-36,-26,-16]) rect(ctx,6,y,2,2,'#6788b3');
    poly(ctx,[[14,-43],[32,-39],[38,-14],[29,-3],[6,-5],[3,-20],[21,-23]],outline);
    poly(ctx,[[17,-37],[27,-34],[31,-16],[25,-9],[11,-10],[10,-15],[25,-18]],'#b0ccef');
    poly(ctx,[[10,-19],[24,-19],[24,-7],[7,-7],[3,-12],[4,-17]],'#ffd8b4');
    rect(ctx,8,-9,15,2,'#e9ae8a');
    ctx.drawImage(alarmHead(progress<.42),-60.4-10*progress,-131.8+4*progress,140.8,74.8);
    ctx.restore();
    alarmQuilt(ctx,progress);
    rect(ctx,545,302,18,96,'#222c45'); rect(ctx,548,305,12,89,'#57556e');
    rect(ctx,549,306,3,87,'#9992ad'); rect(ctx,548,394,12,2,'#383c58');
    rect(ctx,542,298,22,8,'#222c45');
    rect(ctx,544,299,18,4,'#b3b0c1');
    if(progress<.86) {
      ctx.globalAlpha=(1-progress/.86)*.8;
      const drift=Math.sin(elapsedMs/430)*3;
      pixels(ctx,233,211+drift,['11111','...1.','..1..','.1...','11111'],{'1':'#c8c1e1'},2);
      pixels(ctx,247,188+drift,['11111','...1.','..1..','.1...','11111'],{'1':'#b9cae6'},1.5);
      ctx.globalAlpha=1;
    }
    rect(ctx,view.x,view.y,backgroundView.width,backgroundView.height,`rgba(51,57,90,${.1*(1-progress)})`);
    ctx.restore();
    const display=canvas.getContext('2d');
    display.save(); display.setTransform(1,0,0,1,0,0); display.imageSmoothingEnabled=false;
    display.clearRect(0,0,canvas.width,canvas.height);
    display.drawImage(frame,0,0,canvas.width,canvas.height); display.restore();
  }
  function paintBeerTelevision(ctx,time) {
    const {x,y,width,height}=beerTv;
    ctx.save(); ctx.translate(x,y); ctx.scale(width/96,height/48);
    ctx.beginPath(); ctx.rect(0,0,96,48); ctx.clip();
    rect(ctx,0,0,96,48,'#7fc6ee');
    rect(ctx,0,30,96,18,'#79c27c'); rect(ctx,0,35,96,13,'#5faa6c');
    for(const [left,w] of [[9,26],[57,32]]) rect(ctx,left,27,w,5,'#79c27c');
    for(const [left,top,w] of [[0,5,26],[48,13,20],[80,3,30]]) {
      const cloud=((left+time*7)%140)-24;
      rect(ctx,cloud,top,w,6,'#ffffffd0'); rect(ctx,cloud+5,top-3,w-10,4,'#ffffffd0');
    }
    const bounce=Math.abs(Math.sin(time*2.4))*14;
    rect(ctx,39,31-bounce,10,10,'#ffd45a'); rect(ctx,41,33-bounce,6,6,'#fff0a0');
    for(let row=0;row<48;row+=3) rect(ctx,0,row,96,1,'#00000012');
    const flick=.07+.05*Math.sin(time*23)+.03*Math.sin(time*7.3);
    rect(ctx,0,0,96,48,'rgba(200,225,255,'+flick.toFixed(3)+')');
    ctx.restore();
  }

  const beerGlassScale=.84;
  function beerGlass(ctx,x,y,remaining,height) {
    ctx.save(); ctx.translate(snap(x),snap(y)); ctx.scale(beerGlassScale,beerGlassScale*height);
    poly(ctx,[[6,-16],[11,-16],[13,-14],[13,-7],[11,-5],[6,-5],[6,-8],[10,-8],[10,-13],[6,-13]],'#4a465d');
    rect(ctx,11,-13,1,5,'#e2ced0');
    poly(ctx,[[-8,-21],[8,-21],[8,-18],[7,-3],[5,0],[-5,0],[-7,-3],[-8,-18]],'#35374f');
    poly(ctx,[[-6,-19],[6,-19],[5,-4],[4,-2],[-4,-2],[-5,-4]],'#a9b7cc88');
    const liquid=Math.round(14*unit(remaining));
    if(liquid>0) {
      const surface=-3-liquid;
      rect(ctx,-5,surface,10,liquid,'#b57b4e');
      rect(ctx,-4,surface+1,7,Math.max(1,liquid-2),'#e4a761');
      rect(ctx,-4,surface,9,1,'#f3dfbe');
      if(liquid>4) rect(ctx,-3,surface-1,5,1,'#ffedcd');
      if(liquid>7) {
        rect(ctx,2,surface+3,1,1,'#ffe1a5'); rect(ctx,0,surface+6,1,1,'#ffe1a5');
      }
    }
    rect(ctx,-6,-17,1,12,'#e6e4eeaa'); rect(ctx,5,-14,1,9,'#c7c4d983');
    rect(ctx,-4,-2,8,1,'#b1b7cf'); rect(ctx,-6,-20,12,1,'#e7dcd9');
    ctx.restore();
  }

  const blanketFace={x:240,top:84,lip:111};
  const couchBlanket={x:208,y:76,scale:2};
  // Each character is one pixel. The f cells expose the face from the actor atlas.
  const couchBlanketMap=[
    '...............ooo......................',
    '............ooodddoooo..................',
    '...........oddddddddddoo................',
    '..........oddpppppppppbdoo..............',
    '.........oddphhhhhhhhhppddo.............',
    '........oddphhhpppppphhppddo............',
    '........odphppppppppppppppdo............',
    '.......odphpppplffdppppppppdo...........',
    '.......odpppfffffffffppppppdo...........',
    '.......obpbfffffffffffpppppdo...........',
    '......odppffffffffffffpppppdo...........',
    '......ospdfffffffffffffppppdo...........',
    '......odpdfffffffffffffpppddso..........',
    '......ospdffffffffffffsphhhhhdo.........',
    '......odhlffffffffffffhhhhhhhhlo........',
    '.......ohllffffffffffhhhhhhhhhhlo.......',
    '......ohhhllffffffffphhhhhhhhhhldo......',
    '......ohhhhllffffffbhhhhlllllllllo......',
    '......olhhhhlllffffhhhlllllllllllo......',
    '.....ollhhhhhhdddfhhhllllllllllllbo.....',
    '.....olllhhhhhhhlhhlllllllllllllllo.....',
    '.....ollllhhhhhhlhllllllllllllllllo.....',
    '.....ollllldhhhlhlllllllllllllblllo.....',
    '.....olllllllplllllllllllllllldlllo.....',
    '.....olllllllllhllllllllllllllddllo.....',
    '.....ollllllddllllllllllllllllddllo.....',
    '.....olllllddlllllllllllllllllddllo.....',
    '.....ollldddlllllllllllllllllllddlo.....',
    '.....olllldllllllllllllllllllllddllo....',
    '.....olldllllllllppllllllllllllddblo....',
    '.....olldlllllllllppplllllllllllddlo....',
    '.....olldllldssllllpppppplllllllldlo....',
    '.....olddllldsssllllppppppplllllllllo...',
    '.....olddllddsssslllllllllpppllldbllo...',
    '.....olddlllddssssslllllllllllllldllo...',
    '....ollddlllddssssssslllllllllllldlllo..',
    '....ollddlllddddssssssssllllllllllllbo..',
    '....ollddlllddddddsssssssssllllllllsdo..',
    '...olllddllbddddddddsssssssssssssssldo..',
    '...olllddllddddddddddddssssssssssslddso.',
    '..olllldllldddddddddddddddddsssssdddddo.',
    '..ollldlllldddddddddddddddddddddddddddo.',
    '..olllllllldddddddddddddddddddddddddddo.',
    '.olllllllllddddddddddddddddddddddlpdddo.',
    '.ollllllllldlpddddddddpllpllpllpbdddddo.',
    '..olllllllldddblpllpllddddddddddddddoo..',
    '..ooddsddsdddddddddddddoooooddddoooo....',
    '....ooooooooooooooooooo.....oooo........',
  ];
  const couchBlanketColors={o:'#35394f',f:'#4d4b63',s:'#9ba6bf',d:'#aeb8ce',b:'#bdc5d8',l:'#cfd4e2',p:'#dfe1ea',h:'#efecf0'};
  let couchBlanketSprite=null;

  function paintCouchBlanket(ctx) {
    const {x,y,scale}=couchBlanket;
    if(!couchBlanketSprite) {
      const sprite=document.createElement('canvas');
      const density=scale*renderDensity;
      sprite.width=couchBlanketMap[0].length*density;
      sprite.height=couchBlanketMap.length*density;
      const art=sprite.getContext('2d');
      art.imageSmoothingEnabled=false;
      pixels(art,0,0,couchBlanketMap,couchBlanketColors,density);

      art.beginPath();
      couchBlanketMap.forEach((row,index)=>{
        const first=row.indexOf('f');
        if(first>=0) art.rect(first*density,index*density,(row.lastIndexOf('f')-first+1)*density,density);
      });
      art.clip();
      const face=actorRaster(0,5*textureDensity,actorWidth*textureDensity,16*textureDensity,
        actorWidth,16);
      art.drawImage(face,((blanketFace.x-x)/scale-actorWidth/2)*density,
        (blanketFace.top-y)/scale*density,actorWidth*density,16*density);
      couchBlanketSprite=sprite;
    }
    shadow(ctx,247,169,68);
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(couchBlanketSprite,x,y,couchBlanketMap[0].length*scale,couchBlanketMap.length*scale);
    ctx.restore();
  }
  const blanketGrip=['.ooo.','occso','occso','.sso.','.oo..'];
  const blanketGripColors={o:'#32364b',c:'#efc3aa',s:'#cb927f'};

  function pajamaSeated(ctx,beer) {
    const progress=beer.progress;
    const finished=beer.count>=beerSips&&progress<0;
    const lastSip=beer.count===beerSips-1&&progress>=0;
    const smooth=value=>{ const fraction=unit(value); return fraction*fraction*(3-2*fraction); };
    const lift=smooth(progress/.31)*(1-smooth((progress-.57)/.33));
    const placed=finished?1:lastSip?smooth((progress-.62)/.24):0;
    const released=finished?1:lastSip?smooth((progress-.86)/.14):0;
    const swallowed=beer.count+smooth((progress-.38)/.21);
    paintCouchBlanket(ctx);

    const glassHeight=1-.12*lift;
    const raisedY=blanketFace.lip+20*beerGlassScale*glassHeight;
    const heldX=238+(blanketFace.x-238)*lift, heldY=148+(raisedY-148)*lift;
    const cupX=heldX+(beerCoaster.x-heldX)*placed, cupY=heldY+(beerCoaster.y-heldY)*placed;
    beerGlass(ctx,cupX,cupY,1-swallowed/beerSips,glassHeight);
    if(released<1) {
      const gripX=cupX+11*beerGlassScale, gripY=cupY-10*beerGlassScale*glassHeight;
      const handX=gripX+(233-gripX)*released, handY=gripY+(146-gripY)*released;
      ctx.save(); ctx.globalAlpha=1-released;
      pixels(ctx,handX-2,handY-2,blanketGrip,blanketGripColors,1.25);
      ctx.restore();
    }
  }
  function staticScene(name, night,view={x:0,y:0,width:W,height:H}) {
    if(name==='safe') night=true;
    const key=[name,night,view.x,view.y,view.width,view.height].join(':');
    if(sceneCache.has(key)) return sceneCache.get(key);
    const canvas=document.createElement('canvas');
    canvas.width=Math.ceil(view.width); canvas.height=Math.ceil(view.height);
    const ctx=canvas.getContext('2d');
    ctx.translate(-view.x,-view.y);
    const morning=morningProgress[name]!==undefined && !night ? morningProgress[name] : null;
    skyOverride=morning===null?null:4+Math.min(3,Math.floor(morning*3.99));
    if(name==='title'||name==='receipt') street(ctx,'title',false,view);
    else if(name==='home') home(ctx,view);
    else if(name==='beer') tvRoom(ctx,view);
    else if(name==='elevator') elevator(ctx,view);
    else if(name==='train') train(ctx,view);
    else if(officeRooms.includes(name)) office(ctx,name,night,view);
    else if(name==='meditation') podium(ctx,view);
    else if(name==='burial') rooftop(ctx,night,view);
    else street(ctx,name,night,view);
    skyOverride=null;
    if(morning!==null&&name!=='title') morningGrade(ctx,morning,false,view);
    if(sceneCache.size>=32) sceneCache.delete(sceneCache.keys().next().value);
    sceneCache.set(key,canvas);
    return canvas;
  }

  function star(ctx,x,y,color) {
    rect(ctx,x-2,y,5,1,color); rect(ctx,x,y-2,1,5,color); rect(ctx,x,y,1,1,'#fff1c8');
  }
  function steam(ctx,x,y,t) {
    for(let i=0;i<3;i++) {
      const rise=(t*17+i*5)%15;
      rect(ctx,x+Math.sin(rise*.5+i)*2,y-rise,2,2,'#fff2cd74');
    }
  }
  function elevatorMotion(ctx,t,data,preview) {
    const waiting=data.stage==='wait-elevator';
    const stairs=data.stage==='after-elevator';
    const open=waiting ? (reducedMotion?36:snap(42*unit((t-2.05)/.85))) : 0;
    const panelColor=waiting||preview===0?'#b0d7d7':'#aeb6cd';
    ctx.save();
    ctx.beginPath(); ctx.rect(130,35,107,82); ctx.clip();
    if(open>0) {
      rect(ctx,130,35,107,82,'#334862');
      rect(ctx,144,38,80,67,'#506984');
      rect(ctx,149,43,69,13,'#748ba4');
      rect(ctx,144,83,80,3,'#9baec1');
      rect(ctx,140,103,88,13,'#627b96');
      light(ctx,183,61,44,62,'#d4deed8c',.45);
    }
    for(const x of [130-open,183+open]) {
      rect(ctx,x,35,54,82,'#8493ad');
      rect(ctx,x+2,39,18,74,'#99aac0');
      rect(ctx,x+4,43,10,8,'#b6c6d2');
      rect(ctx,x+51,35,3,82,'#5b6e8c');
    }
    ctx.restore();
    if(open>0) light(ctx,183,127,53,22,'#b8d9ee95',open/90);

    rect(ctx,253,77,7,7,outline);
    rect(ctx,254,78,5,5,waiting||Math.sin(t*5)>-.2?panelColor:'#7d8ca5');
    const floor=waiting?(reducedMotion?3:Math.min(3,1+Math.floor(t/.9))):1;
    const floorDigits=[
      ['.1.','11.','.1.','.1.','111'],
      ['111','..1','111','1..','111'],
      ['111','..1','.11','..1','111']
    ];
    pixels(ctx,183,16,floorDigits[floor-1],{1:'#c5e4dd'},1);
    if(preview===1||stairs) {
      rect(ctx,302,29,77,2,'#a0d7ce');
      light(ctx,341,113,43,24,'#9cd4da99',.44);
    }

    if(waiting) {
      const approach=reducedMotion?1:unit(t/.95);
      if(approach<1) character(ctx,111+72*approach,167-13*approach,'player',{distance:72*approach,scale:1.83});
      else rearPlayer(ctx,183,154,1.83);
    } else if(stairs) {
      const run=reducedMotion?1:unit(t/2.5);
      if(run<1) {
        character(ctx,111+229*run,167-20*run,'player',{distance:229*run,scale:1.83});
      } else {
        const down=reducedMotion ? .76 : unit((t-2.5)/1.8);
        const foot=147-60*down;
        ctx.save();
        if(foot<118) {
          ctx.beginPath(); ctx.rect(309,36,63,82); ctx.clip();
        }
        ctx.globalAlpha=1-.13*unit((down-.52)/.48);
        rearPlayer(ctx,340,foot,1.83-.25*down,down<1?60*down:null);
        ctx.restore();
      }
    } else {
      character(ctx,111,167,'player');
    }
  }
  function car(ctx,x,y,paint='#d4a267',taxi=false) {
    shadow(ctx,x+26,y+15,55);
    poly(ctx,[[x,y+9],[x+7,y+3],[x+15,y-6],[x+41,y-6],[x+51,y+3],[x+59,y+7],[x+59,y+17],[x,y+17]],outline);
    poly(ctx,[[x+1,y+9],[x+10,y+3],[x+16,y-5],[x+40,y-5],[x+48,y+3],[x+58,y+8],[x+58,y+14],[x+1,y+14]],paint);
    rect(ctx,x+14,y+1,29,5,'#68586e'); rect(ctx,x+16,y-2,22,4,'#a38d99'); rect(ctx,x+30,y-3,2,10,'#6b556b');
    rect(ctx,x+47,y+9,10,2,'#f7dba8'); rect(ctx,x+3,y+10,6,2,'#a85462');
    rect(ctx,x+8,y+13,9,7,ink);rect(ctx,x+42,y+13,9,7,ink);
    rect(ctx,x+10,y+16,5,2,'#94818d');rect(ctx,x+44,y+16,5,2,'#94818d');
    if(taxi) { rect(ctx,x+24,y-10,11,5,'#ebc481'); rect(ctx,x+26,y-9,7,1,'#fff0b2'); }
  }
  function paintBurial(ctx,t,dug,progress) {
    const pose=progress<0||progress>=.94?0:progress<.16?0:progress<.43?1:progress<.68?2:3;
    const settled=dug+(progress>=.86?1:0);
    if(settled<burialScoops) {
      const {width,height,x,y}=restingBoss;
      shadow(ctx,x+width/2,y+height-4,width-3);
      ctx.drawImage(actorSheet,0,actorHeight*4*textureDensity,width*textureDensity,height*textureDensity,x,y,width,height);
    }
    if(settled>0) {
      const edge=210+settled*9;
      const ridge=157-settled*1.4;
      const peak=edge-11;
      const mound=[[194,171],[203,162],[Math.min(213,peak-5),ridge+3],[peak,ridge],
        [edge-4,ridge+6],[edge,165],[edge-3,177],[205,180]];
      poly(ctx,mound,'#8c6a7b');
      ctx.save();
      ctx.clip();
      poly(ctx,[[194,171],[213,168],[peak,ridge+8],[edge-4,ridge+6],[edge,165],
        [edge-3,177],[205,180]],'#6b5067');
      for(let i=0;i<12+settled*3;i++) {
        rect(ctx,199+rnd(i+13)*(edge-201),ridge+3+rnd(i+79)*(176-ridge),1+i%2,1,
          ['#a78592','#775a71','#543d57'][i%3]);
      }
      ctx.restore();
    }

    if(pose===1) {
      rect(ctx,179,155,24,4,'#413448');
      rect(ctx,184,156,16,1,'#795a6c');
    }
    shovelPlayer(ctx,pose,166,157);

    if(progress>=.23&&progress<.55) {
      const lift=unit((progress-.23)/.32);
      for(let i=0;i<6;i++){
        const x=191+(rnd(i+11)-.5)*22*lift;
        const y=155-(6+i%3*2)*Math.sin(lift*Math.PI);
        rect(ctx,x,y,1+i%2,1,'#af8797');
      }
    }
    if(progress>=.68) {
      const flight=unit((progress-.68)/.32);
      const landing=209+(dug+1)*9;
      for(let i=0;i<13;i++){
        const x=201+(landing-201+(rnd(i+5)-.5)*15)*flight;
        const y=147+(22-(dug+1)*1.4)*flight-(10+rnd(i+71)*13)*4*flight*(1-flight)+i%4*2;
        rect(ctx,x,y,1+(i%3===0),1+(i%4===0),i%2?'#c398a6':'#a4788b');
      }
    }
    for(let i=0;i<8;i++) rect(ctx,73+i*44+Math.sin(t*.9+i)*7,64+rnd(i+90)*72+Math.sin(t*2+i)*3,1,1,'#fbd992c7');
  }
  function coffeeFlutter(ctx,t) {
    light(ctx,194,104,93,62,'#f5d1bc',.14);
    const hearts=[[132,81,1.7,0],[180,65,1.1,.12],[151,58,.95,.24],
      [267,70,1.7,.08],[209,58,1.1,.2],[257,96,.95,.32]];
    for(const [x,y,size,delay] of hearts) {
      const beat=(t+delay)%1.7;
      const pulse=reducedMotion?0:Math.max(0,1-Math.abs(beat-.14)/.12,1-Math.abs(beat-.42)/.12);
      const scale=size*(1+pulse*.2);
      ctx.save(); ctx.globalAlpha=.85+pulse*.15;
      pixels(ctx,x-scale*3.5,y-scale*3,['.11.11.','1221221','1222221','.12221.','..121..','...1...'],
        {1:'#bd7294',2:'#ffd0df'},scale);
      rect(ctx,x-scale*1.5,y-scale*1.6,scale,scale,'#fff0e9');
      ctx.restore();
    }
    for(const [x,y] of [[119,72],[177,51],[216,47],[280,81]]) star(ctx,x,y,'#ffe7b3');
    rect(ctx,153,94,4,2,'#edaab1b8'); rect(ctx,164,94,3,2,'#edaab1b8');
    rect(ctx,224,82,3,2,'#edaab1b8'); rect(ctx,236,82,3,2,'#edaab1b8');
  }
  function titlePedestrians(t,view) {
    const crossing=view.width+64;
    return [
      {x:52,y:150,variant:'commuterH',scale:1.18},
      {x:362,y:152,variant:'commuterC',scale:1.22},
      {x:reducedMotion?282:view.x+view.width+32-(t*21+104)%crossing,y:162,variant:'passenger',scale:1.37,distance:t*21,facing:'left'},
      {x:reducedMotion?164:view.x+(t*26+144)%crossing-32,y:168,variant:'player',scale:1.61,distance:t*26,facing:'right'}
    ];
  }
  function titlePedestrian(ctx,person) {
    const size=person.scale*.79, foot=person.y-size;
    ctx.save();
    ctx.translate(snap(person.x),snap(foot)); ctx.scale(1,.23);
    ctx.fillStyle='#1b243a68'; ctx.beginPath(); ctx.arc(0,0,10*size,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#1820347d'; ctx.beginPath(); ctx.arc(0,0,6*size,0,Math.PI*2); ctx.fill();
    ctx.restore();
    character(ctx,person.x,person.y,person.variant,{scale:person.scale,distance:person.distance,facing:person.facing,shadow:false});
  }
  function titleStreet(ctx,t,view) {
    const layers=titlePedestrians(t,view).map(person=>({depth:person.y,paint:()=>titlePedestrian(ctx,person)}));
    layers.push({depth:164,paint:()=>streetLamp(ctx,307,91,72,false)},
      {depth:165,paint:()=>streetLamp(ctx,121,96,68,false)},
      {depth:194,paint:()=>car(ctx,view.x+(t*32+136)%(view.width+104)-66,179,'#7383a2')});
    layers.sort((back,front)=>back.depth-front.depth).forEach(layer=>layer.paint());
  }
  function vision(ctx,name,t,data,preview,dug,progress,beer,view={x:0,y:0,width:W,height:H}) {
    const self=(x,y,opts={})=>character(ctx,x,y,'player',opts);
    if(name==='title'){
      titleStreet(ctx,t,view);
      if (t%3>.5) star(ctx,290,53,'#c5d0e1');
      for(let i=0;i<9;i++) rect(ctx,60+rnd(i+7)*306,61+(i*17-t*7+1600)%85,1,1,'#d7c8e878');
      morningGrade(ctx,morningProgress.title,true,view);
    } else if(name==='receipt'){
      self(55,159,{scale:1.5});
    } else if(name==='beer'){
      paintBeerTelevision(ctx,t);
      pajamaSeated(ctx,beer);
      if(data.called) incomingPhone(ctx);
    } else if(name==='home'){
      const distance=Math.min(51,t*27);
      self(170+distance,164,{distance:distance<51?distance:null,scale:1.91});
      light(ctx,57,72,98,73,'#92b5ec8a',.48);
      for(let i=0;i<9;i++) rect(ctx,36+rnd(i)*100,(i*13+t*(6+i%3))%115+38,1,1,'#bdcceb91');
    } else if(name==='elevator'){
      elevatorMotion(ctx,t,data,preview);
    } else if(name==='taxi'){
      self(209,153);
      car(ctx,180+Math.max(0,62-t*46),173,'#838caa',true);
    } else if(name==='train'){
      if(!trainWindowCanvas) {
        trainWindowCanvas=document.createElement('canvas');
        trainWindowCanvas.width=303; trainWindowCanvas.height=44;
      }
      const outside=trainWindowCanvas.getContext('2d');
      outside.clearRect(0,0,303,44);
      outside.save(); outside.translate(-17,-30); outside.beginPath();
      for(const x of [17,98,179,260]) {
        outside.rect(x,30,31,44); outside.rect(x+33,30,27,44);
      }
      outside.clip();
      skyline(outside,17,30,303,44,5,null,t*26);
      morningGrade(outside,morningProgress.train,false,{x:17,y:30,width:303,height:44});
      for(let building=0;building<22;building++) {
        const x=((building*17-t*26)%340+340)%340-12;
        rect(outside,x,41+(building%3)*6,10,33,'#43577b88');
        rect(outside,x+3,50+(building%3)*6,3,2,'#c1abc5a6');
      }
      outside.restore();
      ctx.drawImage(trainWindowCanvas,17,30);
      const lastSeat=storyBench.seats.length-1;
      for(const [i,seat] of storyBench.seats.entries()){
        const rider=data.trainWon&&i===lastSeat?'player':storyRiders[i];
        character(ctx,seat.x,seat.y+27,rider,{scale:1.45,seated:true});
      }
      if(!data.trainWon) self(369,160,{scale:1.76});
    } else if(officeRooms.includes(name)){
      const evening=['last','coffee','leave'].includes(name);
      const coworker=name==='coworker'||name==='coffee';
      character(ctx,coworker?232:296,coworker?130:100,coworker?'jisoo':'boss',{scale:1.65});
      const leaving=name==='leave' && !data.night;
      const move=leaving?Math.min(1,t*.28):0;
      self((coworker?161:154)+(leaving?215*move:0),(coworker?143:139)-23*move,{distance:move>0&&move<1?215*move:null});
      if(name==='coffee'){ steam(ctx,277,162,t); steam(ctx,307,162,t+.3); }
      if(name==='coffee'&&data.stage==='after-coffee') coffeeFlutter(ctx,t);
      if(evening) light(ctx,186,105,135,77,'#a995d577',.36);
      if(name==='last') { rect(ctx,364,12,29,5,'#6b8c7a'); rect(ctx,372,13,12,1,'#c5d4ae'); }
    } else if(name==='safe') {
      car(ctx,view.x+(t*32+141)%(view.width+104)-65,179,'#8c778e');
      const distance=Math.min(126,t*26);
      self(138+distance,153,{distance:distance<126?distance:null});
      if (data.night) for(let i=0;i<5;i++) star(ctx,39+i*82,14+rnd(i)*28,'#ffe2ac99');
    } else if(name==='burial'){
      paintBurial(ctx,t,dug,progress);
    } else if(name==='meditation'){
      self(206,137,{scale:1.82});
      for(let i=0;i<6;i++) character(ctx,35+i*68,187+i%2*6,passengerStyles[i],{scale:1.3,seated:true});
      for(let i=0;i<13;i++){
        const x=113+rnd(i+22)*193,y=(i*11+t*(6+i%7))%119+22;
        rect(ctx,x,y,2,2,i%2?'#e6c1b3':'#ada1cb');
      }
    }
  }

  function incomingPhone(ctx) {
    const x=333,y=140;
    ctx.save(); ctx.translate(x,y); ctx.rotate(-.1);
    rect(ctx,-8,-25,17,27,outline); rect(ctx,-6,-23,13,23,'#d8bbd2');
    rect(ctx,-5,-21,11,17,'#cd749e'); rect(ctx,-2,-23,5,1,'#58435f');
    rect(ctx,-2,-3,5,2,'#fff0da');
    pixels(ctx,-3,-17,['11.11','11111','.111.','..1..'],{1:'#fff0df'},1.5);
    ctx.restore();
    for(const direction of [-1,1]) {
      rect(ctx,x+direction*15,y-25,2,9,'#f5bacb');
      rect(ctx,x+direction*19,y-22,2,5,'#f5bacb');
    }
  }
  function endingScene(ending, options={}) {
    const canvas=document.createElement('canvas');
    const scale=options.scale??1;
    canvas.width=options.width??W; canvas.height=options.height??H;
    const view={x:(W-canvas.width/scale)/2,y:(H-canvas.height/scale)/2,
      width:canvas.width/scale,height:canvas.height/scale};
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    ctx.scale(scale,scale);
    const burial=ending==='burial';
    ctx.drawImage(staticScene(burial?'burial':'beer',Boolean(options.night),view),0,0);
    ctx.translate(-view.x,-view.y);
    if(burial) paintBurial(ctx,2,burialScoops,-1);
    else vision(ctx,'beer',2,{screen:'ending',called:ending==='jisoo'},-1,0,-1,{count:beerSips,progress:-1});
    return canvas;
  }

  function rasterBounds(view,step=1) {
    const x=Math.floor(view.x/step+1e-8)*step, y=Math.floor(view.y/step+1e-8)*step;
    return {x,y,width:Math.ceil((view.x+view.width)/step-1e-8)*step-x,
      height:Math.ceil((view.y+view.height)/step-1e-8)*step-y};
  }

  function create(host,onReady,onError) {
    if(typeof window.p5!=='function') { onError('게임 화면을 시작할 수 없어요.'); return null; }
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let info={name:'title',key:'title',screen:'title'}, paused=false, age=0, preview=-1;
    let requestedDigs=0, finishedDigs=0, digAge=0;
    let requestedSips=0, finishedSips=0, sipAge=0;
    const digDuration=reduced?.58:scoopTime;
    const sipDuration=()=> (reduced ? .48 : .84)+(finishedSips===beerSips-1 ? .22 : 0);
    let painter, alarmCutscene;
    function drawAlarmCutscene(wake,time,view) {
      if(!alarmCutscene) {
        alarmCutscene=document.createElement('canvas');
      }
      const width=Math.ceil(view.width),height=Math.ceil(view.height);
      if(alarmCutscene.width!==width||alarmCutscene.height!==height) {
        alarmCutscene.width=width; alarmCutscene.height=height;
      }
      paintAlarm(alarmCutscene,wake,time,false,view);
      return alarmCutscene;
    }
    let first=true;
    try {
      painter=new window.p5(p=>{
        p.setup=()=>{
          p.pixelDensity(renderDensity);
          p.createCanvas(W,H).parent(host);
          p.frameRate(60);
          p.noLoop();
          const start=()=>{
            if(actorSheet.naturalWidth!==actorWidth*textureDensity*8 || actorSheet.naturalHeight!==actorHeight*textureDensity*5) {
              onError('캐릭터 그림을 불러오지 못했어요.');
              return;
            }
            p.loop();
            onReady();
          };
          if(actorSheet.complete) start();
          else {
            actorSheet.addEventListener('load',start,{once:true});
            actorSheet.addEventListener('error',()=>onError('캐릭터 그림을 불러오지 못했어요.'),{once:true});
          }
        };
        p.draw=()=>{
          const alarmScene=info.name==='home'&&['ready-alarm','mini-alarm','after-alarm'].includes(info.stage);
          const coreHeight=alarmScene?H*1.1:H;
          const bounds=host.getBoundingClientRect();
          const frameWidth=bounds.width||W, frameHeight=bounds.height||coreHeight;
          const scale=Math.min(frameWidth/W,frameHeight/coreHeight);
          const viewWidth=Math.max(W,frameWidth/scale), viewHeight=Math.max(coreHeight,frameHeight/scale);
          const resized=Math.abs(viewWidth-p.width)>.01||Math.abs(viewHeight-p.height)>.01;
          if(resized) p.resizeCanvas(viewWidth,viewHeight,true);
          if (!first && paused && !resized) return;
          first=false;
          const dt=!paused ? Math.min(.075,(p.deltaTime||34)/1000):0;
          age+=dt;
          if(info.screen==='dig'&&finishedDigs<requestedDigs) {
            digAge+=dt*(requestedDigs-finishedDigs>1?1.65:1);
            if(digAge>=digDuration) {
              finishedDigs++;
              digAge=finishedDigs<requestedDigs?digAge-digDuration:0;
            }
          }
          if(info.screen==='beer'&&finishedSips<requestedSips) {
            const duration=sipDuration();
            sipAge+=dt*(requestedSips-finishedSips>1?1.9:1);
            if(sipAge>=duration) {
              finishedSips++;
              sipAge=finishedSips<requestedSips?sipAge-duration:0;
            }
          }
          const t = reduced ? 2 : age;
          const ctx=p.drawingContext;
          ctx.imageSmoothingEnabled=false;
          const left=(viewWidth-W)/2, top=(viewHeight-coreHeight)/2;
          const view={x:-left,y:-top,width:viewWidth,height:viewHeight};
          if(alarmScene) {
            const alarmScale=800/W;
            const roomPixels=rasterBounds({x:view.x*alarmScale,y:view.y*alarmScale,
              width:view.width*alarmScale,height:view.height*alarmScale},2);
            const bedroom=drawAlarmCutscene(info.stage==='after-alarm'?1:0,t*1000,roomPixels);
            ctx.drawImage(bedroom,roomPixels.x/alarmScale-view.x,roomPixels.y/alarmScale-view.y,
              roomPixels.width/alarmScale,roomPixels.height/alarmScale);
          } else {
            const scenePixels=rasterBounds(view);
            ctx.drawImage(staticScene(info.name,info.night,scenePixels),scenePixels.x-view.x,scenePixels.y-view.y);
            ctx.save(); ctx.translate(left,top);
            const digging=info.screen==='dig';
            const progress=digging&&finishedDigs<requestedDigs?digAge/digDuration:-1;
            const covered=info.digCompleted?burialScoops:finishedDigs;
            const beer={count:info.beerCompleted?beerSips:finishedSips,progress:info.screen==='beer'&&finishedSips<requestedSips?sipAge/sipDuration():-1};
            vision(ctx,info.name,t,info,preview,covered,progress,beer,view);
            ctx.restore();
          }
          if(info.stage==='burial-blackout') {
            const dark=reduced?.88:.93*unit((age-.42)/1.32);
            rect(ctx,0,0,Math.ceil(viewWidth),Math.ceil(viewHeight),'rgba(12,10,24,'+dark+')');
          } else if(info.stage==='ending-burial'&&!info.digCompleted&&!reduced&&age<.52) {
            rect(ctx,0,0,Math.ceil(viewWidth),Math.ceil(viewHeight),'rgba(12,10,24,'+(.8*(1-age/.52))+')');
          }
          if (!reduced && age < .22) rect(ctx,0,0,Math.ceil(viewWidth),Math.ceil(viewHeight),'rgba(40,25,43,'+(.16*(1-age/.22))+')');
        };
      });
    } catch(error) { onError('장면을 시작하지 못했어요.'); return null; }
    return {
      setScene(name,state) {
        if (!scenes.includes(name)) name='work';
        const key=name+':'+state.sequenceId;
        const changed=key!==info.key;
        if(changed){
          age=0; preview=-1; first=true; alarmCutscene=null;
          if(name!=='burial') { requestedDigs=0; finishedDigs=0; digAge=0; }
          if(name!=='beer') { requestedSips=0; finishedSips=0; sipAge=0; }
        }
        info={name,key,screen:state.screen,stage:state.stage,night:name==='safe'||state.flags.leftOnTime===false,
          route:state.flags.route,speaker:state.choice?.speaker||state.frame?.speaker,
          trainWon:state.miniResults.train===true,digCompleted:state.digCompleted,
          beerCompleted:Boolean(state.beerCompleted),called:Boolean(state.ending?.call)};
        if(changed&&typeof painter.redraw==='function') painter.redraw();
      },
      setPreview(value) { preview=value; first=true; },
      setDig(value) {
        if(value===requestedDigs) return;
        if(info.screen!=='dig'||value<requestedDigs) { finishedDigs=value; digAge=0; }
        requestedDigs=value; first=true;
      },
      setBeer(value) {
        const count=Math.max(0,Math.min(beerSips,Math.floor(value)||0));
        if(count===requestedSips) return;
        if(info.screen!=='beer'||count<requestedSips) { finishedSips=count; sipAge=0; }
        requestedSips=count; first=true;
      },
      isInteracting() { return info.screen==='beer'&&finishedSips<requestedSips || info.screen==='dig'&&finishedDigs<requestedDigs; },
      setPaused(value) {
        paused=value; first=true;
        if(!paused&&typeof painter.isLooping==='function'&&!painter.isLooping()) painter.loop();
      },
      destroy() { painter.remove(); }
    };
  }

  window.BossArtwork={create,sprite,backdrop:staticScene,isMorning:(name,night)=>morningProgress[name]!==undefined&&!night,paintCarriage,paintOfficeMap,paintAlarm,seats,choiceTargets,endingScene};
}());
