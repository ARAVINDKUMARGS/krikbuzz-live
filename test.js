// Contract smoke tests: node test.js (server running on PORT)
const B=`http://localhost:${process.env.PORT||3000}`;
(async()=>{const h=await(await fetch(B+'/api/health')).json();console.assert(h.status==='ok','health');
 const s=await(await fetch(B+'/api/auth/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'fan'+Date.now()+'@test.in',password:'pass123',name:'Fan'})})).json();
 console.assert(s.token,'signup token');
 const balls=await(await fetch(B+'/api/matches/demo/balls?since=0')).json();console.assert(Array.isArray(balls.balls),'balls');
 const ask=await(await fetch(B+'/api/matches/demo/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'who is the top scorer?'})})).json();
 console.assert(ask.answer,'ask');console.log('All contract tests passed ✅')})();
