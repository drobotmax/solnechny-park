// The viewfinder reads its subjects and pixels from the same rendered frame.
(function (root) {
  'use strict';

  function create(canvas, game) {
    const get = id => document.getElementById(id);
    const viewfinder = get('photoView'), album = get('photoAlbum'), entry = get('photoOpen');
    const title = get('photoTitle'), feedback = get('photoFeedback');
    const tools = get('outingPhotoTools'), albumOpen = get('photoAlbumOpen');
    const railHint = get('feedingPhotoHint'), feeding = ParkPhoto.feedingTask;
    const bonusKey = 'solnechny-park-elephant-photo-v1';
    const markers = [get('photoMarker'),get('photoMarkerAlt')];
    const zoomButtons = [...viewfinder.querySelectorAll('[data-zoom]')];
    const photos = new Map();
    try {
      const saved=localStorage.getItem(bonusKey);
      if (saved?.startsWith('data:image/jpeg;base64,')) photos.set(feeding.id,saved);
    } catch (_) { /* Storage is optional; the album and downloads still work in memory. */ }
    const camera = {open:false,feeding:false,yaw:0,pitch:0,zoom:1};
    let pending = false, noticeUntil = 0, notice = '';

    function showText(element, text) {
      if (element.textContent !== text) element.textContent = text;
    }

    function zoom(value) {
      camera.zoom = Math.max(1,Math.min(4,value));
      zoomButtons.forEach(button => button.setAttribute('aria-pressed',String(Math.abs(camera.zoom - Number(button.dataset.zoom)) < .08)));
    }

    function close() {
      if (!camera.open) return;
      camera.open = pending = false;
      noticeUntil = 0;
      document.body.classList.remove('photo-mode');
      viewfinder.hidden = true;
      game.clearInput();
      (game.nearRail() || game.outing().photoTask() ? entry : albumOpen).focus({preventScroll:true});
    }

    function toggle() {
      if (camera.open) { close(); return; }
      if (album.open || !game.enabled()) return;
      const near=game.nearRail();
      if (game.mode()==='free' && (!near || !game.still())) return;
      if (!near && !game.outing().openPhotoCamera()) return;
      camera.open = true;
      camera.feeding = near;
      camera.yaw = game.bearing();
      camera.pitch = near ? .085 : -.045;
      zoom(1);
      game.clearInput();
      document.body.classList.add('photo-mode');
      showText(feedback,'');
      viewfinder.hidden = false;
      get('photoShoot').focus({preventScroll:true});
    }

    function reset() {
      close();
      if (album.open) album.close();
      get('photoAlbumList').replaceChildren();
    }

    function restoreAlbum(saved) {
      for (const task of [...ParkPhoto.tasks,feeding]) {
        const src=saved[task.id];
        if (typeof src==='string' && src.startsWith('data:image/jpeg;base64,')) photos.set(task.id,src);
        else if (task!==feeding) photos.delete(task.id);
      }
    }

    function shutter() { if (camera.open) pending = true; }

    function aim(dx, dy) {
      camera.yaw += dx;
      camera.pitch = Math.max(-1.23,Math.min(1.23,camera.pitch + dy));
    }

    function step(dt, keys) {
      const turn = Number(!!keys.right) - Number(!!keys.left);
      const tilt = Number(!!keys.up) - Number(!!keys.down);
      aim(turn * dt * 1.8 / camera.zoom,tilt * dt * 1.38 / camera.zoom);
    }

    function drag(dx, dy) { aim(-dx*.008 / camera.zoom,dy*.006 / camera.zoom); }

    function refresh() {
      if (!game.enabled()) { tools.hidden=true;return; }
      const near=game.nearRail(), active=near || game.mode()!=='free' && !!game.outing().photoTask();
      tools.hidden = !active && photos.size === 0;
      if (tools.hidden) return;
      entry.hidden = !active;
      entry.disabled=near && game.mode()==='free' && !game.still();
      showText(entry,near ? (photos.has(feeding.id) ? 'Переснять слона' : 'Снять кормление') : 'Камера');
      showText(albumOpen,near || photos.has(feeding.id) ? 'Альбом · '+photos.size : 'Альбом ' + photos.size + '/' + ParkPhoto.tasks.length);
      railHint.hidden=!near;
      if (near) showText(railHint,entry.disabled ? 'Остановись у ограды' : photos.has(feeding.id) ? 'Снимок слона в альбоме' : 'Поймай момент, когда слон возьмёт ветку');
    }

    function snapshot() {
      const resize = Math.min(1,960 / Math.max(canvas.width,canvas.height));
      const output = document.createElement('canvas');
      output.width = Math.max(1,Math.round(canvas.width * resize));
      output.height = Math.max(1,Math.round(canvas.height * resize));
      try {
        output.getContext('2d',{alpha:false}).drawImage(canvas,0,0,output.width,output.height);
        const src = output.toDataURL('image/jpeg',.86);
        return src.startsWith('data:image/jpeg;base64,') ? src : null;
      } catch (error) { return null; }
    }

    function finishFrame(view, projection, time, bird, actor) {
      const outing = game.outing(), task = camera.feeding ? feeding : outing.photoTask();
      if (!task) { close(); return; }
      const frame={actor,mode:game.mode(),view,projection,time,bird};
      if (camera.feeding) { frame.rail=ParkZooFeeding.start; frame.feeding=game.feedingMoment(); }
      const result = ParkPhoto.grade(task.id,ParkOuting.photoCourse,frame);
      viewfinder.dataset.ready = String(result.ready);
      showText(title,camera.feeding ? task.title : task.title + ' · ' + (outing.state.photo.completed + 1) + '/' + ParkPhoto.tasks.length);
      markers.forEach((marker, index) => {
        const point = result.points[index];
        marker.hidden = !point || Math.abs(point.x) > .98 || Math.abs(point.y) > .98;
        if (!marker.hidden) {
          marker.style.left = ((point.x+1)*50).toFixed(2) + '%';
          marker.style.top = ((1-point.y)*50).toFixed(2) + '%';
        }
      });

      const now = performance.now();
      if (pending) {
        pending = false;
        const src = result.ready && snapshot();
        if (src && (camera.feeding || outing.recordPhoto(task.id))) {
          photos.set(task.id,src);
          game.photoSaved?.(task.id,src);
          game.sound('shutter');
          if (camera.feeding) {
            try { localStorage.setItem(bonusKey,src); } catch (_) { /* Keep the downloadable photo in this session. */ }
            refresh();close();return;
          }
          if (!outing.photoTask()) { refresh(); close(); return; }
          notice = 'Кадр в альбоме';
          zoom(1);
        } else notice = result.ready ? 'Кадр не сохранился · попробуй ещё раз' : 'Кадр не засчитан · ' + result.hint;
        noticeUntil = now + 1250;
      }
      showText(feedback,now < noticeUntil ? notice : result.hint || 'Можно снимать');
    }

    function openAlbum() {
      if (!game.enabled() || camera.open || album.open) return;
      const list = get('photoAlbumList');
      const entries=photos.has(feeding.id) || game.nearRail() ? [...ParkPhoto.tasks,feeding] : ParkPhoto.tasks;
      list.replaceChildren(...entries.map(task => {
        const item = document.createElement('li'), heading = document.createElement('strong');
        heading.textContent = task.title;
        item.append(heading);
        const src = photos.get(task.id);
        if (!src) {
          const hint = document.createElement('p');
          hint.textContent = task.hint;
          item.append(hint);
          return item;
        }
        const img = document.createElement('img'), link = document.createElement('a');
        img.src = src;
        img.alt = task.title;
        link.href = src;
        link.download = 'solnechny-park-' + task.id + '.jpg';
        link.textContent = 'Скачать фото';
        item.append(img,link);
        if (navigator.share) {
          const shareBtn = document.createElement('button');
          shareBtn.type = 'button';
          shareBtn.textContent = 'Поделиться';
          shareBtn.addEventListener('click', async () => {
            try {
              const blob = await (await fetch(src)).blob();
              const file = new File([blob], 'solnechny-park-' + task.id + '.jpg', { type: 'image/jpeg' });
              if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ title: 'Солнечный остров · ' + task.title, files: [file] });
              } else {
                await navigator.share({ title: 'Солнечный остров · ' + task.title, url: location.href });
              }
            } catch (_) { /* cancelled */ }
          });
          item.append(shareBtn);
        }
        return item;
      }));
      game.clearInput();
      album.showModal();
    }

    entry.addEventListener('click',toggle);
    get('photoExit').addEventListener('click',close);
    get('photoShoot').addEventListener('click',shutter);
    albumOpen.addEventListener('click',openAlbum);
    zoomButtons.forEach(button => button.addEventListener('click',() => zoom(Number(button.dataset.zoom))));

    return {camera,album,toggle,close,reset,restoreAlbum,shutter,step,drag,zoom,refresh,finishFrame};
  }

  root.ParkPhotoUI = {create};
})(window);
