const origin='https://cdn.jsdelivr.net';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Access-Control-Allow-Origin':origin,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function safeUrl(s){
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}
}
const text=v=>typeof v==='string'?v.replace(/<[^>]*>/g,'').slice(0,600):'';
export default {async fetch(req,env){
 const u=new URL(req.url);
 if(req.method!=='GET')return reply({error:'GET only'},405);
 if(u.pathname==='/')return reply({service:'html.new search',configured:!!env.BRAVE_API_KEY&&!!env.SEARCH_LIMIT});
 if(u.pathname!=='/search')return reply({},404);
 if(req.headers.get('Origin')!==origin)return reply({},403);
 const q=(u.searchParams.get('q')||'').trim(),type=u.searchParams.get('type');
 if(!q||q.length>400||!['web','images'].includes(type))return reply({error:'Invalid search'},400);
 if(!env.BRAVE_API_KEY||!env.SEARCH_LIMIT)return reply({error:'Setup required'},503);
 try{
  if(!(await env.SEARCH_LIMIT.limit({key:req.headers.get('CF-Connecting-IP')||'unknown'})).success)return reply({error:'Please wait a minute.'},429);
  const params=new URLSearchParams({q,safesearch:'strict',country:'GB',search_lang:'en',count:type==='web'?'10':'24'});
  if(type==='web')params.set('text_decorations','false');
  const res=await fetch('https://api.search.brave.com/res/v1/'+type+'/search?'+params,{headers:{Accept:'application/json','X-Subscription-Token':env.BRAVE_API_KEY},signal:AbortSignal.timeout(9000),redirect:'error'});
  if(!res.ok)return reply({error:'Search unavailable'},res.status===429?429:502);
  const data=await res.json(),rows=type==='web'?data.web?.results:data.results;
  const results=(rows||[]).map(r=>{
   const thumb=safeUrl(r.thumbnail?.src);
   return {title:text(r.title),url:safeUrl(r.url),description:text(r.description),thumbnail:type==='images'&&thumb.startsWith('https://imgs.search.brave.com/')?thumb:''}
  }).filter(r=>r.url&&(type==='web'||r.thumbnail));
  return reply({results});
 }catch{return reply({error:'Search unavailable'},502)}
}};
