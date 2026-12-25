import jsdom from 'jsdom';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {JSDOM}=jsdom;
const dom=new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>',{url:'https://kileyou123-maker.github.io/course-system/',pretendToBeVisual:true});
for(const k of ['window','document','navigator','HTMLElement','Element','Node','DocumentFragment','MutationObserver','localStorage','location','getComputedStyle','requestAnimationFrame','cancelAnimationFrame','innerWidth','innerHeight']) Object.defineProperty(globalThis,k,{configurable:true,writable:true,value: k==='window'?dom.window:typeof dom.window[k]==='function'&&['getComputedStyle','requestAnimationFrame','cancelAnimationFrame'].includes(k)?dom.window[k].bind(dom.window):dom.window[k]});
globalThis.addEventListener=window.addEventListener.bind(window);globalThis.removeEventListener=window.removeEventListener.bind(window);globalThis.scrollTo=()=>{};
window.matchMedia=()=>({matches:true,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){},dispatchEvent(){return true}});
globalThis.ResizeObserver=class {observe(){}unobserve(){}disconnect(){}};
const snapshot=JSON.parse(await readFile('src/generated/public-catalog.json','utf8'));

const requests=[];
const queue={};
let live=false;
let scheduleReady=false;
const sample={...snapshot.courses.find(x=>x.semester==='1151'),id:1234,previewOnly:false,period_mask:32};
const account=(username,role='student')=>({id:username==='a'?1:2,username,name:username==='a'?'Alpha':'Beta',role,department:'資訊管理系 (22140)',grade:3,completed_courses:[],completed_course_details:[]});
const pending=(key,options)=>new Promise((resolve,reject)=>{(queue[key] ||= []).push({resolve,reject});options.signal?.addEventListener('abort',()=>reject(options.signal.reason),{once:true});});
globalThis.fetch=async(url,options={})=>{
 const u=String(url);if(u.includes('public-catalog'))return Response.json(snapshot);
 requests.push({u,options});
 if(u.includes('/api/courses/meta'))return Response.json(snapshot.meta);
 if(u.includes('/api/auth/login')) return pending('login',options);
 if(u.includes('/api/auth/me')) return pending('me',options);
 if(u.includes('/api/courses?')){
   const token=options.headers.get('Authorization');
   if(live&&token)return Response.json({items:[sample],total:1,page:1,totalPages:1});
   return pending('courses',options);
 }
 if(u.endsWith('/api/schedule')){
   if(options.method==='POST')return pending('add',options);
   return scheduleReady?Response.json({items:[]}):pending('schedule',options);
 }
 if(u.includes('/completed-courses/toggle'))return pending('toggle',options);
 throw Error('Unexpected request '+u);
};
const {createServer}=await import('vite');const srv=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
const {default:React}=await import('react');const {createRoot}=await import('react-dom/client');
const {default:App}=await srv.ssrLoadModule('/src/App.jsx');const root=createRoot(document.getElementById('root'));
const wait=async(fn,msg)=>{for(let i=0;i<120;i++){if(fn())return;await new Promise(r=>setTimeout(r,80));}throw Error(msg+': '+document.body.textContent.slice(0,1400))};
const body=()=>document.body.textContent;
const button=(txt)=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===txt);
const click=(txt)=>{const b=button(txt);assert.ok(b,'button '+txt);b.click()};
const enter=(role,value)=>{const input=document.querySelector(role);assert.ok(input,role);Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new window.Event('input',{bubbles:true}));};
try {
 root.render(React.createElement(App));
 await wait(()=>body().includes('公開課程快照')&&body().includes('542'),'guest catalog');
 window.location.hash='/auth';await wait(()=>document.querySelector('input[autocomplete=username]'),'auth form');
 enter('input[autocomplete=username]','alpha');enter('input[autocomplete=current-password]','fake-password');
 await wait(()=>button('登入')&&!button('登入').disabled,'submit enabled');
 const form=document.querySelector('form');form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
 await wait(()=>queue.login?.length===1,'single login');assert.equal(requests.filter(x=>x.u.includes('/api/auth/login')).length,1);
 queue.login[0].resolve(Response.json({user:account('a'),token:'token-A'}));
 await wait(()=>body().includes('登入後仍可先查閱')&&body().includes('542'),'signed-in snapshot');assert.equal(body().includes('加入預排'),false);
 await wait(()=>queue.schedule?.length===1,'schedule pending');
 queue.schedule[0].reject(new Error('Failed to fetch'));
 await wait(()=>body().includes('重試課表'),'schedule retry shown');assert.ok(body().includes('542'));
 scheduleReady=true;click('重試課表');await wait(()=>!body().includes('重試課表'),'schedule resynced');
 live=true;await wait(()=>queue.courses?.length>1,'private courses requested');queue.courses.at(-1).resolve(Response.json({items:[sample],total:1,page:1,totalPages:1}));
 await wait(()=>button('加入預排')&&!button('加入預排').disabled,'live course mutation enabled');
 console.log('PASS single login; signed-in snapshot while live blocked; schedule failure preserved; retry restores write access');
 const toggle=document.querySelector('button[aria-label^="切換已修備註"]');assert.ok(toggle);toggle.click();toggle.click();await wait(()=>queue.toggle?.length===1,'single toggle');assert.equal(requests.filter(x=>x.u.includes('/completed-courses/toggle')).length,1);
 window.location.hash='/auth';await wait(()=>button('登出'),'logout');click('登出');
 await wait(()=>!localStorage.getItem('ntunhs_auth_token'),'token removed');
 queue.toggle[0].resolve(Response.json({completed:true,completed_courses:[sample.code],completed_course_details:[sample]}));
 await wait(()=>body().includes('登入後可使用完整功能'),'guest after logout');
 assert.ok(!body().includes('已備註修過'));console.log('PASS repeated completion toggle sent once; pending old account response ignored after logout');
 window.location.hash='/auth';await wait(()=>document.querySelector('input[autocomplete=username]'),'second login');
 enter('input[autocomplete=username]','beta');enter('input[autocomplete=current-password]','fake-password2');
 document.querySelector('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
 await wait(()=>queue.login?.length===2,'second login request');queue.login[1].resolve(Response.json({user:account('b','staff'),token:'token-B'}));
 await wait(()=>button('加入預排'),'second live course data');
 assert.ok(!body().includes('已備註修過'));window.location.hash='/auth';await wait(()=>body().includes('教職員帳號'),'staff role shows correct label');
 console.log('PASS switch account without old notes; staff role rendered');
 click('登出');await wait(()=>!localStorage.getItem('ntunhs_auth_token'),'staff logout');
 localStorage.setItem('ntunhs_auth_token','expired-token');
 window.dispatchEvent(new window.StorageEvent('storage',{key:'ntunhs_auth_token',newValue:'expired-token'}));
 await wait(()=>queue.me?.length===1,'restore expired token');queue.me[0].resolve(Response.json({error:'expired'},{status:401}));
 await wait(()=>!localStorage.getItem('ntunhs_auth_token')&&body().includes('登入已失效'),'expired session cleared');
 console.log('PASS expired token routes to sign-in guidance without blank page');
 window.location.hash='/auth';await wait(()=>document.querySelector('input[autocomplete=username]'),'login retry form');
 enter('input[autocomplete=username]','beta');enter('input[autocomplete=current-password]','incorrect-password');
 document.querySelector('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
 await wait(()=>queue.login?.length===3,'incorrect login');
 queue.login[2].resolve(Response.json({error:'帳號或密碼錯誤'},{status:401}));
 await wait(()=>body().includes('帳號或密碼錯誤')&&button('登入')&&!button('登入').disabled,'wrong password retry');
 assert.equal(localStorage.getItem('ntunhs_auth_token'),null);
 console.log('PASS wrong password leaves form usable and creates no session');
} catch(e){console.error(e);process.exitCode=1} finally {root.unmount();await srv.close();dom.window.close();process.exit(process.exitCode||0)}
