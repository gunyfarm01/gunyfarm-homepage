import {repository} from './storage/repository.js';
import {z} from 'zod';
import {fail} from './security.js';

export const cartItems=z.array(z.object({optionId:z.coerce.number().int().positive(),quantity:z.coerce.number().int().min(1).max(100)})).min(1).max(100).refine(items=>new Set(items.map(i=>i.optionId)).size===items.length,'같은 옵션은 수량으로 합쳐주세요.');
export async function cartQuote(db,items=[]){
 const data=repository(db);
 const rows=[];for(const item of items){
  const option=(await data.cartOption(item.optionId));
  const available=!!(option?.active&&option.published),quantity=item.quantity;
  rows.push({optionId:item.optionId,productId:option?.productId,name:option?.name||'판매가 종료된 상품',label:option?.label||'',photo:option?.photo||null,price:option?.price||0,stock:available?option.stock:0,shipping:option?.shipping||0,quantity,available,problem:!available?'판매가 종료되었어요.':option.stock<quantity?'재고가 '+option.stock+'개 남았어요.':''});
 }
 const subtotal=rows.reduce((sum,i)=>sum+i.price*i.quantity,0);
 const shipping=[...new Map(rows.filter(i=>i.available).map(i=>[i.productId,i.shipping])).values()].reduce((sum,n)=>sum+n,0);
 return {items:rows,count:rows.reduce((sum,i)=>sum+i.quantity,0),subtotal,shipping,total:subtotal+shipping,canCheckout:rows.length>0&&rows.every(i=>!i.problem)};
}
export function requireCart(quote){
 if(!quote.items.length)throw fail('장바구니가 비어 있어요. 상품을 먼저 담아주세요.');
 const invalid=quote.items.find(i=>i.problem);if(invalid)throw fail(invalid.name+': '+invalid.problem,409);
 return quote;
}
