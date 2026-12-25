import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionGate, normalizeAccount, normalizeCourse, normalizeSchedule, normalizeCompletion, validateAdminCourse, parseImport } from '../client/src/reliability.js';
import { visibleCoursePage, buildCourseQuery, hasAdvancedFilters, validateCoursePage, validateMeta } from '../client/src/catalog.js';

test('rapid double click and concurrent writes acquire only one account lease',()=>{
  let token='a';
  const gate=createSessionGate(()=>token), session=gate.activate(token);
  const first=gate.acquire(session);
  assert.ok(first.valid());
  assert.equal(gate.acquire(session),null);
  first.release();
  assert.ok(gate.acquire(session));
});
test('logout, different account, and same-account re-login invalidate old callbacks and responses',()=>{
  let token='a';
  const gate=createSessionGate(()=>token), old=gate.activate(token), write=gate.acquire(old);
  token='';gate.activate('');
  assert.equal(write.valid(),false);
  token='b';const next=gate.activate(token), nextWrite=gate.acquire(next);
  assert.equal(gate.acquire(old),null);
  write.release();assert.ok(nextWrite.valid());
  token='b';gate.activate(token);
  assert.equal(nextWrite.valid(),false);
});
test('cross-tab credential change prevents stale action even before React rerenders',()=>{
  let token='a';const gate=createSessionGate(()=>token), session=gate.activate(token);
  const write=gate.acquire(session);token='b';
  assert.equal(write.valid(),false);assert.equal(gate.acquire(session),null);
});
test('signed-in basic query can display public snapshot only while live request pending; no private cached rows',()=>{
  const preview={items:[{id:'preview:abc',previewOnly:true}],total:1};
  const cached={items:[{id:7}],total:1};
  const args={key:'account:2',authenticated:true,cached,preview,allowPublicPreview:true};
  assert.equal(visibleCoursePage(args).source,'snapshot');
  assert.equal(visibleCoursePage({...args,request:{key:'account:1',status:'ready',data:cached}}).data,preview);
  assert.equal(visibleCoursePage({...args,allowPublicPreview:false}).source,'none');
  assert.equal(visibleCoursePage({...args,request:{key:'account:2',status:'ready',data:cached}}).source,'live');
});
test('basic login query does not trigger advanced verification; real advanced filters still require live data',()=>{
  const basic={semester:'1151',department:'ALL',category:'ALL',grade:'',tag:'ALL',program:'ALL',periods:[],weekday:'',matchMode:'strict',hideConflicts:false};
  assert.equal(hasAdvancedFilters(basic),false);
  assert.equal(new URLSearchParams(buildCourseQuery(basic,true)).has('matchMode'),false);
  const advanced={...basic,periods:[1],matchMode:'flexible'};
  assert.equal(hasAdvancedFilters(advanced),true);
  assert.equal(new URLSearchParams(buildCourseQuery(advanced,true)).get('matchMode'),'flexible');
  assert.equal(hasAdvancedFilters({...basic,hideConflicts:true}),true);
});
test('legacy null, numeric strings, missing nested details cannot crash course rendering or credit calculations',()=>{
  const row=normalizeCourse({id:'1',code:'ABC',semester:1151,periods:null,category:null,credits:'3',programs:[null,{code:'x',name:null}],teacher:{name:null}});
  assert.equal(row.id,1);assert.equal(row.semester,'1151');assert.equal(row.periods,'');assert.equal(row.category,'');assert.equal(row.credits,3);
  assert.deepEqual(row.programs,[{code:'x',name:'',name_en:''}]);assert.equal(row.teacher.name,'');
  assert.throws(()=>normalizeSchedule({items:null}),/Invalid course response/);
  assert.throws(()=>validateCoursePage({items:[null],total:1,page:1,totalPages:1}),/Invalid course response/);
  assert.throws(()=>validateMeta({semesters:[null],departments:[],categories:[],programs:[]}),/Invalid course response/);
});
test('malformed account rejected; missing optional fields and legacy completion notes normalized',()=>{
  assert.throws(()=>normalizeAccount({role:'admin'}),/Invalid account/);
  const a=normalizeAccount({username:'teacher',role:'staff',name:null,completed_courses:['A','A',null],completed_course_details:[null,{code:'A',credits:'2'}]});
  assert.equal(a.name,'teacher');assert.equal(a.role,'staff');assert.deepEqual(a.completed_courses,['A']);assert.equal(a.completed_course_details[0].credits,2);
  assert.deepEqual(normalizeCompletion(null),{codes:[],details:[]});
});
test('admin mistyped JSON/import rows/periods rejected before any write',()=>{
  const row={code:'A',name_zh:'課程',teacher_name:'老師',semester:'1151',credits:3,weekday:1,periods:'1,2'};
  assert.equal(validateAdminCourse(row),row);
  assert.throws(()=>parseImport('null'),/nonempty/);
  assert.throws(()=>parseImport(JSON.stringify([row,null])),/row 2/);
  assert.throws(()=>parseImport(JSON.stringify([{...row,credits:-1}])),/Invalid credits/);
  assert.throws(()=>parseImport(JSON.stringify([{...row,periods:'1,1'}])),/duplicate/);
  assert.throws(()=>validateAdminCourse({...row,semester:'1153'}),/Invalid semester/);
  assert.deepEqual(parseImport(JSON.stringify({courses:[row]})),[row]);
});
