
const STORAGE_KEY='casaCourtEventsV2';
const ROUND_MINUTES=18;
const ORGANIZER_PAGES=['dashboard','registrants','checkin','matches','scores','leaderboard','log'];
let db=loadDB();

function uid(prefix='id'){return prefix+'_'+Math.random().toString(36).slice(2,9)+Date.now().toString(36)}
function loadDB(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY))||{events:[]}}catch{return{events:[]}}}
function saveDB(){localStorage.setItem(STORAGE_KEY,JSON.stringify(db))}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function param(name){return new URL(location.href).searchParams.get(name)}
function currentEvent(){const id=param('event');return db.events.find(e=>e.id===id)||null}
function minutesFromTime(t){if(!/^\d{2}:\d{2}$/.test(t||''))return NaN;const[h,m]=t.split(':').map(Number);return h*60+m}
function formatClock(t){if(!t)return'';const[h,m]=t.split(':').map(Number);return new Date(2000,0,1,h,m).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}
function eventDurationMinutes(e){return minutesFromTime(e.endTime)-minutesFromTime(e.startTime)}
function eventTimeRange(e){return `${formatClock(e.startTime)}–${formatClock(e.endTime)}`}
function eventCourts(e){return Math.max(1,Number(e.courts)||3)}
function playersPerRound(e){return eventCourts(e)*4}
function maxEventRounds(e){return Math.max(0,Math.floor(eventDurationMinutes(e)/(Number(e.roundMinutes)||ROUND_MINUTES)))}
function roundSlot(e,n){const slot=Number(e.roundMinutes)||ROUND_MINUTES,start=minutesFromTime(e.startTime)+(n-1)*slot,end=start+slot,fmt=x=>`${String(Math.floor(x/60)%24).padStart(2,'0')}:${String(x%60).padStart(2,'0')}`;return{start:fmt(start),end:fmt(end),label:`${formatClock(fmt(start))}–${formatClock(fmt(end))}`}}
function eventUrl(e,page){return `${page}.html?event=${encodeURIComponent(e.id)}`}
function logEvent(e,msg){e.log.unshift({id:uid('log'),t:Date.now(),msg})}
function newPlayer(x){return{id:x.id,name:x.name,gender:x.gender,email:x.email||'',skill:x.skill||'Not specified',status:'not_arrived',games:0,wins:0,losses:0,pf:0,pa:0,lastPlayedRound:0,waitRounds:0}}
function persistAndRender(){saveDB();renderCurrentPage()}
function setTopRight(html=''){document.getElementById('topRight').innerHTML=html}

function updateEventCapacityPreview(){
  const box=document.getElementById('eventCapacityPreview');if(!box)return;
  const start=document.getElementById('evStartTime').value,end=document.getElementById('evEndTime').value;
  const participants=Number(document.getElementById('evParticipants').value||0),courts=Number(document.getElementById('evCourts').value||0);
  const mins=minutesFromTime(end)-minutesFromTime(start);
  if(!start||!end||!Number.isFinite(mins)){box.className='notice';box.textContent='Set the schedule and court count to calculate capacity.';return}
  if(mins<=0){box.className='error';box.textContent='End time must be later than start time.';return}
  const rounds=Math.floor(mins/ROUND_MINUTES),matches=rounds*courts,slots=matches*4,avg=participants?slots/participants:0,unused=mins-rounds*ROUND_MINUTES;
  box.className='notice';
  box.innerHTML=`${mins} minutes across <b>${courts} court${courts===1?'':'s'}</b> allows <b>${rounds} rounds</b> and <b>${matches} matches</b>. Approximately <b>${avg.toFixed(1)} games per participant</b>${unused?`, with ${unused} minutes outside complete round slots`:''}.`;
}

