/* Dependency-free local development server. Only serves this site's public assets. */
const http=require('http'),fs=require('fs'),path=require('path');
const root=__dirname,port=Number(process.env.PORT||3000);let checks=null;
const allowed=new Set(['.html','.css','.js','.png','.svg','.ico','.webmanifest']);
const previewScript=`<script>
window.addEventListener('load',()=>{
try {
currentUser.email='preview@example.test';currentUser.isAdmin=true;
state.members=['Alex Haddad','Maya Nassar','Jad Khalil','Nour Salameh','Omar Saad','Lina Daher'].map((name,i)=>({id:'sample-'+i,firstName:name.split(' ')[0],lastName:name.split(' ')[1],fullName:name,unit:['Boyscouts','Girlscouts','Cubs','Pioneers','Rovers','Beavers'][i],dob:['2012-05-10','2013-04-12','2017-01-15','2010-08-01','2006-02-12','2020-03-15'][i],gender:i%2?'Female':'Male',nationality:'Lebanese',bloodType:'A+',phone:'',parentPhone:i<4?'+961 •• ••• •••':'',email:''}));
state.leaders=[{id:'sample-leader',firstName:'Sam',lastName:'Leader',fullName:'Sam Leader',role:'Unit leader',email:'leader@example.test',dob:'1997-01-01',joinDate:'2021-09-01'}];
state.payments=[{id:'payment-1',memberId:'sample-0',year:new Date().getFullYear(),amount:20,status:'Paid',paymentDate:'2026-09-01'}];
state.badgeDefs=[{id:'badge-1',name:'First aid',category:'Skills'},{id:'badge-2',name:'Camping',category:'Skills'}];
state.badges=[{id:'award-1',memberId:'sample-0',badgeName:'First aid',awardedDate:'2026-09-01'}];
state.memberAttendance=[{id:'att-1',memberId:'sample-0',status:'Present',date:'2026-09-01'}];
showApp();applyRoleUI();renderAll();
const results=[];const check=(name,value)=>results.push({name,passed:!!value});
check('four real-data metric cards',document.querySelectorAll('#statsGrid .stat-card').length===4);
for(const route of ['members','leaders','badges','reports','payments','units','dashboard']){scoutNavigate(route);check('navigate '+route,document.getElementById(['members','leaders','badges'].includes(route)?'configuration':route).classList.contains('active'));}
scoutNavigate('members');const search=document.querySelector('.directory-search');search.value='Alex';search.dispatchEvent(new Event('input',{bubbles:true}));check('member search filters results',document.querySelectorAll('#membersTable tr').length===1&&document.querySelector('#membersTable').textContent.includes('Alex'));search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));
document.querySelector('#membersTable [data-person]').click();check('member profile opens',document.getElementById('memberProfile').classList.contains('active'));
scoutNavigate('leaders');document.querySelector('#leadersTable [data-person]').click();check('leader profile opens',document.getElementById('leaderProfile').classList.contains('active'));
scoutNavigate('dashboard');document.querySelector('#dashboard .header-actions button').click();check('add member opens form',document.getElementById('memberForm').closest('details').open);document.getElementById('memberForm').closest('details').open=false;
scoutNavigate('dashboard');check('reports contain four charts',document.querySelectorAll('#reports canvas').length===4);
check('all DOM ids unique',new Set([...document.querySelectorAll('[id]')].map(n=>n.id)).size===document.querySelectorAll('[id]').length);
check('no horizontal page overflow',document.documentElement.scrollWidth<=innerWidth+1);
fetch('/__preview-checks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({results,width:innerWidth,errors:window.previewErrors||[]})});
document.querySelectorAll('form').forEach(f=>f.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();alert('Sample preview — open the live app to save records.');},true));
const badge=document.createElement('div');badge.className='preview-ribbon';badge.innerHTML='Sample data · '+results.filter(r=>r.passed).length+'/'+results.length+' checks passed <a href="/">Open live app</a>';document.body.append(badge);
}catch(e){fetch('/__preview-checks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fatal:String(e),stack:e.stack})});}
});</script>`;
http.createServer((req,res)=>{
const url=new URL(req.url,'http://localhost');
if(url.pathname==='/__preview-checks'){if(req.method==='POST'){let data='';req.on('data',d=>{data+=d;if(data.length>100000)req.destroy();});req.on('end',()=>{try{checks=JSON.parse(data);res.writeHead(200);res.end('ok');}catch{res.writeHead(400);res.end();}});return;}res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(checks));}
if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end();}
const demo=url.pathname==='/preview';
let relative=demo?(url.searchParams.has('mobile')?'mobile/index.html':'index.html'):decodeURIComponent(url.pathname).replace(/^\/+/, '');if(!relative)relative='index.html';
let file=path.resolve(root,relative);if(!file.startsWith(root+path.sep)||relative.split(/[\\/]/).some(p=>p.startsWith('.'))){res.writeHead(403);return res.end();}
if(fs.existsSync(file)&&fs.statSync(file).isDirectory()){if(!url.pathname.endsWith('/')){res.writeHead(301,{'Location':url.pathname+'/'+(url.search||'')});return res.end();}file=path.join(file,'index.html');}
if(!fs.existsSync(file)){const recordsFile=path.resolve(root,'Records',relative);if(fs.existsSync(recordsFile)&&recordsFile.startsWith(root+path.sep))file=recordsFile;}
if(!allowed.has(path.extname(file))){res.writeHead(404);return res.end();}
fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);return res.end('Not found');}if(demo){let html=data.toString().replace(/<script src="[^"\n]*(?:supabase-js|config\.js)[^"\n]*"><\/script>/g,'');html=html.replace('<head>','<head><base href="'+(relative.startsWith('mobile/')?'/mobile/':'/')+'"><script>window.previewErrors=[];window.addEventListener("error",e=>previewErrors.push(e.message));</script>');data=html.replace('</body>',previewScript+'</body>');}res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'})[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);});
}).listen(port,'0.0.0.0',()=>console.log('Website: http://localhost:'+port+'\nSample preview: http://localhost:'+port+'/preview'));
