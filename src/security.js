import {randomBytes,scrypt as rawScrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {z} from 'zod';
const scrypt=promisify(rawScrypt);
export async function hashPassword(p){const salt=randomBytes(16).toString('hex');return salt+':'+(await scrypt(p,salt,64)).toString('hex');}
export async function verifyPassword(p,hash){const [salt,key]=hash.split(':');const b=await scrypt(p,salt,64);return timingSafeEqual(b,Buffer.from(key,'hex'));}
export const phone=z.string().regex(/^01[016789]\d{7,8}$/,'휴대폰 번호를 숫자만 입력해주세요.');
// The reserved non-phone identity is available only to administrator accounts.
// Customer signup, recovery and delivery still require a real phone format.
export const loginId=z.union([phone,z.literal('admin')]);
export const password=z.string().min(10,'비밀번호는 10자 이상 입력해주세요.').max(128);
export const text=(min,max)=>z.string().trim().min(min).max(max);
export const money=z.coerce.number().int().min(0).max(10000000);
export const shippingAddress=z.object({postcode:text(0,5).default(''),address:text(0,200).default(''),address_detail:text(0,150).default(''),address_consent:z.enum(['yes','']).optional()}).superRefine((v,ctx)=>{
 const entered=!!(v.postcode||v.address||v.address_detail);
 if(entered&&!/^\d{5}$/.test(v.postcode))ctx.addIssue({code:'custom',path:['postcode'],message:'우편번호 5자리를 입력해주세요.'});
 if(entered&&v.address.length<5)ctx.addIssue({code:'custom',path:['address'],message:'기본 배송주소를 입력해주세요.'});
 if(entered&&v.address_consent!=='yes')ctx.addIssue({code:'custom',path:['address_consent'],message:'기본 배송지 저장에 동의해주세요. 주소를 비우면 동의 없이 가입할 수 있습니다.'});
});
export const signup=z.object({name:text(2,40),phone,password,consent:z.literal('yes'),terms_consent:z.enum(['yes','']).optional(),age_confirmed:z.enum(['yes','']).optional(),privacy_version:text(0,64).optional(),terms_version:text(0,64).optional()}).and(shippingAddress);
export const modelTypes=['plum','peach','sinbi_peach','nectarine','blueberry','apple','pear','citrus','grapes','leafy','carrot','potato','sweet_potato','cucumber','eggplant','jar','dried_chili','garlic_braid','dried_persimmon','dried_greens'];
const months=Array.from({length:12},(_,i)=>String(i+1));
const seasonMonths=z.union([z.array(z.enum(months)),z.enum(months),z.literal('')]).optional().transform(value=>[...new Set(Array.isArray(value)?value:value?[value]:[])].sort((a,b)=>Number(a)-Number(b)).join(','));
export const productInput=z.object({name:text(1,100),category:z.enum(['과일','기타 농산물']),origin:text(1,100),facts:text(1,3000),description:text(0,5000),model_type:z.enum(modelTypes).default('apple'),short_intro:text(0,100).default(''),sales_message:text(0,100).default(''),season_months:seasonMonths,sort_order:z.coerce.number().int().min(0).max(100000).default(0),shipping:money});
export function fail(message,status=400){return Object.assign(Error(message),{status,expose:true});}
export function csrf(req,res,next){
 if(!req.session.csrf)req.session.csrf=randomBytes(32).toString('hex');
 res.locals.csrf=req.session.csrf;
 if(['POST','PUT','DELETE','PATCH'].includes(req.method)){
 const supplied=req.get('x-csrf-token')||req.body?._csrf;
 if(typeof supplied!=='string'||Buffer.byteLength(supplied)!==Buffer.byteLength(req.session.csrf)||!timingSafeEqual(Buffer.from(supplied),Buffer.from(req.session.csrf)))return next(fail('보안 토큰이 만료됐습니다. 화면을 새로 열어주세요.',403));
 }next();
}
export function auth(req,res,next){if(!req.user){if(req.method==='GET')req.session.returnTo=req.originalUrl;return res.redirect('/login');}next();}
export function admin(req,res,next){if(!req.user)return res.redirect('/login');if(req.user.role!=='admin')return next(fail('관리자만 접근할 수 있습니다.',403));next();}
