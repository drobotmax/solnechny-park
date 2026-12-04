// Shared by the browser and the room server.
(function (root) {
  'use strict';
  const VERSION=1, LIMIT=6, SAMPLE_MS=83, RESUME_MS=45000;
  const START='city-kubanskaya-lexica';
  const roomPattern=/^[A-Za-z0-9_-]{16}$/;
  const tokenPattern=/^[A-Za-z0-9_-]{32}$/;
  const validRoom=id=>typeof id==='string' && roomPattern.test(id);
  const validToken=token=>typeof token==='string' && tokenPattern.test(token);

  function nickname(value) {
    if (typeof value!=='string' || value.length>48) return '';
    const name=value.trim().replace(/\s+/gu,' ').normalize('NFC');
    return name && Array.from(name).length<=24 &&
      !/[\p{Cc}\p{Cf}]/u.test(name) ? name : '';
  }

  function worldVersion(stream, city) {
    const hashes=stream?.inputHashes, start=city?.starts?.[START];
    if (!hashes || !start || !city.elevation?.src || !Array.isArray(city.tiles)) return null;
    return JSON.stringify([city.version,city.origin,city.limits,city.parkCut,start,
      hashes['park/park.json'],hashes['park/ground.png'],hashes['park-outing.js'],
      city.elevation.src,city.tiles.map(tile=>tile.src)]);
  }

  function pose(value, bounds) {
    if (!Array.isArray(value) || value.length!==5) return null;
    const [x,z,heading,speed,mode]=value;
    if (![x,z,heading,speed].every(Number.isFinite) || Math.abs(heading)>Math.PI+.001 ||
        speed<0 || speed>30 || (mode!=='walk' && mode!=='skates') ||
        x<bounds.minX || x>bounds.maxX || z<bounds.minZ || z>bounds.maxZ) return null;
    return value;
  }

  const api={VERSION,LIMIT,SAMPLE_MS,RESUME_MS,START,validRoom,validToken,nickname,worldVersion,pose};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkRoomProtocol=api;
})(globalThis);
