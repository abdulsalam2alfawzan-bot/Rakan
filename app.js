
(() => {
"use strict";
const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const views = {
  home: $("#homeView"), original: $("#quizView"), practice: $("#quizView"),
  lessons: $("#lessonsView"), results: $("#resultsView"), report: $("#reportView")
};
const engines = {
  original: new QuizEngine("original", window.ORIGINAL_QUESTIONS || []),
  practice: new QuizEngine("practice", window.PRACTICE_QUESTIONS || [])
};
let currentKind = "original";
let currentEngine = engines.original;
let currentResult = AppStorage.get("lastResult", null);
let revealed = {};
let timerHandle = null;
let restoredKinds = new Set();

const els = {
  quizTitle:$("#quizTitle"), quizEyebrow:$("#quizEyebrow"), quizDescription:$("#quizDescription"),
  topicFilter:$("#topicFilter"), questionCounter:$("#questionCounter"), answeredCounter:$("#answeredCounter"),
  timer:$("#timer"), progressBar:$("#progressBar"), questionMap:$("#questionMap"),
  sourceBadge:$("#sourceBadge"), pageBadge:$("#pageBadge"), topicBadge:$("#topicBadge"), levelBadge:$("#levelBadge"),
  questionText:$("#questionText"), sourceNote:$("#sourceNote"), optionsList:$("#optionsList"),
  reviewToggle:$("#reviewToggle"), revealAnswer:$("#revealAnswer"), feedbackPanel:$("#feedbackPanel"),
  answerStatus:$("#answerStatus"), completedSentence:$("#completedSentence"), translation:$("#translation"),
  grammarName:$("#grammarName"), explanation:$("#explanation"), correctReason:$("#correctReason"),
  clue:$("#clue"), commonTrap:$("#commonTrap"), wrongReasons:$("#wrongReasons"),
  examplesList:$("#examplesList"), objective:$("#objective"), miniText:$("#miniText"),
  miniOptions:$("#miniOptions"), miniFeedback:$("#miniFeedback"), prev:$("#prevQuestion"), next:$("#nextQuestion"),
  submit:$("#submitQuiz"), save:$("#saveProgress"), openLesson:$("#openRelatedLesson")
};

function toast(message){
  const t=$("#toast"); t.textContent=message; t.classList.add("show");
  clearTimeout(t._timer); t._timer=setTimeout(()=>t.classList.remove("show"),2200);
}
function fmtTime(seconds){
  const m=Math.floor(seconds/60), s=seconds%60;
  return `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
}
function escapeHtml(value){
  return String(value??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
}
function activeView(name){
  $$(".view").forEach(v=>v.classList.remove("active"));
  const el=views[name] || views.home; el.classList.add("active");
  $$(".top-nav button").forEach(b=>b.classList.toggle("active",b.dataset.view===name || ((name==="original"||name==="practice")&&b.dataset.view===name)));
  window.scrollTo({top:0,behavior:"smooth"});
}
function navigate(name, options={}){
  if(name==="original"||name==="practice"){
    initQuiz(name, options);
    activeView(name);
  }else if(name==="lessons"){
    renderLessons();
    activeView(name);
    if(options.lessonId) setTimeout(()=>openLesson(options.lessonId),50);
  }else if(name==="results"){
    renderResults(); activeView(name);
  }else if(name==="report"){
    renderReport(); activeView(name);
  }else activeView("home");
  if(!options.noHash) history.replaceState(null,"",`#${name}`);
}
$$("[data-view]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.view)));
$(".brand").addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" ") navigate("home");});

