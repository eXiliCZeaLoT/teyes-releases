'use strict';
(function () {
  const $ = id => document.getElementById(id);
  const embedded = window.parent !== window;
  const origin = location.origin;
  const kinds = { work:'Работа', home:'Дом', shop:'Магазин', gas:'Заправка', garage:'Гараж', other:'Место' };
  const standard = kind => kind === 'shop' || kind === 'gas' ? 65 : 80;
  let map, base, group, pin, circle, list, selected, point, initial, satellite = false;
  let ready = false, busy = false, pending = null, canEdit = false;
  function valid(p) {
    return p && Number.isFinite(p.lat) && Number.isFinite(p.lon) &&
      Math.abs(p.lat) <= 85.05112878 && Math.abs(p.lon) <= 180;
  }
  function emit(action, draft) {
    const message = { channel:'teyes-places-1', action, draft };
    if (embedded) parent.postMessage(message, origin);
    else window.prompt('teyes-places-1', JSON.stringify(message));
  }
  function setLayer(useSatellite) {
    if (base && satellite === useSatellite) return;
    satellite = useSatellite;
    if (base) { base.off('loading tileerror load'); map.removeLayer(base); }
    $('warning').hidden = true;
    const url = satellite
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    base = L.tileLayer(url, {
      maxZoom:20, maxNativeZoom:19, noWrap:true,
      attribution:satellite ? 'Esri · Maxar · Earthstar Geographics' :
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    });
    let failed = false;
    base.on('loading', () => { failed = false; });
    base.on('tileerror', () => { failed = true; });
    base.on('load', () => {
      $('warning').textContent = 'Карта загружена не полностью. Проверьте сеть или смените слой.';
      $('warning').hidden = !failed;
    });
    base.addTo(map);
    $('scheme').setAttribute('aria-pressed', String(!satellite));
    $('layer').setAttribute('aria-pressed', String(satellite));
  }
  function icon(label, chosen) {
    const el = document.createElement('span');
    el.textContent = label;
    return L.divIcon({className:'pin' + (chosen ? ' chosen' : ''), html:el, iconSize:[44,44]});
  }
  function firstKind() {
    return ['work','home','garage','shop'].find(k => !list.some(p => p.kind === k)) || 'shop';
  }
  function savedRadius() {
    return selected.arrivalRadiusM || standard(selected.kind);
  }
  function distanceText(m) {
    return m > 0.01 && m < 1 ? '< 1 м' : Math.round(m).toLocaleString('ru-RU') + ' м';
  }
  function update() {
    const r = Number($('radius').value);
    $('meters').textContent = r + ' м';
    const readOnly = !canEdit || busy;
    $('less').disabled = readOnly || r <= 35;
    $('more').disabled = readOnly || r >= 300;
    $('radius').disabled = $('kind').disabled = $('name').disabled = readOnly;
    $('radius').setAttribute('aria-valuetext', r + ' м');
    const percent = (r - 35) / 265 * 100;
    $('radius').style.backgroundImage = 'linear-gradient(to right,#ffad20 ' + percent + '%,#555f68 ' + percent + '%)';
    $('recenter').disabled = !point;
    if (circle) circle.setRadius(r);
    const name = selected ? selected.name : $('name').value.trim();
    const duplicate = !selected && list.some(p =>
      p.name.toLowerCase() === name.toLowerCase() ||
      (['work','home','garage'].includes(p.kind) && p.kind === $('kind').value));
    const moved = point && selected ? point.distanceTo([selected.lat, selected.lon]) : 0;
    const changed = selected
      ? moved > 0.01 || r !== savedRadius()
      : !!point || $('kind').value !== firstKind() || $('name').value !== kinds[firstKind()] || r !== standard(firstKind());
    $('changes').hidden = !selected;
    $('prior').textContent = selected ? savedRadius() + ' м' : '';
    $('offset').textContent = selected ? distanceText(moved) : '';
    $('reset').disabled = readOnly || !changed;
    $('save').disabled = readOnly || !point || !changed || !name || duplicate;
    $('save').textContent = embedded ? 'Отправить на магнитолу' : 'Сохранить';
    const hint = !canEdit ? 'Для записи нужен свежий снимок с поддержкой карты.' :
      duplicate ? 'Такое место уже есть. Выберите его в списке.' :
      !name ? 'Введите название места.' :
      !point ? 'Коснитесь карты, чтобы поставить точку.' :
      !changed ? 'Коснитесь карты или перетащите метку.' : '';
    $('hint').hidden = !hint;
    $('hint').textContent = hint;
  }
  function placeAt(pos) {
    if (!valid({lat:pos.lat, lon:pos.lng})) return;
    point = pos;
    if (!pin) {
      circle = L.circle(pos,{radius:Number($('radius').value),color:'#ff9800',weight:3,
        fillColor:'#ffb325',fillOpacity:0.21,interactive:false}).addTo(group);
      pin = L.marker(pos,{icon:icon('•',true),draggable:canEdit,autoPan:true,zIndexOffset:1000}).addTo(group);
      pin.on('drag', () => circle.setLatLng(pin.getLatLng()));
      pin.on('dragend', () => {
        const next = pin.getLatLng();
        if (valid({lat:next.lat,lon:next.lng})) point = next;
        pin.setLatLng(point);
        circle.setLatLng(point);
        update();
      });
    } else {
      pin.setLatLng(pos);
      circle.setLatLng(pos);
    }
    update();
  }
  function changeKind() {
    const kind = $('kind').value;
    $('name').value = kinds[kind];
    $('radius').value = standard(kind);
    update();
  }
  function select(id) {
    selected = list.find(p => p.id === id) || null;
    $('place').value = selected ? selected.id : '';
    $('fields').hidden = !!selected;
    group.clearLayers();
    point = pin = circle = null;
    list.forEach(p => {
      if (p === selected) return;
      const marker = L.marker([p.lat,p.lon], {icon:icon(p.name.slice(0,1),false)}).addTo(group);
      const label = document.createElement('span');
      label.textContent = p.name;
      marker.bindTooltip(label);
      marker.on('click', () => select(p.id));
    });
    if (!selected) {
      $('kind').value = firstKind();
      changeKind();
      return;
    }
    $('radius').value = savedRadius();
    placeAt(L.latLng(selected.lat,selected.lon));
    focus();
  }
  function focus() {
    if (point) {
      map.fitBounds(circle.getBounds(), {maxZoom:18,padding:[44,44],animate:false});
    } else map.setView(initial,14);
  }
  function dismiss() {
    if (busy) return;
    $('overlay').hidden = true;
    pending = null;
    $('save').focus();
  }
  function review() {
    if ($('save').disabled || !point || busy) return;
    pending = {id:selected ? selected.id : '', expected:selected ? selected.rev : '',
      kind:selected ? selected.kind : $('kind').value,
      name:selected ? selected.name : $('name').value.trim(),
      lat:point.lat, lon:point.lng, radius:Number($('radius').value)};
    $('question').textContent = (selected ? 'Изменить' : 'Добавить') + ' «' + pending.name + '»?';
    const distance = selected ? point.distanceTo([selected.lat,selected.lon]) : 0;
    const was = selected && savedRadius() !== pending.radius ? savedRadius() + ' м → ' : '';
    $('summary').textContent = (distance > 0.01 ? 'Перенос на ' + distanceText(distance) + '. ' : '') +
      'Радиус приезда ' + was + pending.radius + ' м.\n' +
      (embedded ? 'Магнитола проверит и применит правку при синхронизации.' :
      'Текущая позиция машины не изменится.');
    $('overlay').hidden = false;
    $('cancel').focus();
  }
  function start(data) {
    if (ready) return;
    ready = true;
    canEdit = data.version === 1;
    $('mode').textContent = embedded ? 'С телефона' : '';
    list = data.places.filter(p => valid(p) && typeof p.name === 'string' && p.id);
    list.forEach(p => $('place').add(new Option(p.name,p.id)));
    const center = valid(data.center) ? data.center : list[0];
    initial = center ? [center.lat,center.lon] : [50.3514,106.4508];
    map = L.map('map',{minZoom:3,maxZoom:20,zoomControl:false,maxBounds:[[-85,-180],[85,180]]}).setView(initial,14);
    L.control.zoom({position:'bottomleft'}).addTo(map);
    map.attributionControl.setPrefix(false);
    group = L.layerGroup().addTo(map);
    setLayer(false);
    select(data.selected || '');
    map.on('click', e => { if (canEdit && !busy && !pending) placeAt(e.latlng); });
    $('place').onchange = () => select($('place').value);
    $('kind').onchange = changeKind;
    $('name').oninput = $('radius').oninput = update;
    $('less').onclick = () => { if (!canEdit || pending || busy) return; $('radius').stepDown(); update(); };
    $('more').onclick = () => { if (!canEdit || pending || busy) return; $('radius').stepUp(); update(); };
    $('scheme').onclick = () => setLayer(false);
    $('layer').onclick = () => setLayer(true);
    // Работаем только с черновиком. Снимок и история на ГУ не изменяются.
    $('reset').onclick = () => {
      if (!canEdit || pending || busy || $('reset').disabled) return;
      select(selected ? selected.id : '');
    };
    $('recenter').onclick = focus;
    $('save').onclick = review;
    $('cancel').onclick = dismiss;
    $('confirm').onclick = () => {
      if (!pending || busy) return;
      busy = true;
      $('confirm').disabled = true;
      emit('save',pending);
    };
    $('close').onclick = () => emit('close');
    document.onkeydown = e => {
      if (pending && e.key === 'Tab') {
        e.preventDefault();
        (document.activeElement === $('cancel') ? $('confirm') : $('cancel')).focus();
      }
      if (e.key === 'Escape') {
        if (pending) dismiss(); else emit('close');
      }
    };
  }
  if (embedded) {
    window.addEventListener('message', e => {
      if (e.origin !== origin || e.source !== parent || !e.data || e.data.channel !== 'teyes-places-1') return;
      if (e.data.action === 'init') start(e.data.data);
    });
    emit('ready');
  } else window.startPlaceMap = start;
})();
