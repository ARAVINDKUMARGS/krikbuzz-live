const express=require('express'),http=require('http'),crypto=require('crypto'),path=require('path');
const {WebSocketServer}=require('ws');
const app=express();app.use(express.json());app.use(express.static(__dirname));
const fs=require('fs');const DB=path.join(__dirname,'data.json');
let db={users:{},balls:[],chat:[],preds:[],scores:{}};
try{db=JSON.parse(fs.readFileSync(DB))}catch(e){}
const saveDb=()=>fs.writeFileSync(DB,JSON.stringify(db));
const users=new Map(Object.entries(db.users)),tokens=new Map(),balls=db.balls,chat=db.chat,preds=db.preds,scores=new Map(Object.entries(db.scores));
const persist=()=>{db.users=Object.fromEntries(users);db.scores=Object.fromEntries(scores);saveDb()};
let seq=balls.length?balls[balls.length-1].seq:0,runs=0,wkts=0,legal=0,overRuns=0;
const names=['Rohit','Gill','Kohli','Iyer','Rahul','Hardik','Jadeja','Axar','Kuldeep','Bumrah','Siraj'];
let bat=[{name:names[0],runs:0,balls:0},{name:names[1],runs:0,balls:0}],striker=0,nextBat=2;
const lines={0:'Dot ball, pressure builds.',1:'Worked away for a single.',2:'Placed in the gap, two runs.',3:'Great running, three runs.',4:'FOUR! Cracking boundary.',6:'SIX! Launched into the stands.',W:'WICKET! Huge breakthrough.'};
function auth(req,res,next){const t=(req.headers.authorization||'').replace('Bearer ','');const u=tokens.get(t);if(!u)return res.status(401).json({error:'unauthorized'});req.user=u;next()}
app.get('/api/health',(req,res)=>res.json({status:'ok'}));
app.post('/api/auth/signup',(req,res)=>{const{email,password,name}=req.body||{};if(!email||!password)return res.status(400).json({error:'email,password required'});
 if(users.has(email))return res.status(409).json({error:'exists'});
 const user={id:crypto.randomUUID(),email,name:name||email.split('@')[0],role:email.startsWith('admin')?'admin':'fan'};
 users.set(email,{...user,password:crypto.createHash('sha256').update(password).digest('hex')});persist();
 const token=crypto.randomUUID();tokens.set(token,user);res.json({token,user})});
app.post('/api/auth/login',(req,res)=>{const{email,password}=req.body||{};const u=users.get(email);
 if(!u||u.password!==crypto.createHash('sha256').update(password||'').digest('hex'))return res.status(401).json({error:'invalid credentials'});
 const user={id:u.id,email:u.email,name:u.name,role:u.role};const token=crypto.randomUUID();tokens.set(token,user);res.json({token,user})});
app.get('/api/matches',(req,res)=>res.json({matches:[{id:'demo',teams:['India','Australia'],runs,wkts,overs:Math.floor(legal/6)+'.'+legal%6,runRate:legal?+(runs/(legal/6)).toFixed(2):0}]}));
app.get('/api/matches/:id/balls',(req,res)=>{const since=+req.query.since||0;res.json({balls:balls.filter(b=>b.seq>since)})});
app.post('/api/matches/:id/predictions',auth,(req,res)=>{const{innings,over,bucket}=req.body||{};
 if(!['0-5','6-10','11+'].includes(bucket))return res.status(400).json({error:'bucket must be 0-5, 6-10 or 11+'});
 if(preds.some(p=>p.userId===req.user.id&&p.over===over))return res.status(409).json({error:'already predicted this over'});
 const p={userId:req.user.id,name:req.user.name,innings:innings||1,over,bucket,scored:false};preds.push(p);persist();res.json({prediction:p})});
