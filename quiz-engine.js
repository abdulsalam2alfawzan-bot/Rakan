
window.QuizEngine = class QuizEngine {
  constructor(kind, questions){
    this.kind = kind;
    this.allQuestions = [...questions];
    this.questions = [...questions];
    this.index = 0;
    this.mode = "study";
    this.answers = {};
    this.review = {};
    this.miniDone = {};
    this.startedAt = Date.now();
    this.submitted = false;
    this.filter = "";
    this.customSet = null;
  }
  reset({keepMode=true, customQuestions=null}={}){
    const mode = this.mode;
    this.questions = customQuestions ? [...customQuestions] : [...this.allQuestions];
    this.customSet = customQuestions ? this.questions.map(q=>q.id) : null;
    this.index=0; this.answers={}; this.review={}; this.miniDone={};
    this.startedAt=Date.now(); this.submitted=false; this.filter="";
    if(!keepMode) this.mode="study"; else this.mode=mode;
  }
  current(){ return this.questions[this.index] || null; }
  answer(id, value){ this.answers[id]=value; }
  toggleReview(id){ this.review[id]=!this.review[id]; return this.review[id]; }
  setMiniDone(id, value=true){ this.miniDone[id]=value; }
  answeredCount(){ return this.questions.filter(q=>this.answers[q.id] !== undefined).length; }
  canMoveNext(){
    const q=this.current();
    if(!q) return false;
    if(this.mode==="study" && !this.submitted){
      return this.answers[q.id] !== undefined && !!this.miniDone[q.id];
    }
    return true;
  }
  setFilter(topic){
    this.filter=topic || "";
    const base=this.customSet ? this.allQuestions.filter(q=>this.customSet.includes(q.id)) : this.allQuestions;
    this.questions=this.filter ? base.filter(q=>q.topicKey===this.filter) : [...base];
    this.index=Math.min(this.index,Math.max(0,this.questions.length-1));
  }
  goto(index){
    if(index>=0 && index<this.questions.length) this.index=index;
  }
  next(){ if(this.index<this.questions.length-1) this.index++; }
  prev(){ if(this.index>0) this.index--; }
  elapsedSeconds(){ return Math.max(0,Math.round((Date.now()-this.startedAt)/1000)); }
  serialize(){
    return {
      kind:this.kind,index:this.index,mode:this.mode,answers:this.answers,review:this.review,
      miniDone:this.miniDone,startedAt:this.startedAt,submitted:this.submitted,filter:this.filter,
      customSet:this.customSet
    };
  }
  restore(state){
    if(!state || state.kind!==this.kind) return false;
    this.mode=state.mode||"study"; this.answers=state.answers||{}; this.review=state.review||{};
    this.miniDone=state.miniDone||{}; this.startedAt=state.startedAt||Date.now();
    this.submitted=!!state.submitted; this.customSet=state.customSet||null;
    if(this.customSet) this.questions=this.allQuestions.filter(q=>this.customSet.includes(q.id));
    this.setFilter(state.filter||"");
    this.index=Math.min(state.index||0,Math.max(0,this.questions.length-1));
    return true;
  }
  result(){
    const rows=this.questions.map(q=>{
      const user=this.answers[q.id];
      return {id:q.id,question:q.question,topicKey:q.topicKey,topic:q.grammarTopicArabic,
        lessonId:q.lessonId,userAnswer:user??null,correctAnswer:q.correctAnswer,
        correct:user===q.correctAnswer,sourcePage:q.sourcePage};
    });
    const correct=rows.filter(r=>r.correct).length;
    const wrong=rows.filter(r=>!r.correct).length;
    const byTopic={};
    rows.forEach(r=>{
      if(!byTopic[r.topic]) byTopic[r.topic]={total:0,correct:0,lessonId:r.lessonId,topicKey:r.topicKey};
      byTopic[r.topic].total++; if(r.correct) byTopic[r.topic].correct++;
    });
    const topics=Object.entries(byTopic).map(([name,v])=>({name,...v,percent:Math.round(v.correct/v.total*100)}));
    const percent=rows.length?Math.round(correct/rows.length*100):0;
    return {
      id:"result-"+Date.now(),kind:this.kind,createdAt:new Date().toISOString(),
      total:rows.length,correct,wrong,percent,elapsedSeconds:this.elapsedSeconds(),
      rows,topics,questionIds:this.questions.map(q=>q.id)
    };
  }
};
