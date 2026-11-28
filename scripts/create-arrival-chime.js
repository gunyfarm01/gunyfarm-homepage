// Original three-note bell for Guny Farm; no recordings or third-party samples.
import {writeFileSync} from 'node:fs';
const rate=44100,seconds=1.85,samples=Math.ceil(rate*seconds),wave=new Float64Array(samples);
const notes=[{hz:523.251,start:0},{hz:659.255,start:.18},{hz:783.991,start:.36}];
for(let i=0;i<samples;i++){
 const t=i/rate;
 for(const note of notes){
  const age=t-note.start;if(age<0)continue;
  const attack=1-Math.exp(-age/0.009),decay=Math.exp(-age/0.37);
  const tone=Math.sin(2*Math.PI*note.hz*age)+.24*Math.sin(2*Math.PI*note.hz*2.002*age)*Math.exp(-age/0.2)+.06*Math.sin(2*Math.PI*note.hz*3*age)*Math.exp(-age/0.1);
  wave[i]+=attack*decay*tone;
 }
 // Smooth final tail avoids a click if the browser reaches the end of the file.
 wave[i]*=Math.min(1,Math.max(0,(seconds-t)/.15));
}
let peak=0;for(const value of wave)peak=Math.max(peak,Math.abs(value));
const bytes=Buffer.alloc(44+samples*2);
bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);
bytes.write('data',36);bytes.writeUInt32LE(samples*2,40);
for(let i=0;i<samples;i++)bytes.writeInt16LE(Math.round(wave[i]/peak*.28*32767),44+i*2);
writeFileSync(new URL('../public/audio/farm-arrival-chime.wav',import.meta.url),bytes);
console.log(`Created original arrival chime: ${seconds}s, ${bytes.length} bytes.`);
