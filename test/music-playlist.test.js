import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {musicTracks,createMusicQueue,musicTime} from '../public/music-playlist.js';

test('shuffle plays all ten once per round, without repeating across round boundaries',()=>{
 for(let seed=1;seed<=30;seed++){
  let value=seed;
  const queue=createMusicQueue(10,{initial:seed%10,random:()=>((value=value*16807%2147483647)-1)/2147483646});
  const played=[queue.current,...Array.from({length:99},()=>queue.next())];
  for(let i=0;i<played.length;i+=10)assert.equal(new Set(played.slice(i,i+10)).size,10);
  for(let i=1;i<played.length;i++)assert.notEqual(played[i],played[i-1]);
 }
});

test('selection, history and sequential wrap keep the chosen track consistent',()=>{
 const queue=createMusicQueue(10,{initial:4,random:()=>.5});
 const next=queue.next();assert.equal(queue.previous(),4);assert.equal(queue.next(),next);
 assert.equal(queue.select(8),8);assert.equal(queue.select(99),8);
 queue.setShuffle(false);assert.equal(queue.next(),9);assert.equal(queue.next(),0);assert.equal(queue.previous(),9);
 queue.setShuffle(true);assert.notEqual(queue.next(),9);
 const single=createMusicQueue(1);assert.equal(single.next(),0);assert.equal(single.previous(),0);
});

test('all ten licensed recordings are packaged with matching credits',async()=>{
 assert.equal(musicTracks.length,10);assert.equal(new Set(musicTracks.map(t=>t.id)).size,10);
 const credits=await readFile(new URL('../public/audio/LICENSE.txt',import.meta.url),'utf8');
 for(const track of musicTracks){
  assert.ok((await stat(new URL(`../public/audio/${track.id}.mp3`,import.meta.url))).size>100000);
  assert.ok(credits.includes(track.title));assert.ok(credits.includes(track.isrc));assert.ok(credits.includes(track.id+'.mp3'));
  assert.match(track.source,/^https:\/\/incompetech\.com\//);
 }
 assert.match(credits,/creativecommons.org\/licenses\/by\/4.0/);
 assert.equal(musicTime(214.8),'3:34');assert.equal(musicTime(NaN),'0:00');
});
