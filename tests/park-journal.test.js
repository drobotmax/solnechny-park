const {test}=require('node:test');
const assert=require('node:assert/strict');
const {matchingRoute}=require('../park-journal');

test('route search combines Cyrillic words and the active category',()=>{
 const terms='Фотоохота у воды · Чайки на причале · съёмка фотография';
 assert.ok(matchingRoute(terms,'water nature activity','СЪЕМКА  причал','water'));
 assert.ok(matchingRoute(terms,'water nature activity','',''));
 assert.ok(!matchingRoute(terms,'water nature activity','чайки','places'));
 assert.ok(!matchingRoute(terms,'water nature activity','фото грибы',''));
 assert.ok(matchingRoute('Роллер-клуб Ролики и слалом','activity places','ролики слалом','activity'));
});