app.get('/api/matches/:id/leaderboard',(req,res)=>res.json({leaderboard:[...scores.entries()].map(([name,points])=>({name,points})).sort((a,b)=>b.points-a.points)}));
const chatTimes=new Map();
app.post('/api/matches/:id/chat',auth,(req,res)=>{const text=(req.body||{}).text||'';
 if(/abuse|spam|betting|hate/i.test(text))return res.status(422).json({error:'blocked by moderation'});
 const now=Date.now(),arr=(chatTimes.get(req.user.id)||[]).filter(t=>now-t<10000);
 if(arr.length>=5)return res.status(429).json({error:'rate limit: 5 messages per 10 seconds'});
 arr.push(now);chatTimes.set(req.user.id,arr);
 const m={user:req.user.name,text,at:new Date().toISOString()};chat.push(m);persist();broadcast({type:'chat',...m});res.json({message:m})});
app.post('/api/matches/:id/ask',(req,res)=>{const q=((req.body||{}).question||'').toLowerCase();let answer;
 const top=[...bat].sort((a,b)=>b.runs-a.runs)[0];
 if(q.includes('top scorer')||q.includes('highest'))answer=`${top.name} is top scorer with ${top.runs} runs off ${top.balls} balls.`;
 else if(q.includes('score'))answer=`India are ${runs}/${wkts} after ${Math.floor(legal/6)}.${legal%6} overs.`;
 else if(q.includes('run rate'))answer=`Current run rate is ${legal?(runs/(legal/6)).toFixed(2):0}.`;
 else if(q.includes('wicket'))answer=`${wkts} wickets have fallen.`;
 else answer="I can only answer from stored match data: score, run rate, wickets, top scorer.";
 res.json({answer})});
app.post('/api/matches/:id/simulate',auth,(req,res)=>{if(req.user.role!=='admin')return res.status(403).json({error:'admin only'});res.json({ball:nextBall()})});
const server=http.createServer(app),wss=new WebSocketServer({server,path:'/ws'});
function broadcast(obj){const s=JSON.stringify(obj);wss.clients.forEach(c=>{if(c.readyState===1)c.send(s)})}
wss.on('connection',(ws,req)=>{const u=new URL(req.url,'http://x');const since=+u.searchParams.get('since')||0;
 balls.filter(b=>b.seq>since).forEach(b=>ws.send(JSON.stringify(b)));});
function bucketOf(r){return r<=5?'0-5':r<=10?'6-10':'11+'}
function scoreOver(over,r){const actual=bucketOf(r),order=['0-5','6-10','11+'];
 preds.filter(p=>p.over===over&&!p.scored).forEach(p=>{p.scored=true;const d=Math.abs(order.indexOf(p.bucket)-order.indexOf(actual));
 const pts=d===0?10:d===1?3:0;scores.set(p.name,(scores.get(p.name)||0)+pts)});}
function nextBall(){
 const outcomes=[0,0,1,1,1,1,2,2,3,4,4,6,'W'];const o=outcomes[Math.floor(Math.random()*outcomes.length)];
 legal++;bat[striker].balls++;let commentary;
 if(o==='W'){wkts++;commentary=`${bat[striker].name} OUT! ${lines.W}`;
   if(wkts>=10||legal>=120){runs=0;wkts=0;legal=0;bat=[{name:names[0],runs:0,balls:0},{name:names[1],runs:0,balls:0}];striker=0;nextBat=2;}
   else bat[striker]={name:names[nextBat++],runs:0,balls:0};}
 else{runs+=o;overRuns+=o;bat[striker].runs+=o;commentary=`${bat[striker].name}: ${lines[o]}`;if(o%2)striker=1-striker;}
 const ball={type:'ball',seq:++seq,matchId:'demo',innings:1,over:Math.floor((legal-1)/6),ballInOver:(legal-1)%6+1,runs:o==='W'?0:o,wicket:o==='W',totalRuns:runs,totalWkts:wkts,overs:Math.floor(legal/6)+'.'+legal%6,runRate:legal?+(runs/(legal/6)).toFixed(2):0,batters:bat,commentary};
 balls.push(ball);if(balls.length>5000)balls.shift();persist();broadcast(ball);
 if(legal%6===0){scoreOver(ball.over,overRuns);overRuns=0;striker=1-striker;}
 return ball;
}
setInterval(nextBall,2500);nextBall();
const PORT=process.env.PORT||3000;server.listen(PORT,()=>console.log('Krikbuzz Live on',PORT));
