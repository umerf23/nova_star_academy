import { env } from 'cloudflare:workers';
import { NextResponse } from 'next/server';
import { gradeOf, SUBJECTS, Grade } from '../../grade-model';
export const dynamic = 'force-dynamic';
type Bindings = { DB: D1Database; ACADEMY_ADMIN_EMAIL?: string; ACADEMY_ADMIN_SETUP_HASH?: string; ACADEMY_ADMIN_SETUP_EXPIRES?: string };
type Actor = {email:string;role:string;signedIn:boolean;name?:string;studentKey?:string};
const db=()=>(env as unknown as Bindings).DB;
const str=(v:unknown,max=180)=>typeof v==='string'?v.trim().slice(0,max):'';
const norm=(v:unknown)=>str(v).normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const studentKey=(name:unknown,roll:unknown)=>JSON.stringify([norm(name),norm(roll)]);
const legacySessionKey=(key:string,grade:Grade)=>'legacy:'+JSON.stringify([key,grade]);
function legacyParts(key:string):{key:string;grade?:Grade}{
 if(!key.startsWith('legacy:'))return {key};
 try{const [k,g]=JSON.parse(key.slice(7));if(typeof k==='string'&&gradeOf(g))return {key:k,grade:gradeOf(g)}}catch{}
 return {key:''};
}
const email=(v:unknown)=>str(v,254).toLowerCase();
const seconds=()=>Math.floor(Date.now()/1000);
const enc=new TextEncoder();
const hex=(a:ArrayBuffer|Uint8Array)=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
const random=(n:number)=>hex(crypto.getRandomValues(new Uint8Array(n)));
async function sha(s:string){return hex(await crypto.subtle.digest('SHA-256',enc.encode(s)))}
async function passwordHash(password:string,salt:string){const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},key,256))}
function equal(a:string,b:string){if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0}
const cookieName='nova_portal_session';
function token(req:Request){return (req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)||''}
function reply(data:unknown,status=200,session?:string){const h:Record<string,string>={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};if(session!==undefined)h['Set-Cookie']=cookieName+'='+session+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+(session?28800:0);return NextResponse.json(data,{status,headers:h})}
async function getSetting(k:string){return (await db().prepare('SELECT setting_value FROM academy_settings WHERE setting_key=?').bind(k).first<{setting_value:string}>())?.setting_value||''}
function activationHash(){const h=(env as unknown as Bindings).ACADEMY_ADMIN_SETUP_HASH||'';return /^[a-f0-9]{64}$/.test(h)?h:''}
function activationUsedKey(h:string){return 'admin_activation:'+h}
async function activationPending(){const h=activationHash();return !!h&&!(await getSetting(activationUsedKey(h)))}
async function issueSession(role:string,actor:string,key:string|null=null){const t=random(32);await db().batch([db().prepare('DELETE FROM portal_sessions WHERE expires_at<?').bind(seconds()),db().prepare('INSERT INTO portal_sessions(token_hash,role,actor,student_key,expires_at) VALUES(?,?,?,?,?)').bind(await sha(t),role,actor,key,seconds()+28800)]);return t}
async function teacherListEnabled(){return (await getSetting('managed_teacher_login'))==='1'}
async function activeTeacher(name:string){return await db().prepare('SELECT name,active FROM managed_teachers WHERE name_key=? AND active=1').bind(norm(name)).first<{name:string;active:number}>()}
async function issueTeacherSession(name:string,storedPassword:string){
 // Bind issuance to the password and list currently in force, including during rotation.
 const t=random(32),now=seconds();
 const r=await db().prepare(`INSERT INTO portal_sessions(token_hash,role,actor,student_key,expires_at)
 SELECT ?,'teacher',?,NULL,? WHERE EXISTS (SELECT 1 FROM academy_settings WHERE setting_key='teacher_password' AND setting_value=?)
 AND (NOT EXISTS (SELECT 1 FROM academy_settings WHERE setting_key='managed_teacher_login' AND setting_value='1') OR EXISTS (SELECT 1 FROM managed_teachers WHERE name_key=? AND active=1))`).bind(await sha(t),name,now+28800,storedPassword,norm(name)).run();
 return r.meta.changes===1?t:null;
}
async function identity(req:Request):Promise<Actor>{
 const signedIn=!!req.headers.get('oai-authenticated-user-id'),mail=signedIn?email(req.headers.get('oai-authenticated-user-email')):'',configured=email((env as unknown as Bindings).ACADEMY_ADMIN_EMAIL);
 if(mail&&configured&&mail===configured&&!await activationPending())return {email:mail,role:'admin',signedIn,name:'Academy administrator'};
 const t=token(req);
 if(/^[0-9a-f]{64}$/.test(t)){
  const s=await db().prepare('SELECT role,actor,student_key FROM portal_sessions WHERE token_hash=? AND expires_at>?').bind(await sha(t),seconds()).first<{role:string;actor:string;student_key:string|null}>();
  if(s?.role==='admin'&&configured&&email(s.actor)===configured&&!await activationPending())return {email:configured,role:'admin',signedIn:true,name:'Academy administrator'};
  if(s?.role==='teacher'&&(!await teacherListEnabled()||await activeTeacher(s.actor)))return {email:'',role:'teacher',signedIn:true,name:s.actor};
  if(s?.role==='student'&&s.student_key){const a=await db().prepare(s.student_key.startsWith('roster:')?'SELECT approved FROM academy_students WHERE id=? AND archived=0':'SELECT approved FROM student_access WHERE student_key=?').bind(s.student_key.startsWith('roster:')?s.student_key.slice(7):legacyParts(s.student_key).key).first<{approved:number}>();if(a?.approved){if(!s.student_key.startsWith('roster:')){const {key,grade}=legacyParts(s.student_key);const [name,roll]=JSON.parse(key);const removed=await db().prepare('SELECT id FROM academy_students WHERE name_key=? AND roll_key=? AND archived=1 AND (? IS NULL OR class_name=?)').bind(name,roll,grade||null,grade||null).first();if(removed)return {email:mail,role:'parent',signedIn}}return {email:'',role:'student',signedIn:true,name:s.actor,studentKey:s.student_key}}}
 }
 return {email:mail,role:'parent',signedIn};
}
async function rate(req:Request,kind:string,limit:number,studentTarget?:string){
 const now=seconds(),window=900,epoch=Math.floor(now/window),expiry=(epoch+1)*window;
 const ip=req.headers.get('cf-connecting-ip')||'unknown';
 const bucket=await sha(kind+':'+ip+':'+epoch),global=await sha(kind+':global:'+epoch);
 const SQL='INSERT INTO login_attempts(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts';
 const a=await db().prepare(SQL).bind(bucket,expiry).first<{attempts:number}>();
 const b=await db().prepare(SQL).bind(global,expiry).first<{attempts:number}>();
 if(Math.random()<0.05)await db().prepare('DELETE FROM login_attempts WHERE expires_at<?').bind(now).run();
 if((a?.attempts||0)>limit||(b?.attempts||0)>(kind==='student'?500:150))return false;
 if(studentTarget){const target=await sha('student-target:'+studentTarget+':'+epoch);const attempt=await db().prepare(SQL).bind(target,expiry).first<{attempts:number}>();if((attempt?.attempts||0)>8)return false;}
 return true;
}
function parse(r:any,includeCode=false){const {access_code,...rest}=r;return {...rest,marks:JSON.parse(r.marks||'[]'),published:!!r.published,student_approved:!!r.student_approved,...(includeCode?{access_code}:{})}}
async function rosterResults(id:string){
 const student=await db().prepare('SELECT id,name,roll,class_name,approved FROM academy_students WHERE id=? AND archived=0').bind(id).first<any>();
 if(!student?.approved)return [];
 const marks=(await db().prepare('SELECT test_name,subject,obtained,total,updated_at FROM academy_marks WHERE student_id=? AND published=1 ORDER BY test_name,subject').bind(id).all()).results as any[];
 const groups=new Map<string,any>();
 for(const m of marks){if(!groups.has(m.test_name))groups.set(m.test_name,{id:id+':'+m.test_name,name:student.name,roll:student.roll,class_name:student.class_name,exam:m.test_name,marks:[],remarks:'',published:true,updated_at:m.updated_at});groups.get(m.test_name).marks.push({subject:m.subject,obtained:m.obtained,total:m.total})}
 return [...groups.values()].sort((a,b)=>a.exam.localeCompare(b.exam,undefined,{numeric:true}));
}
async function approvedResults(sessionKey:string){
 if(sessionKey.startsWith('roster:'))return rosterResults(sessionKey.slice(7));
 const {key,grade}=legacyParts(sessionKey);
 const access=await db().prepare('SELECT student_name,roll,approved FROM student_access WHERE student_key=?').bind(key).first<{student_name:string;roll:string;approved:number}>();
 if(!access?.approved)return [];
 const rows=(await db().prepare('SELECT * FROM results WHERE lower(trim(name))=lower(trim(?)) AND lower(trim(roll))=lower(trim(?)) AND published=1 ORDER BY updated_at DESC LIMIT 100').bind(access.student_name,access.roll).all()).results;
 return rows.filter((r:any)=>studentKey(r.name,r.roll)===key&&(!grade||gradeOf(r.class_name)===grade)).map(r=>parse(r));
}
export async function GET(req:Request){
 try{
 const op=new URL(req.url).searchParams.get('op')||'home',actor=await identity(req);
 if(op==='home'){const {results}=await db().prepare('SELECT * FROM notices ORDER BY created_at DESC LIMIT 50').all();return reply({notices:results,identity:{...actor,studentKey:undefined}})}
 if(op==='studentResults'){if(actor.role!=='student'||!actor.studentKey)return reply({error:'Please sign in as a student.'},403);return reply({results:await approvedResults(actor.studentKey)})}
 if(!['admin','teacher'].includes(actor.role))return reply({error:'Teacher access required.'},403);
 if(op==='classRegister'){
  const className=gradeOf(new URL(req.url).searchParams.get('class'));
  if(!className)return reply({error:'Select a valid class.'},400);
  const students=(await db().prepare('SELECT id,class_name,name,roll,approved,updated_by,updated_at FROM academy_students WHERE class_name=? AND archived=0 ORDER BY roll_key,name_key').bind(className).all()).results;
  const marks=(await db().prepare('SELECT m.* FROM academy_marks m JOIN academy_students s ON s.id=m.student_id WHERE s.class_name=? AND s.archived=0 ORDER BY m.test_name,m.subject').bind(className).all()).results;
  const archived=actor.role==='admin'?(await db().prepare('SELECT id,class_name,name,roll,approved,updated_by,updated_at FROM academy_students WHERE class_name=? AND archived=1 ORDER BY roll_key,name_key').bind(className).all()).results:[];
  return reply({students,marks,archived});
 }
 if(op==='teacherDirectory'){
  if(actor.role!=='admin')return reply({error:'Administrator access required.'},403);
  const teachers=(await db().prepare('SELECT name_key,name,active,updated_at FROM managed_teachers ORDER BY active DESC,name_key').all()).results;
  return reply({teachers,enabled:await teacherListEnabled()});
 }
 if(op==='dashboard'){
  const {results}=await db().prepare('SELECT * FROM results ORDER BY updated_at DESC').all();
  const access=(await db().prepare('SELECT student_key,access_code,approved FROM student_access').all()).results as any[];
  const map=new Map(access.map(x=>[x.student_key,x]));
  const notices=(await db().prepare('SELECT * FROM notices ORDER BY created_at DESC').all()).results;
  return reply({results:results.map((r:any)=>{const a=map.get(studentKey(r.name,r.roll));return parse({...r,access_code:a?.access_code||r.access_code,student_approved:a?.approved||0},true)}),notices,identity:actor,passwordConfigured:actor.role==='admin'?!!(await getSetting('teacher_password')):undefined,adminPasswordConfigured:actor.role==='admin'?!!(await getSetting('admin_password')):undefined})
 }
 return reply({error:'Not found'},404);
 }catch(e){console.error(e);return reply({error:'The portal is temporarily unavailable.'},503)}
}
export async function POST(req:Request){
 try{
 const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)return reply({error:'Invalid origin.'},403);
 if(!(req.headers.get('content-type')||'').includes('application/json'))return reply({error:'Invalid request.'},415);
 const b=await req.json() as any,op=b.op;
 if(op==='activateAdmin'){
  if(!await rate(req,'adminActivation',5))return reply({error:'Too many activation attempts. Try again after 15 minutes.'},429);
  const account=email(b.email),configured=email((env as unknown as Bindings).ACADEMY_ADMIN_EMAIL);
  const configuredHash=activationHash(),expires=Number((env as unknown as Bindings).ACADEMY_ADMIN_SETUP_EXPIRES||0);
  const raw=typeof b.code==='string'&&b.code.length<=100?b.code:'',code=raw.replace(/[\s-]/g,'').toUpperCase();
  const password=typeof b.password==='string'?b.password:'';
  if(!configuredHash||!configured||account!==configured||!Number.isFinite(expires)||expires<=seconds()||!/^([A-F0-9]{32})$/.test(code)||!equal(await sha(code),configuredHash))return reply({error:'Invalid or expired activation code. Check the registered email and code.'},401);
  const usedKey=activationUsedKey(configuredHash);
  if(await getSetting(usedKey))return reply({error:'This activation code has already been used. Sign in with your academy password.'},409);
  if(password.length<14||password.length>128||!/[a-z]/i.test(password)||!/[0-9]/.test(password))return reply({error:'Choose 14–128 characters, including letters and numbers.'},400);
  const teacher=await getSetting('teacher_password');
  if(teacher){const [salt,hash]=teacher.split(':');if(salt&&hash&&equal(await passwordHash(password,salt),hash))return reply({error:'Administrator and shared teacher passwords must be different.'},400)}
  const salt=random(24),hash=await passwordHash(password,salt);
  try{
   // All statements are atomic; the unique marker makes this code single-use even during simultaneous submissions.
   await db().batch([db().prepare('INSERT INTO academy_settings(setting_key,setting_value) VALUES(?,?)').bind(usedKey,new Date().toISOString()),db().prepare('INSERT INTO academy_settings(setting_key,setting_value) VALUES(?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value').bind('admin_password',salt+':'+hash),db().prepare("DELETE FROM portal_sessions WHERE role='admin'")]);
  }catch(e){if(await getSetting(usedKey))return reply({error:'This activation code has already been used. Sign in with your academy password.'},409);throw e}
  const session=await issueSession('admin',configured);
  return reply({ok:true,identity:{email:configured,role:'admin',signedIn:true,name:'Academy administrator'}},200,session);
 }
 if(op==='adminLogin'){
  if(!await rate(req,'admin',5))return reply({error:'Too many login attempts. Try again after 15 minutes.'},429);
  const account=email(b.email),configured=email((env as unknown as Bindings).ACADEMY_ADMIN_EMAIL),password=typeof b.password==='string'&&b.password.length<=128?b.password:'';
  if(account===configured&&configured&&await activationPending())return reply({error:'Activate your administrator account with your one-time setup code before logging in.'},403);
  const stored=await getSetting('admin_password'),parts=stored.split(':');
  if(!stored||!configured||!account||!password||account!==configured||!parts[0]||!parts[1]||!equal(await passwordHash(password,parts[0]),parts[1]))return reply({error:'Invalid administrator email or academy password. Contact the academy owner for activation.'},401);
  const session=await issueSession('admin',configured);return reply({ok:true,identity:{email:configured,role:'admin',signedIn:true,name:'Academy administrator'}},200,session);
 }
 if(op==='teacherLogin'){
  if(!await rate(req,'teacher',10))return reply({error:'Too many login attempts. Try again after 15 minutes.'},429);
  const name=str(b.name,100),password=typeof b.password==='string'&&b.password.length<=256?b.password:'';
  const stored=await getSetting('teacher_password');
  if(!stored)return reply({error:'The academy administrator has not activated teacher login yet.'},403);
  const [salt,hash]=stored.split(':');
  if(!name||!password||!salt||!hash||!equal(await passwordHash(password,salt),hash))return reply({error:'Invalid teacher name or password.'},401);
  const enabled=await teacherListEnabled(),registered=enabled?await activeTeacher(name):null;
  if(enabled&&!registered)return reply({error:'Invalid teacher name or password. Ask the administrator to register your login name.'},401);
  const displayName=registered?.name||name,session=await issueTeacherSession(displayName,stored);
  if(!session)return reply({error:'Teacher access has changed. Please sign in again with the current credentials.'},401);
  return reply({ok:true,identity:{email:'',role:'teacher',signedIn:true,name:displayName}},200,session);
 }
 if(op==='studentLogin'){
  const key=studentKey(b.name,b.roll),className=gradeOf(b.class_name),nameKey=norm(b.name),rollKey=norm(b.roll);
  const denied=()=>reply({error:'Access not found. Check your class, name and roll number, or ask your teacher to approve access.'},401);
  if(!await rate(req,'student',12,JSON.stringify([className||'',nameKey])))return reply({error:'Too many login attempts. Try again after 15 minutes.'},429);
  if(!className||!nameKey||!rollKey)return denied();
  const student=await db().prepare('SELECT id,name,name_key,approved,archived FROM academy_students WHERE class_name=? AND roll_key=?').bind(className,rollKey).first<any>();
  if(student){
   if(student.archived||!student.approved||student.name_key!==nameKey)return denied();
   const session=await issueSession('student',student.name,'roster:'+student.id);
   return reply({ok:true,identity:{email:'',role:'student',signedIn:true,name:student.name},results:await rosterResults(student.id)},200,session);
  }
  const access=await db().prepare('SELECT student_name,roll,approved FROM student_access WHERE student_key=?').bind(key).first<any>();
  if(!access?.approved)return denied();
  const sessionKey=legacySessionKey(key,className),results=await approvedResults(sessionKey);
  // Older assessment records still require a matching class. A legacy record may
  // be unpublished, so verify the class using the stored assessments as well.
  if(!results.length){
   const matches=(await db().prepare('SELECT name,roll,class_name FROM results WHERE lower(trim(name))=lower(trim(?)) AND lower(trim(roll))=lower(trim(?))').bind(access.student_name,access.roll).all()).results;
   if(!matches.some((r:any)=>studentKey(r.name,r.roll)===key&&gradeOf(r.class_name)===className))return denied();
  }
  const session=await issueSession('student',access.student_name,sessionKey);
  return reply({ok:true,identity:{email:'',role:'student',signedIn:true,name:access.student_name},results},200,session);
 }
 if(op==='logout'){const t=token(req);if(t)await db().prepare('DELETE FROM portal_sessions WHERE token_hash=?').bind(await sha(t)).run();return reply({ok:true},200,'')}
 const actor=await identity(req);
 if(op==='setAdminPassword'){
  if(actor.role!=='admin')return reply({error:'Administrator access required.'},403);
  const password=typeof b.password==='string'?b.password:'';
  if(password.length<14||password.length>128||!/[a-z]/i.test(password)||!/[0-9]/.test(password))return reply({error:'Use 14–128 characters including letters and numbers.'},400);
  const current=await getSetting('teacher_password');
  if(current){const [salt,hash]=current.split(':');if(salt&&hash&&equal(await passwordHash(password,salt),hash))return reply({error:'Administrator and shared teacher passwords must be different.'},400)}
  const salt=random(24),hash=await passwordHash(password,salt),configured=email((env as unknown as Bindings).ACADEMY_ADMIN_EMAIL);
  if(!configured)return reply({error:'Administrator email has not been configured.'},503);
  await db().batch([db().prepare('INSERT INTO academy_settings VALUES (?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value').bind('admin_password',salt+':'+hash),db().prepare("DELETE FROM portal_sessions WHERE role='admin'")]);
  const session=await issueSession('admin',configured);return reply({ok:true},200,session);
 }
 if(op==='addManagedTeacher'||op==='restoreManagedTeacher'){
  if(actor.role!=='admin')return reply({error:'Administrator access required.'},403);
  const name=str(b.name,100),key=norm(name),now=new Date().toISOString();
  if(!key)return reply({error:'Enter a teacher login name.'},400);
  if(op==='addManagedTeacher'){
   const r=await db().prepare('INSERT INTO managed_teachers(name_key,name,active,updated_at) VALUES(?,?,1,?) ON CONFLICT(name_key) DO NOTHING').bind(key,name,now).run();
   if(!r.meta.changes)return reply({error:'That login name already exists. Restore it from the removed list if needed.'},409);
  }else{
   const r=await db().prepare('UPDATE managed_teachers SET active=1,updated_at=? WHERE name_key=? AND active=0').bind(now,key).run();
   if(!r.meta.changes)return reply({error:'Removed teacher not found.'},404);
  }
  return reply({ok:true});
 }
 if(op==='enableManagedTeachers'||op==='removeManagedTeacher'){
  if(actor.role!=='admin')return reply({error:'Administrator access required.'},403);
  const enabling=op==='enableManagedTeachers',name=norm(b.name),password=typeof b.password==='string'?b.password:'';
  const enabled=await teacherListEnabled();
  if(enabling&&enabled)return reply({error:'Registered teacher access is already enabled.'},409);
  if(!enabling&&(!enabled||!await activeTeacher(name)))return reply({error:'Enable registered teacher access first or refresh the teacher list.'},409);
  if(enabling&&!await db().prepare('SELECT name_key FROM managed_teachers WHERE active=1 LIMIT 1').first())return reply({error:'Register at least one current teacher before enabling this list.'},400);
  if(password.length<12||password.length>128||!/[a-z]/i.test(password)||!/[0-9]/.test(password))return reply({error:'Use a new password of 12–128 characters including letters and numbers.'},400);
  const previous=await getSetting('teacher_password'),administrator=await getSetting('admin_password');
  for(const [stored,error] of [[previous,'Choose a new shared password different from the old one.'],[administrator,'Shared teacher password must differ from administrator password.']]){
   if(stored){const [salt,hash]=stored.split(':');if(salt&&hash&&equal(await passwordHash(password,salt),hash))return reply({error},400)}
  }
  const salt=random(24),hash=await passwordHash(password,salt);
  const change=enabling?db().prepare("INSERT INTO academy_settings VALUES ('managed_teacher_login','1') ON CONFLICT(setting_key) DO UPDATE SET setting_value='1'"):db().prepare('UPDATE managed_teachers SET active=0,updated_at=? WHERE name_key=?').bind(new Date().toISOString(),name);
  await db().batch([change,db().prepare('INSERT INTO academy_settings VALUES (?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value').bind('teacher_password',salt+':'+hash),db().prepare("DELETE FROM portal_sessions WHERE role='teacher'")]);
  return reply({ok:true});
 }
 if(op==='setTeacherPassword'){
  if(actor.role!=='admin')return reply({error:'Administrator access required.'},403);
  const password=typeof b.password==='string'?b.password:'';
  if(password.length<12||password.length>128||!/[a-z]/i.test(password)||!/[0-9]/.test(password))return reply({error:'Use 12–128 characters including letters and numbers.'},400);
  const administrator=await getSetting('admin_password');if(administrator){const [salt,hash]=administrator.split(':');if(salt&&hash&&equal(await passwordHash(password,salt),hash))return reply({error:'Shared teacher password must differ from administrator password.'},400)}
  const salt=random(24),hash=await passwordHash(password,salt);
  await db().batch([db().prepare('INSERT INTO academy_settings VALUES (?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value').bind('teacher_password',salt+':'+hash),db().prepare("DELETE FROM portal_sessions WHERE role='teacher'")]);return reply({ok:true});
 }
 if(!['admin','teacher'].includes(actor.role))return reply({error:'Teacher access required.'},403);
 if(op==='archiveRosterStudent'||op==='restoreRosterStudent'){
  const archive=op==='archiveRosterStudent',id=str(b.id,80),className=gradeOf(b.class_name);
  if(!archive&&actor.role!=='admin')return reply({error:'Administrator access required to restore students.'},403);
  if(!id||!className)return reply({error:'Select a student.'},400);
  const student=await db().prepare('SELECT name,roll,archived FROM academy_students WHERE id=? AND class_name=?').bind(id,className).first<{name:string;roll:string;archived:number}>();
  if(!student||student.archived===(archive?1:0))return reply({error:'Student not found or already updated. Refresh the class register.'},409);
  const key=studentKey(student.name,student.roll);
  await db().batch([db().prepare('UPDATE academy_students SET archived=?,approved=0,updated_by=?,updated_at=? WHERE id=? AND class_name=? AND archived=?').bind(archive?1:0,actor.name||'Academy staff',new Date().toISOString(),id,className,archive?0:1),db().prepare('DELETE FROM portal_sessions WHERE student_key IN (?,?,?)').bind('roster:'+id,key,legacySessionKey(key,className))]);
  return reply({ok:true});
 }
 if(op==='bulkAddRosterStudents'){
  const className=gradeOf(b.class_name),now=new Date().toISOString();
  if(!className||!Array.isArray(b.students)||b.students.length<1||b.students.length>50)return reply({error:'Choose a class and enter 1–50 students.'},400);
  const students=b.students.map((r:any)=>({name:typeof r?.name==='string'?r.name.trim():'',roll:typeof r?.roll==='string'?r.roll.trim():''}));
  if(students.some((r:any)=>!r.name||!r.roll||r.name.length>180||r.roll.length>60))return reply({error:'Every row needs a student name and valid roll number.'},400);
  const seen=new Set<string>();
  for(const r of students){const k=norm(r.roll);if(seen.has(k))return reply({error:'Duplicate roll number in your list: '+r.roll+'. No students were added.'},409);seen.add(k);}
  const existing=(await db().prepare('SELECT roll_key FROM academy_students WHERE class_name=?').bind(className).all()).results as {roll_key:string}[];
  const occupied=new Set(existing.map(r=>r.roll_key));
  const conflict=students.find((r:any)=>occupied.has(norm(r.roll)));
  if(conflict)return reply({error:'Roll number '+conflict.roll+' is already registered in this class. No students were added.'},409);
  const rows=students.map((r:any)=>({...r,id:crypto.randomUUID()}));
  try{
   await db().batch(rows.map((r:any)=>db().prepare('INSERT INTO academy_students(id,class_name,name,roll,name_key,roll_key,access_code,approved,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(r.id,className,r.name,r.roll,norm(r.name),norm(r.roll),random(10).toUpperCase(),b.approved===true?1:0,actor.name||'Academy staff',now)));
  }catch(e){console.error(e);return reply({error:'The list could not be saved. Check for existing roll numbers and try again. No partial list was added.'},409)}
  return reply({ok:true,count:rows.length});
 }
 if(op==='addRosterStudent'||op==='editRosterStudent'){
  const className=gradeOf(b.class_name),name=str(b.name,180),roll=str(b.roll,60),id=str(b.id,80),now=new Date().toISOString();
  if(!className||!name||!roll)return reply({error:'Class, student name and roll number are required.'},400);
  if(op==='editRosterStudent'){
   const existing=await db().prepare('SELECT * FROM academy_students WHERE id=? AND class_name=? AND archived=0').bind(id,className).first<any>();
   if(!existing)return reply({error:'Student not found.'},404);
  }
  const duplicate=await db().prepare('SELECT id FROM academy_students WHERE class_name=? AND roll_key=?').bind(className,norm(roll)).first<{id:string}>();
  if(duplicate&&(op==='addRosterStudent'||duplicate.id!==id))return reply({error:'This roll number is already registered in this class.'},409);
  const actorName=actor.name||'Academy staff';
  if(op==='addRosterStudent'){
   const newId=crypto.randomUUID(),code=random(10).toUpperCase();
   await db().prepare('INSERT INTO academy_students(id,class_name,name,roll,name_key,roll_key,access_code,approved,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(class_name,roll_key) DO NOTHING').bind(newId,className,name,roll,norm(name),norm(roll),code,b.approved===true?1:0,actorName,now).run();
   const saved=await db().prepare('SELECT id FROM academy_students WHERE id=? AND archived=0').bind(newId).first();
   if(!saved)return reply({error:'This roll number is already registered in this class.'},409);
   return reply({ok:true,id:newId});
  }
  await db().batch([db().prepare('UPDATE academy_students SET name=?,roll=?,name_key=?,roll_key=?,approved=?,updated_by=?,updated_at=? WHERE id=? AND class_name=? AND archived=0').bind(name,roll,norm(name),norm(roll),b.approved===true?1:0,actorName,now,id,className),db().prepare('DELETE FROM portal_sessions WHERE student_key=?').bind('roster:'+id)]);
  return reply({ok:true,id});
 }
 if(op==='saveRosterMarks'){
  const id=str(b.id,80),test=str(b.test,100),subject=str(b.subject,80),total=typeof b.total==='number'?b.total:NaN,obtained=typeof b.obtained==='number'?b.obtained:NaN;
  if(!id||!test||!(SUBJECTS as readonly string[]).includes(subject)||!Number.isFinite(total)||!Number.isFinite(obtained)||total<=0||total>10000||obtained<0||obtained>total)return reply({error:'Enter a valid test, subject, obtained marks and maximum marks.'},400);
  const student=await db().prepare('SELECT id FROM academy_students WHERE id=? AND archived=0').bind(id).first();
  if(!student)return reply({error:'Student not found.'},404);
  await db().prepare('INSERT INTO academy_marks(student_id,test_name,subject,obtained,total,published,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(student_id,test_name,subject) DO UPDATE SET obtained=excluded.obtained,total=excluded.total,published=excluded.published,updated_by=excluded.updated_by,updated_at=excluded.updated_at').bind(id,test,subject,obtained,total,b.published===true?1:0,actor.name||'Academy staff',new Date().toISOString()).run();
  return reply({ok:true});
 }
 if(op==='save'){
  const r=b.result||{},name=str(r.name),class_name=str(r.class_name,60),roll=str(r.roll,60),exam=str(r.exam,100),remarks=str(r.remarks,800);
  if(!name||!class_name||!roll||!exam||!Array.isArray(r.marks)||!r.marks.length||r.marks.length>25)return reply({error:'Complete all student details and add at least one subject.'},400);
  const marks=r.marks.map((m:any)=>({subject:str(m.subject,80),obtained:Number(m.obtained),total:Number(m.total)}));
  if(marks.some((m:any)=>!m.subject||!Number.isFinite(m.obtained)||!Number.isFinite(m.total)||m.total<=0||m.obtained<0||m.obtained>m.total||m.total>10000))return reply({error:'Each subject needs valid marks between 0 and its maximum.'},400);
  const id=str(r.id,80)||crypto.randomUUID(),key=studentKey(name,roll),existing=await db().prepare('SELECT name,roll FROM results WHERE id=?').bind(id).first<any>();
  const access=await db().prepare('SELECT access_code,approved FROM student_access WHERE student_key=?').bind(key).first<any>();
  const code=access?.access_code||random(10).toUpperCase(),now=new Date().toISOString();
  const stmts=[db().prepare('INSERT INTO student_access(student_key,student_name,roll,access_code,approved,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(student_key) DO UPDATE SET student_name=excluded.student_name,roll=excluded.roll,approved=excluded.approved,updated_at=excluded.updated_at').bind(key,name,roll,code,r.student_approved?1:0,now),db().prepare('INSERT INTO results (id,name,class_name,roll,exam,access_code,marks,remarks,published,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,class_name=excluded.class_name,roll=excluded.roll,exam=excluded.exam,access_code=excluded.access_code,marks=excluded.marks,remarks=excluded.remarks,published=excluded.published,updated_at=excluded.updated_at').bind(id,name,class_name,roll,exam,code,JSON.stringify(marks),remarks,r.published?1:0,now)];
  if(!r.student_approved)stmts.push(db().prepare('DELETE FROM portal_sessions WHERE student_key=?').bind(key));
  if(existing&&studentKey(existing.name,existing.roll)!==key)stmts.push(db().prepare("DELETE FROM student_access WHERE student_key=? AND NOT EXISTS (SELECT 1 FROM results WHERE lower(trim(name))=lower(trim(?)) AND lower(trim(roll))=lower(trim(?)))").bind(studentKey(existing.name,existing.roll),existing.name,existing.roll));
  await db().batch(stmts);return reply({ok:true,access_code:code});
 }
 if(op==='delete'){await db().prepare('DELETE FROM results WHERE id=?').bind(str(b.id,80)).run();return reply({ok:true})}
 if(op==='setStudentPermission'){
  const key=studentKey(b.name,b.roll),a=await db().prepare('SELECT access_code FROM student_access WHERE student_key=?').bind(key).first<any>();
  const valid=await db().prepare('SELECT id FROM results WHERE lower(trim(name))=lower(trim(?)) AND lower(trim(roll))=lower(trim(?)) LIMIT 1').bind(str(b.name),str(b.roll)).first();
  if(!valid)return reply({error:'Student record not found.'},404);
  const code=a?.access_code||random(10).toUpperCase();
  await db().batch([db().prepare('INSERT INTO student_access VALUES(?,?,?,?,?,?) ON CONFLICT(student_key) DO UPDATE SET approved=excluded.approved,updated_at=excluded.updated_at').bind(key,str(b.name),str(b.roll),code,b.approved?1:0,new Date().toISOString()),db().prepare('DELETE FROM portal_sessions WHERE student_key=? OR student_key IN (?,?,?,?)').bind(key,...(['Class 9','Class 10','First Year','Second Year'] as Grade[]).map(g=>legacySessionKey(key,g)))]);return reply({ok:true,access_code:code})
 }
 if(actor.role!=='admin')return reply({error:'Academy administrator access required.'},403);
 if(op==='noticeAdd'){
  const title=str(b.title),body=str(b.body,1200),category=str(b.category,50)||'Announcement';if(!title||!body)return reply({error:'Add a title and message.'},400);
  await db().prepare('INSERT INTO notices VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),title,body,category,new Date().toISOString()).run();return reply({ok:true})
 }
 if(op==='noticeRemove'){await db().prepare('DELETE FROM notices WHERE id=?').bind(str(b.id,80)).run();return reply({ok:true})}
 return reply({error:'Not found'},404);
 }catch(e){console.error(e);return reply({error:'The request could not be completed.'},503)}
}
