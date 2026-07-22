
window.AppStorage = (() => {
  const PREFIX = "englishInstituteTest.";
  const key = name => PREFIX + name;
  function get(name, fallback=null){
    try{
      const raw = localStorage.getItem(key(name));
      return raw === null ? fallback : JSON.parse(raw);
    }catch(e){ console.warn("Storage read failed", e); return fallback; }
  }
  function set(name, value){
    try{ localStorage.setItem(key(name), JSON.stringify(value)); return true; }
    catch(e){ console.warn("Storage write failed", e); return false; }
  }
  function remove(name){ try{ localStorage.removeItem(key(name)); }catch(e){} }
  function saveProgress(kind, state){ return set("progress."+kind, state); }
  function loadProgress(kind){ return get("progress."+kind, null); }
  function clearProgress(kind){ remove("progress."+kind); }
  function addHistory(result){
    const history = get("history", []);
    history.unshift(result);
    set("history", history.slice(0, 20));
  }
  return {get,set,remove,saveProgress,loadProgress,clearProgress,addHistory};
})();