function openEventModal(){
  document.getElementById('eventForm').reset();
  evParticipants.value=30;evCourts.value=3;evStartTime.value='08:00';evEndTime.value='13:00';
  eventFormError.classList.add('hidden');eventModal.classList.add('open');updateEventCapacityPreview();
}
function closeEventModal(){eventModal.classList.remove('open')}
function openPersonModal(){personForm.reset();personFormError.classList.add('hidden');personModal.classList.add('open')}
function closePersonModal(){personModal.classList.remove('open')}

function setupCommonForms(){
  const eventForm=document.getElementById('eventForm');
  if(eventForm){
    eventForm.addEventListener('submit',e=>{
      e.preventDefault();
      const startTime=evStartTime.value,endTime=evEndTime.value,duration=minutesFromTime(endTime)-minutesFromTime(startTime),courts=Number(evCourts.value);
      eventFormError.classList.add('hidden');
      if(!Number.isFinite(duration)||duration<ROUND_MINUTES){eventFormError.textContent=`Event must allow at least one ${ROUND_MINUTES}-minute round.`;eventFormError.classList.remove('hidden');return}
      const event={id:uid('event'),name:evName.value.trim(),participantTarget:Number(evParticipants.value),courts,type:evType.value,date:evDate.value,startTime,endTime,roundMinutes:ROUND_MINUTES,venue:evVenue.value.trim(),createdAt:Date.now(),status:'setup',players:[],draft:null,rounds:[],scores:[],log:[]};
      if(!event.name||!event.venue||!event.date||event.participantTarget<4||courts<1)return;
      logEvent(event,`Event created with ${maxEventRounds(event)} rounds across ${courts} court${courts===1?'':'s'}`);
      db.events.unshift(event);saveDB();location.href=eventUrl(event,'organizer');
    });
  }
  const personForm=document.getElementById('personForm');
  if(personForm){
    personForm.addEventListener('submit',e=>{
      e.preventDefault();const event=currentEvent();if(!event)return;
      const name=fName.value.trim(),gender=fGender.value;
      if(event.players.some(p=>p.name.toLowerCase()===name.toLowerCase())){personFormError.textContent='Duplicate player name.';personFormError.classList.remove('hidden');return}
      const id=fId.value.trim()||`KQ-${String(event.players.length+1).padStart(3,'0')}`;
      event.players.push(newPlayer({id,name,gender,email:fEmail.value.trim(),skill:fSkill.value}));
      logEvent(event,`Added ${name}`);closePersonModal();persistAndRender();
    });
  }
  const csv=document.getElementById('csvFile');
  if(csv)csv.addEventListener('change',handleCSV);
}

function renderEventManager(){
  setTopRight('');
  const events=db.events.map(e=>`
    <a class="card event-tile" href="${eventUrl(e,'organizer')}">
      <div class="small">${esc(e.type)}</div>
      <h3>${esc(e.name)}</h3>
      <div class="event-meta">
        <div>📅 ${esc(e.date)} · ${esc(eventTimeRange(e))}</div>
        <div>📍 ${esc(e.venue)}</div>
        <div>👥 ${e.players.length}/${e.participantTarget} registrants</div>
        <div>🎾 ${eventCourts(e)} court${eventCourts(e)===1?'':'s'} · ${maxEventRounds(e)} round slots</div>
      </div>
      <span class="badge ${e.status==='completed'?'completed':'warn'}">${e.status==='completed'?'Completed':'Setup / Live'}</span>
    </a>`).join('');
  app.innerHTML=`<main class="page-shell">
    <div class="head"><div><h1>Events</h1><div class="sub">Create and manage Casa Court events.</div></div><button class="btn primary" onclick="openEventModal()">Create new event</button></div>
    ${events?`<div class="event-list">${events}</div>`:`<div class="card empty"><h2>No events yet</h2><p class="sub">Create your first King and Queen of the Court event.</p><button class="btn primary" onclick="openEventModal()">Create new event</button></div>`}
  </main>`;
}

