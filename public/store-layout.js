// One set of coordinates for the customer store and its administrator map.
export const storeCounters = [
 {width:5.4,depth:1.3,x:0,z:-.3},
 {width:1.28,depth:3.25,x:-2,z:1.4},
 {width:1.28,depth:3.25,x:2,z:1.4},
 {width:2.2,depth:2.2,x:0,z:1.25}
];
const positions = [
 [-1.8,1.3,-.3,'뒤 매대 · 왼쪽'],[0,1.3,-.3,'뒤 매대 · 가운데'],[1.8,1.3,-.3,'뒤 매대 · 오른쪽'],
 [-2,1.3,.85,'왼쪽 매대 · 뒤'],[2,1.3,.85,'오른쪽 매대 · 뒤'],[-2,1.3,2.25,'왼쪽 매대 · 앞'],[2,1.3,2.25,'오른쪽 매대 · 앞'],
 [-.55,1.3,.7,'중앙 매대 · 뒤 왼쪽'],[.55,1.3,.7,'중앙 매대 · 뒤 오른쪽'],[-.55,1.3,1.8,'중앙 매대 · 앞 왼쪽'],[.55,1.3,1.8,'중앙 매대 · 앞 오른쪽'],
 [-4.6,3.45,2.8,'왼쪽 벽 · 위 앞쪽'],[-4.6,3.45,.2,'왼쪽 벽 · 위 가운데'],[-4.6,3.45,-2.4,'왼쪽 벽 · 위 뒤쪽'],
 [-4.6,2.12,1.5,'왼쪽 벽 · 아래 앞쪽'],[-4.6,2.12,-1.1,'왼쪽 벽 · 아래 뒤쪽']
];
export const storeSlots = positions.map(([x,y,z,label],id)=>({id,x,y,z,label,wall:id>=11,code:(id>=11?'W':'S')+String(id>=11?id-10:id+1).padStart(2,'0')}));
export const mapSize={width:1000,height:760};
export const mapPoint=(x,y,z)=>({x:500+(x-z)*50,y:450+(x+z)*26-y*61});
