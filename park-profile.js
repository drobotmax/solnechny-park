// Progress and captured photos commit together. Revisions protect a walk from stale tabs.
(function (root) {
  'use strict';
  const database = 'solnechny-park-walk';
  const photoIds = new Set(['buoy','gull','pier','elephant-feeding']);

  function open(getFactory) {
    let db, record = null, pictures = {}, mode = 'loading', epoch = 0, queue = Promise.resolve();
    let onConflict = null;
    function load() {
      return new Promise((resolve,reject) => {
        const tx = db.transaction(['walk','photos'],'readonly');
        const row = tx.objectStore('walk').get('current');
        const album = tx.objectStore('photos').getAll();
        tx.onabort = tx.onerror = () => reject(tx.error || new Error('Cannot read walk'));
        tx.oncomplete = () => {
          const saved = row.result || null;
          if (saved && (saved.version !== 1 || !Number.isSafeInteger(saved.revision) || !Number.isFinite(saved.data?.money))) {
            mode = 'unsupported';
            resolve();
            return;
          }
          record = saved;
          pictures = {};
          for (const item of album.result) {
            if (photoIds.has(item.id) && typeof item.src === 'string' && item.src.startsWith('data:image/jpeg;base64,')) pictures[item.id] = item.src;
          }
          resolve();
        };
      });
    }

    const ready = new Promise(resolve => {
      let request;
      try { request = getFactory().open(database,1); }
      catch (_) { mode = 'unavailable'; resolve(); return; }
      request.onupgradeneeded = () => {
        request.result.createObjectStore('walk');
        request.result.createObjectStore('photos',{keyPath:'id'});
      };
      request.onblocked = request.onerror = () => { mode = 'unavailable'; resolve(); };
      request.onsuccess = async () => {
        if (mode !== 'loading') { request.result.close(); return; }
        db = request.result;
        db.onversionchange = () => { db.close(); mode='unsupported'; };
        try { mode = 'ready'; await load(); }
        catch (_) { mode = 'unavailable'; }
        resolve();
      };
    });

    function save(data, additions = {}) {
      const attempt = epoch;
      const run = async () => {
        await ready;
        if (attempt !== epoch) return 'conflict';
        if (mode !== 'ready') return mode;
        const photos = Object.entries(additions).filter(([id,src]) => photoIds.has(id) &&
          typeof src === 'string' && src.startsWith('data:image/jpeg;base64,'));
        const stores = photos.length ? ['walk','photos'] : ['walk'];
        const expected = record?.revision || 0;
        let next, conflict = false;
        try {
          await new Promise((resolve,reject) => {
            const tx = db.transaction(stores,'readwrite');
            const walk = tx.objectStore('walk');
            const read = walk.get('current');
            read.onsuccess = () => {
              const actual = read.result;
              if ((actual?.revision || 0) !== expected || (actual && actual.version !== 1)) { conflict=true; return; }
              next = {version:1,revision:expected+1,savedAt:Date.now(),data};
              walk.put(next,'current');
              for (const [id,src] of photos) tx.objectStore('photos').put({id,src});
            };
            tx.oncomplete = resolve;
            tx.onabort = tx.onerror = () => reject(tx.error || new Error('Cannot write walk'));
          });
          if (conflict) {
            ++epoch;
            await load();
            onConflict?.();
            return 'conflict';
          }
          record = next;
          Object.assign(pictures,Object.fromEntries(photos));
          return 'saved';
        } catch (_) {
          ++epoch;
          return 'failed';
        }
      };
      const result = queue.then(run);
      queue = result.catch(() => {});
      return result;
    }

    // A menu that sat open can adopt the latest committed revision before play starts.
    function refresh() {
      const run = async () => {
        await ready;
        if (mode !== 'ready') return false;
        const revision = record?.revision || 0;
        try { await load(); } catch (_) { return false; }
        const changed = revision !== (record?.revision || 0);
        if (changed) ++epoch;
        return changed;
      };
      const result = queue.then(run);
      queue = result.catch(() => {});
      return result;
    }

    // The bonus has no wallet or quest effect and can also be taken in stroller mode.
    async function keepBonus(src) {
      await ready;
      if (mode!=='ready' || typeof src!=='string' || !src.startsWith('data:image/jpeg;base64,')) return;
      try {
        await new Promise((resolve,reject)=>{
          const tx=db.transaction('photos','readwrite');
          tx.objectStore('photos').put({id:'elephant-feeding',src});
          tx.oncomplete=resolve;
          tx.onabort=tx.onerror=()=>reject(tx.error);
        });
        pictures['elephant-feeding']=src;
      } catch (_) { /* The legacy local album still has this bonus. */ }
    }

    return {ready,save,refresh,keepBonus,onConflict(callback){onConflict=callback;},get mode(){return mode;},
      get record(){return record;},get pictures(){return pictures;}};
  }
  const api={open,database};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ParkProfile=api;
})(typeof window !== 'undefined' ? window : globalThis);