function organizerNav(e,page){
  const labels={dashboard:'Dashboard',registrants:'Registrants',checkin:'Check-in',matches:'Match control',scores:'Scores',leaderboard:'Leaderboard',log:'Event log'};
  return ORGANIZER_PAGES.map(p=>`<a class="${page===p?'active':''}" href="organizer.html?event=${encodeURIComponent(e.id)}&page=${p}">${labels[p]}</a>`).join('');
}
function renderOrganizer(){
  const e=currentEvent();if(!e){app.innerHTML='<main class="page-shell"><div class="card empty"><h2>Event not found</h2><a class="btn primary" href="index.html">Back to events</a></div></main>';return}
  const page=ORGANIZER_PAGES.includes(param('page'))?param('page'):'dashboard';
  setTopRight(`<a href="${eventUrl(e,'participant')}" target="_blank">Open participant view ↗</a>`);
  app.innerHTML=`<div class="layout"><aside>
    <a class="btn" style="width:100%;margin-bottom:12px" href="index.html">← All events</a>
    <div class="event-card"><b>${esc(e.name)}</b><div class="small">${esc(e.date)} · ${esc(eventTimeRange(e))}</div><div class="small">${esc(e.venue)}</div></div>
    <nav class="nav">${organizerNav(e,page)}</nav>
  </aside><main><section id="content"></section></main></div>`;
  ({dashboard:renderDashboard,registrants:renderRegistrants,checkin:renderCheckin,matches:renderMatches,scores:renderScores,leaderboard:renderLeaderboard,log:renderLog})[page](e);
}
function renderDashboard(e){
  const checked=e.players.filter(p=>p.status==='checked_in').length,completed=e.rounds.filter(r=>r.status==='completed').length,published=e.rounds.filter(r=>r.status==='published').length,max=maxEventRounds(e),avg=e.participantTarget?max*playersPerRound(e)/e.participantTarget:0;
  content.innerHTML=`<div class="head"><div><h1>${esc(e.name)}</h1><div class="sub">${esc(e.type)} · ${esc(e.date)} · ${esc(eventTimeRange(e))} · ${esc(e.venue)}</div></div><div class="actions"><button class="btn" onclick="copyParticipantLink()">Copy participant link</button><a class="btn primary" href="${eventUrl(e,'participant')}" target="_blank">Open participant view</a></div></div>
  <div class="grid metrics"><div class="card"><div class="small">Participant target</div><div class="metric">${e.participantTarget}</div></div><div class="card"><div class="small">Registered</div><div class="metric">${e.players.length}</div></div><div class="card"><div class="small">Checked in</div><div class="metric">${checked}</div></div><div class="card"><div class="small">Completed rounds</div><div class="metric">${completed}/${max}</div></div></div>
  <div class="grid metrics" style="margin-top:14px"><div class="card"><div class="small">Event duration</div><div class="metric">${eventDurationMinutes(e)} min</div></div><div class="card"><div class="small">Courts occupied</div><div class="metric">${eventCourts(e)}</div></div><div class="card"><div class="small">${e.roundMinutes}-minute rounds</div><div class="metric">${max}</div></div><div class="card"><div class="small">Estimated games / player</div><div class="metric">${avg.toFixed(1)}</div></div></div>
  <div class="card" style="margin-top:14px"><b>Participant URL</b><p class="small">Unique read-only link for this event.</p><input class="input" style="width:100%" readonly value="${esc(location.origin+location.pathname.replace(/organizer\.html$/,'')+eventUrl(e,'participant'))}"></div>
  ${published?`<div class="notice" style="margin-top:14px">${published} published round${published===1?' is':'s are'} awaiting scores.</div>`:''}`;
}
function playerTable(e,checkin){
  if(!e.players.length)return'<div class="card empty"><b>No registrants yet.</b><div class="small">Upload a CSV or add someone manually.</div></div>';
  return `<div class="tablewrap"><table class="table"><thead><tr><th>ID</th><th>Name</th><th>Gender</th><th>Status</th><th>Games</th><th>Actions</th></tr></thead><tbody>${e.players.map(p=>`<tr><td>${esc(p.id)}</td><td><b>${esc(p.name)}</b></td><td>${esc(p.gender)}</td><td><span class="badge ${p.status==='checked_in'?'live':p.status==='no_show'?'danger':'warn'}">${statusLabel(p.status)}</span></td><td>${p.games}</td><td><div class="row-actions">${checkin?checkinButtons(p):`<button class="btn danger" onclick="removePlayer('${p.id}')" ${p.games||isPlayerPublished(e,p.id)?'disabled':''}>Remove</button>`}</div></td></tr>`).join('')}</tbody></table></div>`;
}
function renderRegistrants(e){content.innerHTML=`<div class="head"><div><h1>Registrants</h1><div class="sub">Pre-load participants by CSV or manual entry.</div></div><div class="actions"><button class="btn" onclick="downloadTemplate()">Download CSV template</button><button class="btn" onclick="csvFile.click()">Upload CSV</button><button class="btn primary" onclick="openPersonModal()">Add individual</button></div></div><div class="notice">Target: ${e.participantTarget} · Registered: ${e.players.length}</div>${playerTable(e,false)}`}
function renderCheckin(e){const checked=e.players.filter(p=>p.status==='checked_in').length;content.innerHTML=`<div class="head"><div><h1>Check-in</h1><div class="sub">Only checked-in players enter match generation.</div></div><button class="btn primary" onclick="checkInAll()">Check in all</button></div><div class="notice">${checked} of ${e.players.length} players checked in.</div>${playerTable(e,true)}`}
function statusLabel(s){return({not_arrived:'Not arrived',checked_in:'Checked in',late:'Late',unavailable:'Unavailable',no_show:'No-show',withdrawn:'Withdrawn'})[s]||s}
function checkinButtons(p){return `<button class="btn ${p.status==='checked_in'?'primary':''}" onclick="setPlayerStatus('${p.id}','checked_in')">Check in</button><button class="btn" onclick="setPlayerStatus('${p.id}','late')">Late</button><button class="btn" onclick="setPlayerStatus('${p.id}','unavailable')">Unavailable</button><button class="btn danger" onclick="setPlayerStatus('${p.id}','no_show')">No-show</button>`}
function setPlayerStatus(id,status){const e=currentEvent(),p=e.players.find(x=>x.id===id);if(!p)return;p.status=status;logEvent(e,`${p.name}: ${statusLabel(status)}`);persistAndRender()}
function checkInAll(){const e=currentEvent();e.players.forEach(p=>{if(!['withdrawn','no_show'].includes(p.status))p.status='checked_in'});logEvent(e,'Checked in all available registrants');persistAndRender()}
function removePlayer(id){const e=currentEvent(),p=e.players.find(x=>x.id===id);if(!p||p.games||isPlayerPublished(e,id))return;e.players=e.players.filter(x=>x.id!==id);logEvent(e,`Removed ${p.name}`);persistAndRender()}
function isPlayerPublished(e,id){return e.rounds.some(r=>r.matches.some(m=>m.players.includes(id)))}
function pair(a,b){return[a,b].sort().join('|')}
function history(e){const partner=new Set(),opponents=new Map();e.rounds.filter(r=>['published','completed'].includes(r.status)).forEach(r=>r.matches.forEach(m=>{const[a,b,c,d]=m.players;partner.add(pair(a,b));partner.add(pair(c,d));[[a,c],[a,d],[b,c],[b,d]].forEach(([x,y])=>opponents.set(pair(x,y),(opponents.get(pair(x,y))||0)+1))}));return{partner,opponents}}
function reservedIds(e){const ids=new Set();e.rounds.filter(r=>r.status==='published').forEach(r=>r.matches.forEach(m=>m.players.forEach(id=>ids.add(id))));return ids}
function candidatePool(e){const reserved=reservedIds(e);return e.players.filter(p=>p.status==='checked_in'&&!reserved.has(p.id))}
function selectPlayers(pool,count){return [...pool].sort((a,b)=>(a.games-b.games)||(b.waitRounds-a.waitRounds)||(a.lastPlayedRound-b.lastPlayedRound)||Math.random()-.5).slice(0,count)}
function buildProposal(e,players){const h=history(e),matches=[];let penalty=0;for(let c=0;c<eventCourts(e);c++){const group=players.slice(c*4,c*4+4);let best=null;for(const arr of [[[0,1],[2,3]],[[0,2],[1,3]],[[0,3],[1,2]]]){const[[a,b],[x,y]]=arr.map(team=>team.map(i=>group[i]));if(h.partner.has(pair(a.id,b.id))||h.partner.has(pair(x.id,y.id)))continue;const opp=[[a,x],[a,y],[b,x],[b,y]].reduce((s,[u,v])=>s+(h.opponents.get(pair(u.id,v.id))||0),0);const rest=[a,b,x,y].reduce((s,p)=>s+(p.lastPlayedRound===e.rounds.length?50:0),0),score=opp*100+rest;if(!best||score<best.score)best={score,players:[a.id,b.id,x.id,y.id]}}if(!best)return null;matches.push({court:c+1,players:best.players});penalty+=best.score}return{matches,penalty}}
function generateDraft(){const e=currentEvent();if(e.draft)return alert('Review, regenerate, or discard the existing draft first.');const number=e.rounds.length+1;if(number>maxEventRounds(e))return alert('The event timespan has no remaining complete round slot.');const pool=candidatePool(e),required=playersPerRound(e);if(pool.length<required)return alert(`Need ${required} eligible checked-in players for ${eventCourts(e)} courts. Currently ${pool.length}.`);const selected=selectPlayers(pool,required);let best=null;for(let i=0;i<500;i++){const proposal=buildProposal(e,[...selected].sort(()=>Math.random()-.5));if(proposal&&(!best||proposal.penalty<best.penalty))best=proposal;if(best?.penalty===0)break}if(!best)return alert('No valid no-repeat-partner schedule was found.');const slot=roundSlot(e,number);e.draft={id:uid('draft'),number,matches:best.matches,penalty:best.penalty,createdAt:Date.now(),scheduledStart:slot.start,scheduledEnd:slot.end};logEvent(e,`Generated draft Round ${number}`);persistAndRender()}
function regenerateDraft(){const e=currentEvent();e.draft=null;saveDB();generateDraft()}
function discardDraft(){const e=currentEvent();e.draft=null;logEvent(e,'Discarded draft round');persistAndRender()}
function publishDraft(){const e=currentEvent();if(!e.draft)return;const r={...e.draft,status:'published',publishedAt:Date.now()};delete r.id;delete r.penalty;delete r.createdAt;e.rounds.push(r);e.draft=null;logEvent(e,`Published Round ${r.number}`);persistAndRender()}
function getPlayer(e,id){return e.players.find(p=>p.id===id)}
function matchHtml(e,m,score){const p=m.players.map(id=>getPlayer(e,id));return `<div class="court"><b>Court ${m.court}</b><div>${esc(p[0]?.name)} + ${esc(p[1]?.name)}</div><div class="vs">VS</div><div>${esc(p[2]?.name)} + ${esc(p[3]?.name)}</div>${score?`<div style="margin-top:8px"><b>${score.a}–${score.b}</b></div>`:''}</div>`}
function renderMatches(e){const max=maxEventRounds(e),used=e.rounds.length+(e.draft?1:0),remaining=Math.max(0,max-used),pool=candidatePool(e).length,reserved=reservedIds(e).size;const draft=e.draft?`<div class="round-card"><div class="round-head"><div><b>Draft Round ${e.draft.number}</b><div class="small">${roundSlot(e,e.draft.number).label} · Drafts do not commit history.</div></div><span class="badge warn">Draft</span></div><div class="courts" style="--court-cols:${eventCourts(e)}">${e.draft.matches.map(m=>matchHtml(e,m)).join('')}</div><div class="actions" style="margin-top:12px"><button class="btn" onclick="regenerateDraft()">Regenerate</button><button class="btn danger" onclick="discardDraft()">Discard</button><button class="btn primary" onclick="publishDraft()">Publish round</button></div></div>`:'';const rounds=[...e.rounds].reverse().map(r=>`<div class="round-card"><div class="round-head"><div><b>Round ${r.number}</b><div class="small">${roundSlot(e,r.number).label}</div></div><span class="badge ${r.status==='completed'?'completed':'warn'}">${r.status}</span></div><div class="courts" style="--court-cols:${eventCourts(e)}">${r.matches.map(m=>matchHtml(e,m,e.scores.find(s=>s.round===r.number&&s.court===m.court))).join('')}</div></div>`).join('');content.innerHTML=`<div class="head"><div><h1>Match control</h1><div class="sub">Generate → review → publish. ${e.roundMinutes}-minute slots across ${eventCourts(e)} courts.</div></div><button class="btn primary" onclick="generateDraft()" ${(e.draft||remaining===0)?'disabled':''}>Generate next round</button></div><div class="grid metrics"><div class="card"><div class="small">Checked in</div><div class="metric">${e.players.filter(p=>p.status==='checked_in').length}</div></div><div class="card"><div class="small">Reserved</div><div class="metric">${reserved}</div></div><div class="card"><div class="small">Eligible now</div><div class="metric">${pool}</div></div><div class="card"><div class="small">Round slots remaining</div><div class="metric">${remaining}</div></div></div><div style="margin-top:14px">${draft||`<div class="notice">No draft exists. Generate when at least ${playersPerRound(e)} eligible players are available.</div>`}</div><div class="rounds" style="margin-top:14px">${rounds||'<div class="card small">No published rounds yet.</div>'}</div>`}
function renderScores(e){const pending=e.rounds.filter(r=>r.status==='published');content.innerHTML=`<div class="head"><div><h1>Scores</h1><div class="sub">Submitting all court scores completes the round.</div></div></div>${pending.map(r=>`<div class="round-card"><div class="round-head"><div><b>Round ${r.number}</b><div class="small">${roundSlot(e,r.number).label}</div></div><span class="badge warn">Published</span></div>${r.matches.map((m,i)=>{const p=m.players.map(id=>getPlayer(e,id));return `<div class="matchrow"><b>Court ${m.court}: ${esc(p[0].name)} + ${esc(p[1].name)} vs ${esc(p[2].name)} + ${esc(p[3].name)}</b><div class="actions" style="margin-top:8px"><input class="input" id="s-${r.number}-${i}-a" type="number" min="0" placeholder="Team A"><input class="input" id="s-${r.number}-${i}-b" type="number" min="0" placeholder="Team B"></div></div>`}).join('')}<button class="btn primary" onclick="completeRound(${r.number})">Submit round scores</button></div>`).join('')||'<div class="card small">No published rounds awaiting scores.</div>'}`}
function completeRound(number){const e=currentEvent(),r=e.rounds.find(x=>x.number===number&&x.status==='published');if(!r)return;const vals=[];for(let i=0;i<r.matches.length;i++){const a=Number(document.getElementById(`s-${number}-${i}-a`).value),b=Number(document.getElementById(`s-${number}-${i}-b`).value);if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<0||a===b)return alert('Enter valid, non-tied scores for all courts.');vals.push([a,b])}r.matches.forEach((m,i)=>{const[a,b]=vals[i];m.players.forEach((id,j)=>{const p=getPlayer(e,id);p.games++;p.pf+=j<2?a:b;p.pa+=j<2?b:a;p.lastPlayedRound=number;if((j<2&&a>b)||(j>=2&&b>a))p.wins++;else p.losses++});e.scores.push({round:number,court:m.court,a,b})});e.players.forEach(p=>{if(!r.matches.some(m=>m.players.includes(p.id))&&p.status==='checked_in')p.waitRounds++});r.status='completed';r.completedAt=Date.now();logEvent(e,`Completed Round ${number}`);persistAndRender()}
function standings(e,gender){return e.players.filter(p=>!gender||p.gender===gender).map(p=>({...p,diff:p.pf-p.pa})).sort((a,b)=>(b.diff-a.diff)||(a.games-b.games)||a.name.localeCompare(b.name))}
function rankTable(list){return `<div class="tablewrap"><table class="table"><thead><tr><th>Rank</th><th>Player</th><th>Games</th><th>W-L</th><th>PF</th><th>PA</th><th>+/-</th></tr></thead><tbody>${list.map((p,i)=>`<tr><td>${i+1}</td><td><b>${esc(p.name)}</b></td><td>${p.games}</td><td>${p.wins}-${p.losses}</td><td>${p.pf}</td><td>${p.pa}</td><td><b>${p.diff>0?'+':''}${p.diff}</b></td></tr>`).join('')}</tbody></table></div>`}
function renderLeaderboard(e){content.innerHTML=`<div class="head"><div><h1>Leaderboard</h1><div class="sub">Ranked strictly by cumulative point differential.</div></div></div><h3>King</h3>${rankTable(standings(e,'Male'))}<h3 style="margin-top:22px">Queen</h3>${rankTable(standings(e,'Female'))}`}
function renderLog(e){content.innerHTML=`<div class="head"><div><h1>Event log</h1><div class="sub">Published pairings, scores, imports, and attendance actions.</div></div></div><div class="card">${e.log.map(x=>`<div class="matchrow"><b>${esc(x.msg)}</b><div class="small">${new Date(x.t).toLocaleString()}</div></div>`).join('')}</div>`}
function mobileRanks(list){return list.map((p,i)=>`<div class="rankrow"><div><b>${i+1}</b></div><div><b>${esc(p.name)}</b><div class="small">${p.games} games · ${p.wins}-${p.losses}</div></div><div class="diff">${p.diff>0?'+':''}${p.diff}</div></div>`).join('')||'<div class="small">No players yet.</div>'}
function participantRound(e,r,showScores=false){return `<div class="round-card" style="margin-bottom:12px"><div class="round-head"><div><b>Round ${r.number}</b><div class="small">${roundSlot(e,r.number).label}</div></div><span class="badge ${showScores?'completed':'warn'}">${showScores?'Completed':'Published'}</span></div><div class="courts" style="--court-cols:${eventCourts(e)}">${r.matches.map(m=>matchHtml(e,m,showScores?e.scores.find(s=>s.round===r.number&&s.court===m.court):null)).join('')}</div></div>`}
function renderParticipant(){
  const e=currentEvent();setTopRight('<span class="small">Read-only participant board</span>');
  if(!e){app.innerHTML='<div class="participant"><div class="card empty"><h2>Event not found</h2></div></div>';return}
  const published=e.rounds.filter(r=>r.status==='published'),ongoing=published.slice(0,1),upNext=published.slice(1),completed=[...e.rounds].filter(r=>r.status==='completed').reverse();
  app.innerHTML=`<div class="participant"><div class="topline"><div><h1 style="margin:0">${esc(e.name)}</h1><div class="sub">${esc(e.date)} · ${esc(eventTimeRange(e))} · ${esc(e.venue)}</div></div><span class="badge live">Live board</span></div>
  <div class="p-tabs"><button class="btn primary" onclick="showParticipantTab('pcourts',this)">Courts</button><button class="btn" onclick="showParticipantTab('pleader',this)">Leaderboard</button><button class="btn" onclick="showParticipantTab('prules',this)">Rules</button></div>
  <section id="pcourts" class="p-page active"><h3 class="section-title">Ongoing matches</h3>${ongoing.length?ongoing.map(r=>participantRound(e,r)).join(''):'<div class="card small">No ongoing round.</div>'}<h3 class="section-title" style="margin-top:20px">Up next</h3>${upNext.length?upNext.map(r=>participantRound(e,r)).join(''):'<div class="card small">No additional published round.</div>'}<h3 class="section-title" style="margin-top:20px">Completed matches</h3>${completed.length?completed.map(r=>participantRound(e,r,true)).join(''):'<div class="card small">No completed matches yet.</div>'}</section>
  <section id="pleader" class="p-page"><div class="card"><h3 style="margin-top:0">King</h3>${mobileRanks(standings(e,'Male'))}</div><div class="card" style="margin-top:14px"><h3 style="margin-top:0">Queen</h3>${mobileRanks(standings(e,'Female'))}</div></section>
  <section id="prules" class="p-page"><div class="card"><b>Ranking</b><p class="small">Cumulative point differential determines the King and Queen. Wins and losses are shown for reference only.</p><b>Pairings</b><p class="small">Published rounds prevent repeat partners and minimize repeat opponents. Our algorithm also promotes rest in between rounds as much as possible.</p></div></section>
  <div class="footer-note">Updates made in another tab on the same browser profile appear automatically.</div></div>`;
}
function showParticipantTab(id,btn){document.querySelectorAll('.p-page').forEach(x=>x.classList.remove('active'));document.getElementById(id).classList.add('active');document.querySelectorAll('.p-tabs button').forEach(x=>x.className='btn');btn.className='btn primary'}
function copyParticipantLink(){const e=currentEvent(),url=new URL(eventUrl(e,'participant'),location.href).toString();navigator.clipboard?.writeText(url).then(()=>alert('Participant link copied.')).catch(()=>prompt('Copy:',url))}
function parseCSV(t){const out=[];let row=[],cell='',q=false;for(let i=0;i<t.length;i++){const c=t[i],n=t[i+1];if(c==='"'&&q&&n==='"'){cell+='"';i++}else if(c==='"')q=!q;else if(c===','&&!q){row.push(cell);cell=''}else if((c==='\n'||c==='\r')&&!q){if(c==='\r'&&n==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))out.push(row);row=[];cell=''}else cell+=c}row.push(cell);if(row.some(x=>x.trim()))out.push(row);return out}
async function handleCSV(ev){const e=currentEvent(),file=ev.target.files[0];if(!e||!file)return;const rows=parseCSV(await file.text());if(rows.length<2)return alert('CSV contains no data rows.');const h=rows[0].map(x=>x.trim().toLowerCase()),idx=n=>h.indexOf(n);let added=0;const errors=[];rows.slice(1).forEach((r,i)=>{const name=(r[idx('full_name')]||r[idx('name')]||'').trim(),g=(r[idx('gender')]||'').trim(),gender=/^m(ale)?$/i.test(g)?'Male':/^f(emale)?$/i.test(g)?'Female':'';if(!name||!gender){errors.push(`Row ${i+2}: invalid name or gender`);return}if(e.players.some(p=>p.name.toLowerCase()===name.toLowerCase())){errors.push(`Row ${i+2}: duplicate ${name}`);return}e.players.push(newPlayer({id:(r[idx('registration_id')]||`KQ-${String(e.players.length+1).padStart(3,'0')}`).trim(),name,gender,email:(r[idx('email')]||'').trim(),skill:(r[idx('skill_level')]||'Not specified').trim()}));added++});ev.target.value='';logEvent(e,`Imported ${added} registrants`);saveDB();renderCurrentPage();alert(`${added} imported.${errors.length?'\n'+errors.slice(0,10).join('\n'):''}`)}
function downloadTemplate(){const t='registration_id,full_name,gender,email,skill_level\nKQ-001,Jamie Cruz,Female,jamie@example.com,Intermediate\nKQ-002,Alex Santos,Male,alex@example.com,Beginner';const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/csv'}));a.download='casa_court_registrants.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function renderCurrentPage(){db=loadDB();const page=document.body.dataset.page;if(page==='events')renderEventManager();if(page==='organizer')renderOrganizer();if(page==='participant')renderParticipant()}
window.addEventListener('storage',e=>{if(e.key===STORAGE_KEY)renderCurrentPage()});
document.addEventListener('DOMContentLoaded',()=>{setupCommonForms();renderCurrentPage()});