function initQuiz(kind, options={}){
  currentKind=kind; currentEngine=engines[kind];
  if(!restoredKinds.has(kind) && !options.forceNew){
    const saved=AppStorage.loadProgress(kind);
    if(saved && !saved.submitted){
      currentEngine.restore(saved); toast("تمت استعادة تقدمك السابق.");
    }
    restoredKinds.add(kind);
  }
  if(options.forceNew){
    currentEngine.reset({keepMode:true,customQuestions:options.customQuestions||null});
  }else if(options.customQuestions){
    currentEngine.reset({keepMode:true,customQuestions:options.customQuestions});
  }
  if(options.mode) currentEngine.mode=options.mode;
  if(options.filter){
    currentEngine.setFilter(options.filter);
  }
  document.querySelector(`input[name="quizMode"][value="${currentEngine.mode}"]`).checked=true;
  if(kind==="original"){
    els.quizEyebrow.textContent="المصدر الأساسي: ملف PDF المرفق";
    els.quizTitle.textContent="مراجعة أسئلة الاختبار الأصلي";
    els.quizDescription.textContent="117 سؤالًا ظاهرًا وقابلًا للقراءة من 62 صفحة مصورة، مع الإشارة إلى مواضع عدم الوضوح.";
  }else{
    els.quizEyebrow.textContent="اختبار تحريري تجريبي";
    els.quizTitle.textContent="اختبر نفسك – 70 سؤالًا جديدًا";
    els.quizDescription.textContent="أسئلة أصلية متدرجة من السهل إلى المتوسط والأعلى قليلًا من المستوى الأساسي.";
  }
  buildTopicFilter();
  startTimer();
  renderQuestion();
}
function buildTopicFilter(){
  const topics=[...new Map(currentEngine.allQuestions.map(q=>[q.topicKey,q.grammarTopicArabic])).entries()]
    .sort((a,b)=>a[1].localeCompare(b[1],"ar"));
  els.topicFilter.innerHTML='<option value="">جميع القواعد</option>'+topics.map(([k,n])=>`<option value="${escapeHtml(k)}">${escapeHtml(n)}</option>`).join("");
  els.topicFilter.value=currentEngine.filter||"";
}
function startTimer(){
  clearInterval(timerHandle);
  timerHandle=setInterval(()=>{ if(els.timer && views.original.classList.contains("active")) els.timer.textContent=`الوقت: ${fmtTime(currentEngine.elapsedSeconds())}`; },1000);
}
function renderQuestion(){
  const q=currentEngine.current();
  if(!q){
    els.questionText.textContent="لا توجد أسئلة ضمن هذه التصفية.";
    els.optionsList.innerHTML=""; els.feedbackPanel.hidden=true; renderQuestionMap(); return;
  }
  const n=currentEngine.questions.length, i=currentEngine.index;
  const answered=currentEngine.answers[q.id];
  const showFeedback=currentEngine.submitted || (currentEngine.mode==="study" && (answered!==undefined || revealed[q.id]));
  els.questionCounter.textContent=`السؤال ${i+1} من ${n}`;
  els.answeredCounter.textContent=`تمت الإجابة عن ${currentEngine.answeredCount()} من ${n}`;
  els.timer.textContent=`الوقت: ${fmtTime(currentEngine.elapsedSeconds())}`;
  els.progressBar.style.width=`${n?((i+1)/n*100):0}%`;
  els.sourceBadge.textContent=currentKind==="original"?"PDF":"سؤال تجريبي";
  els.pageBadge.textContent=q.sourcePage?`صفحة المصدر: ${q.sourcePage}`:"مولّد للمراجعة";
  els.topicBadge.textContent=q.grammarTopicArabic;
  els.levelBadge.textContent=`المستوى: ${q.level}`;
  els.questionText.textContent=q.question;
  els.sourceNote.hidden=!q.sourceNote; els.sourceNote.textContent=q.sourceNote||"";
  els.optionsList.innerHTML="";
  q.options.forEach((opt,idx)=>{
    const label=document.createElement("label");
    label.className="option-label";
    const selected=answered===opt;
    if(selected) label.classList.add("selected");
    if(showFeedback){
      if(opt===q.correctAnswer) label.classList.add("correct");
      else if(selected) label.classList.add("wrong");
    }
    const input=document.createElement("input");
    input.type="radio"; input.name="answer"; input.value=opt; input.checked=selected;
    input.disabled=currentEngine.submitted;
    input.addEventListener("change",()=>selectAnswer(opt));
    const span=document.createElement("span"); span.textContent=opt;
    label.append(input,span); els.optionsList.appendChild(label);
  });
  els.reviewToggle.textContent=currentEngine.review[q.id]?"★ إزالة علامة المراجعة":"☆ وضع علامة للمراجعة";
  els.revealAnswer.hidden=currentEngine.mode==="test" || currentEngine.submitted;
  els.prev.disabled=i===0;
  els.next.disabled=(currentEngine.mode==="study"&&!currentEngine.submitted&&!currentEngine.canMoveNext()) || i===n-1;
  els.next.textContent=i===n-1?"آخر سؤال":"التالي";
  els.submit.textContent=currentEngine.mode==="study"?"إنهاء وعرض النتيجة":"تسليم الاختبار";
  els.feedbackPanel.hidden=!showFeedback;
  if(showFeedback) renderFeedback(q,answered);
  renderQuestionMap();
  AppStorage.saveProgress(currentKind,currentEngine.serialize());
}
function selectAnswer(opt){
  const q=currentEngine.current(); if(!q) return;
  currentEngine.answer(q.id,opt);
  if(currentEngine.mode==="study") revealed[q.id]=true;
  renderQuestion();
}
function renderFeedback(q,answered){
  const correct=answered===q.correctAnswer;
  if(answered===undefined){
    els.answerStatus.textContent=`الإجابة الصحيحة: ${q.correctAnswer}`;
    els.answerStatus.className="answer-status correct";
  }else{
    els.answerStatus.textContent=correct?"إجابة صحيحة":"إجابة غير صحيحة — راجع القاعدة ثم حل السؤال المصغر";
    els.answerStatus.className="answer-status "+(correct?"correct":"wrong");
  }
  els.completedSentence.textContent=q.completedSentence;
  els.translation.textContent=`الترجمة: ${q.translation}`;
  els.grammarName.textContent=`${q.grammarTopicArabic} – ${q.grammarTopic}`;
  els.explanation.textContent=q.explanation;
  els.correctReason.textContent=q.correctReason;
  els.clue.textContent=q.clue;
  els.commonTrap.textContent=q.commonTrap;
  els.objective.textContent=q.objective;
  els.wrongReasons.innerHTML=Object.entries(q.wrongOptionsExplanation).map(([o,r])=>`<div class="wrong-item"><strong class="english" dir="ltr">${escapeHtml(o)}</strong><p>${escapeHtml(r)}</p></div>`).join("");
  els.examplesList.innerHTML=q.examples.map(ex=>`<div class="example-row"><p class="english" dir="ltr">${escapeHtml(ex.sentence)}</p><p>${escapeHtml(ex.translation)}</p></div>`).join("");
  els.miniText.textContent=q.miniQuestion.question;
  els.miniOptions.innerHTML="";
  q.miniQuestion.options.forEach(opt=>{
    const b=document.createElement("button"); b.type="button"; b.textContent=opt; b.className="english";
    b.addEventListener("click",()=>{
      const ok=opt===q.miniQuestion.correctAnswer;
      $$("#miniOptions button").forEach(x=>x.disabled=true);
      b.classList.add(ok?"correct":"wrong");
      if(!ok){
        const correctBtn=$$("#miniOptions button").find(x=>x.textContent===q.miniQuestion.correctAnswer);
        if(correctBtn) correctBtn.classList.add("correct");
      }
      currentEngine.setMiniDone(q.id,true);
      els.miniFeedback.textContent=(ok?"صحيح. ":"ليست صحيحة. ")+q.miniQuestion.explanation;
      els.miniFeedback.style.color=ok?"var(--success)":"var(--danger)";
      els.next.disabled=currentEngine.index===currentEngine.questions.length-1;
      AppStorage.saveProgress(currentKind,currentEngine.serialize());
    });
    els.miniOptions.appendChild(b);
  });
  if(currentEngine.miniDone[q.id]){
    els.miniFeedback.textContent="تمت مراجعة تفسير السؤال المصغر. يمكنك الانتقال.";
    els.miniFeedback.style.color="var(--success)";
  }else{
    els.miniFeedback.textContent="أجب عن السؤال المصغر لفتح زر «التالي» في وضع الدراسة.";
    els.miniFeedback.style.color="var(--muted)";
  }
  els.openLesson.onclick=()=>navigate("lessons",{lessonId:q.lessonId});
}
function renderQuestionMap(){
  els.questionMap.innerHTML="";
  currentEngine.questions.forEach((q,idx)=>{
    const b=document.createElement("button"); b.type="button"; b.textContent=idx+1;
    if(idx===currentEngine.index) b.classList.add("current");
    if(currentEngine.answers[q.id]!==undefined) b.classList.add("answered");
    if(currentEngine.review[q.id]) b.classList.add("review");
    b.title=`السؤال ${idx+1}: ${q.grammarTopicArabic}`;
    b.addEventListener("click",()=>{currentEngine.goto(idx);renderQuestion();});
    els.questionMap.appendChild(b);
  });
}
els.prev.addEventListener("click",()=>{currentEngine.prev();renderQuestion();});
els.next.addEventListener("click",()=>{
  if(currentEngine.mode==="study"&&!currentEngine.canMoveNext()){toast("أجب عن السؤال والتدريب المصغر أولًا.");return;}
  currentEngine.next();renderQuestion();
});
els.reviewToggle.addEventListener("click",()=>{const q=currentEngine.current();if(q){currentEngine.toggleReview(q.id);renderQuestion();}});
els.revealAnswer.addEventListener("click",()=>{const q=currentEngine.current();if(q){revealed[q.id]=true;renderQuestion();}});
els.save.addEventListener("click",()=>{AppStorage.saveProgress(currentKind,currentEngine.serialize());toast("تم حفظ التقدم على هذا الجهاز.");});
els.topicFilter.addEventListener("change",()=>{currentEngine.setFilter(els.topicFilter.value);renderQuestion();});
$$('input[name="quizMode"]').forEach(r=>r.addEventListener("change",()=>{
  currentEngine.mode=r.value; currentEngine.submitted=false; revealed={}; renderQuestion();
}));
els.submit.addEventListener("click",submitCurrentQuiz);
function submitCurrentQuiz(){
  const unanswered=currentEngine.questions.length-currentEngine.answeredCount();
  const msg=unanswered?`يوجد ${unanswered} سؤالًا بلا إجابة. هل تريد التسليم؟`:"هل تريد إنهاء الاختبار وعرض النتيجة؟";
  if(!confirm(msg)) return;
  currentEngine.submitted=true;
  const result=currentEngine.result();
  currentResult=result;
  AppStorage.set("lastResult",result); AppStorage.addHistory(result); AppStorage.clearProgress(currentKind);
  renderQuestion();
  navigate("results");
}

