import {shopSlots} from './shop2d-layout.js';
export const hangingTypes=['dried_chili','garlic_braid','dried_persimmon','dried_greens'];
export const wallModel=p=>hangingTypes.includes(p.model_type||p.model);
export const validPlacement=p=>Number.isInteger(p.display_page)&&p.display_page>0&&Number.isInteger(p.display_slot)&&!!shopSlots[p.display_slot];
export function layoutProducts(rows){
 const used=new Set(rows.filter(validPlacement).map(p=>p.display_page+':'+p.display_slot));
 return rows.map(p=>{
  if(validPlacement(p))return {...p};
  const slots=shopSlots.filter(slot=>slot.wall===wallModel(p));
  for(let page=1;;page++)for(const {id:slot} of slots){
   const key=page+':'+slot;
   if(!used.has(key)){used.add(key);return {...p,display_page:page,display_slot:slot};}
  }
 });
}