function renderLessons(){
  const root=$("#lessonsList");
  root.innerHTML=window.GRAMMAR_LESSONS.map(l=>`
  <details class="lesson-card" id="${escapeHtml(l.id)}" data-search="${escapeHtml((l.titleAr+" "+l.titleEn+" "+l.summary+" "+l.clues.join(" ")).toLowerCase())}">
    <summary>
      <div class="lesson-title-wrap"><span class="lesson-number">${l.number}</span><div><h2>${escapeHtml(l.titleAr)}</h2><small>${escapeHtml(l.titleEn)}</small></div></div>
      <span>فتح الدرس +</span>
    </summary>
    <div class="lesson-body">
      <p>${escapeHtml(l.summary)}</p>
      <div class="formula-box">${escapeHtml(l.formula)}</div>
      <div class="table-scroll"><table class="lesson-table"><thead><tr><th>العنصر</th><th>القاعدة/المعنى</th><th>مثال</th></tr></thead>
      <tbody>${l.table.map(row=>`<tr>${row.map(c=>`<td>${escapeHtml(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="lesson-sections">
        <div class="lesson-callout"><h3>أمثلة مترجمة</h3>${l.examples.map(e=>`<p><span class="english" dir="ltr">${escapeHtml(e[0])}</span><br>${escapeHtml(e[1])}</p>`).join("")}</div>
        <div class="lesson-callout"><h3>كلمات وإشارات تساعدك</h3><ul>${l.clues.map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul></div>
        <div class="lesson-callout"><h3>أخطاء شائعة</h3><ul>${l.mistakes.map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul></div>
        <div class="lesson-callout"><h3>مقارنة مهمة</h3><p>${escapeHtml(l.compare)}</p></div>
      </div>
      <h3>تدريب الدرس</h3>
      <div class="lesson-practice">${l.practice.map((p,i)=>`
        <div class="lesson-question" data-correct="${escapeHtml(p[2])}">
          <strong>${i===0?"سؤال مباشر":`سؤال إضافي ${i}`}</strong>
          <p class="english" dir="ltr">${escapeHtml(p[0])}</p>
          <div class="choices">${p[1].map(o=>`<button type="button" class="english" data-value="${escapeHtml(o)}">${escapeHtml(o)}</button>`).join("")}</div>
          <div class="lesson-answer"></div>
        </div>`).join("")}</div>
      <div class="hero-actions">
        <button class="primary-btn lesson-related" data-lesson="${escapeHtml(l.id)}">فتح أسئلة الاختبار المرتبطة بالدرس (${l.relatedOriginalIds.length})</button>
      </div>
    </div>
  </details>`).join("");
  $$(".lesson-question button",root).forEach(b=>b.addEventListener("click",()=>{
    const box=b.closest(".lesson-question"), correct=box.dataset.correct, answer=$(".lesson-answer",box);
    $$(".choices button",box).forEach(x=>x.disabled=true);
    b.style.borderColor=b.dataset.value===correct?"var(--success)":"var(--danger)";
    answer.textContent=b.dataset.value===correct?`صحيح: ${correct}`:`الإجابة الصحيحة: ${correct}`;
    answer.style.color=b.dataset.value===correct?"var(--success)":"var(--danger)";
  }));
  $$(".lesson-related",root).forEach(b=>b.addEventListener("click",()=>{
    const lesson=GRAMMAR_LESSONS.find(l=>l.id===b.dataset.lesson);
    const ids=lesson.relatedOriginalIds;
    const qs=ORIGINAL_QUESTIONS.filter(q=>ids.includes(q.id));
    navigate("original",{customQuestions:qs,mode:"study",forceNew:true});
  }));
}
function openLesson(id){
  const d=document.getElementById(id);
  if(d){d.open=true;d.scrollIntoView({behavior:"smooth",block:"start"});}
}
$("#lessonSearch").addEventListener("input",e=>{
  const term=e.target.value.trim().toLowerCase();
  $$(".lesson-card").forEach(d=>d.hidden=term&&!d.dataset.search.includes(term));
});
$("#expandLessons").addEventListener("click",e=>{
  const open=!$$(".lesson-card").every(d=>d.open);
  $$(".lesson-card").forEach(d=>d.open=open);
  e.target.textContent=open?"إغلاق جميع الدروس":"فتح جميع الدروس";
});

function assessment(percent){
  if(percent<40) return "يحتاج إلى تأسيس شامل";
  if(percent<60) return "يمتلك بعض الأساسيات ويحتاج إلى مراجعة مكثفة";
  if(percent<75) return "مستوى أساسي مقبول مع وجود نقاط ضعف";
  if(percent<85) return "استعداد جيد للاختبار";
  return "استعداد مرتفع من ناحية القواعد والأساسيات";
}
function renderResults(){
  currentResult=AppStorage.get("lastResult",currentResult);
  const no=$("#noResults"), content=$("#resultsContent");
  if(!currentResult){no.hidden=false;content.hidden=true;return;}
  no.hidden=true;content.hidden=false;
  $("#scorePercent").textContent=currentResult.percent+"%";
  $(".score-ring").style.setProperty("--score",currentResult.percent+"%");
  $("#assessmentText").textContent=assessment(currentResult.percent);
  $("#statTotal").textContent=currentResult.total; $("#statCorrect").textContent=currentResult.correct;
  $("#statWrong").textContent=currentResult.wrong; $("#statTime").textContent=fmtTime(currentResult.elapsedSeconds);
  const mastered=currentResult.topics.filter(t=>t.percent>=75), weak=currentResult.topics.filter(t=>t.percent<75);
  $("#masteredTopics").innerHTML=mastered.length?mastered.map(t=>`<button class="topic-chip" data-lesson="${t.lessonId}">${escapeHtml(t.name)} ${t.percent}%</button>`).join(""):"<span>لا توجد قاعدة وصلت إلى 75% بعد.</span>";
  $("#weakTopics").innerHTML=weak.length?weak.map(t=>`<button class="topic-chip" data-lesson="${t.lessonId}">${escapeHtml(t.name)} ${t.percent}%</button>`).join(""):"<span>لا توجد نقاط ضعف واضحة في هذه المحاولة.</span>";
  $$("#masteredTopics [data-lesson],#weakTopics [data-lesson]").forEach(b=>b.addEventListener("click",()=>navigate("lessons",{lessonId:b.dataset.lesson})));
  const wrong=currentResult.rows.filter(r=>!r.correct);
  $("#wrongQuestionsList").innerHTML=wrong.length?wrong.map(r=>`
    <div class="wrong-question">
      <div class="question-meta"><span class="badge">${escapeHtml(r.topic)}</span>${r.sourcePage?`<span class="badge muted">صفحة ${r.sourcePage}</span>`:""}</div>
      <h3>${escapeHtml(r.question)}</h3>
      <p>إجابتك: <span class="english" dir="ltr">${escapeHtml(r.userAnswer??"لم تُجب")}</span> — الصحيحة: <strong class="english" dir="ltr">${escapeHtml(r.correctAnswer)}</strong></p>
      <div class="actions"><button class="secondary-btn review-result-question" data-id="${r.id}">مراجعة السؤال وشرحه</button><button class="secondary-btn open-result-lesson" data-lesson="${r.lessonId}">فتح الدرس</button></div>
    </div>`).join(""):"<p>رائع، لا توجد إجابات خاطئة في هذه المحاولة.</p>";
  $$(".open-result-lesson").forEach(b=>b.addEventListener("click",()=>navigate("lessons",{lessonId:b.dataset.lesson})));
  $$(".review-result-question").forEach(b=>b.addEventListener("click",()=>openResultReview(Number(b.dataset.id))));
  renderHistory();
}
function openResultReview(targetId=null){
  if(!currentResult) return;
  const kind=currentResult.kind, all=kind==="original"?ORIGINAL_QUESTIONS:PRACTICE_QUESTIONS;
  const qs=all.filter(q=>currentResult.questionIds.includes(q.id));
  initQuiz(kind,{customQuestions:qs,forceNew:true,mode:"study"});
  currentEngine.answers={};
  currentResult.rows.forEach(r=>{if(r.userAnswer!==null) currentEngine.answers[r.id]=r.userAnswer;});
  currentEngine.submitted=true;
  currentEngine.miniDone=Object.fromEntries(qs.map(q=>[q.id,true]));
  if(targetId!==null){
    const idx=currentEngine.questions.findIndex(q=>q.id===targetId);
    if(idx>=0) currentEngine.goto(idx);
  }
  activeView(kind);
  history.replaceState(null,"",`#${kind}`);
  renderQuestion();
}
function renderHistory(){
  const history=AppStorage.get("history",[]);
  $("#historyList").innerHTML=history.length?history.map(h=>`
  <div class="history-row"><span>${h.kind==="original"?"الأسئلة الأصلية":"الاختبار التجريبي"}</span>
  <span>${h.percent}%</span><span>${h.correct}/${h.total}</span><span>${new Date(h.createdAt).toLocaleDateString("ar-SA")}</span></div>`).join(""):"<p>لا توجد محاولات سابقة.</p>";
}
$("#reviewAll").addEventListener("click",()=>openResultReview(null));
$("#retryWrong").addEventListener("click",()=>{
  if(!currentResult) return;
  const ids=currentResult.rows.filter(r=>!r.correct).map(r=>r.id);
  if(!ids.length){toast("لا توجد أسئلة خاطئة لإعادتها.");return;}
  const kind=currentResult.kind, all=kind==="original"?ORIGINAL_QUESTIONS:PRACTICE_QUESTIONS;
  const qs=all.filter(q=>ids.includes(q.id));
  navigate(kind,{customQuestions:qs,mode:"study",forceNew:true});
});
$("#newTest").addEventListener("click",()=>{
  const kind=currentResult?.kind||"practice";
  navigate(kind,{mode:"test",forceNew:true});
});
$("#printResult").addEventListener("click",()=>window.print());

function renderReport(){
  const r=EXTRACTION_REPORT;
  $("#reportContent").innerHTML=`
    <div class="report-grid">
      <div><strong>${r.pdfPages}</strong><span>صفحة PDF مصورة</span></div>
      <div><strong>${r.visibleQuestionsExtracted}</strong><span>سؤالًا أصليًا ظاهرًا</span></div>
      <div><strong>${r.practiceQuestionsCreated}</strong><span>سؤالًا تجريبيًا</span></div>
      <div><strong>${r.lessonsCreated}</strong><span>درسًا</span></div>
    </div>
    <div class="trap-box"><strong>ملاحظة المصدر</strong><p>${escapeHtml(r.importantNote)}</p></div>
    <h2>مواضع تحتاج إلى تنبيه</h2>
    ${r.unclearOrQualifiedQuestions.map(x=>`<div class="source-note">السؤال ${x.id} – صفحة ${x.page}: ${escapeHtml(x.note)}</div>`).join("")}
    <h2>الموضوعات المغطاة</h2>
    <div class="topic-chips">${Object.entries(r.topics).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<span class="topic-chip">${escapeHtml(k)}: ${v}</span>`).join("")}</div>
    <h2>طريقة التشغيل</h2>
    <ol><li>فك ضغط الملف.</li><li>افتح <code>index.html</code> مباشرة.</li><li>لا يحتاج الموقع إلى خادم أو إنترنت.</li></ol>`;
}

$("#themeToggle").addEventListener("click",()=>{
  document.body.classList.toggle("dark");
  AppStorage.set("theme",document.body.classList.contains("dark")?"dark":"light");
});
let fontScale=Number(AppStorage.get("fontScale",1))||1;
function applyFont(){document.documentElement.style.setProperty("--font-scale",fontScale);}
$("#fontUp").addEventListener("click",()=>{fontScale=Math.min(1.3,+(fontScale+.1).toFixed(1));applyFont();AppStorage.set("fontScale",fontScale);});
$("#fontDown").addEventListener("click",()=>{fontScale=Math.max(.85,+(fontScale-.1).toFixed(1));applyFont();AppStorage.set("fontScale",fontScale);});
if(AppStorage.get("theme")==="dark") document.body.classList.add("dark");
applyFont();

window.addEventListener("beforeunload",()=>{if(currentEngine) AppStorage.saveProgress(currentKind,currentEngine.serialize());});
const initial=(location.hash||"#home").slice(1);
navigate(["home","original","practice","lessons","results","report"].includes(initial)?initial:"home",{noHash:true});
})();
